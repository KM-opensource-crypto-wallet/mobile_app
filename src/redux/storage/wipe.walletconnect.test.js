/**
 * The wipe removes WalletConnect's own storage and nothing else of
 * AsyncStorage.
 *
 *   npx jest src/redux/storage/wipe.walletconnect.test.js
 */
// The brand data needs images that only exist in the app.
jest.mock('utils/wlData', () => ({wlName: 'kimlwallet'}));
jest.mock('react-native-fs', () => ({
  DocumentDirectoryPath: '/tmp/docs',
  exists: jest.fn(async () => false),
  mkdir: jest.fn(async () => {}),
  moveFile: jest.fn(async () => {}),
}));
jest.mock('redux/storage/oldReports', () => ({
  removeOldReports: jest.fn(async () => {}),
}));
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

import AsyncStorage from '@react-native-async-storage/async-storage';
import {removeWalletConnectStorage} from 'redux/storage/wipe';

describe('removeWalletConnectStorage', () => {
  beforeEach(() => AsyncStorage.clear());

  it("removes WalletConnect's keys only", async () => {
    await AsyncStorage.multiSet([
      ['wc@2:client:0.3//session', '[]'],
      ['wc@2:core:0.3//pairing', '[]'],
      ['scheduledNotificationShown', '1'],
    ]);
    await removeWalletConnectStorage();
    expect(await AsyncStorage.getAllKeys()).toEqual([
      'scheduledNotificationShown',
    ]);
  });

  it('does nothing when there is nothing to remove', async () => {
    await expect(removeWalletConnectStorage()).resolves.toBeUndefined();
  });
});
