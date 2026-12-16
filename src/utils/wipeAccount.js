import RNRestart from 'react-native-restart';
import {persistor} from 'redux/store';
import {wipeAllLocalData} from 'redux/storage/wipe';
import {resetWallet} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {syncScheduledPaymentNotifications} from 'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice';
import {deleteAlertsForUserThunk} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {disconnectAllWalletConnectSessions} from 'dok-wallet-blockchain-networks/service/walletconnect';
import googleDrive from 'utils/googleDriveBackup';
import {logoutOneSignal} from 'utils/onesignal';
import {addBreadcrumb, captureError, setUserContext} from 'services/logger';

const WAIT_FOR_NETWORK_MS = 5000;

const withTimeout = (promise, ms) => {
  let timer;
  return Promise.race([
    Promise.resolve(promise).catch(() => {}),
    new Promise(resolve => {
      timer = setTimeout(resolve, ms);
    }),
  ]).finally(() => clearTimeout(timer));
};

const bestEffort = async (op, task) => {
  try {
    await task();
  } catch (error) {
    captureError(error, {level: 'warning', tags: {area: 'wipe', op}});
  }
};

/**
 * Removes the account from this device: "Delete all data", "Delete
 * Account" and "Forgot password" all end here, so none of them leaves data
 * for the next account. Network steps (alerts, dApp sessions) are best
 * effort and wait a few seconds at most; the local wipe always runs, and
 * the app restarts on the start screen.
 */
export const wipeAccountAndRestart = async ({dispatch, reason}) => {
  addBreadcrumb('wallet', 'reset', {reason});
  // Needs the install id, so it runs before anything is cleared.
  await withTimeout(dispatch(deleteAlertsForUserThunk()), WAIT_FOR_NETWORK_MS);
  await bestEffort('walletconnect', () =>
    disconnectAllWalletConnectSessions({timeoutMs: WAIT_FOR_NETWORK_MS}),
  );
  // The install id is about to be discarded; stop attributing events.
  setUserContext(null);
  dispatch(resetWallet());
  // resetWallet removed every scheduled payment: cancel their reminders.
  await bestEffort('scheduled_payments', () =>
    dispatch(syncScheduledPaymentNotifications()),
  );
  await bestEffort('onesignal', async () => logoutOneSignal());
  await bestEffort('google_sign_out', () => googleDrive.googleSignOut());
  // Redux keys, the MMKV file and its key, the vault, the legacy blob and
  // WalletConnect's storage. Failures are reported inside.
  await wipeAllLocalData({persistor}).catch(() => {});
  RNRestart.restart();
};
