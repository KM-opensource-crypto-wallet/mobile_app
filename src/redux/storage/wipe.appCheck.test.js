/**
 * "Delete all data" also removes the ids of the app check, so the next account
 * on this phone does not show our server the id of the one before.
 *
 *   npx jest src/redux/storage/wipe.appCheck.test.js
 */
const mockItems = new Map();
let mockRefuse = null;
jest.mock('react-native-sensitive-info', () => ({
  getItem: jest.fn(async key =>
    mockItems.has(key) ? {value: mockItems.get(key)} : null,
  ),
  setItem: jest.fn(async (key, value) => {
    mockItems.set(key, value);
    return {metadata: {}};
  }),
  deleteItem: jest.fn(async key => {
    if (key === mockRefuse) {
      throw new Error('keystore busy');
    }
    return mockItems.delete(key);
  }),
}));
jest.mock('@pagopa/io-react-native-integrity', () => ({}));
// The brand data needs images that only exist in the app.
jest.mock('utils/wlData', () => ({wlName: 'kimlwallet'}));
jest.mock('react-native-fs', () => ({exists: jest.fn(async () => false)}));
jest.mock('myWallet/lightningSessions', () => ({
  disconnectAllLightning: jest.fn(async () => {}),
  removeLightningStorage: jest.fn(async () => {}),
}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  destroy: jest.fn(async () => {}),
}));
jest.mock('myWallet/wallet.service', () => ({
  clearLegacySecureStorage: jest.fn(async () => {}),
}));
jest.mock('redux/storage/bootstrap', () => ({
  STATE_MMKV_ID: 'state',
  STORAGE_KEYS: {mmkvKey: 'mmkvKey'},
  resetBootstrap: jest.fn(),
}));
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
}));
jest.mock('redux/storage/oldReports', () => ({
  removeOldReports: jest.fn(async () => {}),
}));

import {removeOldReports} from 'redux/storage/oldReports';
import {wipeAllLocalData} from 'redux/storage/wipe';
import {RESTORE_ATTEMPT_KEYS} from 'security/restoreAttempts';

const IDS = [
  'integrity_ios_key_id',
  'integrity_ios_registered',
  'integrity_android_key_id',
  'integrity_android_registered',
];
const left = () => IDS.filter(key => mockItems.has(key));

describe('wipeAllLocalData and the app check', () => {
  beforeEach(() => {
    mockRefuse = null;
    mockItems.clear();
    IDS.forEach(key => mockItems.set(key, 'of the old account'));
    removeOldReports.mockClear();
  });

  it('removes every id of the app check', async () => {
    await wipeAllLocalData();
    expect(left()).toEqual([]);
  });

  it('does not mind when there is none', async () => {
    mockItems.clear();
    await expect(wipeAllLocalData()).resolves.toBeUndefined();
  });

  it('still runs the other steps when one id cannot be removed', async () => {
    mockRefuse = 'integrity_ios_key_id';
    await expect(wipeAllLocalData()).rejects.toThrow('keystore busy');
    expect(left()).not.toContain('integrity_android_key_id');
    expect(removeOldReports).toHaveBeenCalled();
  });

  // Otherwise the next account would start with the waiting time of this one.
  it('removes the count of wrong passwords of the restore screen', async () => {
    const keys = Object.values(RESTORE_ATTEMPT_KEYS);
    keys.forEach(key => mockItems.set(key, '7'));
    await wipeAllLocalData();
    expect(keys.filter(key => mockItems.has(key))).toEqual([]);
  });
});
