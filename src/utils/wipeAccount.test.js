/**
 * Every way to remove the account runs the same full wipe, and the local
 * wipe and restart always happen, even when the network steps fail.
 *
 *   npx jest src/utils/wipeAccount.test.js
 */
const mockCalls = [];
const mockStep = name =>
  jest.fn(async () => {
    mockCalls.push(name);
  });

jest.mock('react-native-restart', () => ({
  __esModule: true,
  default: {restart: jest.fn(() => mockCalls.push('restart'))},
}));
jest.mock('redux/store', () => ({persistor: {}}));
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
  () => ({deleteAlertsForUserThunk: () => ({type: 'deleteAlerts'})}),
);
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
  setUserContext: jest.fn(),
}));

import {wipeAccountAndRestart} from 'utils/wipeAccount';
import {wipeAllLocalData} from 'redux/storage/wipe';
import {disconnectAllWalletConnectSessions} from 'dok-wallet-blockchain-networks/service/walletconnect';
import googleDrive from 'utils/googleDriveBackup';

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
});
