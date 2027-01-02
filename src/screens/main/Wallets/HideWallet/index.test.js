/**
 * Hiding a wallet: its notifications are deleted on the server also when the
 * phone does not know of any, and a wallet that could not be hidden says so.
 *
 *   npx jest src/screens/main/Wallets/HideWallet
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {KeyboardAvoidingView, Text, TouchableOpacity} from 'react-native';
import {
  deleteAlertsForWalletThunk,
  fetchSubscriptionsThunk,
} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {hideWalletWithCode} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {showToast} from 'utils/toast';
import {MainNavigation} from 'utils/navigation';
import HideWallet from '.';

let mockWallets;
const WALLETS = [
  {clientId: 'w', walletName: 'Savings'},
  {clientId: 'p', walletName: 'Public'},
];
// A thunk is the promise factory itself here.
jest.mock('react-redux', () => ({
  useDispatch: () => run => {
    const promise = Promise.resolve(typeof run === 'function' ? run() : run);
    promise.unwrap = async () => {
      const action = await promise;
      if (action?.error) {
        throw action.error;
      }
      return action?.payload;
    };
    return promise;
  },
  useSelector: selector => selector(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectAllWallets: () => mockWallets,
    selectVisibleWalletNames: () => ['Savings', 'Public'],
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSelectors',
  () => ({selectScheduledPaymentsByClientId: () => null}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice',
  () => ({deleteScheduledPaymentsForWallet: jest.fn()}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  RELOCK_OPTIONS: {
    RELAUNCH: 'relaunch',
    BACKGROUND: 'background',
    MANUAL: 'manual',
  },
  clearWalletHideSettings: jest.fn(),
  findSecretCodeProblem: async () => null,
  setWalletHideSettings: jest.fn(),
  hideWalletWithCode: jest.fn(),
}));
let mockAlerts = [];
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSelector',
  () => ({getNotificationAlerts: () => mockAlerts}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice',
  () => ({
    deleteAlertsForWalletThunk: jest.fn(),
    fetchSubscriptionsThunk: Object.assign(jest.fn(), {
      fulfilled: {match: action => action?.type === 'fulfilled'},
    }),
  }),
);
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('redux/store', () => ({store: {getState: () => ({})}}));
jest.mock('utils/hideWallet', () => ({
  generateSecretCodeSalt: () => 'salt',
  hashSecretCode: async () => 'hash',
  isSecretCodeFormatValid: () => true,
  secretCodeMatchesWalletName: () => false,
}));
jest.mock('hooks/usePreventScreenshot', () => ({
  usePreventScreenshot: jest.fn(),
}));
jest.mock(
  'react-native-paper/lib/module/components/Switch/Switch',
  () => 'Switch',
);
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'TextInput',
);
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('components/DokRadioButton', () => 'Radio');
jest.mock('components/ModalHideWalletConfirm', () => 'ConfirmModal');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'SafeArea'}));
jest.mock('hooks/useKeyboardOffset', () => ({useKeyboardOffset: () => 113}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const onRoute = name =>
  MainNavigation.setNavigationObject({getCurrentRoute: () => ({name})});

let screen;
const navigation = {
  setOptions: jest.fn(),
  goBack: jest.fn(),
  reset: jest.fn(),
};
const hide = async () => {
  await act(async () => {
    screen = TestRenderer.create(
      <HideWallet
        navigation={navigation}
        route={{params: {walletClientId: 'w'}}}
      />,
    );
  });
  const {root} = screen;
  // Where the page starts, else the keyboard covers "Save".
  expect(root.findByType(KeyboardAvoidingView).props).toMatchObject({
    keyboardVerticalOffset: 113,
  });
  await act(async () =>
    root.findAllByType('Switch')[0].props.onValueChange(true),
  );
  await act(async () =>
    root.findByType('TextInput').props.onChangeText('Code_12345'),
  );
  const save = root
    .findAllByType(TouchableOpacity)
    .find(item =>
      item.findAllByType(Text).some(({props}) => /^Save/.test(props.children)),
    );
  await act(async () => save.props.onPress());
  const modal = root.findByType('ConfirmModal');
  expect(modal.props.visible).toBe(true);
  await act(async () => modal.props.onConfirm());
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWallets = WALLETS;
  mockAlerts = [];
  jest.spyOn(console, 'error').mockImplementation(() => {});
  hideWalletWithCode.mockReturnValue({payload: true});
  deleteAlertsForWalletThunk.mockReturnValue({payload: {deletedCount: 0}});
});
afterEach(() => act(() => screen.unmount()));

it.each([
  ['was not read', 'rejected', 1],
  ['was read and is empty', 'fulfilled', 0],
])(
  'deletes the notifications on the server when the list %s: %s',
  async (_, type, calls) => {
    fetchSubscriptionsThunk.mockReturnValue({type});
    await hide();
    expect(hideWalletWithCode).toHaveBeenCalledTimes(1);
    expect(deleteAlertsForWalletThunk).toHaveBeenCalledTimes(calls);
    expect(navigation.reset).toHaveBeenCalledTimes(1);
  },
);

it('says that the wallet was not hidden', async () => {
  fetchSubscriptionsThunk.mockReturnValue({type: 'fulfilled'});
  hideWalletWithCode.mockReturnValue({error: new Error('vault is busy')});
  await hide();
  expect(showToast.mock.lastCall[0].title).toBe('Wallet not hidden');
  expect(navigation.reset).not.toHaveBeenCalled();
});

it('deletes the notifications also when the list arrives while it saves', async () => {
  let answer;
  fetchSubscriptionsThunk.mockReturnValue(
    new Promise(resolve => (answer = resolve)),
  );
  hideWalletWithCode.mockImplementation(async () => {
    answer({type: 'fulfilled'});
    await new Promise(resolve => setImmediate(resolve));
    return {payload: true};
  });
  await hide();
  await act(async () => new Promise(resolve => setImmediate(resolve)));
  expect(deleteAlertsForWalletThunk).toHaveBeenCalledTimes(1);
});

it.each([
  [[], 'warningToast', 'Notifications may still arrive'],
  [[{id: 'a', walletClientId: 'w'}], 'errorToast', '1 alert not synced'],
])(
  'names only the notifications it knows of (%#)',
  async (alerts, type, title) => {
    mockAlerts = alerts;
    fetchSubscriptionsThunk.mockReturnValue({type: 'rejected'});
    deleteAlertsForWalletThunk.mockReturnValue({error: new Error('offline')});
    await hide();
    expect(showToast.mock.lastCall[0]).toMatchObject({type, title});
    expect(navigation.reset).toHaveBeenCalledTimes(1);
  },
);

it('leaves when the wallet hid itself with its old code meanwhile', async () => {
  fetchSubscriptionsThunk.mockReturnValue({type: 'fulfilled'});
  hideWalletWithCode.mockImplementation(async () => {
    mockWallets = [{...WALLETS[0], hideSettings: {isHidden: true}}, WALLETS[1]];
    act(() =>
      screen.update(
        <HideWallet
          navigation={navigation}
          route={{params: {walletClientId: 'w'}}}
        />,
      ),
    );
    return {error: new Error('The wallet was hidden before')};
  });
  await hide();
  expect(showToast.mock.lastCall[0].title).toBe('This wallet is hidden again');
  expect(navigation.goBack).toHaveBeenCalledTimes(1);
});

it('leaves the sign-in page alone after a logout meanwhile', async () => {
  mockAlerts = [{id: 'a', walletClientId: 'w'}];
  fetchSubscriptionsThunk.mockReturnValue({type: 'fulfilled'});
  deleteAlertsForWalletThunk.mockImplementation(async () => {
    onRoute('Login');
    return {payload: {deletedCount: 1}};
  });
  await hide();
  expect(hideWalletWithCode).toHaveBeenCalledTimes(1);
  expect(navigation.reset).not.toHaveBeenCalled();
  onRoute('HideWallet');
});
