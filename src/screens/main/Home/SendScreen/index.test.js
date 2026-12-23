/**
 * Lightning deposits that wait to be claimed. The window opens by itself only
 * for one that is worth claiming; the row opens it for any, because the window
 * is the only place that shows a small deposit and can refund it.
 *
 *   npx jest src/screens/main/Home/SendScreen
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import SendScreen from 'screens/main/Home/SendScreen';

let mockDeposits;
const mockPresent = jest.fn();
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => () => ({unwrap: async () => {}}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    checkIsNativeCoinAvailable: () => true,
    getCurrentWalletIsAddMoreAddressPopupHidden: () => true,
    isImportWalletWithPrivateKey: () => false,
    selectCurrentCoin: () => ({
      _id: 'ln',
      name: 'Lightning',
      symbol: 'BTC',
      chain_name: 'bitcoin_lightning',
      address: 'user@spark',
      listOfUnClaimedDeposits: mockDeposits,
    }),
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD', isCustomDerivedChecked: () => false}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({clearSelectedUTXOs: jest.fn()}),
);
jest.mock('dok-wallet-blockchain-networks/service/bitcoinHdAddress', () => ({
  getVisibleDeriveAddresses: () => [],
}));
jest.mock('components/UnclaimedBottomSheet', () => ({bottomSheetRef}) => {
  const ref = {present: mockPresent, close: () => {}};
  if (typeof bottomSheetRef === 'function') {
    bottomSheetRef(ref);
  } else {
    bottomSheetRef.current = ref;
  }
  return null;
});
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('components/Loading', () => () => null);
jest.mock('components/AddressTypeBadge', () => () => null);
jest.mock('components/AddressSelectorSheet', () => () => null);
jest.mock('components/AddressSelectorTrigger', () => () => null);
jest.mock('components/ModalConfirmTransaction', () => () => null);
jest.mock('components/ModalAdvanceCustomDerivation', () => () => null);
jest.mock('components/ModalDelegation', () => () => null);
jest.mock('assets/images/send/send.svg', () => () => null);
jest.mock('assets/images/send/rec.svg', () => () => null);
jest.mock('assets/images/icons/copy.svg', () => () => null);
jest.mock('@d11/react-native-fast-image', () => () => null);
jest.mock('@react-native-clipboard/clipboard', () => ({}));
jest.mock('react-native-toast-message', () => ({}));
jest.mock('react-native-popup-menu', () => ({}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('react-native-vector-icons/Entypo', () => () => null);
jest.mock('utils/hapticFeedback', () => ({}));
jest.mock('utils/copySecret', () => ({}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

let tree;
beforeEach(() => {
  jest.useFakeTimers();
  mockPresent.mockClear();
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

const open = async receivedAmounts => {
  mockDeposits = receivedAmounts.map((receivedAmount, vout) => ({
    txid: 'a',
    vout,
    receivedAmount,
  }));
  await act(async () => {
    tree = TestRenderer.create(
      <SendScreen
        navigation={{setOptions: jest.fn(), navigate: jest.fn()}}
        route={{params: {}}}
      />,
    );
  });
  await act(async () => jest.advanceTimersByTime(1000));
  return tree.root
    .findAllByType(TouchableOpacity)
    .find(button =>
      button
        .findAllByType(Text)
        .some(text =>
          String(text.props.children).startsWith('Deposits Waiting'),
        ),
    );
};

it('opens the window by hand for a deposit smaller than its fee', async () => {
  const row = await open(['-0.000001']);
  expect(mockPresent).not.toHaveBeenCalled();
  act(() => row.props.onPress());
  expect(mockPresent).toHaveBeenCalledTimes(1);
});

it('keeps the row after the window opened by itself', async () => {
  const row = await open(['0.0001', '0']);
  expect(mockPresent).toHaveBeenCalledTimes(1);
  expect(row.findByType(Text).props.children).toBe('Deposits Waiting (2)');
});

it('shows no row without deposits', async () => {
  expect(await open([])).toBeUndefined();
  expect(mockPresent).not.toHaveBeenCalled();
});
