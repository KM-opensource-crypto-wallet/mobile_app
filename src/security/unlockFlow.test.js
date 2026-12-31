// createAccount's orphan path: legacy wallets migrated without a password
// have their keys parked in memory. They are released only once the vault
// write AND the schemaVersion commit succeeded; any failure keeps them parked
// for the next Registration submit and closes the half-open session.
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
  logger: {info: jest.fn(), warn: jest.fn(), error: jest.fn()},
}));
jest.mock('utils/wlData', () => ({WL_APP_NAME: 'Dok Wallet'}));
jest.mock('redux/store', () => ({
  vaultSync: {
    reset: jest.fn(),
    flush: jest.fn(async () => true),
    markSynced: jest.fn(),
  },
}));
const mockMmkv = {id: 'mmkv'};
jest.mock('redux/storage/bootstrap', () => ({
  bootstrapStorage: jest.fn(async () => mockMmkv),
}));
jest.mock('redux/storage/migrateLegacyRoot2', () => ({
  peekOrphanVaultPayload: jest.fn(() => null),
  consumeOrphanVaultPayload: jest.fn(() => null),
  commitOrphanLegacyMigration: jest.fn(() => true),
  finalizeLegacyMigration: jest.fn(async () => true),
  readLegacyKeys: jest.fn(async () => null),
}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  hasVault: jest.fn(async () => false),
  destroy: jest.fn(async () => {}),
  createVault: jest.fn(async () => {}),
  lock: jest.fn(),
  isBiometricAvailable: jest.fn(async () => false),
  hasBiometric: jest.fn(async () => false),
  unlockWithPassword: jest.fn(async () => ({v: 1, wallets: {}})),
  needsKdfUpgrade: jest.fn(async () => false),
  readSecrets: jest.fn(async () => ({v: 1, wallets: {}})),
  saveSecrets: jest.fn(async () => {}),
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  addHiddenWalletPlaceholders: payload => ({
    type: 'wallets/addHiddenWalletPlaceholders',
    payload,
  }),
  setCurrentWalletClientId: payload => ({
    type: 'wallets/setCurrentWalletClientId',
    payload,
  }),
  clearWalletSecrets: () => ({type: 'wallets/clearWalletSecrets'}),
  hydrateWalletSecrets: payload => ({
    type: 'wallets/hydrateWalletSecrets',
    payload,
  }),
  reassignCurrentWalletIfHidden: () => ({
    type: 'wallets/reassignCurrentWalletIfHidden',
  }),
  resetCoinsToDefaultAddressForPrivacyMode: () => ({
    type: 'wallets/resetCoinsToDefaultAddressForPrivacyMode',
  }),
  repairWalletContracts: () => ({type: 'wallets/repairWalletContracts'}),
  recoverVaultOnlyWallets: payload => ({
    type: 'wallets/recoverVaultOnlyWallets',
    payload,
  }),
  setWalletHideSettings: payload => ({
    type: 'wallets/setWalletHideSettings',
    payload,
  }),
  setWalletRevealed: payload => ({
    type: 'wallets/setWalletRevealed',
    payload,
  }),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  resetAttempts: () => ({type: 'auth/resetAttempts'}),
  vaultLocked: () => ({type: 'auth/vaultLocked'}),
  vaultUnlocked: () => ({type: 'auth/vaultUnlocked'}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({isFingerprint: () => false}),
);

import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {captureError} from 'services/logger';
import {vaultSync} from 'redux/store';
import {showToast} from 'utils/toast';
import {finalizeLegacyMigration} from 'redux/storage/migrateLegacyRoot2';
import {
  commitOrphanLegacyMigration,
  consumeOrphanVaultPayload,
  peekOrphanVaultPayload,
  readLegacyKeys,
} from 'redux/storage/migrateLegacyRoot2';
import {
  UNLOCK_ERROR_CODES,
  __resetUnlockFlowForTests,
  createAccount,
  unlockWithPassword,
} from 'security/unlockFlow';

const ORPHAN = {v: 1, wallets: {w1: {phrase: 'm'}}};

const run = options => {
  const dispatched = [];
  const dispatch = action => {
    dispatched.push(action);
    return action;
  };
  const getState = () => ({
    auth: {hasAccount: false},
    wallets: {allWallets: []},
    settings: {},
  });
  return {dispatched, result: createAccount('pw', options)(dispatch, getState)};
};
const types = dispatched => dispatched.map(a => a.type);

describe('createAccount (orphan legacy keys)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetUnlockFlowForTests();
    peekOrphanVaultPayload.mockReturnValue(ORPHAN);
    vaultSync.flush.mockResolvedValue(true);
    commitOrphanLegacyMigration.mockImplementation(() => true);
  });

  it('repairs tampered catalog contracts after the keys are back', async () => {
    const {dispatched, result} = run();
    await result;
    const order = types(dispatched);
    expect(order).toContain('wallets/repairWalletContracts');
    expect(order.indexOf('wallets/repairWalletContracts')).toBeGreaterThan(
      order.indexOf('wallets/hydrateWalletSecrets'),
    );
  });

  it('without parked keys neither flushes nor commits', async () => {
    peekOrphanVaultPayload.mockReturnValue(null);
    const {dispatched, result} = run();
    await result;
    expect(vaultSync.flush).not.toHaveBeenCalled();
    expect(commitOrphanLegacyMigration).not.toHaveBeenCalled();
    expect(consumeOrphanVaultPayload).not.toHaveBeenCalled();
    expect(types(dispatched)).toContain('auth/vaultUnlocked');
    expect(types(dispatched)).not.toContain('wallets/hydrateWalletSecrets');
  });

  it('hydrates, writes, commits, then releases the parked keys', async () => {
    const {dispatched, result} = run();
    await result;
    expect(vaultSync.reset).toHaveBeenCalledTimes(1);
    expect(dispatched).toContainEqual({
      type: 'wallets/hydrateWalletSecrets',
      payload: ORPHAN,
    });
    expect(commitOrphanLegacyMigration).toHaveBeenCalledWith(mockMmkv);
    // Released only after the commit.
    expect(consumeOrphanVaultPayload).toHaveBeenCalledTimes(1);
    expect(
      consumeOrphanVaultPayload.mock.invocationCallOrder[0],
    ).toBeGreaterThan(commitOrphanLegacyMigration.mock.invocationCallOrder[0]);
    expect(vault.lock).not.toHaveBeenCalled();
    expect(types(dispatched)).not.toContain('auth/vaultLocked');
  });

  it('a vault write that did not land refuses, rolls back and keeps the keys parked', async () => {
    vaultSync.flush.mockResolvedValue(false);
    const {dispatched, result} = run();
    await expect(result).rejects.toMatchObject({
      code: UNLOCK_ERROR_CODES.VAULT_WRITE_FAILED,
    });
    expect(commitOrphanLegacyMigration).not.toHaveBeenCalled();
    expect(consumeOrphanVaultPayload).not.toHaveBeenCalled();
    // Dirty snapshot dropped, session closed like a failed unlock.
    expect(vaultSync.reset).toHaveBeenCalledTimes(2);
    expect(vault.lock).toHaveBeenCalledTimes(1);
    const seen = types(dispatched);
    expect(seen.indexOf('auth/vaultLocked')).toBeGreaterThan(
      seen.indexOf('auth/vaultUnlocked'),
    );
    expect(seen).toContain('wallets/clearWalletSecrets');
  });

  it('a failed commit rolls back and keeps the keys parked', async () => {
    const boom = new Error('mmkv unavailable');
    commitOrphanLegacyMigration.mockImplementation(() => {
      throw boom;
    });
    const {dispatched, result} = run();
    await expect(result).rejects.toBe(boom);
    expect(consumeOrphanVaultPayload).not.toHaveBeenCalled();
    expect(vault.lock).toHaveBeenCalledTimes(1);
    expect(types(dispatched)).toContain('auth/vaultLocked');
  });
});

