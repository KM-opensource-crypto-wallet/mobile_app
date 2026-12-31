/**
 * The smallest amount of a notification is worked out in dollars, whatever
 * currency the user chose, and what the user typed stays when the wallets are
 * refreshed. A change the server refused is not shown as done.
 *
 *   npx jest src/screens/main/Settings/AddNotificationAlert
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {getPrice} from 'dok-wallet-blockchain-networks/service/coinMarketCap';
import {updateAlertThunk} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {showToast} from 'utils/toast';
import {initOneSignal, stopOneSignal} from 'utils/onesignal';
import ConfigureAlert from './Step4ConfigureAlert';

const mockEth = {
  _id: 'eth',
  symbol: 'ETH',
  name: 'Ethereum',
  chain_name: 'ethereum',
  type: 'coin',
  decimal: 18,
  isInWallet: true,
  currencyRate: '200000',
};
let mockWallets;
let mockCurrency;
let mockSave;
let mockAlerts;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => () => ({unwrap: () => mockSave()}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectAllWallets: () => mockWallets,
    isWalletHiddenAndLocked: () => false,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSelector',
  () => ({getNotificationAlerts: () => mockAlerts}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice',
  () => ({
    ...jest.requireActual(
      'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice',
    ),
    createCustomAlert: jest.fn(),
    deleteAlertThunk: jest.fn(),
    updateAlertThunk: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => mockCurrency}),
);
jest.mock('dok-wallet-blockchain-networks/service/coinMarketCap', () => ({
  getPrice: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/service/bitcoinHdAddress', () => ({
  getVisibleDeriveAddresses: () => [],
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/onesignal', () => ({
  initOneSignal: jest.fn(async () => 'player'),
  stopOneSignal: jest.fn(),
}));
jest.mock('components/NotificationConfigStep', () => 'Form');
jest.mock('components/NotificationCoinPickerModal', () => 'Picker');
jest.mock('components/NotificationAmountWarningModal', () => 'Warning');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

let screen;
const wallets = coin => [
  {clientId: 'w', walletName: 'Main', coins: [{...mockEth, ...coin}]},
];
const navigation = {dispatch: jest.fn(), navigate: jest.fn()};
const element = params => (
  <ConfigureAlert navigation={navigation} route={{params}} />
);
const open = async params => {
  await act(async () => {
    screen = TestRenderer.create(element(params));
  });
};
const form = () => screen.root.findByType('Form').props;
const NEW = {
  walletClientId: 'w',
  selectedCoinKeysArr: ['w_eth'],
  configCoinKey: 'w_eth',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWallets = wallets();
  mockCurrency = 'INR';
  mockAlerts = [];
  mockSave = async () => {};
  getPrice.mockResolvedValue({ETH: 2500});
});
afterEach(() => act(() => screen.unmount()));

it('starts with ten dollars, not ten of the chosen currency', async () => {
  await open(NEW);
  expect(getPrice).toHaveBeenCalledWith('ETH', 'USD');
  expect(Number(form().currentMinAmount)).toBe(0.004);
  expect(form().isBelowThreshold).toBe(false);
  act(() => form().onMinAmountChange('0.001'));
  expect(form().currentMinAmount).toBe('0.001');
  expect(form().isBelowThreshold).toBe(true);
});

it('asks for no price when the user has dollars', async () => {
  mockCurrency = 'USD';
  mockWallets = wallets({currencyRate: '2500'});
  await open(NEW);
  expect(getPrice).not.toHaveBeenCalled();
  expect(Number(form().currentMinAmount)).toBe(0.004);
});

it('leaves the amount empty while no dollar price is known', async () => {
  getPrice.mockResolvedValue({});
  await open(NEW);
  expect(form().currentMinAmount).toBe('');
  expect(form().isBelowThreshold).toBe(false);
});

const ALERT = {
  id: 'a',
  backendId: 'a',
  walletClientId: 'w',
  coinId: 'eth',
  wallet: '0x1',
  minAmount: 0.0000005,
  notifyOnReceive: true,
  notifyOnSend: false,
};

it('keeps what the user typed when the wallets are refreshed', async () => {
  await open({alert: ALERT});
  expect(form().currentMinAmount).toBe('0.0000005');
  act(() => form().onMinAmountChange('2'));
  act(() => form().onSendChange(true));
  mockWallets = wallets({currencyRate: '210000'});
  await act(async () => screen.update(element({alert: ALERT})));
  expect(form().currentMinAmount).toBe('2');
  expect(form().notifyOnSend).toBe(true);
});

it('says why the server did not take a change', async () => {
  await open({alert: {...ALERT, minAmount: 5}});
  mockSave = async () => {
    throw 'Subscription not found';
  };
  await act(async () => form().onSubmit());
  expect(updateAlertThunk.mock.lastCall[0].payload.minAmount).toBe('5');
  expect(showToast).toHaveBeenCalledWith({
    type: 'errorToast',
    title: 'Failed to update alert',
    message: 'Subscription not found',
  });
  expect(navigation.dispatch).not.toHaveBeenCalled();
});

it('says that the coin of an alert is gone', async () => {
  await open({alert: {...ALERT, coinId: 'gone'}});
  await act(async () => form().onSubmit());
  expect(updateAlertThunk).not.toHaveBeenCalled();
  expect(showToast.mock.lastCall[0].title).toBe('Coin not found');
});

it('finds the coin of an alert again that was added later', async () => {
  await open({
    alert: {
      ...ALERT,
      minAmount: 5,
      coinId: null,
      coinSymbol: 'ETH',
      chainName: 'ethereum',
      coinType: 'coin',
    },
  });
  await act(async () => form().onSubmit());
  expect(updateAlertThunk.mock.lastCall[0].payload.coinId).toBe('eth');
});

it('reads "1,5" as 1.5', async () => {
  await open(NEW);
  act(() => form().onMinAmountChange('1,5'));
  expect(form().currentMinAmount).toBe('1.5');
});

describe('OneSignal, started to save a notification', () => {
  const save = async () => {
    await open(NEW);
    await act(async () => form().onSubmit());
  };

  it('stays for the first one that was saved', async () => {
    await save();
    expect(showToast.mock.lastCall[0].title).toBe('1 alert created');
    expect(stopOneSignal).not.toHaveBeenCalled();
  });

  it('stops again when the first one was not saved', async () => {
    mockSave = async () => {
      throw new Error('offline');
    };
    await save();
    expect(stopOneSignal).toHaveBeenCalledTimes(1);
  });

  it('asks the server for nothing without the id of OneSignal', async () => {
    mockSave = jest.fn();
    initOneSignal.mockResolvedValueOnce(null);
    await save();
    expect(mockSave).not.toHaveBeenCalled();
    expect(showToast.mock.lastCall[0]).toMatchObject({
      type: 'errorToast',
      title: 'No alerts created',
      message: expect.stringContaining('could not be switched on'),
    });
    expect(stopOneSignal).toHaveBeenCalledTimes(1);
  });

  it('stays when there are others', async () => {
    mockAlerts = [ALERT];
    mockSave = async () => {
      throw new Error('offline');
    };
    await save();
    expect(stopOneSignal).not.toHaveBeenCalled();
  });
});
