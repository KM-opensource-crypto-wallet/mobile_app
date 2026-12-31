import * as rnsi from 'react-native-sensitive-info';
import * as mmkvModule from 'react-native-mmkv';
import {Platform} from 'react-native';
import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {
  extractVaultPayload,
  assertNoSecrets,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletSecrets';
import {parsePersistEnvelope} from 'dok-wallet-blockchain-networks/redux/storage/legacyRootMigration';
import {
  SCHEMA_VERSION,
  STORAGE_KEYS,
  bootstrapStorage,
  getStateStore,
  resetBootstrap,
  setBootstrapContext,
} from 'redux/storage/bootstrap';
import {
  MIGRATION_ERROR_CODES,
  RNSI_LEGACY_PREFS,
  RNSI_V6_MARKER,
  commitOrphanLegacyMigration,
  consumeOrphanVaultPayload,
  finalizeLegacyMigration,
  migrateLegacyRoot2,
  readLegacyKeys,
} from 'redux/storage/migrateLegacyRoot2';
import {
  LEGACY_KEYCHAIN_SERVICE,
  LEGACY_ROOT_KEY,
  LEGACY_SHARED_PREFERENCES,
} from 'redux/storage/wipe';
import * as secureStore from 'security/secureStore';
import {
  SECURE_STORE_ERROR_CODES,
  SecureStoreError,
} from 'dok-wallet-blockchain-networks/security/errors';
import {
  clearLegacySecureStorage,
  getLegacySecureValue,
} from 'myWallet/wallet.service';

jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));
jest.mock('react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  mkdir: jest.fn(async () => {}),
  exists: jest.fn(async () => false),
  moveFile: jest.fn(async () => {}),
}));
jest.mock('utils/wlData', () => ({
  WL_APP_NAME: 'Dok Wallet',
  IS_KIML_WALLET: false,
  wlName: 'dokwallet',
  WALLET_CONNECT_DATA: {},
}));
jest.mock('myWallet/wallet.service', () => ({
  getLegacySecureValue: jest.fn(async () => null),
  clearLegacySecureStorage: jest.fn(async () => {}),
}));
jest.mock('utils/asyncStorage', () => ({
  getAsyncStorageData: jest.fn(async () => 'true'),
  storeAsyncStorageData: jest.fn(async () => {}),
}));
jest.mock('dok-wallet-blockchain-networks/security/vaultCore', () => {
  const actual = jest.requireActual(
    'dok-wallet-blockchain-networks/security/vaultCore',
  );
  return {
    ...actual,
    wrapDek: (dek, password, options = {}) =>
      actual.wrapDek(dek, password, {iterations: 1000, ...options}),
  };
});

const HEX = i => `0x${String(i).padStart(2, '0').repeat(32)}`;
const MNEMONIC = 'abandon '.repeat(11) + 'about';

const legacySlices = ({password = 'Secret123!', fingerprint = false} = {}) => ({
  auth: {
    isLogin: true,
    password,
    loading: false,
    error: null,
    attempts: [],
    maxAttempt: 5,
  },
  wallets: {
    allWallets: [
      {
        clientId: 'w1',
        walletName: 'Main',
        phrase: MNEMONIC,
        coins: [
          {
            _id: 'c1',
            chain_name: 'ethereum',
            symbol: 'ETH',
            address: '0xa0',
            privateKey: HEX(1),
            deriveAddresses: [
              {
                address: '0xa0',
                derivePath: "m/44'/60'/0'/0/0",
                privateKey: HEX(1),
              },
            ],
            transactions: [{hash: 'ab'.repeat(32)}],
          },
        ],
        chain_existing_coin: {ethereum: {address: '0xa0', privateKey: HEX(1)}},
      },
      {clientId: 'w2', walletName: 'PK', privateKey: HEX(9), coins: []},
    ],
    currentWalletIndex: 1,
    masterClientId: 'master',
    isRefreshingAllWallets: true,
  },
  settings: {theme: 'dark', fingerprint},
  schedulePayment: {
    scheduledPayments: [],
    isSubmitting: true,
    pendingSubmitCount: 1,
  },
  customRpc: {},
});

