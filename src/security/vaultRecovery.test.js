// "Restore wallets saved on this device": rebuild every wallet from the keys
// in a vault that outlived its state store, and never write the vault until
// all of them are back.
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
  logger: {info: jest.fn(), warn: jest.fn(), error: jest.fn()},
}));
jest.mock('utils/wlData', () => ({WL_APP_NAME: 'Dok Wallet'}));
jest.mock('redux/store', () => ({
  persistor: {flush: jest.fn(async () => {})},
  vaultSync: {reset: jest.fn(), markSynced: jest.fn()},
}));
jest.mock('redux/storage/mmkvStorage', () => ({
  releaseBlockedWrites: jest.fn(async () => {}),
}));
jest.mock('redux/storage/bootstrap', () => ({
  confirmAccountStored: jest.fn(async () => {}),
}));
jest.mock('security/unlockFlow', () => ({
  AccountExistsError: class AccountExistsError extends Error {
    code = 'account_exists';
  },
}));
const mockSecure = new Map();
jest.mock('security/secureStore', () => ({
  get: jest.fn(async key => mockSecure.get(key) ?? null),
  set: jest.fn(async (key, value) => {
    mockSecure.set(key, value);
  }),
  remove: jest.fn(async key => {
    mockSecure.delete(key);
  }),
}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  hasVault: jest.fn(async () => true),
  unlockWithPassword: jest.fn(),
  lock: jest.fn(),
  isUnlocked: jest.fn(() => true),
  saveSecrets: jest.fn(async () => {}),
}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  createWallet: data => ({type: 'wallets/createWallet', data}),
  addHiddenWalletPlaceholders: payload => ({
    type: 'wallets/addHiddenWalletPlaceholders',
    payload,
  }),
  resetWallet: () => ({type: 'wallets/resetWallet'}),
  createClientIdIfNotExist: () => ({type: 'wallets/createClientIdIfNotExist'}),
  createIfNotExistsMasterClientId: () => ({
    type: 'wallets/createIfNotExistsMasterClientId',
  }),
  reassignCurrentWalletIfHidden: () => ({
    type: 'wallets/reassignCurrentWalletIfHidden',
  }),
  resetCoinsToDefaultAddressForPrivacyMode: () => ({
    type: 'wallets/resetCoinsToDefaultAddressForPrivacyMode',
  }),
  repairWalletContracts: () => ({type: 'wallets/repairWalletContracts'}),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  signUpSuccess: () => ({type: 'auth/signUpSuccess'}),
  vaultUnlocked: () => ({type: 'auth/vaultUnlocked'}),
}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletSecrets', () => ({
  extractVaultPayload: allWallets => ({
    v: 1,
    wallets: Object.fromEntries(
      allWallets.map(w => [
        w.clientId,
        w.phrase ? {phrase: w.phrase} : {privateKey: w.privateKey},
      ]),
    ),
  }),
}));

import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {persistor, vaultSync} from 'redux/store';
import {confirmAccountStored} from 'redux/storage/bootstrap';
import {RESTORE_ATTEMPT_KEYS} from 'security/restoreAttempts';
import {
  RESTORE_ERROR_CODES,
  RESTORE_FREE_ATTEMPTS,
  restoreDelayMs,
  restoreFromVault,
} from 'security/vaultRecovery';
import {isRestoringFromVault} from 'security/restoreState';

const OLD = {
  v: 1,
  wallets: {
    a: {phrase: 'alpha words', coins: {}},
    b: {
      privateKey: 'pk-b',
      coins: {ethereum_ETH: {privateKey: 'pk-b'}},
      chainExisting: {},
    },
    c: {coins: {}},
  },
};

