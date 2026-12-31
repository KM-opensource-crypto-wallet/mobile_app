/**
 * "Delete all data" closes the Lightning connections and removes the
 * Lightning SDK's data from the device, without holding up the other steps.
 *
 *   npx jest src/redux/storage/wipe.lightning.test.js
 */
const mockSteps = [];
// The brand data needs images that only exist in the app.
jest.mock('utils/wlData', () => ({wlName: 'kimlwallet'}));
jest.mock('react-native-fs', () => ({
  exists: jest.fn(async () => true),
  unlink: jest.fn(async path => {
    mockSteps.push(`unlink:${path}`);
  }),
}));
jest.mock('myWallet/lightningSessions', () => ({
  disconnectAllLightning: jest.fn(async () => {
    mockSteps.push('disconnectLightning');
  }),
  removeLightningStorage: jest.fn(async () => {
    mockSteps.push('removeLightningStorage');
  }),
}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  destroy: jest.fn(async () => {
    mockSteps.push('vault');
  }),
}));
jest.mock('security/secureStore', () => ({
  remove: jest.fn(async () => {}),
}));
jest.mock('myWallet/wallet.service', () => ({
  clearLegacySecureStorage: jest.fn(async () => {}),
}));
jest.mock('redux/storage/bootstrap', () => ({
  STATE_MMKV_ID: 'state',
  STORAGE_KEYS: {mmkvKey: 'mmkvKey'},
  UNREADABLE_STATE_DIR: '/docs/mmkv-unreadable',
  resetBootstrap: jest.fn(),
}));
jest.mock('redux/storage/oldReports', () => ({
  removeOldReports: jest.fn(async () => {}),
}));
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
}));

import {
  disconnectAllLightning,
  removeLightningStorage,
} from 'myWallet/lightningSessions';
import {captureError} from 'services/logger';
import {wipeAllLocalData} from 'redux/storage/wipe';

describe('wipeAllLocalData and Lightning', () => {
  beforeEach(() => {
    mockSteps.length = 0;
    jest.clearAllMocks();
  });

  it('closes the connections before removing their data', async () => {
    await wipeAllLocalData({persistor: {purge: jest.fn(async () => {})}});
    expect(disconnectAllLightning).toHaveBeenCalledTimes(1);
    expect(removeLightningStorage).toHaveBeenCalledTimes(1);
    expect(mockSteps.indexOf('disconnectLightning')).toBeLessThan(
      mockSteps.indexOf('removeLightningStorage'),
    );
  });

  it('removes the state files that could not be read', async () => {
    await wipeAllLocalData({persistor: {purge: jest.fn(async () => {})}});
    expect(mockSteps).toContain('unlink:/docs/mmkv-unreadable');
  });

  it('reports a failed removal and still runs every other step', async () => {
    removeLightningStorage.mockRejectedValueOnce(new Error('unlink failed'));
    await expect(
      wipeAllLocalData({persistor: {purge: jest.fn(async () => {})}}),
    ).rejects.toThrow('unlink failed');
    expect(mockSteps).toContain('vault');
    expect(captureError).toHaveBeenCalledWith(
      expect.objectContaining({message: 'unlink failed'}),
      expect.objectContaining({
        tags: expect.objectContaining({step: 'lightning'}),
      }),
    );
  });
});
