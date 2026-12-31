import RNRestart from 'react-native-restart';
import {persistor, store} from 'redux/store';
import {wipeAllLocalData} from 'redux/storage/wipe';
import {resetWallet} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {syncScheduledPaymentNotifications} from 'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice';
import {
  deleteAlertsForUserThunk,
  getAlertOwnerIds,
} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {getNotificationAlerts} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSelector';
import {disconnectAllWalletConnectSessions} from 'dok-wallet-blockchain-networks/service/walletconnect';
import googleDrive from 'utils/googleDriveBackup';
import {logoutOneSignal} from 'utils/onesignal';
import {
  addPendingAlertOwners,
  removePendingAlertOwners,
} from 'utils/pendingAlertDeletion';
import {addBreadcrumb, captureError} from 'services/logger';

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
 * Deletes the account's transaction notifications on the server. What the
 * server did not confirm in time stays noted, and every start asks for it again
 * (utils/pendingAlertDeletion).
 */
const deleteAlerts = async dispatch => {
  const idsBefore = getAlertOwnerIds(store.getState());
  addPendingAlertOwners(idsBefore);
  const result = await withTimeout(
    dispatch(deleteAlertsForUserThunk()),
    WAIT_FOR_NETWORK_MS,
  );
  // Read again: the alerts may have moved to their own owner id meanwhile.
  const ownerIds = [...idsBefore, ...getAlertOwnerIds(store.getState())];
  if (result && deleteAlertsForUserThunk.fulfilled.match(result)) {
    removePendingAlertOwners(ownerIds);
  } else {
    addPendingAlertOwners(ownerIds);
  }
};

/**
 * Removes the account from this device: "Delete all data", "Delete
 * Account" and "Forgot password" all end here, so none of them leaves data
 * for the next account. Network steps (alerts, dApp sessions) are best
 * effort and wait a few seconds at most; the local wipe always runs, and
 * the app restarts on the start screen. Asked again while it runs, it is the
 * same wipe.
 */
let running = null;
export const wipeAccountAndRestart = args => {
  running ??= wipeAndRestart(args).finally(() => {
    running = null;
  });
  return running;
};

const wipeAndRestart = async ({dispatch, reason}) => {
  addBreadcrumb('wallet', 'reset', {reason});
  // Read before the list is emptied.
  const isOneSignalInUse = getNotificationAlerts(store.getState()).length > 0;
  // Needs the install id, so it runs before anything is cleared.
  await bestEffort('alerts', () => deleteAlerts(dispatch));
  await bestEffort('walletconnect', () =>
    disconnectAllWalletConnectSessions({timeoutMs: WAIT_FOR_NETWORK_MS}),
  );
  dispatch(resetWallet());
  // resetWallet removed every scheduled payment: cancel their reminders.
  await bestEffort('scheduled_payments', () =>
    dispatch(syncScheduledPaymentNotifications()),
  );
  await bestEffort('onesignal', () =>
    logoutOneSignal({isInUse: isOneSignalInUse}),
  );
  await bestEffort('google_sign_out', () => googleDrive.googleSignOut());
  // Redux keys, the MMKV file and its key, the vault, the legacy blob and
  // WalletConnect's storage. Failures are reported inside.
  await wipeAllLocalData({persistor}).catch(() => {});
  RNRestart.restart();
};
