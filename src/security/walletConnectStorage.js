// Mobile `security/walletConnectStorage`: WalletConnect's pairings, sessions and
// their keys live in the encrypted MMKV state store (its key is in the secure
// store). Entries of older versions are moved over from AsyncStorage once; see
// dok-wallet-blockchain-networks/service/walletConnectStore.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  WALLET_CONNECT_PREFIX,
  openWalletConnectStore,
} from 'dok-wallet-blockchain-networks/service/walletConnectStore';
import {getStateStore, isStorageReady} from 'redux/storage/bootstrap';

// WalletConnect starts after the state store is open. It is closed again only
// by "delete all data", and then nothing may be written (that would create a
// new store in the middle of the wipe).
const write = fn => {
  if (isStorageReady()) {
    fn(getStateStore());
  }
};

const store = {
  get: async key => getStateStore().getString(key) ?? null,
  set: async (key, value) => write(mmkv => mmkv.set(key, value)),
  setDurable: async (key, value) => getStateStore().set(key, value),
  remove: async key => write(mmkv => mmkv.remove(key)),
  keys: async () => getStateStore().getAllKeys(),
};

const legacy = {
  get: key => AsyncStorage.getItem(key),
  remove: key => AsyncStorage.removeItem(key),
  keys: () => AsyncStorage.getAllKeys(),
};

export const openWalletConnectStorage = () =>
  openWalletConnectStore({store, legacy});

/** Removes what is left when no wallet has a connected site any more. */
export const clearWalletConnectStorage = async () => {
  try {
    const oldKeys = (await legacy.keys()).filter(key => key.startsWith('wc@2'));
    if (oldKeys.length) {
      await AsyncStorage.multiRemove(oldKeys);
    }
    for (const key of await store.keys()) {
      if (key.startsWith(`${WALLET_CONNECT_PREFIX}wc@2`)) {
        await store.remove(key);
      }
    }
  } catch (e) {
    console.error('error in clearWalletConnectStorage');
  }
};