// A vault without an account still holds wallet keys (a reinstall, or a state
// store that came back empty). Registration must never replace it silently.
describe('createAccount (vault from earlier)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetUnlockFlowForTests();
    peekOrphanVaultPayload.mockReturnValue(null);
    vault.hasVault.mockResolvedValue(true);
    vaultSync.flush.mockResolvedValue(true);
    commitOrphanLegacyMigration.mockImplementation(() => true);
  });

  afterAll(() => {
    vault.hasVault.mockResolvedValue(false);
  });

  it('refuses with VAULT_EXISTS and leaves the vault alone', async () => {
    const {dispatched, result} = run();
    await expect(result).rejects.toMatchObject({
      code: UNLOCK_ERROR_CODES.VAULT_EXISTS,
    });
    expect(vault.destroy).not.toHaveBeenCalled();
    expect(vault.createVault).not.toHaveBeenCalled();
    expect(types(dispatched)).not.toContain('auth/vaultUnlocked');
  });

  it('replaces it only when the user chose to start over', async () => {
    const {result} = run({discardExistingVault: true});
    await result;
    expect(vault.destroy).toHaveBeenCalledTimes(1);
    expect(vault.createVault).toHaveBeenCalledWith('pw');
  });

  // Parked legacy keys say nothing about the vault on the device: it may
  // hold other wallets, so it is refused like any vault from earlier.
  it('refuses with VAULT_EXISTS while legacy keys are parked, too', async () => {
    peekOrphanVaultPayload.mockReturnValue(ORPHAN);
    const {dispatched, result} = run();
    await expect(result).rejects.toMatchObject({
      code: UNLOCK_ERROR_CODES.VAULT_EXISTS,
    });
    expect(vault.destroy).not.toHaveBeenCalled();
    expect(vault.createVault).not.toHaveBeenCalled();
    expect(consumeOrphanVaultPayload).not.toHaveBeenCalled();
    expect(types(dispatched)).toEqual([]);
  });

  it('starting over with parked legacy keys keeps those wallets', async () => {
    peekOrphanVaultPayload.mockReturnValue(ORPHAN);
    const {dispatched, result} = run({discardExistingVault: true});
    await result;
    expect(vault.destroy).toHaveBeenCalledTimes(1);
    expect(types(dispatched)).toContain('wallets/hydrateWalletSecrets');
    expect(commitOrphanLegacyMigration).toHaveBeenCalledTimes(1);
    expect(consumeOrphanVaultPayload).toHaveBeenCalledTimes(1);
  });

  it("replaces the vault of this session's own failed attempt on the retry, and no other", async () => {
    peekOrphanVaultPayload.mockReturnValue(ORPHAN);
    // First submit: no vault yet; its write does not land.
    vault.hasVault.mockResolvedValueOnce(false);
    vaultSync.flush.mockResolvedValueOnce(false);
    await expect(run().result).rejects.toMatchObject({
      code: UNLOCK_ERROR_CODES.VAULT_WRITE_FAILED,
    });
    expect(vault.destroy).not.toHaveBeenCalled();

    // Second submit: the vault found is the one the first attempt created.
    await run().result;
    expect(vault.destroy).toHaveBeenCalledTimes(1);
    expect(vault.createVault).toHaveBeenCalledTimes(2);
    expect(consumeOrphanVaultPayload).toHaveBeenCalledTimes(1);

    // That allowance is used up: a vault found later is refused again.
    await expect(run().result).rejects.toMatchObject({
      code: UNLOCK_ERROR_CODES.VAULT_EXISTS,
    });
    expect(vault.destroy).toHaveBeenCalledTimes(1);
  });

  it('a failed commit also allows the retry to replace the attempt vault', async () => {
    peekOrphanVaultPayload.mockReturnValue(ORPHAN);
    vault.hasVault.mockResolvedValueOnce(false);
    commitOrphanLegacyMigration.mockImplementationOnce(() => {
      throw new Error('mmkv unavailable');
    });
    await expect(run().result).rejects.toThrow('mmkv unavailable');
    await run().result;
    expect(vault.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('unlockWithPassword (keyless wallets)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // One wallet without keys must not lock the user out of the others.
  it('opens the other wallets, leaves one without keys and names it', async () => {
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {w1: {phrase: 'm'}},
    });
    const state = {
      auth: {hasAccount: true},
      wallets: {
        currentWalletClientId: 'w2',
        allWallets: [
          {clientId: 'w1', walletName: 'Main', phrase: 'm'},
          {clientId: 'w2', walletName: 'Savings', coins: []},
          {
            clientId: 'w3',
            walletName: 'Secret',
            coins: [],
            hideSettings: {isHidden: true},
          },
        ],
      },
      settings: {},
    };
    const dispatched = [];
    const dispatch = action =>
      typeof action === 'function'
        ? action(dispatch, () => state)
        : dispatched.push(action);
    await unlockWithPassword('pw')(dispatch, () => state);
    expect(types(dispatched)).toContain('auth/vaultUnlocked');
    expect(dispatched).toContainEqual({
      type: 'wallets/setCurrentWalletClientId',
      payload: 'w1',
    });
    expect(showToast).toHaveBeenCalledTimes(1);
    const {message, isMessagePrivate} = showToast.mock.calls[0][0];
    expect(message).toContain('"Savings"');
    expect(message).not.toContain('Secret');
    expect(isMessagePrivate).toBe(true);
    // The old storage stays: it can hold the only copy of its keys.
    expect(finalizeLegacyMigration).not.toHaveBeenCalled();
  });

  describe('whose keys the old storage still has', () => {
    const signIn = async (saved, legacy) => {
      vault.unlockWithPassword.mockResolvedValue({v: 1, wallets: saved});
      vault.readSecrets.mockResolvedValue({v: 1, wallets: saved});
      readLegacyKeys.mockResolvedValue({v: 1, wallets: legacy});
      const state = {
        auth: {hasAccount: true},
        wallets: {
          currentWalletClientId: 'w1',
          allWallets: [
            {clientId: 'w1', walletName: 'Main', coins: []},
            {clientId: 'w2', walletName: 'Savings', coins: []},
          ],
        },
        settings: {},
      };
      const dispatched = [];
      const dispatch = action => {
        if (typeof action === 'function') {
          return action(dispatch, () => state);
        }
        if (action.type === 'wallets/hydrateWalletSecrets') {
          state.wallets.allWallets = state.wallets.allWallets.map(wallet => ({
            ...wallet,
            ...action.payload.wallets[wallet.clientId],
          }));
        }
        return dispatched.push(action);
      };
      await unlockWithPassword('pw')(dispatch, () => state);
      return state.wallets.allWallets.map(wallet => wallet.phrase);
    };

    it('saves them in the vault, opens the wallet, and lets the old storage go', async () => {
      expect(
        await signIn(
          {w1: {phrase: 'm'}},
          // w3 was deleted since: it never comes back.
          {w1: {phrase: 'old'}, w2: {phrase: 'n'}, w3: {phrase: 'o'}},
        ),
      ).toEqual(['m', 'n']);
      const saved = {v: 1, wallets: {w1: {phrase: 'm'}, w2: {phrase: 'n'}}};
      expect(readLegacyKeys.mock.lastCall[1]).toMatchObject([
        {clientId: 'w1'},
        {clientId: 'w2'},
      ]);
      expect(vault.saveSecrets).toHaveBeenCalledWith(saved);
      expect(vaultSync.markSynced.mock.lastCall[0]).toEqual(saved);
      expect(finalizeLegacyMigration).toHaveBeenCalled();
      expect(
        finalizeLegacyMigration.mock.invocationCallOrder[0],
      ).toBeGreaterThan(vault.saveSecrets.mock.invocationCallOrder[0]);
      expect(showToast).not.toHaveBeenCalled();
      expect(captureError).not.toHaveBeenCalled();
    });

    it('signs in when the vault has the keys of no wallet', async () => {
      const legacy = {w1: {phrase: 'm'}, w2: {phrase: 'n'}};
      expect(await signIn({}, legacy)).toEqual(['m', 'n']);
    });

    it('keeps the old storage when the vault could not be written', async () => {
      vault.saveSecrets.mockRejectedValueOnce(new Error('disk full'));
      expect(await signIn({w1: {phrase: 'm'}}, {w2: {phrase: 'n'}})).toEqual([
        'm',
        undefined,
      ]);
      expect(finalizeLegacyMigration).not.toHaveBeenCalled();
      expect(showToast.mock.calls[0][0].message).toContain('"Savings"');
    });

    it('opens the others when the old storage cannot be read', async () => {
      readLegacyKeys.mockRejectedValueOnce(new Error('unavailable'));
      expect(await signIn({w1: {phrase: 'm'}}, {})).toEqual(['m', undefined]);
      expect(finalizeLegacyMigration).not.toHaveBeenCalled();
    });

    it('is not asked when every wallet has its keys', async () => {
      await signIn({w1: {phrase: 'm'}, w2: {phrase: 'n'}}, {});
      expect(readLegacyKeys).not.toHaveBeenCalled();
      expect(vault.saveSecrets).not.toHaveBeenCalled();
    });
  });

  it('refuses when the vault has the keys and they could not be put back', async () => {
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {w1: {phrase: 'm'}, w2: {phrase: 'n'}},
    });
    const dispatched = [];
    await expect(
      unlockWithPassword('pw')(
        action => dispatched.push(action),
        () => ({
          wallets: {
            allWallets: [
              {clientId: 'w1', phrase: 'm'},
              {clientId: 'w2', coins: []},
            ],
          },
        }),
      ),
    ).rejects.toMatchObject({code: UNLOCK_ERROR_CODES.MISSING_SECRETS});
    expect(types(dispatched)).not.toContain('auth/vaultUnlocked');
    expect(vault.lock).toHaveBeenCalled();
  });

  it('reports where keyless wallets went missing, as counts only', async () => {
    // Same report as web DOKWALLET-WALLET-WEB-1F: tells a wallet the vault
    // never got from one it holds but hydrate did not restore.
    vault.unlockWithPassword.mockResolvedValue({v: 1, wallets: {w1: {}}});
    const getState = () => ({
      auth: {hasAccount: true},
      wallets: {
        allWallets: [
          {clientId: 'w2', coins: []},
          {clientId: 'w3', isImportWalletWithPrivateKey: true, coins: []},
        ],
      },
      settings: {},
    });

    await expect(
      unlockWithPassword('pw')(action => action, getState),
    ).rejects.toMatchObject({
      code: UNLOCK_ERROR_CODES.MISSING_SECRETS,
      clientIds: ['w2', 'w3'],
    });
    expect(captureError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Wallets without secrets after unlock',
      }),
      {
        tags: {area: 'vault', op: 'missing_secrets'},
        extra: {
          count: 2,
          via: 'password',
          in_vault: 0,
          vault_wallets: 1,
          state_wallets: 2,
          pk_imports: 1,
        },
      },
    );
  });
});