// A tiny store: createWallet adds a wallet with the requested key unless
// `failOn` matches; resetWallet empties the list.
const makeStore = ({failOn, missingAddresses} = {}) => {
  const state = {auth: {hasAccount: false}, wallets: {allWallets: []}};
  const actions = [];
  const dispatch = action => {
    if (typeof action === 'function') {
      return action(dispatch, () => state);
    }
    actions.push(action.type);
    if (action.type === 'wallets/resetWallet') {
      state.wallets.allWallets = [];
    }
    if (action.type === 'auth/signUpSuccess') {
      state.auth.hasAccount = true;
    }
    if (action.type === 'wallets/createWallet') {
      const {phrase, privateKey, hideSettings, staysHidden} = action.data;
      if (failOn && (phrase === failOn || privateKey === failOn)) {
        return {unwrap: () => Promise.reject(new Error('network'))};
      }
      state.wallets.allWallets.push({
        clientId: `new-${state.wallets.allWallets.length}`,
        phrase,
        privateKey,
        ...(staysHidden && {hideSettings}),
      });
      return {
        unwrap: () => Promise.resolve({newStoreWallet: {missingAddresses}}),
      };
    }
    if (action.type === 'wallets/addHiddenWalletPlaceholders') {
      state.wallets.allWallets.push(...action.payload.wallets);
    }
    return action;
  };
  return {state, actions, dispatch};
};

