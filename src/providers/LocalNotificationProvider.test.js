/**
 * "Send now" and a reminder tap fill the form with the scheduled payment in
 * its own coin, whatever the user opened while that coin was refreshed.
 *
 *   npx jest src/providers
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {MainNavigation} from 'utils/navigation';
import {updateCurrentTransferData} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import {
  refreshCurrentCoin,
  setCurrentCoin,
  setCurrentWalletClientId,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {
  LocalNotificationContext,
  LocalNotificationProvider,
} from 'providers/LocalNotificationProvider';

const coin = (_id, symbol, extra) => ({
  _id,
  symbol,
  chain_name: 'ethereum',
  type: 'token',
  isInWallet: true,
  address: '0xme',
  contractAddress: `0x${_id}`,
  totalAmount: '900',
  ...extra,
});
const USDT = coin('usdt', 'USDT');
const DAI = coin('dai', 'DAI');
const PAYMENT = {
  id: 'p1',
  chain: 'ethereum',
  asset: {symbol: 'USDT', contractAddress: '0xusdt'},
  recipientAddress: '0xto',
  amount: '500',
};
const mockWalletState = {};
let mockDuringRefresh;

jest.mock('redux/store', () => ({
  store: {
    getState: () => ({
      ...mockWalletState,
      schedulePayment: {scheduledPayments: {w1: [mockWalletState.payment]}},
    }),
    dispatch: action => action,
  },
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    isWalletHiddenAndLocked: wallet => !!wallet.isHidden,
    selectAllWallets: state => state.wallets,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: jest.fn(() => ({
    unwrap: async () => mockDuringRefresh?.(),
  })),
  setCurrentCoin: jest.fn(),
  setCurrentWalletClientId: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({
    calculateEstimateFee: jest.fn(),
    updateCurrentTransferData: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/exchange/exchangeSlice',
  () => ({setExchangeSuccess: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/extraData/extraDataSlice',
  () => ({setRouteStateData: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice',
  () => ({
    deleteHiddenWalletsScheduledPayments: jest.fn(),
    pruneExpiredScheduledPayments: jest.fn(),
    syncScheduledPaymentNotifications: jest.fn(),
  }),
);
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    onForegroundEvent: () => () => {},
    getInitialNotification: async () => null,
  },
  EventType: {PRESS: 1},
}));
jest.mock('utils/navigation', () => ({
  MainNavigation: {reset: jest.fn(), isSignedOut: jest.fn()},
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/scheduleRecurrence', () => ({getOccurrenceToOpen: () => 1}));
jest.mock('utils/asyncStorage', () => ({
  getAsyncStorageData: async () => null,
  removeAsyncStorageData: async () => {},
}));
jest.mock('utils/scheduledPaymentNotifications', () => ({
  SCHEDULED_PAYMENT_NOTIFICATION_TYPE: 'scheduled_payment',
  SCHEDULED_PAYMENT_BACKGROUND_PRESS_STORAGE_KEY: 'press',
  requestLocalNotificationPermission: jest.fn(),
}));
jest.mock('services/logger', () => ({captureError: jest.fn()}));

let handler;
const Reader = () => {
  handler = React.useContext(LocalNotificationContext);
  return null;
};
let screen;
beforeEach(async () => {
  jest.clearAllMocks();
  mockDuringRefresh = undefined;
  mockWalletState.wallets = [{clientId: 'w1', coins: [DAI, USDT]}];
  mockWalletState.payment = PAYMENT;
  await act(async () => {
    screen = TestRenderer.create(
      <LocalNotificationProvider>
        <Reader />
      </LocalNotificationProvider>,
    );
  });
});
afterEach(() => act(() => screen.unmount()));
const sendNow = () =>
  act(async () =>
    handler.handleScheduledPaymentNotificationData({
      walletClientId: 'w1',
      scheduledPaymentId: 'p1',
      sendNow: true,
    }),
  );
const openedPage = () => MainNavigation.reset.mock.lastCall[0].routes.at(-1);

it('pays in the coin of the payment, with its new balance', async () => {
  const fresh = {...USDT, totalAmount: '700'};
  mockDuringRefresh = () => {
    mockWalletState.wallets = [{clientId: 'w1', coins: [DAI, fresh]}];
    setCurrentCoin.mockClear();
    setCurrentWalletClientId.mockClear();
  };
  await sendNow();
  expect(refreshCurrentCoin).toHaveBeenCalledWith({
    currentCoin: USDT,
    walletClientId: 'w1',
  });
  expect(updateCurrentTransferData.mock.lastCall[0]).toMatchObject({
    currentCoin: fresh,
    amount: '500',
    toAddress: '0xto',
  });
  // Another coin or wallet may be open by now: these are opened again.
  expect(setCurrentWalletClientId).toHaveBeenCalledWith('w1');
  expect(setCurrentCoin).toHaveBeenCalledWith('usdt');
  expect(openedPage().name).toBe('Transfer');
});

it('says so when the coin was switched off meanwhile', async () => {
  mockDuringRefresh = () => {
    mockWalletState.wallets = [
      {clientId: 'w1', coins: [DAI, {...USDT, isInWallet: false}]},
    ];
  };
  await sendNow();
  expect(updateCurrentTransferData).not.toHaveBeenCalled();
  expect(openedPage()).toMatchObject({
    name: 'ViewSchedulePayment',
    params: {notice: 'coin_missing', noticeSymbol: 'USDT'},
  });
});

it.each([
  ['hidden', () => [{clientId: 'w1', coins: [USDT], isHidden: true}]],
  ['deleted', () => []],
])('opens no payment of a wallet that was %s meanwhile', async (_, wallets) => {
  mockDuringRefresh = () => {
    mockWalletState.wallets = wallets();
  };
  await sendNow();
  expect(updateCurrentTransferData).not.toHaveBeenCalled();
  expect(openedPage().name).toBe('Sidebar');
});

it.each([
  ['a logout meanwhile', false, 0],
  ['a start from the reminder', true, 1],
])('the sign-in page after %s', async (_, wasSignedOut, resets) => {
  MainNavigation.isSignedOut.mockReturnValue(wasSignedOut);
  mockDuringRefresh = () => MainNavigation.isSignedOut.mockReturnValue(true);
  await sendNow();
  expect(MainNavigation.reset).toHaveBeenCalledTimes(resets);
  MainNavigation.isSignedOut.mockReturnValue(false);
});