// The saved wallet list lost a wallet (its save failed) while the vault kept
// it: it is carried forward in every vault write and rebuilt in the
// background; a deleted one is dropped instead.
describe('unlockWithPassword (wallets the list lost)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const unlock = wallets => {
    const dispatched = [];
    const dispatch = action => {
      dispatched.push(action);
      return action;
    };
    const getState = () => ({
      auth: {hasAccount: true},
      wallets,
      settings: {},
    });
    return {
      dispatched,
      result: unlockWithPassword('pw')(dispatch, getState),
    };
  };

  it('carries the lost wallet forward and rebuilds it', async () => {
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {listed: {phrase: 'a'}, lost: {phrase: 'b'}},
    });
    const {dispatched, result} = unlock({
      allWallets: [{clientId: 'listed', phrase: 'a'}],
      deletedWalletIds: [],
    });
    await result;
    expect(vaultSync.markSynced).toHaveBeenCalledWith(
      {v: 1, wallets: {listed: {phrase: 'a'}, lost: {phrase: 'b'}}},
      {carryForward: {lost: {phrase: 'b'}}, deleted: []},
    );
    const recover = dispatched.find(
      action => action.type === 'wallets/recoverVaultOnlyWallets',
    );
    expect(recover.payload).toEqual({entries: {lost: {phrase: 'b'}}});
    expect(captureError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        tags: expect.objectContaining({op: 'vault_only_wallets'}),
        extra: {kept: 1, rebuild: 1, dropped: 0},
      }),
    );
  });

  it('drops the keys of a wallet the user deleted and rebuilds nothing', async () => {
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {listed: {phrase: 'a'}, gone: {phrase: 'g'}},
    });
    const {dispatched, result} = unlock({
      allWallets: [{clientId: 'listed', phrase: 'a'}],
      deletedWalletIds: ['gone'],
    });
    await result;
    expect(vaultSync.markSynced).toHaveBeenCalledWith(
      {v: 1, wallets: {listed: {phrase: 'a'}}},
      {carryForward: {}, deleted: ['gone']},
    );
    expect(types(dispatched)).not.toContain('wallets/recoverVaultOnlyWallets');
  });

  it('a hidden wallet the list lost can be opened with its code again', async () => {
    const hideSettings = {secretCodeHash: 'h', secretCodeSalt: 's'};
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {listed: {phrase: 'a'}, sealed: {hideSettings}},
      sealed: {sealed: {wrap: {}, blob: {}}},
    });
    const {dispatched, result} = unlock({
      allWallets: [{clientId: 'listed', phrase: 'a'}],
    });
    await result;
    expect(dispatched).toContainEqual({
      type: 'wallets/addHiddenWalletPlaceholders',
      payload: {wallets: [{clientId: 'sealed', hideSettings}]},
    });
    expect(types(dispatched)).not.toContain('wallets/recoverVaultOnlyWallets');
  });

  it('changes nothing when the list has every wallet', async () => {
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {listed: {phrase: 'a'}},
    });
    const {dispatched, result} = unlock({
      allWallets: [{clientId: 'listed', phrase: 'a'}],
    });
    await result;
    expect(vaultSync.markSynced).toHaveBeenCalledWith(
      {v: 1, wallets: {listed: {phrase: 'a'}}},
      {carryForward: {}, deleted: []},
    );
    expect(types(dispatched)).not.toContain('wallets/recoverVaultOnlyWallets');
    expect(captureError).not.toHaveBeenCalled();
  });
});

