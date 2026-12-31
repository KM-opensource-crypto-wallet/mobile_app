/**
 * Every way to remove the account runs the same full wipe, and the local
 * wipe and restart always happen, even when the network steps fail.
 *
 *   npx jest src/utils/wipeAccount.test.js
 */
const mockCalls = [];
let mockStoreState = {};
const mockStep = name =>
  jest.fn(async () => {
    mockCalls.push(name);
  });

jest.mock('react-native-restart', () => ({
  __esModule: true,
  default: {restart: jest.fn(() => mockCalls.push('restart'))},
}));
jest.mock('redux/store', () => ({
  persistor: {},
  store: {getState: () => mockStoreState},
}));
jest.mock('redux/storage/wipe', () => ({
  wipeAllLocalData: jest.fn(async () => {
    mockCalls.push('wipeAllLocalData');
  }),
}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  resetWallet: () => ({type: 'wallets/resetWallet'}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice',
  () => ({
    syncScheduledPaymentNotifications: () => ({type: 'syncReminders'}),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice',
  () => {
    const deleteAlertsForUserThunk = () => ({type: 'deleteAlerts'});
    deleteAlertsForUserThunk.fulfilled = {
      match: action => action.type === 'deleteAlerts/fulfilled',
    };
    return {deleteAlertsForUserThunk, getAlertOwnerIds: () => ['owner-1']};
  },
);
jest.mock('dok-wallet-blockchain-networks/service/dokApi', () => ({
  deleteSubscriptionsBulk: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({
  disconnectAllWalletConnectSessions: jest.fn(async () => {
    mockCalls.push('disconnectWalletConnect');
  }),
}));
jest.mock('utils/googleDriveBackup', () => ({
  __esModule: true,
  default: {
    googleSignOut: jest.fn(async () => {
      mockCalls.push('googleSignOut');
    }),
  },
}));
jest.mock('utils/onesignal', () => ({
  logoutOneSignal: jest.fn(() => mockCalls.push('logoutOneSignal')),
}));
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
}));

import {wipeAccountAndRestart} from 'utils/wipeAccount';
import {logoutOneSignal} from 'utils/onesignal';
import {wipeAllLocalData} from 'redux/storage/wipe';
import {disconnectAllWalletConnectSessions} from 'dok-wallet-blockchain-networks/service/walletconnect';
import googleDrive from 'utils/googleDriveBackup';
import {retryPendingAlertDeletions} from 'utils/pendingAlertDeletion';
import {deleteSubscriptionsBulk} from 'dok-wallet-blockchain-networks/service/dokApi';

const dispatch = jest.fn(action => {
  mockCalls.push(action.type);
  return Promise.resolve();
});

describe('wipeAccountAndRestart', () => {
  beforeEach(() => {
    mockCalls.length = 0;
    jest.clearAllMocks();
  });

  it('runs every step, the local wipe last and then the restart', async () => {
    await wipeAccountAndRestart({dispatch, reason: 'Delete Account'});
    expect(mockCalls).toEqual([
      'deleteAlerts',
      'disconnectWalletConnect',
      'wallets/resetWallet',
      'syncReminders',
      'logoutOneSignal',
      'googleSignOut',
      'wipeAllLocalData',
      'restart',
    ]);
  });

  // The list is empty after the reset, so it is read before.
  it.each([
    [[{id: 'a'}], true],
    [[], false],
  ])(
    'tells OneSignal whether the account used it (%j)',
    async (notificationAlerts, isInUse) => {
      mockStoreState = {notificationAlerts: {notificationAlerts}};
      await wipeAccountAndRestart({
        dispatch: action => {
          if (action.type === 'wallets/resetWallet') {
            mockStoreState = {};
          }
          return dispatch(action);
        },
        reason: 'Delete Account',
      });
      expect(logoutOneSignal).toHaveBeenCalledWith({isInUse});
    },
  );

  it('still wipes and restarts when the network steps fail', async () => {
    disconnectAllWalletConnectSessions.mockRejectedValueOnce(
      new Error('offline'),
    );
    googleDrive.googleSignOut.mockRejectedValueOnce(new Error('offline'));
    wipeAllLocalData.mockRejectedValueOnce(new Error('one step failed'));
    await wipeAccountAndRestart({dispatch, reason: 'Forgot'});
    expect(mockCalls).toContain('wallets/resetWallet');
    expect(mockCalls.at(-1)).toBe('restart');
  });

  it('asked twice at the same time, it is one wipe; later it runs again', async () => {
    const wipe = () => wipeAccountAndRestart({dispatch, reason: 'Forgot'});
    await Promise.all([wipe(), wipe()]);
    const count = () => mockCalls.filter(call => call === 'restart').length;
    expect(count()).toBe(1);
    await wipe();
    expect(count()).toBe(2);
  });

  it('does not wait long for a slow alerts request', async () => {
    jest.useFakeTimers();
    const slow = jest.fn(() => new Promise(() => {}));
    const done = wipeAccountAndRestart({
      dispatch: action =>
        action.type === 'deleteAlerts' ? slow() : dispatch(action),
      reason: 'delete_all_data',
    });
    await jest.advanceTimersByTimeAsync(5000);
    await done;
    jest.useRealTimers();
    expect(mockCalls.at(-1)).toBe('restart');
  });

  describe('transaction notifications the server did not delete', () => {
    const wipe = deleteAnswer =>
      wipeAccountAndRestart({
        dispatch: action =>
          action.type === 'deleteAlerts' ? deleteAnswer() : dispatch(action),
        reason: 'delete_all_data',
      });
    // Rejects while alerts are left (utils/pendingAlertDeletion.test.js).
    const start = () =>
      retryPendingAlertDeletions(['owner-of-new-account']).catch(() => {});

    beforeEach(() => {
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      deleteSubscriptionsBulk.mockReset();
    });
    afterEach(() => jest.restoreAllMocks());

    it('are asked for at every start until the server confirms', async () => {
      await wipe(async () => ({type: 'deleteAlerts/rejected'}));
      deleteSubscriptionsBulk.mockRejectedValueOnce(new Error('offline'));
      await start();
      deleteSubscriptionsBulk.mockResolvedValue({status: 200});
      await start();
      await start();
      expect(deleteSubscriptionsBulk.mock.calls).toEqual([
        [{userId: 'owner-1'}],
        [{userId: 'owner-1'}],
      ]);
    });

    it('are not asked for again when the server confirmed', async () => {
      await wipe(async () => ({type: 'deleteAlerts/fulfilled'}));
      await start();
      expect(deleteSubscriptionsBulk).not.toHaveBeenCalled();
    });

    it('stay when the account is still on the device', async () => {
      await wipe(async () => ({type: 'deleteAlerts/rejected'}));
      await retryPendingAlertDeletions(['owner-1']);
      await start();
      expect(deleteSubscriptionsBulk).not.toHaveBeenCalled();
    });
  });
});