describe('restoreFromVault', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSecure.clear();
    vault.unlockWithPassword.mockResolvedValue(OLD);
    vault.isUnlocked.mockReturnValue(true);
  });

  it('rebuilds every wallet with the vault locked, then writes them once', async () => {
    const store = makeStore();
    const result = await store.dispatch(restoreFromVault('old-pw'));

    expect(result).toEqual({wallets: 2, skipped: 1});
    expect(
      store.state.wallets.allWallets.map(w => w.phrase || w.privateKey),
    ).toEqual(['alpha words', 'pk-b']);
    // Read, locked for the rebuild, opened again only to write.
    expect(vault.unlockWithPassword).toHaveBeenCalledTimes(2);
    expect(vault.lock).toHaveBeenCalledTimes(1);
    expect(vault.saveSecrets).toHaveBeenCalledTimes(1);
    expect(vaultSync.reset).toHaveBeenCalled();
    expect(store.actions).toContain('auth/signUpSuccess');
    expect(store.actions).toContain('auth/vaultUnlocked');
    expect(isRestoringFromVault()).toBe(false);
  });

  it('releases the blocked auth and wallets keys only once the restore succeeded', async () => {
    const {releaseBlockedWrites} = require('redux/storage/mmkvStorage');
    const store = makeStore();
    await store.dispatch(restoreFromVault('old-pw'));
    expect(releaseBlockedWrites.mock.calls.map(([key]) => key)).toEqual([
      'persist:auth',
      'persist:wallets',
    ]);
    // Released before the account flag is set, so that write is not refused.
    expect(releaseBlockedWrites.mock.invocationCallOrder[1]).toBeLessThan(
      Math.max(...persistor.flush.mock.invocationCallOrder),
    );
  });

  it('clears the reinstall marker once the account write is flushed', async () => {
    const store = makeStore();
    await store.dispatch(restoreFromVault('old-pw'));
    expect(confirmAccountStored).toHaveBeenCalledTimes(1);
    expect(confirmAccountStored.mock.invocationCallOrder[0]).toBeGreaterThan(
      Math.max(...persistor.flush.mock.invocationCallOrder),
    );
  });

  it('a failure to clear the marker does not fail a restore that succeeded', async () => {
    const {captureError} = require('services/logger');
    confirmAccountStored.mockRejectedValueOnce(new Error('mmkv'));
    const store = makeStore();
    await expect(store.dispatch(restoreFromVault('old-pw'))).resolves.toEqual({
      wallets: 2,
      skipped: 1,
    });
    expect(captureError).toHaveBeenCalledWith(
      expect.objectContaining({message: 'mmkv'}),
      expect.objectContaining({
        tags: expect.objectContaining({op: 'reinstall_marker'}),
      }),
    );
  });

  it('takes the own paths of a wallet along, and says which are missing', async () => {
    const deriveKeys = {evm: {"m/44'/60'/7'/0/0": 'pk-7'}};
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {a: {phrase: 'alpha words', deriveKeys}},
    });
    const store = makeStore({missingAddresses: ['path']});
    const created = [];
    const {dispatch} = store;
    store.dispatch = action =>
      typeof action === 'function'
        ? action(store.dispatch, () => store.state)
        : (created.push(action.data), dispatch(action));
    const result = await store.dispatch(restoreFromVault('old-pw'));
    expect(created.find(data => data?.phrase)).toMatchObject({deriveKeys});
    expect(result.hasMissingAddresses).toBe(true);
  });

  it('keeps the key of a wallet it cannot rebuild', async () => {
    // Nothing in the entry names the network of the key.
    const entry = {privateKey: 'pk-d', coins: {}};
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {...OLD.wallets, d: entry},
    });
    const store = makeStore();
    const result = await store.dispatch(restoreFromVault('old-pw'));
    expect(result).toMatchObject({wallets: 2, skipped: 2});

    const written = vault.saveSecrets.mock.calls[0][0];
    expect(Object.keys(written.wallets)).toHaveLength(3);
    expect(written.wallets.d).toEqual(entry);
    // Every later write of this session keeps it, too.
    expect(vaultSync.markSynced).toHaveBeenCalledWith(written, {
      carryForward: {d: entry},
    });
  });

  it('a wrong password changes nothing', async () => {
    vault.unlockWithPassword.mockRejectedValueOnce(
      Object.assign(new Error('bad'), {code: 'invalid_password'}),
    );
    const store = makeStore();
    await expect(
      store.dispatch(restoreFromVault('nope')),
    ).rejects.toMatchObject({code: 'invalid_password'});
    expect(store.actions).toEqual([]);
    expect(vault.saveSecrets).not.toHaveBeenCalled();
  });

  it('one failed wallet undoes the restore and never writes the vault', async () => {
    const store = makeStore({failOn: 'pk-b'});
    await expect(
      store.dispatch(restoreFromVault('old-pw')),
    ).rejects.toMatchObject({code: RESTORE_ERROR_CODES.FAILED});
    expect(vault.saveSecrets).not.toHaveBeenCalled();
    expect(
      require('redux/storage/mmkvStorage').releaseBlockedWrites,
    ).not.toHaveBeenCalled();
    expect(store.state.wallets.allWallets).toEqual([]);
    expect(store.state.auth.hasAccount).toBe(false);
    expect(isRestoringFromVault()).toBe(false);
    expect(confirmAccountStored).not.toHaveBeenCalled();
  });

  it('a cleanup failure still clears the restore flag and keeps the restore error', async () => {
    const store = makeStore({failOn: 'pk-b'});
    vault.lock
      .mockImplementationOnce(() => {}) // after the first read
      .mockImplementationOnce(() => {
        throw new Error('lock failed');
      });
    await expect(
      store.dispatch(restoreFromVault('old-pw')),
    ).rejects.toMatchObject({code: RESTORE_ERROR_CODES.FAILED});
    expect(isRestoringFromVault()).toBe(false);
    // The rebuilt wallets are still removed.
    expect(store.state.wallets.allWallets).toEqual([]);
  });

  it('a failed vault rewrite puts the old keys back', async () => {
    vault.saveSecrets
      .mockRejectedValueOnce(new Error('keychain'))
      .mockResolvedValueOnce();
    const store = makeStore();
    await expect(
      store.dispatch(restoreFromVault('old-pw')),
    ).rejects.toMatchObject({code: RESTORE_ERROR_CODES.FAILED});
    expect(vault.saveSecrets).toHaveBeenLastCalledWith(OLD);
    expect(store.state.auth.hasAccount).toBe(false);
  });

  // Found nothing, the page offers to start over, which deletes the vault.
  it('finds a vault that holds only wallets hidden with a code', async () => {
    const hideSettings = {secretCodeHash: 'h', secretCodeSalt: 's'};
    const onlyHidden = {
      v: 1,
      wallets: {hid: {hideSettings}},
      sealed: {hid: {wrap: {}, blob: {}}},
    };
    vault.unlockWithPassword.mockResolvedValue(onlyHidden);
    const store = makeStore();
    const result = await store.dispatch(restoreFromVault('old-pw'));
    expect(result).toMatchObject({wallets: 0, skipped: 0});
    expect(store.state.wallets.allWallets).toEqual([
      {clientId: 'hid', hideSettings},
    ]);
    expect(vault.saveSecrets.mock.calls[0][0].sealed).toEqual(
      onlyHidden.sealed,
    );
    expect(store.state.auth.hasAccount).toBe(true);
  });

  it('a wallet hidden before codes sealed the keys comes back hidden', async () => {
    const hideSettings = {secretCodeHash: 'h', secretCodeSalt: 's'};
    vault.unlockWithPassword.mockResolvedValue({
      v: 1,
      wallets: {
        old: {phrase: 'hidden words', hideSettings},
        a: {phrase: 'alpha words'},
      },
    });
    const store = makeStore();
    const result = await store.dispatch(restoreFromVault('old-pw'));
    // Neither counted nor given a number.
    expect(result).toMatchObject({wallets: 1, skipped: 0});
    expect(store.state.wallets.allWallets).toEqual([
      expect.objectContaining({phrase: 'hidden words', hideSettings}),
      expect.not.objectContaining({hideSettings}),
    ]);
  });

  it('a vault with no usable keys reports nothing to restore', async () => {
    vault.unlockWithPassword.mockResolvedValue({v: 1, wallets: {c: {}}});
    const store = makeStore();
    await expect(
      store.dispatch(restoreFromVault('old-pw')),
    ).rejects.toMatchObject({code: RESTORE_ERROR_CODES.NOTHING_TO_RESTORE});
    expect(vault.lock).toHaveBeenCalled();
  });
});

