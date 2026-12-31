// "Restore wallets from this device": the state store is gone or empty (a
// reinstall, a store that came back unreadable) but the vault still holds the
// wallets' keys. The old password opens it and the wallets are rebuilt from
// those keys, so losing the state store never loses a wallet.
//
// The vault is never written until every wallet is back: the keys are read,
// the vault is locked again (vaultSync skips writes while locked), the wallets
// are recreated, and only when each recovered key is found in the new wallets
// is the vault rewritten and the account marked as existing. Any failure
// removes the rebuilt wallets and leaves the old vault exactly as it was, so
// the restore can be retried.
import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {VAULT_ERROR_CODES} from 'dok-wallet-blockchain-networks/security/errors';
import * as secureStore from 'security/secureStore';
import {
  createClientIdIfNotExist,
  createIfNotExistsMasterClientId,
  createWallet,
  reassignCurrentWalletIfHidden,
  resetCoinsToDefaultAddressForPrivacyMode,
  resetWallet,
  addHiddenWalletPlaceholders,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {
  signUpSuccess,
  vaultUnlocked,
} from 'dok-wallet-blockchain-networks/redux/auth/authSlice';
import {getHasAccount} from 'dok-wallet-blockchain-networks/redux/auth/authSelectors';
import {extractVaultPayload} from 'dok-wallet-blockchain-networks/redux/wallets/walletSecrets';
import {addBreadcrumb, captureError, logger} from 'services/logger';
import {persistor, vaultSync} from 'redux/store';
import {AccountExistsError} from './unlockFlow';
import {RESTORE_ATTEMPT_KEYS, clearRestoreAttempts} from './restoreAttempts';
import {setRestoringFromVault} from './restoreState';
import {releaseBlockedWrites} from 'redux/storage/mmkvStorage';
import {confirmAccountStored} from 'redux/storage/bootstrap';
import {loadSealedWallets} from 'dok-wallet-blockchain-networks/security/hiddenWalletVault';
import {buildRestorePlan} from 'dok-wallet-blockchain-networks/security/vaultOnlyWallets';

// The slices a restore rebuilds (account flag, wallets).
const RESTORED_PERSIST_KEYS = ['persist:auth', 'persist:wallets'];

export const RESTORE_ERROR_CODES = Object.freeze({
  NOTHING_TO_RESTORE: 'restore_nothing',
  FAILED: 'restore_failed',
  TOO_MANY_ATTEMPTS: 'restore_too_many_attempts',
});

export const RESTORE_FREE_ATTEMPTS = 5;
const RESTORE_BASE_DELAY_MS = 30 * 1000;
const RESTORE_MAX_DELAY_MS = 5 * 60 * 1000;

/** Wait after `failures` wrong passwords: none for the first five, then 30 s doubling to 5 min (as secretAccess). */
export const restoreDelayMs = failures =>
  failures < RESTORE_FREE_ATTEMPTS
    ? 0
    : Math.min(
        RESTORE_BASE_DELAY_MS * 2 ** (failures - RESTORE_FREE_ATTEMPTS),
        RESTORE_MAX_DELAY_MS,
      );

export class TooManyAttemptsError extends Error {
  constructor(retryInMs) {
    const minutes = Math.max(1, Math.ceil(retryInMs / 60000));
    super(
      `Too many wrong passwords. Try again in ${minutes} minute${
        minutes === 1 ? '' : 's'
      }. The time only counts while this app is open.`,
    );
    this.name = 'TooManyAttemptsError';
    this.code = RESTORE_ERROR_CODES.TOO_MANY_ATTEMPTS;
    this.retryInMs = retryInMs;
  }
}

const readNumber = async key => Number((await secureStore.get(key)) || 0) || 0;

// The wait runs on a clock the device settings cannot change (as in
// secretAccess). That clock says nothing about the time before a restart, so
// after one the wait starts again: only the count is kept.
const monotonicNow = () =>
  typeof globalThis.performance?.now === 'function'
    ? globalThis.performance.now()
    : Date.now();
let waitingSince = monotonicNow();

const assertNotLockedOut = async () => {
  const failures = await readNumber(RESTORE_ATTEMPT_KEYS.failures);
  const left = waitingSince + restoreDelayMs(failures) - monotonicNow();
  if (left > 0) {
    throw new TooManyAttemptsError(left);
  }
};

const recordWrongPassword = async () => {
  const failures = (await readNumber(RESTORE_ATTEMPT_KEYS.failures)) + 1;
  await secureStore.set(RESTORE_ATTEMPT_KEYS.failures, String(failures));
  waitingSince = monotonicNow();
  logger.warn('vault.restore_wrong_password', {failures});
};

export class NothingToRestoreError extends Error {
  constructor() {
    super('No wallets were found in the saved keys on this device.');
    this.name = 'NothingToRestoreError';
    this.code = RESTORE_ERROR_CODES.NOTHING_TO_RESTORE;
  }
}

export class RestoreFailedError extends Error {
  constructor(cause) {
    super(
      'Your wallets could not be restored. Nothing was changed; check your internet connection and try again.',
    );
    this.name = 'RestoreFailedError';
    this.code = RESTORE_ERROR_CODES.FAILED;
    this.cause = cause;
  }
}

/** Whether onboarding should offer the restore: keys saved, no account. */
export const canRestoreFromVault = () => async (dispatch, getState) =>
  !getHasAccount(getState()) && vault.hasVault();

// Every recovered phrase / private key must be in the rebuilt wallets before
// the vault is rewritten with them.
const findMissingAfterRestore = (plan, payload) => {
  const entries = Object.values(payload?.wallets || {});
  return plan.filter(item =>
    item.phrase
      ? !entries.some(entry => entry?.phrase === item.phrase)
      : !entries.some(entry => entry?.privateKey === item.privateKey),
  ).length;
};

// Only ever called with the vault locked: vaultSync's reset write is then a
// no-op and the old vault is untouched. resetWallet also drops the install's
// client ids, which main.js normally creates at store load.
const clearWallets = async dispatch => {
  dispatch(resetWallet());
  dispatch(createClientIdIfNotExist());
  await dispatch(createIfNotExistsMasterClientId());
};

export const restoreFromVault = password => async (dispatch, getState) => {
  if (getHasAccount(getState())) {
    throw new AccountExistsError();
  }
  await assertNotLockedOut();
  // Throws INVALID_PASSWORD for a wrong password; nothing else changes.
  let payload;
  try {
    payload = await vault.unlockWithPassword(password);
  } catch (error) {
    if (error?.code === VAULT_ERROR_CODES.INVALID_PASSWORD) {
      await recordWrongPassword();
    }
    throw error;
  }
  await clearRestoreAttempts();
  vault.lock();
  const {plan, hidden, kept, skipped} = buildRestorePlan(payload);
  if (!plan.length && !hidden.length) {
    throw new NothingToRestoreError();
  }

  setRestoringFromVault(true);
  let hasMissingAddresses = false;
  let saving = false;
  try {
    // Wallets persisted without keys (a restore killed half way) are rebuilt.
    if (getState().wallets?.allWallets?.length) {
      await clearWallets(dispatch);
    }
    // A wallet that has a code but is not sealed with it stays hidden, and is
    // neither numbered nor counted: nothing here says that it exists.
    let shown = 0;
    for (const item of plan) {
      const walletName = item.staysHidden
        ? 'Restored wallet'
        : `Restored wallet ${++shown}`;
      const created = await dispatch(
        createWallet({walletName, ...item, isVaultRestore: true}),
      ).unwrap();
      // Nothing here says that a hidden wallet exists.
      if (!item.staysHidden && created?.newStoreWallet?.missingAddresses) {
        hasMissingAddresses = true;
      }
    }
    // Hidden wallets whose keys are sealed with their code cannot be
    // rebuilt without it: they come back hidden, with their code's check
    // values, and their sealed keys are kept. Their code reveals them.
    if (hidden.length) {
      dispatch(addHiddenWalletPlaceholders({wallets: hidden}));
    }
    const rebuilt = extractVaultPayload(getState().wallets?.allWallets);
    Object.assign(rebuilt.wallets, kept);
    if (payload.sealed) {
      rebuilt.sealed = {...payload.sealed};
    }
    if (findMissingAfterRestore(plan, rebuilt)) {
      throw new Error('A restored wallet is missing its key');
    }
    // Drop any debounced snapshot first: once the vault is open again only
    // the verified, complete payload may be written.
    vaultSync.reset();
    await vault.unlockWithPassword(password);
    saving = true;
    await vault.saveSecrets(rebuilt);
    loadSealedWallets(rebuilt);
    vaultSync.markSynced(rebuilt, {carryForward: kept});
  } catch (error) {
    if (saving && vault.isUnlocked()) {
      // The rewrite failed part way: put the keys that were read back, so the
      // vault never ends up holding less than before the restore.
      await vault.saveSecrets(payload).catch(writeError =>
        captureError(writeError, {
          tags: {area: 'vault', op: 'restore_rollback'},
        }),
      );
    }
    // Cleanup must not replace the restore error or leave the flag set.
    try {
      try {
        vault.lock();
      } finally {
        await clearWallets(dispatch);
      }
    } catch (cleanupError) {
      captureError(cleanupError, {
        tags: {area: 'vault', op: 'restore_cleanup'},
      });
    } finally {
      setRestoringFromVault(false);
    }
    captureError(error, {tags: {area: 'vault', op: 'restore_from_vault'}});
    throw new RestoreFailedError(error);
  }
  setRestoringFromVault(false);

  // A slice whose stored copy failed to load keeps it until now; the restore
  // succeeded, so the rebuilt state replaces it. Drain the queued writes
  // first so the newest rebuilt value is the one released.
  await persistor.flush();
  for (const key of RESTORED_PERSIST_KEYS) {
    await releaseBlockedWrites(key);
  }

  dispatch(signUpSuccess());
  dispatch(resetCoinsToDefaultAddressForPrivacyMode());
  dispatch(reassignCurrentWalletIfHidden());
  dispatch(vaultUnlocked());
  await persistor.flush();
  // The restore already succeeded; on a failure the next launch clears the
  // reinstall marker instead.
  await confirmAccountStored().catch(error =>
    captureError(error, {tags: {area: 'storage', op: 'reinstall_marker'}}),
  );
  const wallets = plan.filter(item => !item.staysHidden).length;
  const counts = {
    wallets,
    skipped,
    ...(hasMissingAddresses && {hasMissingAddresses}),
  };
  addBreadcrumb('auth', 'vault.restored', counts);
  logger.info('vault.restored', counts);
  return counts;
};