describe('unlockWithPassword (hidden wallets sealed with their code)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('hides again a wallet left revealed whose wallet key cannot be reopened', async () => {
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {
        listed: {phrase: 'a'},
        hid: {phrase: 'h', hideSettings: {secretCodeHash: 'x'}},
      },
      sealed: {hid: {wrap: {}, blob: {}}},
    });
    const wallets = {
      allWallets: [
        {clientId: 'listed', phrase: 'a'},
        {clientId: 'hid', hideSettings: {isHidden: false}},
      ],
    };
    const dispatched = [];
    const dispatch = action => {
      dispatched.push(action);
      if (action.type === 'wallets/setWalletRevealed') {
        wallets.allWallets = wallets.allWallets.map(wallet =>
          wallet.clientId === action.payload.clientId
            ? {...wallet, hideSettings: {isHidden: action.payload.isHidden}}
            : wallet,
        );
      }
      return action;
    };
    const getState = () => ({auth: {hasAccount: true}, wallets, settings: {}});
    await unlockWithPassword('pw')(dispatch, getState);

    const hydrate = dispatched.find(
      action => action.type === 'wallets/hydrateWalletSecrets',
    );
    expect(hydrate.payload.wallets.hid).toEqual({
      hideSettings: {secretCodeHash: 'x'},
    });
    expect(hydrate.payload.wallets.listed).toEqual({phrase: 'a'});
    expect(dispatched).toContainEqual({
      type: 'wallets/setWalletRevealed',
      payload: {clientId: 'hid', isHidden: true},
    });
    expect(types(dispatched)).toContain('auth/vaultUnlocked');
  });

  it('signs in and hides again a wallet whose hiding the saved list lost', async () => {
    const checkValues = {
      secretCodeHash: 'x',
      secretCodeSalt: 's',
      secretCodeIterations: 1000,
    };
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {listed: {phrase: 'a'}, hid: {hideSettings: checkValues}},
      sealed: {hid: {wrap: {}, blob: {}}},
    });
    const wallets = {
      allWallets: [
        {clientId: 'listed', phrase: 'a'},
        {clientId: 'hid', walletName: 'Savings'},
      ],
    };
    const dispatched = [];
    const dispatch = action => {
      dispatched.push(action);
      if (action.type === 'wallets/setWalletHideSettings') {
        const {clientId, ...settings} = action.payload;
        wallets.allWallets = wallets.allWallets.map(wallet =>
          wallet.clientId === clientId
            ? {...wallet, hideSettings: {...settings, isHidden: true}}
            : wallet,
        );
      }
      return action;
    };
    const getState = () => ({auth: {hasAccount: true}, wallets, settings: {}});
    await unlockWithPassword('pw')(dispatch, getState);

    expect(dispatched).toContainEqual({
      type: 'wallets/setWalletHideSettings',
      payload: {clientId: 'hid', ...checkValues},
    });
    expect(types(dispatched)).toContain('auth/vaultUnlocked');
    expect(captureError).not.toHaveBeenCalled();
  });
});
