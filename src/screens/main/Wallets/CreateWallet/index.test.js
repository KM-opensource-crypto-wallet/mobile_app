/**
 * "Manual Backup" says whether the phrase of this wallet was confirmed, and
 * leads a wallet that was never confirmed on to the confirmation.
 *
 *   npx jest src/screens/main/Wallets/CreateWallet
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import CreateWallet from '.';

let mockWallets;
const mockOpen = {clientId: 'open', walletName: 'Open', isBackedup: true};
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: selector => selector(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    isLastPublicWallet: () => false,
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
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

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
