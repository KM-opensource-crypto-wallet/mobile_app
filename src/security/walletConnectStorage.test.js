/**
 * WalletConnect's storage in the encrypted state store.
 *   npx jest src/security/walletConnectStorage.test.js
 */
const mockStore = {map: new Map(), open: true};
jest.mock('redux/storage/bootstrap', () => ({
  isStorageReady: () => mockStore.open,
  getStateStore: () => {
    if (!mockStore.open) {
      throw new Error('State store is not open yet');
    }
    return {
      getString: key => mockStore.map.get(key),
      set: (key, value) => mockStore.map.set(key, value),
      remove: key => mockStore.map.delete(key),
      getAllKeys: () => [...mockStore.map.keys()],
    };
  },
}));
jest.mock('services/logger', () => ({captureError: jest.fn()}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearWalletConnectStorage,
  openWalletConnectStorage,
} from 'security/walletConnectStorage';

const SESSION_KEY = 'wc@2:client:0.3//session';

beforeEach(async () => {
  mockStore.map = new Map([['persist:wallets', '{}']]);
  mockStore.open = true;
  await AsyncStorage.clear();
});

describe('mobile WalletConnect storage', () => {
  it('moves the sessions out of AsyncStorage and nothing else', async () => {
    await AsyncStorage.multiSet([
      [SESSION_KEY, '[{"topic":"t1"}]'],
      ['theme', 'dark'],
    ]);
    const storage = await openWalletConnectStorage();
    expect(await storage.getItem(SESSION_KEY)).toEqual([{topic: 't1'}]);
    expect(await AsyncStorage.getAllKeys()).toEqual(['theme']);
    expect(await storage.getKeys()).toEqual([SESSION_KEY]);
  });

  it('clears only its own entries', async () => {
    const storage = await openWalletConnectStorage();
    await storage.setItem(SESSION_KEY, []);
    await AsyncStorage.setItem('wc@2:left', '1');
    await clearWalletConnectStorage();
    expect(await storage.getKeys()).toEqual([]);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    expect(mockStore.map.has('persist:wallets')).toBe(true);
  });

  it('writes nothing once the store was closed by a wipe', async () => {
    const storage = await openWalletConnectStorage();
    mockStore.open = false;
    await expect(storage.setItem(SESSION_KEY, [])).resolves.toBeUndefined();
    await expect(storage.removeItem(SESSION_KEY)).resolves.toBeUndefined();
    expect([...mockStore.map.keys()]).not.toContain(
      `walletConnect:${SESSION_KEY}`,
    );
  });
});