const legacyRoot = slices =>
  JSON.stringify({
    ...Object.fromEntries(
      Object.entries(slices).map(([k, v]) => [k, JSON.stringify(v)]),
    ),
    _persist: JSON.stringify({version: -1, rehydrated: true}),
  });

const seedLegacy = async slices => {
  await rnsi.setItem(LEGACY_ROOT_KEY, legacyRoot(slices), {
    service: LEGACY_KEYCHAIN_SERVICE,
    accessControl: 'none',
  });
};

const legacyStillThere = async () =>
  (await rnsi.getItem(LEGACY_ROOT_KEY, {
    service: LEGACY_KEYCHAIN_SERVICE,
  })) != null;

describe('migrateLegacyRoot2', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
    resetBootstrap();
    setBootstrapContext('foreground');
    vault.__resetForTests();
    rnsi.__mock.reset();
    mmkvModule.__mock.reset();
    consumeOrphanVaultPayload();
  });

  it('migrates every slice, builds the vault, keeps the legacy blob and sets schemaVersion 2', async () => {
    const slices = legacySlices();
    await seedLegacy(slices);

    const mmkv = await bootstrapStorage();

    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );
    expect(mmkv.getNumber(STORAGE_KEYS.migratedAt)).toEqual(expect.any(Number));
    expect(await legacyStillThere()).toBe(true);

    for (const name of Object.keys(slices)) {
      expect(mmkv.contains(`persist:${name}`)).toBe(true);
    }
    const auth = parsePersistEnvelope(mmkv.getString('persist:auth'));
    expect(auth.hasAccount).toBe(true);
    expect(auth.password).toBeUndefined();
    expect(auth._persist).toEqual({version: 1, rehydrated: true});

    const wallets = parsePersistEnvelope(mmkv.getString('persist:wallets'));
    expect(wallets.currentWalletClientId).toBe('w2');
    expect(wallets.isRefreshingAllWallets).toBe(false);
    expect(wallets.allWallets[0].coins[0].transactions).toHaveLength(1);
    expect(() => assertNoSecrets(wallets)).not.toThrow();

    const schedule = parsePersistEnvelope(
      mmkv.getString('persist:schedulePayment'),
    );
    expect(schedule.isSubmitting).toBe(false);

    // The vault is locked after migration and opens with the legacy password.
    expect(vault.isUnlocked()).toBe(false);
    const payload = await vault.unlockWithPassword('Secret123!');
    expect(payload).toEqual(extractVaultPayload(slices.wallets.allWallets));
    await expect(vault.unlockWithPassword('wrong')).rejects.toMatchObject({
      code: 'invalid_password',
    });
    // iOS + fingerprint off: no biometric item.
    expect(await vault.hasBiometric()).toBe(false);
  });

  it.each(['foreground', 'headless'])(
    'old chat messages are not taken over (%s)',
    async context => {
      await seedLegacy({
        ...legacySlices(),
        message: {messageData: {topic: [{text: 'hello'}]}},
      });
      setBootstrapContext(context);
      const mmkv = await bootstrapStorage();
      expect(mmkv.contains('persist:message')).toBe(false);
      expect(mmkv.contains('persist:schedulePayment')).toBe(true);
    },
  );

  it('is idempotent: a second run over the same legacy blob gives the same stores', async () => {
    const slices = legacySlices();
    await seedLegacy(slices);
    const first = await bootstrapStorage();
    const snapshot = Object.fromEntries(
      first
        .getAllKeys()
        .filter(k => k.startsWith('persist:'))
        .map(k => [k, first.getString(k)]),
    );
    // Simulate a kill before schemaVersion was written: wipe the marker only.
    first.remove(STORAGE_KEYS.schemaVersion);
    resetBootstrap();
    const second = await bootstrapStorage();
    expect(second.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );
    for (const [k, v] of Object.entries(snapshot)) {
      expect(second.getString(k)).toBe(v);
    }
    expect(await vault.unlockWithPassword('Secret123!')).toEqual(
      extractVaultPayload(slices.wallets.allWallets),
    );
  });

  it('assigns a clientId to pre-clientId wallets and keeps their secrets reachable', async () => {
    // Wallets from before clientId existed only got one at runtime via
    // createClientIdIfNotExist; the migration must not strip them into limbo.
    const slices = legacySlices();
    slices.wallets.allWallets.push({
      walletName: 'Ancient',
      phrase: MNEMONIC,
      coins: [],
    });
    slices.wallets.currentWalletIndex = 2;
    await seedLegacy(slices);

    const mmkv = await bootstrapStorage();
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );

    const wallets = parsePersistEnvelope(mmkv.getString('persist:wallets'));
    const ancient = wallets.allWallets[2];
    expect(ancient.walletName).toBe('Ancient');
    expect(ancient.clientId).toEqual(expect.any(String));
    expect(ancient.phrase).toBeUndefined();
    expect(wallets.currentWalletClientId).toBe(ancient.clientId);

    const payload = await vault.unlockWithPassword('Secret123!');
    expect(payload.wallets[ancient.clientId].phrase).toBe(MNEMONIC);
    expect(Object.keys(payload.wallets).sort()).toEqual(
      ['w1', 'w2', ancient.clientId].sort(),
    );
  });

  it('redoes cleanly after a kill mid-migration (vault written, slices not)', async () => {
    const slices = legacySlices();
    await seedLegacy(slices);
    const saveSpy = jest
      .spyOn(vault, 'saveSecrets')
      .mockRejectedValueOnce(new Error('killed'));
    await expect(bootstrapStorage()).rejects.toThrow('killed');
    saveSpy.mockRestore();
    // Nothing committed: no marker, legacy intact, vault items may be partial.
    expect(await legacyStillThere()).toBe(true);

    resetBootstrap();
    const mmkv = await bootstrapStorage();
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );
    expect(await vault.unlockWithPassword('Secret123!')).toEqual(
      extractVaultPayload(slices.wallets.allWallets),
    );
  });

  // The old storage can stay for long (a listed wallet without keys, a failed
  // removal), and the vault gets newer than it.
  describe('a vault used since the migration', () => {
    const NEW_PHRASE = 'zoo '.repeat(11) + 'wrong';
    const usedVault = async change => {
      await seedLegacy(legacySlices());
      await bootstrapStorage();
      const payload = await vault.unlockWithPassword('Secret123!');
      await change(payload);
      vault.lock();
    };
    const addWallet = payload =>
      vault.saveSecrets({
        ...payload,
        wallets: {...payload.wallets, w3: {phrase: NEW_PHRASE, coins: {}}},
      });
    // iPhone: the Keychain stays, the state store is gone.
    const reinstall = () => {
      resetBootstrap();
      mmkvModule.__mock.reset();
      return bootstrapStorage();
    };

    it.each([
      [
        'a new wallet and a new password',
        async payload => {
          await addWallet(payload);
          await vault.changePassword('Secret123!', 'New456!');
        },
        'New456!',
        ['w1', 'w2', 'w3'],
      ],
      ['a new wallet', addWallet, 'Secret123!', ['w1', 'w2', 'w3']],
      [
        'only a new password',
        () => vault.changePassword('Secret123!', 'New456!'),
        'New456!',
        ['w1', 'w2'],
      ],
      [
        'a wallet hidden with a code',
        payload =>
          vault.saveSecrets({...payload, sealed: {w2: {wrap: {}, blob: {}}}}),
        'Secret123!',
        ['w1', 'w2'],
      ],
    ])(
      'stays after a reinstall: %s',
      async (_name, change, password, wallets) => {
        await usedVault(change);
        const mmkv = await reinstall();

        expect(vault.isUnlocked()).toBe(false);
        const payload = await vault.unlockWithPassword(password);
        expect(Object.keys(payload.wallets)).toEqual(wallets);
        // No account is written: the first page offers the restore.
        expect(mmkv.contains('persist:auth')).toBe(false);
        expect(mmkv.contains('persist:wallets')).toBe(false);
        // It can hold the only keys of a wallet the vault does not have.
        expect(await legacyStillThere()).toBe(true);
        // The wallets restored now are not replaced at a later start.
        expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
          SCHEMA_VERSION.finalized,
        );
      },
    );

    it('stays with the newer list when only the version was lost', async () => {
      await usedVault(addWallet);
      const mmkv = getStateStore();
      mmkv.set('persist:wallets', '{"allWallets":"[]"}');
      mmkv.remove(STORAGE_KEYS.schemaVersion);
      resetBootstrap();
      const again = await bootstrapStorage();
      expect(again.getString('persist:wallets')).toBe('{"allWallets":"[]"}');
      const payload = await vault.unlockWithPassword('Secret123!');
      expect(payload.wallets.w3.phrase).toBe(NEW_PHRASE);
    });

    it('is not touched when it cannot be read: the next start asks again', async () => {
      await usedVault(addWallet);
      const real = rnsi.getItem.getMockImplementation();
      rnsi.getItem.mockImplementation(async (key, options) => {
        if (key === vault.VAULT_KEYS.blob) {
          throw Object.assign(new Error('busy'), {code: 'E_SOMETHING_ELSE'});
        }
        return real(key, options);
      });
      try {
        await expect(reinstall()).rejects.toMatchObject({
          name: 'SecureStoreError',
        });
      } finally {
        rnsi.getItem.mockImplementation(real);
      }
      expect(await legacyStillThere()).toBe(true);
      await reinstall();
      const payload = await vault.unlockWithPassword('Secret123!');
      expect(payload.wallets.w3.phrase).toBe(NEW_PHRASE);
    });

    it('one that holds nothing new is made again, with names and settings', async () => {
      await usedVault(async () => {});
      const mmkv = await reinstall();
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.migrated,
      );
      const {allWallets} = parsePersistEnvelope(
        mmkv.getString('persist:wallets'),
      );
      expect(allWallets.map(wallet => wallet.walletName)).toEqual([
        'Main',
        'PK',
      ]);
      expect(await vault.unlockWithPassword('Secret123!')).toEqual(
        extractVaultPayload(legacySlices().wallets.allWallets),
      );
    });
  });

  it.each([
    ['a vault without its wallets', () => vault.createVault('Secret123!')],
    [
      'a vault nobody can open',
      async () => {
        await vault.createVault('Secret123!');
        const blob = JSON.parse(await secureStore.get(vault.VAULT_KEYS.blob));
        const cut = {...blob, ct: `AAAA${blob.ct.slice(4)}`};
        await secureStore.set(vault.VAULT_KEYS.blob, JSON.stringify(cut));
      },
    ],
  ])('an unfinished migration is done again: %s', async (_name, leave) => {
    const slices = legacySlices();
    await seedLegacy(slices);
    await leave();
    vault.lock();
    const mmkv = await bootstrapStorage();
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );
    expect(await vault.unlockWithPassword('Secret123!')).toEqual(
      extractVaultPayload(slices.wallets.allWallets),
    );
  });

  it('headless context writes the plain slices only and leaves the state machine at 0', async () => {
    await seedLegacy(legacySlices());
    setBootstrapContext('headless');
    const mmkv = await bootstrapStorage();
    expect(mmkv.contains('persist:schedulePayment')).toBe(true);
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBeUndefined();
    expect(await vault.hasVault()).toBe(false);
    expect(await legacyStillThere()).toBe(true);

    // Same runtime comes to the foreground: the full migration runs.
    setBootstrapContext('foreground');
    const again = await bootstrapStorage();
    expect(again.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );
    expect(await vault.hasVault()).toBe(true);
  });

  it('empty password: plain slices, hasAccount=false, no vault, orphan secrets kept for the session, schema stays 0', async () => {
    await seedLegacy(legacySlices({password: ''}));
    let mmkv = await bootstrapStorage();
    // The keys are only in memory, so the migration must not be marked done.
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBeUndefined();
    expect(
      parsePersistEnvelope(mmkv.getString('persist:auth')).hasAccount,
    ).toBe(false);
    expect(await vault.hasVault()).toBe(false);
    // Finalisation never runs over pending orphan secrets.
    expect(
      await finalizeLegacyMigration({
        mmkv,
        getState: () => ({wallets: {allWallets: []}}),
      }),
    ).toBe(false);

    // A kill before Registration redoes the migration from the blob instead
    // of skipping it (which would leave the wallets without keys for good).
    consumeOrphanVaultPayload();
    resetBootstrap();
    mmkv = await bootstrapStorage();
    const orphan = consumeOrphanVaultPayload();
    expect(Object.keys(orphan.wallets)).toEqual(['w1', 'w2']);
    expect(consumeOrphanVaultPayload()).toBeNull();

    // createAccount's last step, after the vault write: now it is migrated.
    expect(commitOrphanLegacyMigration(mmkv)).toBe(true);
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.migrated,
    );
    expect(commitOrphanLegacyMigration(mmkv)).toBe(false);
    resetBootstrap();
    await bootstrapStorage();
    expect(consumeOrphanVaultPayload()).toBeNull();
  });

  it('never enrols biometrics or shows an OS prompt during migration, on either platform', async () => {
    for (const os of ['ios', 'android']) {
      Platform.OS = os;
      resetBootstrap();
      vault.__resetForTests();
      rnsi.__mock.reset();
      mmkvModule.__mock.reset();
      await seedLegacy(legacySlices({fingerprint: true}));
      await bootstrapStorage();
      expect(await vault.hasBiometric()).toBe(false);
      // No biometric-protected read or write happened: no OS prompt at boot.
      expect(rnsi.__mock.state.prompts).toBe(0);
      expect(vault.isUnlocked()).toBe(false);
    }
  });

  it('corrupt legacy JSON is fatal: nothing written, promise stays rejected, legacy untouched', async () => {
    await rnsi.setItem(LEGACY_ROOT_KEY, '{not json', {
      service: LEGACY_KEYCHAIN_SERVICE,
      accessControl: 'none',
    });
    await expect(bootstrapStorage()).rejects.toMatchObject({
      code: MIGRATION_ERROR_CODES.PARSE,
    });
    const reads = rnsi.getItem.mock.calls.length;
    await expect(bootstrapStorage()).rejects.toMatchObject({
      code: MIGRATION_ERROR_CODES.PARSE,
    });
    // Memoised rejection: no second pass over the secure store.
    expect(rnsi.getItem.mock.calls.length).toBe(reads);
    expect(await legacyStillThere()).toBe(true);
    expect(await vault.hasVault()).toBe(false);
    expect(() => getStateStore()).toThrow();
  });

  it('a failed self-check reports structural diagnostics that survive the Sentry scrubber', async () => {
    const slices = legacySlices();
    // A secret under a field no stripper knows: the migrator must refuse to
    // commit, and the report must say exactly where, without the value.
    slices.wallets.allWallets[0].unknownField = {privateKey: HEX(4)};
    await seedLegacy(slices);
    await expect(bootstrapStorage()).rejects.toMatchObject({
      code: MIGRATION_ERROR_CODES.VERIFY,
    });
    const {captureError} = require('services/logger');
    const call = captureError.mock.calls.find(
      ([, options]) => options?.tags?.step === 'verify',
    );
    expect(call).toBeDefined();
    const [error, {extra}] = call;
    expect(error.message).toMatch(
      /plaintext keys left in migrated wallets: 1 field/,
    );
    expect(extra.problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/plaintext keys left/)]),
    );
    expect(extra.leakedPathPatterns).toEqual([
      'allWallets[*].unknownField.PK x1',
    ]);
    expect(extra.walletFieldInventory).toEqual(
      expect.arrayContaining(['unknownField', 'coins[*].deriveAddresses']),
    );
    // What Sentry receives after beforeSend's scrubObject.
    const {scrubObject} = require('services/logger/scrub');
    const scrubbed = scrubObject(extra);
    expect(scrubbed.leakedPathPatterns).toEqual(extra.leakedPathPatterns);
    expect(scrubbed.walletFieldInventory).toEqual(extra.walletFieldInventory);
    const text = JSON.stringify(extra);
    expect(text).not.toContain(HEX(4));
    expect(text).not.toContain(HEX(1));
    expect(text).not.toContain(MNEMONIC);
    expect(text).not.toContain('0xa0');
    // Nothing committed.
    expect(await legacyStillThere()).toBe(true);
    expect(() => getStateStore()).toThrow();
  });

  it('a secret in a non-wallet slice is reported with diagnostics that survive the Sentry scrubber', async () => {
    const slices = legacySlices();
    // A shape no sanitizer knows: stripped and reported, never a failure.
    slices.settings = {
      ...slices.settings,
      paymentUrlCoin: {symbol: 'ETH', privateKey: HEX(5)},
    };
    await seedLegacy(slices);
    await bootstrapStorage();

    const {captureError} = require('services/logger');
    const call = captureError.mock.calls.find(
      ([, options]) => options?.tags?.step === 'sanitize_other_slices',
    );
    expect(call).toBeDefined();
    const [, {level, extra}] = call;
    expect(level).toBe('warning');
    expect(extra.residual).toEqual({
      settings: {
        count: 1,
        keys: ['PK'],
        pathPatterns: ['paymentUrlCoin.PK x1'],
      },
    });
    // What Sentry receives after beforeSend's scrubObject: the key must not
    // match the scrubber's /secret/i rule or the whole report disappears.
    const {scrubObject} = require('services/logger/scrub');
    expect(scrubObject(extra)).toEqual(extra);
    const text = JSON.stringify(extra);
    expect(text).not.toContain(HEX(5));
    expect(text).not.toContain(MNEMONIC);
    // The persisted slice is stripped.
    const settings = parsePersistEnvelope(
      getStateStore().getString('persist:settings'),
    );
    expect(settings.paymentUrlCoin).toEqual({symbol: 'ETH'});
  });

  it('fresh install with no legacy blob goes straight to schema 3', async () => {
    const mmkv = await bootstrapStorage();
    expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
      SCHEMA_VERSION.finalized,
    );
  });

  describe('legacy blob read failures are never mistaken for "no legacy blob"', () => {
    // Make only the legacy-key read fail; every other secure-store read
    // (reinstall check, MMKV key) keeps the mock's normal behaviour.
    const failLegacyReadWith = code => {
      const real = rnsi.getItem.getMockImplementation();
      rnsi.getItem.mockImplementation(async (key, options) => {
        if (key === LEGACY_ROOT_KEY) {
          throw Object.assign(new Error(code), {code});
        }
        return real(key, options);
      });
      return () => rnsi.getItem.mockImplementation(real);
    };

    it('secure store unavailable: bootstrap rejects (retryable), nothing is marked, legacy stays', async () => {
      const slices = legacySlices();
      await seedLegacy(slices);
      // RNSI 6 has no dedicated "keystore unavailable" code; the adapter
      // reports `unavailable` itself (e.g. a downgraded protected write, or
      // the web adapter without IndexedDB). Only that code clears the memo.
      const spy = jest
        .spyOn(secureStore, 'getFromService')
        .mockRejectedValueOnce(
          new SecureStoreError(SECURE_STORE_ERROR_CODES.UNAVAILABLE, 'locked'),
        );
      try {
        await expect(bootstrapStorage()).rejects.toMatchObject({
          code: 'unavailable',
        });
        expect(() => getStateStore()).toThrow();
      } finally {
        spy.mockRestore();
      }
      expect(await legacyStillThere()).toBe(true);

      // `unavailable` clears the memo: the next call runs the real migration.
      const mmkv = await bootstrapStorage();
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.migrated,
      );
      expect(await vault.unlockWithPassword('Secret123!')).toEqual(
        extractVaultPayload(slices.wallets.allWallets),
      );
    });

    it('unknown error while the blob exists: rejects, never finalizes over it', async () => {
      await seedLegacy(legacySlices());
      const restore = failLegacyReadWith('E_SOMETHING_ELSE');
      try {
        await expect(bootstrapStorage()).rejects.toMatchObject({
          code: 'unknown',
        });
      } finally {
        restore();
      }
      expect(await legacyStillThere()).toBe(true);
      expect(() => getStateStore()).toThrow();
    });

    it('generic Android missing-key error with no blob really is a fresh install', async () => {
      const restore = failLegacyReadWith('E_SOMETHING_ELSE');
      try {
        const mmkv = await bootstrapStorage();
        expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
          SCHEMA_VERSION.finalized,
        );
      } finally {
        restore();
      }
    });
  });

  describe('pre-RNSI-5 Android SharedPreferences blob', () => {
    const seedPreferences = slices => {
      getLegacySecureValue.mockImplementation(async (prefs, key) =>
        prefs === LEGACY_SHARED_PREFERENCES && key === LEGACY_ROOT_KEY
          ? legacyRoot(slices)
          : null,
      );
    };

    afterEach(() => {
      getLegacySecureValue.mockReset();
      getLegacySecureValue.mockImplementation(async () => null);
      clearLegacySecureStorage.mockClear();
    });

    it('is read directly (never copied through the 1 MiB-capped secure store) and retained until finalisation', async () => {
      Platform.OS = 'android';
      const slices = legacySlices();
      seedPreferences(slices);

      const mmkv = await bootstrapStorage();

      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.migrated,
      );
      expect(getLegacySecureValue).toHaveBeenCalledWith(
        LEGACY_SHARED_PREFERENCES,
        LEGACY_ROOT_KEY,
      );
      // Not written into the secure store, not cleared yet.
      expect(await legacyStillThere()).toBe(false);
      expect(clearLegacySecureStorage).not.toHaveBeenCalled();
      expect(await vault.unlockWithPassword('Secret123!')).toEqual(
        extractVaultPayload(slices.wallets.allWallets),
      );

      const getState = () => ({
        wallets: {allWallets: slices.wallets.allWallets},
      });
      expect(await finalizeLegacyMigration({mmkv, getState})).toBe(true);
      expect(clearLegacySecureStorage).toHaveBeenCalledWith(
        LEGACY_SHARED_PREFERENCES,
      );
    });

    it('is not consulted on iOS', async () => {
      Platform.OS = 'ios';
      seedPreferences(legacySlices());
      const mmkv = await bootstrapStorage();
      expect(getLegacySecureValue).not.toHaveBeenCalled();
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.finalized,
      );
    });

    it('a secure-store copy wins over the preferences copy', async () => {
      Platform.OS = 'android';
      const slices = legacySlices();
      await seedLegacy(slices);
      seedPreferences(legacySlices({fingerprint: true}));
      await bootstrapStorage();
      expect(getLegacySecureValue).not.toHaveBeenCalled();
    });
  });

  describe('react-native-sensitive-info 5.6.2 store not yet re-shaped (Android)', () => {
    // The native SensitiveInfoV6Migration failed or has not run: the 6.x item
    // is absent, the 5.6.2 entry is still in `sensitive_info`, and the marker
    // does not say "done".
    const legacyEntryKey = `${LEGACY_KEYCHAIN_SERVICE}::${LEGACY_ROOT_KEY}`;
    const entryMarkerKey = `${RNSI_V6_MARKER.entryPrefix}${legacyEntryKey}`;
    const seedNativeStore = ({entry = null, error = null} = {}) => {
      getLegacySecureValue.mockImplementation(async (prefs, key) => {
        if (prefs === RNSI_LEGACY_PREFS && key === legacyEntryKey) {
          return '{"ciphertext":"Y2lwaGVy","iv":"aXY="}';
        }
        if (prefs === RNSI_V6_MARKER.prefs && key === entryMarkerKey) {
          return entry;
        }
        if (prefs === RNSI_V6_MARKER.prefs && key === RNSI_V6_MARKER.error) {
          return error;
        }
        return null;
      });
    };

    afterEach(() => {
      getLegacySecureValue.mockReset();
      getLegacySecureValue.mockImplementation(async () => null);
    });

    it('bootstrap rejects instead of finalising over the un-migrated blob; the next launch migrates', async () => {
      Platform.OS = 'android';
      seedNativeStore({
        error: 'IllegalStateException: SharedPreferences commit failed',
      });

      await expect(bootstrapStorage()).rejects.toMatchObject({
        code: MIGRATION_ERROR_CODES.NATIVE_STORE,
      });
      expect(() => getStateStore()).toThrow();
      // Nothing was marked: the raw MMKV file has no schema version.
      expect(
        mmkvModule.__mock.instances
          .get('dok.state')
          .getNumber(STORAGE_KEYS.schemaVersion),
      ).toBeUndefined();

      // Next launch: the native re-shape succeeded, the 6.x item is readable.
      const slices = legacySlices();
      await seedLegacy(slices);
      seedNativeStore({entry: 'migrated'});
      resetBootstrap();
      const mmkv = await bootstrapStorage();
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.migrated,
      );
    });

    it('a retained 5.6.2 entry after a completed re-shape (e.g. after Delete all data) is a fresh install', async () => {
      Platform.OS = 'android';
      seedNativeStore({entry: 'migrated'});
      const mmkv = await bootstrapStorage();
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.finalized,
      );
    });

    it('an entry the native step skipped (corrupt or protected) is an upgrade error, never schema 3', async () => {
      Platform.OS = 'android';
      seedNativeStore({entry: 'skipped'});
      await expect(bootstrapStorage()).rejects.toMatchObject({
        code: MIGRATION_ERROR_CODES.PARSE,
      });
      expect(() => getStateStore()).toThrow();
      expect(
        mmkvModule.__mock.instances
          .get('dok.state')
          .getNumber(STORAGE_KEYS.schemaVersion),
      ).toBeUndefined();
    });

    it('a global "done" without this entry\'s own status is not proof for it', async () => {
      Platform.OS = 'android';
      // Only unrelated statuses exist: the redux root entry has none.
      getLegacySecureValue.mockImplementation(async (prefs, key) => {
        if (prefs === RNSI_LEGACY_PREFS && key === legacyEntryKey) {
          return '{"ciphertext":"Y2lwaGVy","iv":"aXY="}';
        }
        if (prefs === RNSI_V6_MARKER.prefs && key === 'state') {
          return 'done';
        }
        return null;
      });
      await expect(bootstrapStorage()).rejects.toMatchObject({
        code: MIGRATION_ERROR_CODES.NATIVE_STORE,
      });
    });

    it('is not consulted on iOS', async () => {
      Platform.OS = 'ios';
      seedNativeStore();
      const mmkv = await bootstrapStorage();
      expect(getLegacySecureValue).not.toHaveBeenCalled();
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.finalized,
      );
    });
  });

  describe('finalizeLegacyMigration', () => {
    it('deletes the legacy blob and sets 3 once the hydrated wallets match', async () => {
      const slices = legacySlices();
      await seedLegacy(slices);
      const mmkv = await bootstrapStorage();
      const getState = () => ({
        wallets: {allWallets: slices.wallets.allWallets},
      });

      expect(await finalizeLegacyMigration({mmkv, getState})).toBe(true);
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.finalized,
      );
      expect(await legacyStillThere()).toBe(false);
      // Second call is a no-op.
      expect(await finalizeLegacyMigration({mmkv, getState})).toBe(false);
    });

    it('keeps the legacy blob when the hydrated store does not match', async () => {
      const slices = legacySlices();
      await seedLegacy(slices);
      const mmkv = await bootstrapStorage();
      const getState = () => ({
        wallets: {allWallets: [slices.wallets.allWallets[0]]},
      });
      expect(await finalizeLegacyMigration({mmkv, getState})).toBe(false);
      expect(mmkv.getNumber(STORAGE_KEYS.schemaVersion)).toBe(
        SCHEMA_VERSION.migrated,
      );
      expect(await legacyStillThere()).toBe(true);
    });
  });

  it('the keys of the old storage can be read until it is given up', async () => {
    const slices = legacySlices();
    await seedLegacy(slices);
    const mmkv = await bootstrapStorage();
    const {wallets} = await readLegacyKeys(mmkv);
    expect(wallets.w1.phrase).toBe(MNEMONIC);
    expect(wallets.w2.privateKey).toBe(HEX(9));

    // The storage came back after a reinstall: a deleted wallet can be in it.
    mmkv.set(STORAGE_KEYS.schemaVersion, SCHEMA_VERSION.finalized);
    expect(await readLegacyKeys(mmkv)).toBeNull();
  });

  it('finds the keys of a wallet from before wallets had an id', async () => {
    const slices = legacySlices();
    delete slices.wallets.allWallets[0].clientId;
    await seedLegacy(slices);
    const mmkv = await bootstrapStorage();
    const {allWallets} = parsePersistEnvelope(
      mmkv.getString('persist:wallets'),
    );
    const {wallets} = await readLegacyKeys(mmkv, allWallets);
    expect(allWallets[0].clientId).toBeTruthy();
    expect(wallets[allWallets[0].clientId].phrase).toBe(MNEMONIC);
  });

  it('migrateLegacyRoot2 returns "none" when there is no legacy blob', async () => {
    const mmkv = await bootstrapStorage();
    expect(await migrateLegacyRoot2({mmkv})).toEqual({status: 'none'});
  });
});
