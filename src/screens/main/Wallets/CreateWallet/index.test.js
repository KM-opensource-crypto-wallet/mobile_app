/**
 * "Manual Backup" says whether the phrase of this wallet was confirmed, and
 * leads a wallet that was never confirmed on to the confirmation.
 *
 *   npx jest src/screens/main/Wallets/CreateWallet
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {KeyboardAvoidingView, Text, TouchableOpacity} from 'react-native';
import {deleteAlertsForWalletThunk} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {showToast} from 'utils/toast';
import {MainNavigation} from 'utils/navigation';
import {Formik} from 'formik';
import CreateWallet from '.';

let mockWallets;
let mockIsLastPublic = false;
const mockDispatch = jest.fn();
const mockOpen = {clientId: 'open', walletName: 'Open', isBackedup: true};
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: selector => selector(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    isLastPublicWallet: () => mockIsLastPublic,
    isWalletHiddenAndLocked: () => false,
    selectCurrentWalletClientId: () => 'open',
    selectVisibleWalletNames: () => [],
    selectAllWallets: () => mockWallets,
    selectCurrentWallet: () => mockOpen,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  createWallet: jest.fn(),
  deleteWallet: jest.fn(),
  updateWalletName: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice',
  () => ({syncScheduledPaymentNotifications: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice',
  () => ({deleteAlertsForWalletThunk: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/coinSync/coinSyncSelectors',
  () => ({
    selectIsSyncing: () => false,
    selectSyncingWalletClientId: () => null,
    selectSyncingWalletName: () => null,
  }),
);
jest.mock('hooks/useCoinScanCooldown', () => () => ({isAvailable: true}));
jest.mock('data/data', () => ({wallet: [{title: 'Manual Backup'}]}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/dimensions', () => ({isIpad: false}));
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'TextInput',
);
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('assets/images/icons/exclamationcircle.svg', () => 'Icon');
jest.mock('components/ThemedIcon', () => 'Icon');
jest.mock('components/ModalDelete', () => 'ModalDelete');
jest.mock('components/Spinner', () => 'Spinner');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'SafeArea'}));
jest.mock('hooks/useKeyboardOffset', () => ({useKeyboardOffset: () => 113}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const onRoute = name =>
  MainNavigation.setNavigationObject({getCurrentRoute: () => ({name})});

let screen;
afterEach(() => act(() => screen.unmount()));

it.each([
  [true, 'Active', false],
  [false, 'Not active', true],
  [undefined, 'Not active', true],
])(
  'a wallet whose phrase was confirmed: %s shows "%s"',
  async (isBackedup, text, isBackup) => {
    mockWallets = [mockOpen, {clientId: 'w', walletName: 'New', isBackedup}];
    const navigation = {push: jest.fn(), setOptions: jest.fn()};
    await act(async () => {
      screen = TestRenderer.create(
        <CreateWallet
          navigation={navigation}
          route={{params: {walletClientId: 'w', walletName: 'New'}}}
        />,
      );
    });
    const row = screen.root
      .findAllByType(TouchableOpacity)
      .find(item =>
        item
          .findAllByType(Text)
          .some(({props}) => props.children === 'Manual Backup'),
      );
    expect(row.findAllByType(Text).map(({props}) => props.children)).toEqual([
      'Manual Backup',
      text,
    ]);
    act(() => row.props.onPress());
    expect(navigation.push).toHaveBeenCalledWith('VerifyLogin', {
      walletClientId: 'w',
      isBackup,
    });
  },
);

it('offers no phrase backup for a wallet made from a private key', async () => {
  mockWallets = [
    mockOpen,
    {clientId: 'w', walletName: 'Key', isImportWalletWithPrivateKey: true},
  ];
  await act(async () => {
    screen = TestRenderer.create(
      <CreateWallet
        navigation={{push: jest.fn(), setOptions: jest.fn()}}
        route={{params: {walletClientId: 'w', walletName: 'Key'}}}
      />,
    );
  });
  const texts = screen.root
    .findAllByType(Text)
    .map(({props}) => props.children);
  expect(texts).not.toContain('Manual Backup');
});

it('says why the last wallet that is not hidden stays', async () => {
  mockIsLastPublic = true;
  const navigation = {reset: jest.fn(), setOptions: jest.fn()};
  await act(async () => {
    screen = TestRenderer.create(
      <CreateWallet
        navigation={navigation}
        route={{params: {walletClientId: 'open', walletName: 'Open'}}}
      />,
    );
  });
  await act(() => screen.root.findByType('ModalDelete').props.onPressYes());
  expect(showToast).toHaveBeenCalledWith(
    expect.objectContaining({title: 'Wallet not deleted'}),
  );
  // Nothing of the wallet is gone, and its page stays.
  expect(deleteAlertsForWalletThunk).not.toHaveBeenCalled();
  expect(navigation.reset).not.toHaveBeenCalled();
});

it('does not stay silent when a key could not be imported', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockDispatch.mockReturnValueOnce({
    unwrap: async () => {
      throw new Error('derivation failed');
    },
  });
  const navigation = {reset: jest.fn(), setOptions: jest.fn()};
  await act(async () => {
    screen = TestRenderer.create(
      <CreateWallet
        navigation={navigation}
        route={{params: {privateKey: 'key', chain_name: 'bitcoin'}}}
      />,
    );
  });
  showToast.mockClear();
  await act(() =>
    screen.root.findByType(Formik).props.onSubmit({name: 'Imported'}),
  );
  expect(showToast).toHaveBeenCalledWith(
    expect.objectContaining({title: 'Wallet not imported'}),
  );
  expect(navigation.reset).not.toHaveBeenCalled();
});

it('tells the keyboard where the page starts, so "Next" stays above it', async () => {
  await act(async () => {
    screen = TestRenderer.create(
      <CreateWallet
        navigation={{setOptions: jest.fn()}}
        route={{params: {}}}
      />,
    );
  });
  const view = screen.root.findByType(KeyboardAvoidingView);
  expect(view.props.keyboardVerticalOffset).toBe(113);
});

it.each([
  ['Login', 0],
  ['CreateWallet', 1],
])(
  'a deleted wallet opens Home from its page only: %s',
  async (route, resets) => {
    mockIsLastPublic = false;
    mockWallets = [mockOpen, {clientId: 'w', walletName: 'New'}];
    const navigation = {reset: jest.fn(), setOptions: jest.fn()};
    await act(async () => {
      screen = TestRenderer.create(
        <CreateWallet
          navigation={navigation}
          route={{params: {walletClientId: 'w', walletName: 'New'}}}
        />,
      );
    });
    onRoute(route);
    await act(() => screen.root.findByType('ModalDelete').props.onPressYes());
    expect(navigation.reset).toHaveBeenCalledTimes(resets);
  },
);