// Reaching this screen only takes a reinstall, so wrong passwords are slowed
// down with a counter kept in the Keychain (it survives the reinstall). The
// vault itself is never destroyed for it.
describe('restore password attempts', () => {
  const wrong = () =>
    vault.unlockWithPassword.mockRejectedValueOnce(
      Object.assign(new Error('bad'), {code: 'invalid_password'}),
    );

  beforeEach(() => {
    jest.clearAllMocks();
    mockSecure.clear();
    vault.unlockWithPassword.mockResolvedValue(OLD);
  });

  it('waits 30 s after the fifth wrong password, doubling up to 5 minutes', () => {
    expect(restoreDelayMs(RESTORE_FREE_ATTEMPTS - 1)).toBe(0);
    expect(restoreDelayMs(RESTORE_FREE_ATTEMPTS)).toBe(30000);
    expect(restoreDelayMs(RESTORE_FREE_ATTEMPTS + 1)).toBe(60000);
    expect(restoreDelayMs(50)).toBe(5 * 60 * 1000);
  });

  it('locks out after five wrong passwords without trying the vault', async () => {
    const store = makeStore();
    for (let i = 0; i < RESTORE_FREE_ATTEMPTS; i++) {
      wrong();
      await expect(store.dispatch(restoreFromVault('x'))).rejects.toMatchObject(
        {code: 'invalid_password'},
      );
    }
    vault.unlockWithPassword.mockClear();
    await expect(
      store.dispatch(restoreFromVault('old-pw')),
    ).rejects.toMatchObject({code: RESTORE_ERROR_CODES.TOO_MANY_ATTEMPTS});
    expect(vault.unlockWithPassword).not.toHaveBeenCalled();
    expect(mockSecure.get(RESTORE_ATTEMPT_KEYS.failures)).toBe('5');
  });

  it('setting the device clock forward does not end the wait', async () => {
    const store = makeStore();
    for (let i = 0; i < RESTORE_FREE_ATTEMPTS; i++) {
      wrong();
      await expect(store.dispatch(restoreFromVault('x'))).rejects.toBeTruthy();
    }
    const now = Date.now();
    const running = global.performance.now();
    const clock = jest.spyOn(Date, 'now');
    const timer = jest.spyOn(global.performance, 'now');
    try {
      clock.mockReturnValue(now + 24 * 60 * 60 * 1000);
      timer.mockReturnValue(running + 20 * 1000);
      await expect(
        store.dispatch(restoreFromVault('old-pw')),
      ).rejects.toMatchObject({code: RESTORE_ERROR_CODES.TOO_MANY_ATTEMPTS});
      // The time really passed; the clock of the device was set back.
      clock.mockReturnValue(now - 24 * 60 * 60 * 1000);
      timer.mockReturnValue(running + 31 * 1000);
      await store.dispatch(restoreFromVault('old-pw'));
      expect(mockSecure.has(RESTORE_ATTEMPT_KEYS.failures)).toBe(false);
    } finally {
      clock.mockRestore();
      timer.mockRestore();
    }
  });

  it('a right password clears the counter', async () => {
    wrong();
    const store = makeStore();
    await expect(store.dispatch(restoreFromVault('x'))).rejects.toBeTruthy();
    await store.dispatch(restoreFromVault('old-pw'));
    expect(mockSecure.has(RESTORE_ATTEMPT_KEYS.failures)).toBe(false);
  });
});
