// "Delete all data" / wallet reset. Replaces the bare `persistor.purge()`:
// the purge only clears redux-persist's keys, it never removed the secure
// items (defect D4) and would leave an encrypted MMKV file whose key is gone.
//
// Order: purge (stop the persistoid writing) → vault → MMKV file → its key →
// count of wrong passwords on the restore screen → legacy blob → WalletConnect storage → Lightning connections and their data
// → ids of the app check → error-report choice. Each step is independent so a
// failure in one still lets the rest run; errors are collected and the first
// is rethrown at the end.
import {deleteMMKV, existsMMKV} from 'react-native-mmkv';
import {deleteItem} from 'react-native-sensitive-info';
import {clearRestoreAttempts} from 'security/restoreAttempts';
import * as secureStore from 'security/secureStore';
import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {
  addBreadcrumb,
  captureError,
  clearErrorReportingChoice,
} from 'services/logger';
import {Platform} from 'react-native';
import {exists, unlink} from 'react-native-fs';
import {clearIntegrityRegistration} from 'utils/apiIntegrity';
import {clearLegacySecureStorage} from 'myWallet/wallet.service';
import {
  disconnectAllLightning,
  removeLightningStorage,
} from 'myWallet/lightningSessions';
import {
  STATE_MMKV_ID,
  STORAGE_KEYS,
  UNREADABLE_STATE_DIR,
  resetBootstrap,
} from './bootstrap';
import AsyncStorage from '@react-native-async-storage/async-storage';

// WalletConnect keeps its sessions and pairings in AsyncStorage under this
// prefix; left behind they would come back for the next account.
const WALLET_CONNECT_STORAGE_PREFIX = 'wc@2';

export const removeWalletConnectStorage = async () => {
  const keys = await AsyncStorage.getAllKeys();
  const ours = (keys || []).filter(key =>
    key.startsWith(WALLET_CONNECT_STORAGE_PREFIX),
  );
  if (ours.length) {
    await AsyncStorage.multiRemove(ours);
  }
};

// The pre-vault single blob written by redux-persist-sensitive-storage.
export const LEGACY_ROOT_KEY = `persist:${process.env.REDUX_KEY}`;
export const LEGACY_KEYCHAIN_SERVICE = process.env.REDUX_KEYCHAIN_NAME;
// Pre-RNSI-5 Android builds: plain SharedPreferences file holding the blob.
export const LEGACY_SHARED_PREFERENCES =
  process.env.REDUX_SHARED_PREFERENCE_NAME;

// Both legacy locations. deleteItem resolves false for a missing item (the
// normal case after finalisation) and never throws for one. The two removals
// are independent: a Keystore failure on the secure-store item must not leave
// the plaintext pre-RNSI-5 SharedPreferences blob behind, so both are always
// attempted and the first failure is rethrown afterwards.
export const removeLegacyRootBlob = async () => {
  const results = await Promise.allSettled([
    deleteItem(LEGACY_ROOT_KEY, {service: LEGACY_KEYCHAIN_SERVICE}),
    Platform.OS === 'android' && LEGACY_SHARED_PREFERENCES
      ? clearLegacySecureStorage(LEGACY_SHARED_PREFERENCES)
      : Promise.resolve(),
  ]);
  const failed = results.find(result => result.status === 'rejected');
  if (failed) {
    throw failed.reason;
  }
};

export const wipeAllLocalData = async ({persistor} = {}) => {
  const errors = [];
  const attempt = async (step, fn) => {
    try {
      await fn();
    } catch (error) {
      errors.push(error);
      captureError(error, {tags: {area: 'storage', op: 'wipe', step}});
    }
  };

  await attempt('purge', async () => {
    if (persistor) {
      await persistor.purge();
    }
  });
  await attempt('vault', () => vault.destroy());
  await attempt('mmkv', async () => {
    resetBootstrap();
    if (existsMMKV(STATE_MMKV_ID)) {
      deleteMMKV(STATE_MMKV_ID);
    }
  });
  // Older state files that could not be read were set aside there.
  await attempt('mmkvUnreadable', async () => {
    if (await exists(UNREADABLE_STATE_DIR)) {
      await unlink(UNREADABLE_STATE_DIR);
    }
  });
  await attempt('mmkvKey', () => secureStore.remove(STORAGE_KEYS.mmkvKey));
  await attempt('restoreAttempts', clearRestoreAttempts);
  await attempt('legacy', removeLegacyRootBlob);
  await attempt('walletConnect', removeWalletConnectStorage);
  // The Lightning SDK keeps its own data on the device; it is closed first.
  await attempt('lightning', async () => {
    await disconnectAllLightning();
    await removeLightningStorage();
  });
  await attempt('appCheck', clearIntegrityRegistration);
  // The plain copy index.js reads to start Sentry before the store opens.
  await attempt('errorReporting', clearErrorReportingChoice);

  addBreadcrumb('storage', 'storage.wiped', {errors: errors.length}, 'info');
  if (errors.length) {
    throw errors[0];
  }
};
