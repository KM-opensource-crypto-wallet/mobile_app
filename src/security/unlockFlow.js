// Login orchestration on top of the vault. Thunks, so screens `await
// dispatch(unlockWithPassword(pw))` and branch on the thrown VaultError code.
//
// completeUnlock: hydrate secrets into the wallets slice → refuse when no
// wallet has a key (vault.missing_secrets), else name the ones without one →
// mark the session unlocked →
// finalise the legacy migration (2 → 3) → create the biometric copy of the DEK
// if the setting is on but the item is missing (Android after migration, or
// after an enrollment change invalidated it).
import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {VAULT_ERROR_CODES} from 'dok-wallet-blockchain-networks/security/errors';
import {
  addHiddenWalletPlaceholders,
  clearWalletSecrets,
  hydrateWalletSecrets,
  reassignCurrentWalletIfHidden,
  repairWalletContracts,
  resetCoinsToDefaultAddressForPrivacyMode,
  recoverVaultOnlyWallets,
  setWalletHideSettings,
  setWalletRevealed,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {
  resetAttempts,
  vaultLocked,
  vaultUnlocked,
} from 'dok-wallet-blockchain-networks/redux/auth/authSlice';
import {getHasAccount} from 'dok-wallet-blockchain-networks/redux/auth/authSelectors';
import {isFingerprint} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {addBreadcrumb, captureError, logger} from 'services/logger';
import {bootstrapStorage} from 'redux/storage/bootstrap';
import {
  commitOrphanLegacyMigration,
  consumeOrphanVaultPayload,
  finalizeLegacyMigration,
  peekOrphanVaultPayload,
  readLegacyKeys,
} from 'redux/storage/migrateLegacyRoot2';
import {vaultSync} from 'redux/store';
import {BIOMETRIC_PROMPT} from './biometricPrompt';
import {
  findVaultOnlyWallets,
  withoutVaultWallets,
} from 'dok-wallet-blockchain-networks/security/vaultOnlyWallets';
import {
  canOpenOtherWallets,
  findKeysInOldStorage,
  leaveWalletsWithoutKeys,
} from 'dok-wallet-blockchain-networks/security/walletsWithoutKeys';
import {
  forgetWallet,
  isWalletSealed,
  loadSealedWallets,
  prepareHiddenWalletsForUnlock,
  resetHiddenWalletVault,
} from 'dok-wallet-blockchain-networks/security/hiddenWalletVault';

export const UNLOCK_ERROR_CODES = Object.freeze({
  ...VAULT_ERROR_CODES,
  MISSING_SECRETS: 'missing_secrets',
  ACCOUNT_EXISTS: 'account_exists',
  VAULT_EXISTS: 'vault_exists',
  VAULT_WRITE_FAILED: 'vault_write_failed',
});

export class AccountExistsError extends Error {
  constructor() {
    super('An account already exists on this device. Log in instead.');
    this.name = 'AccountExistsError';
    this.code = UNLOCK_ERROR_CODES.ACCOUNT_EXISTS;
  }
}

// Registration found a vault from earlier on this device: its wallets can still
// be restored with the old password, so it is only replaced once the user has
// chosen to start over (`discardExistingVault`).
export class VaultExistsError extends Error {
  constructor() {
    super(
      'Wallets from earlier are still saved on this device. Restore them with your old password, or delete them to start over.',
    );
    this.name = 'VaultExistsError';
    this.code = UNLOCK_ERROR_CODES.VAULT_EXISTS;
  }
}

export class VaultWriteError extends Error {
  constructor() {
    super(
      'The wallet keys could not be written to secure storage. Please try again.',
    );
    this.name = 'VaultWriteError';
    this.code = UNLOCK_ERROR_CODES.VAULT_WRITE_FAILED;
  }
}

export class MissingSecretsError extends Error {
  constructor(clientIds) {
    super(
      `${clientIds.length} wallet(s) have no keys in the vault. Restore them from their seed phrase.`,
    );
    this.name = 'MissingSecretsError';
    this.code = UNLOCK_ERROR_CODES.MISSING_SECRETS;
    this.clientIds = clientIds;
  }
}

const hasAnyKey = wallet =>
  Boolean(wallet?.phrase) ||
  Boolean(wallet?.privateKey) ||
  (wallet?.coins || []).some(
    coin => coin?.privateKey || coin?.extendedPrivateKey,
  );

// Wallets that cannot sign anything after hydration. A wallet created in this
// session already has its keys in memory, so only vault-less *persisted*
// wallets show up here.
export const findWalletsWithoutKeys = allWallets =>
  (allWallets || [])
    .filter(w => w?.clientId && !hasAnyKey(w))
    .map(w => w.clientId);

// Counts for the missing_secrets event, never ids or secrets (same report as
// web). A keyless wallet the vault has no entry for points at a vault write
// that never landed; one the vault does hold points at hydrate failing to
// restore it.
const describeMissingSecrets = (missing, payload, allWallets) => {
  const vaultWallets = payload?.wallets || {};
  const missingIds = new Set(missing);
  return {
    in_vault: missing.filter(clientId =>
      Object.prototype.hasOwnProperty.call(vaultWallets, clientId),
    ).length,
    vault_wallets: Object.keys(vaultWallets).length,
    state_wallets: (allWallets || []).length,
    pk_imports: (allWallets || []).filter(
      w => missingIds.has(w?.clientId) && w?.isImportWalletWithPrivateKey,
    ).length,
  };
};

const ensureBiometricEnrolled = async getState => {
  if (!isFingerprint(getState()) || !(await vault.isBiometricAvailable())) {
    return;
  }
  if (await vault.hasBiometric()) {
    return;
  }
  try {
    await vault.enableBiometric(BIOMETRIC_PROMPT);
    addBreadcrumb('auth', 'biometric.enrolled', {via: 'unlock'});
  } catch (error) {
    // User dismissed the prompt or the platform refused; password still works.
    captureError(error, {
      level: 'warning',
      tags: {area: 'vault', op: 'enable_biometric'},
    });
  }
};

// A failed unlock must not leave a half-open session behind (keys hydrated
// into the store, the vault holding the DEK) while the UI still shows the
// lock screen.
const rollbackUnlock = dispatch => {
  try {
    dispatch(clearWalletSecrets());
    resetHiddenWalletVault();
  } finally {
    vault.lock();
    dispatch(vaultLocked());
  }
};

// Rebuilds, in the background, the wallets the saved list lost. Counts only
// in the report: the entries carry the phrases and keys.
const recoverLostWallets = (dispatch, {carry, rebuild, hidden, deleted}) => {
  const kept = Object.keys(carry).length;
  if (kept || deleted.length) {
    captureError(new Error('Vault holds wallets the wallet list does not'), {
      level: 'warning',
      tags: {area: 'vault', op: 'vault_only_wallets'},
      extra: {kept, rebuild: rebuild.length, dropped: deleted.length},
    });
  }
  if (hidden.length) {
    dispatch(addHiddenWalletPlaceholders({wallets: hidden}));
  }
  if (rebuild.length) {
    const entries = Object.fromEntries(rebuild.map(id => [id, carry[id]]));
    dispatch(recoverVaultOnlyWallets({entries}));
  }
};

// A hidden wallet has its keys in its sealed copy.
const findMissing = allWallets =>
  findWalletsWithoutKeys(allWallets).filter(
    clientId =>
      !(
        isWalletSealed(clientId) &&
        allWallets.find(wallet => wallet?.clientId === clientId)?.hideSettings
          ?.isHidden
      ),
  );

/**
 * Wallets without keys in the vault: the old storage is kept for them, and only
 * this app can read it. Its keys go into the vault first, then into the list,
 * so they no longer depend on it. Null when it has none, or when that fails:
 * then it stays, and the next sign-in tries again.
 */
const takeKeysFromOldStorage = async ({missing, allWallets, payload}) => {
  try {
    const oldPayload = await readLegacyKeys(
      await bootstrapStorage(),
      allWallets,
    );
    if (!oldPayload) {
      return null;
    }
    // Into what the vault holds now: on web another tab can have written it
    // since `payload` was read.
    const stored = await vault.readSecrets();
    const wallets = findKeysInOldStorage({
      missing,
      allWallets,
      payload: stored,
      oldPayload,
    });
    const count = Object.keys(wallets).length;
    if (!count) {
      return null;
    }
    const add = to => ({...to, wallets: {...to.wallets, ...wallets}});
    await vault.saveSecrets(add(stored));
    logger.warn('vault.keys_from_old_storage', {count});
    return {payload: add(payload), wallets};
  } catch (error) {
    captureError(error, {tags: {area: 'vault', op: 'keys_from_old_storage'}});
    return null;
  }
};

const completeUnlock = async (dispatch, getState, payload, via) => {
  let missing;
  try {
    // Hidden wallets whose keys are sealed with their code stay sealed:
    // only their code's check values go back into memory. A wallet left
    // revealed gets its keys back only when its saved wallet key still opens
    // its sealed copy; otherwise it is hidden again and its code reveals it.
    loadSealedWallets(payload);
    const hiddenWallets = await prepareHiddenWalletsForUnlock(
      payload,
      getState().wallets?.allWallets,
    );
    dispatch(hydrateWalletSecrets(hiddenWallets.payload));
    for (const clientId of hiddenWallets.relock) {
      dispatch(setWalletRevealed({clientId, isHidden: true}));
    }
    // The saved list is from before the wallet was hidden (another tab, or a
    // failed save): hidden again with its own code, or this sign-in would
    // fail for every wallet.
    for (const settings of hiddenWallets.rehide) {
      dispatch(setWalletHideSettings(settings));
    }
    missing = findMissing(getState().wallets?.allWallets);
    if (missing.length) {
      const found = await takeKeysFromOldStorage({
        missing,
        allWallets: getState().wallets?.allWallets,
        payload,
      });
      if (found) {
        payload = found.payload;
        dispatch(hydrateWalletSecrets({v: 1, wallets: found.wallets}));
        missing = findMissing(getState().wallets?.allWallets);
      }
    }
    if (missing.length) {
      captureError(new Error('Wallets without secrets after unlock'), {
        tags: {area: 'vault', op: 'missing_secrets'},
        extra: {
          count: missing.length,
          via,
          ...describeMissingSecrets(
            missing,
            payload,
            getState().wallets?.allWallets,
          ),
        },
      });
      // The others open; these are named below.
      if (!canOpenOtherWallets(missing, payload)) {
        throw new MissingSecretsError(missing);
      }
    }
  } catch (error) {
    rollbackUnlock(dispatch);
    throw error;
  }
  // Wallets the vault holds but the saved list lost (a failed save): kept in
  // every vault write and rebuilt below. A deleted or re-imported one is
  // dropped instead.
  const vaultOnly = findVaultOnlyWallets(
    payload,
    getState().wallets?.allWallets,
    getState().wallets?.deletedWalletIds,
  );
  vaultOnly.deleted.forEach(forgetWallet);
  vaultSync.markSynced(withoutVaultWallets(payload, vaultOnly.deleted), {
    carryForward: vaultOnly.carry,
    deleted: vaultOnly.deleted,
  });
  // Wallet housekeeping that needs the keys in place (was pre-unlock in main.js):
  // privacy mode re-points each coin to its default derive address AND that
  // address's key; hidden-wallet reassignment follows in the same tick.
  dispatch(resetCoinsToDefaultAddressForPrivacyMode());
  dispatch(reassignCurrentWalletIfHidden());
  // Coins that stored a tampered catalog contract (helper/contractRepairs.js);
  // a no-op once repaired.
  dispatch(repairWalletContracts());
  dispatch(vaultUnlocked());
  // Password and biometric alike: old failures must never add up to the
  // opt-in "too many attempts" wipe on a later typo.
  dispatch(resetAttempts());
  addBreadcrumb('auth', 'vault.unlocked', {via});
  recoverLostWallets(dispatch, vaultOnly);
  if (missing.length) {
    // The old storage stays: it can hold the only copy of their keys.
    dispatch(leaveWalletsWithoutKeys(missing));
  } else {
    try {
      const mmkv = await bootstrapStorage();
      await finalizeLegacyMigration({mmkv, getState});
    } catch (error) {
      captureError(error, {
        tags: {area: 'storage', op: 'migrate', step: 'finalize'},
      });
    }
  }
  await ensureBiometricEnrolled(getState);
};

/**
 * Registration: create the vault for a new account. Refused while an account
 * exists: an existing vault is only ever replaced through the explicit reset
 * flow (wipeAllLocalData, Forgot / too many attempts). A vault found without
 * an account (a reinstall, a state store that came back empty, or a wipe whose
 * destroy step failed) still holds wallet keys: it is refused with
 * VaultExistsError until the user picks Restore (vaultRecovery) or confirms
 * starting over (`discardExistingVault`). That also holds while legacy keys
 * are parked: a parked payload says nothing about the vault on the device,
 * which may hold other wallets. The one vault Registration replaces by itself
 * is the one this session created for an attempt that then failed
 * (`failedOrphanVault`): it holds nothing but that attempt. After a restart it
 * can't be told apart from any other vault and is refused like one.
 * Legacy wallets that were migrated without a password have
 * their keys parked in memory; they are hydrated and written into the new
 * vault here, and only then is the migration's schemaVersion advanced, so a
 * kill before that redoes it. The parked keys are released only once both the
 * vault write and the commit succeeded: a failure keeps them parked for the
 * next Registration submit and closes the half-open session, exactly like a
 * failed unlock.
 */
// The vault this session created for an orphan attempt that then failed: it
// holds nothing but that attempt, so the next Registration submit may replace
// it. Any other existing vault is replaced only when the user starts over.
let failedOrphanVault = false;

export const createAccount =
  (password, {discardExistingVault = false} = {}) =>
  async (dispatch, getState) => {
    if (getHasAccount(getState())) {
      throw new AccountExistsError();
    }
    if (await vault.hasVault()) {
      // Parked legacy keys prove nothing about this vault: it may hold wallets
      // of its own. Only the user's start-over, or the retry of this session's
      // own failed attempt, replaces it.
      if (!discardExistingVault && !failedOrphanVault) {
        throw new VaultExistsError();
      }
      addBreadcrumb('auth', 'vault.discarded', {by: 'registration'}, 'warning');
      logger.warn('vault.discarded', {by: 'registration'});
      await vault.destroy();
      failedOrphanVault = false;
    }
    await vault.createVault(password);
    // Peek, never consume here: consuming before the write landed would make a
    // retry find nothing to migrate and leave the wallets without keys.
    const orphan = peekOrphanVaultPayload();
    if (orphan) {
      // reset() first: it also drops any pending snapshot, so calling it after
      // the hydrate would throw away the very write flush() is meant to land.
      vaultSync.reset();
      dispatch(hydrateWalletSecrets(orphan));
    }
    dispatch(vaultUnlocked());
    addBreadcrumb('auth', 'vault.created', {});
    // Same wallet housekeeping as completeUnlock (the master client id is set
    // at store load in main.js): orphaned legacy wallets need the privacy-mode
    // / hidden wallet passes that run on every unlock.
    dispatch(resetCoinsToDefaultAddressForPrivacyMode());
    dispatch(reassignCurrentWalletIfHidden());
    dispatch(repairWalletContracts());
    if (orphan) {
      try {
        // flush() never rejects; false means a write failed and its snapshot is
        // still dirty. Committing over that would advance schemaVersion with an
        // empty vault, and a kill before the retry lands loses the keys for good.
        if (!(await vaultSync.flush())) {
          throw new VaultWriteError();
        }
        commitOrphanLegacyMigration(await bootstrapStorage());
        consumeOrphanVaultPayload();
      } catch (error) {
        // Drop the dirty snapshot (its retry timer must not write into a vault
        // the next attempt destroys and recreates) and close the session; the
        // orphan payload stays parked for the retry, which may replace the
        // vault this attempt created.
        failedOrphanVault = true;
        vaultSync.reset();
        rollbackUnlock(dispatch);
        throw error;
      }
    }
  };

// Test hook only.
export const __resetUnlockFlowForTests = () => {
  failedOrphanVault = false;
};

export const unlockWithPassword = password => async (dispatch, getState) => {
  const payload = await vault.unlockWithPassword(password);
  await completeUnlock(dispatch, getState, payload, 'password');
  // The vault re-wraps a stale KDF envelope during a password unlock but never
  // fails the unlock over it; if the write did not stick, say so here.
  if (await vault.needsKdfUpgrade().catch(() => false)) {
    captureError(new Error('KDF parameter upgrade did not persist'), {
      level: 'warning',
      tags: {area: 'vault', op: 'kdf_upgrade'},
    });
  }
};

export const unlockWithBiometric = () => async (dispatch, getState) => {
  const payload = await vault.unlockWithBiometric(BIOMETRIC_PROMPT);
  await completeUnlock(dispatch, getState, payload, 'biometric');
};

/**
 * 'unavailable' — no enrolled sensor on this device (or web): password only,
 *                 silently; 'not_enrolled' — sensor present but no biometric
 *                 copy of the key yet (first unlock after upgrade, or after an
 *                 enrollment change): password once, then it is created;
 * 'ready'       — the OS-prompt unlock path can run.
 */
export const getBiometricUnlockState = async () => {
  if (!(await vault.isBiometricAvailable())) {
    return 'unavailable';
  }
  return (await vault.hasBiometric()) ? 'ready' : 'not_enrolled';
};

/** Whether the OS-prompt unlock path is available and set up on this device. */
export const canUnlockWithBiometric = async () =>
  (await getBiometricUnlockState()) === 'ready';

export const isInvalidPassword = error =>
  error?.code === VAULT_ERROR_CODES.INVALID_PASSWORD;
