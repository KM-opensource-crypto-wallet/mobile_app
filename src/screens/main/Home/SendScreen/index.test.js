/**
 * Lightning deposits that wait to be claimed. The window opens by itself only
 * for one that is worth claiming; the row opens it for any, because the window
 * is the only place that shows a small deposit.
 *
 *   npx jest src/screens/main/Home/SendScreen
 */
import TestRenderer, {act} from 'react-test-renderer';
import {RefreshControl, Text, TouchableOpacity} from 'react-native';
import Toast from 'react-native-toast-message';
import SendScreen from 'screens/main/Home/SendScreen';

let mockDeposits;
let mockCoin = {};
let mockRevoke;
let mockRefresh = async () => {};
const mockDispatched = [];
const mockPresent = jest.fn();
const mockDispatch = action => {
  mockDispatched.push(action);
  const answer = action?.name === 'revoke' ? mockRevoke() : mockRefresh();
  return Object.assign(
    answer.catch(() => {}),
    {unwrap: () => answer},
  );
};
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  // A thunk is a function that makes its answer here.
  useDispatch: () => mockDispatch,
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
      ...mockCoin,
    }),
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: payload => ({name: 'refresh', payload}),
  revokeDelegation: () => ({name: 'revoke'}),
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
jest.mock('components/ModalDelegation', () => 'DelegationModal');
jest.mock('assets/images/send/send.svg', () => () => null);
jest.mock('assets/images/send/rec.svg', () => () => null);
jest.mock('assets/images/icons/copy.svg', () => () => null);
jest.mock('@d11/react-native-fast-image', () => () => null);
jest.mock('@react-native-clipboard/clipboard', () => ({}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('react-native-popup-menu', () => ({}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('react-native-vector-icons/Entypo', () => () => null);
jest.mock('utils/hapticFeedback', () => ({}));
jest.mock('utils/copyPrivateKey', () => ({}));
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

describe('removing the delegation', () => {
  const remove = async answer => {
    mockRevoke = answer;
    await open([]);
    mockDispatched.length = 0;
    await act(() =>
      tree.root.findByType('DelegationModal').props.onConfirmRevoke(),
    );
    return Toast.show.mock.lastCall[0];
  };
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['confirmed', 'Delegation removed successfully'],
    ['pending', 'Removal submitted'],
  ])('says what is known when it is %s', async (status, title) => {
    const toast = await remove(async () => ({status}));
    expect(toast).toMatchObject({type: 'successToast', text1: title});
    // The button goes only when the network says so.
    expect(mockDispatched.at(-1)).toEqual({
      name: 'refresh',
      payload: {isFetchDelegation: true},
    });
  });

  it.each([
    ['pending', false],
    ['confirmed', true],
  ])('offers no second removal while one is %s', async (status, isOffered) => {
    mockCoin = {chain_name: 'ethereum', isDelegationAvailable: true};
    await remove(async () => ({status}));
    const texts = tree.root
      .findAllByType(Text)
      .map(({props}) => props.children);
    mockCoin = {};
    expect(texts.includes('Remove Delegation')).toBe(isOffered);
  });

  // "Successfully" would leave the account open, "failed" would cost the fee
  // twice.
  it('says that a removal whose answer was lost may have been sent', async () => {
    const toast = await remove(async () => ({status: 'maybeSent'}));
    expect(toast).toMatchObject({
      type: 'warningToast',
      text1: 'Removal not confirmed',
      text2: expect.stringContaining('check your history'),
    });
  });

  it('says why it failed', async () => {
    const toast = await remove(async () => {
      throw new Error('insufficient funds for gas');
    });
    expect(toast).toMatchObject({
      type: 'errorToast',
      text2: 'insufficient funds for gas',
    });
  });
});

it('stops the spinner when a refresh gets no answer', async () => {
  await open([]);
  mockRefresh = async () => {
    throw new Error('offline');
  };
  const spinner = () => tree.root.findByType(RefreshControl).props;
  await act(async () => spinner().onRefresh());
  mockRefresh = async () => {};
  expect(spinner().refreshing).toBe(false);
});

// The wallet cannot unstake them, so nobody would find them otherwise.
it('says how much is staked', async () => {
  const texts = () =>
    tree.root.findAllByType(Text).map(({props}) => String(props.children));
  mockCoin = {chain_name: 'polkadot', symbol: 'DOT', stakingBalance: '12.5'};
  await open([]);
  expect(texts().filter(text => text.startsWith('12.5 DOT '))).toHaveLength(1);
  mockCoin = {chain_name: 'polkadot', symbol: 'DOT', stakingBalance: '0.0'};
  await open([]);
  expect(texts().some(text => /DOT .*(staked|total)/.test(text))).toBe(false);
  mockCoin = {};
});
