/**
 * Opening a wallet from the list refreshes that wallet: its rates can be gone
 * (the currency changed while it was hidden, or its refresh failed).
 *
 *   npx jest src/screens/main/Wallets/index.test.js
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {MainNavigation} from 'utils/navigation';
import {Searchbar} from 'react-native-paper';
import {findHiddenWalletByCode} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {showToast} from 'utils/toast';
import Wallets from 'screens/main/Wallets';

let mockWallets = [
  {clientId: 'a', walletName: 'Main', coins: []},
  {clientId: 'b', walletName: 'Savings', coins: []},
];
const mockDispatched = [];
let mockIsLocked = false;
let mockReveal;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => action => {
    mockDispatched.push(action);
    return {unwrap: async () => action[0] === 'reveal' && mockReveal()};
  },
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    isWalletHiddenAndLocked: () => mockIsLocked,
    selectAllWallets: () => mockWallets,
    selectCurrentWallet: () => mockWallets[0],
    selectRefreshingWalletClientId: () => null,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  rearrangeWallet: ({allWallets}) => [
    'order',
    allWallets.map(({clientId}) => clientId),
  ],
  findHiddenWalletByCode: jest.fn(),
  refreshCoins: payload => ['refresh', payload],
  revealHiddenWallet: ({clientId}) => ['reveal', clientId],
  setCurrentWalletClientId: clientId => ['open', clientId],
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({
    getLocalCurrency: () => 'USD',
    getWalletsSortOption: () => 'default',
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSlice',
  () => ({
    setWalletsSortOption: jest.fn(),
  }),
);
jest.mock('react-native-draggable-flatlist', () => ({
  __esModule: true,
  default: ({data, renderItem}) => {
    const {Fragment} = require('react');
    return data.map(item => (
      <Fragment key={item.clientId}>{renderItem({item})}</Fragment>
    ));
  },
  ScaleDecorator: ({children}) => children,
}));
jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock('react-native-paper', () => ({Searchbar: () => null}));
jest.mock('redux/store', () => ({store: {getState: () => ({})}}));
jest.mock('providers/hooks/useLocalNotification', () => ({
  useLocalNotification: () => ({
    consumePendingHiddenScheduledPayment: () => false,
  }),
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/hideWallet', () => ({
  SECRET_CODE_MIN_LENGTH: 5,
  SECRET_CODE_MAX_LENGTH: 50,
}));
jest.mock('screens/main/Wallets/RefreshWalletsButton', () => () => null);
jest.mock('components/CreateWalletSheet', () => () => null);
jest.mock('components/SortMenu', () => () => null);
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('assets/images/sidebarIcons/Add.svg', () => () => null);
jest.mock('assets/images/icons/filter-list.svg', () => () => null);
jest.mock('@d11/react-native-fast-image', () => () => null);
jest.mock('react-native-vector-icons/FontAwesome6', () => () => null);
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('react-native-vector-icons/AntDesign', () => 'Arrow');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

beforeEach(() => {
  mockDispatched.length = 0;
});

it('refreshes the wallet it opens', async () => {
  const navigation = {setOptions: jest.fn(), popTo: jest.fn()};
  let tree;
  await act(async () => {
    tree = TestRenderer.create(<Wallets navigation={navigation} />);
  });
  const card = tree.root
    .findAllByType(TouchableOpacity)
    .find(button =>
      button
        .findAllByType(Text)
        .some(text => text.props.children === 'Savings'),
    );
  await act(async () => card.props.onPress());
  expect(mockDispatched).toEqual([
    ['open', 'b'],
    ['refresh', {walletClientId: 'b'}],
  ]);
  expect(navigation.popTo).toHaveBeenCalled();
  act(() => tree.unmount());
});

it.each([
  ['Login', 0],
  ['Wallets', 1],
])('opens a hidden wallet from its page only: %s', async (route, opened) => {
  mockReveal = () =>
    MainNavigation.setNavigationObject({
      getCurrentRoute: () => ({name: route}),
    });
  const navigation = {
    setOptions: jest.fn(),
    popTo: jest.fn(),
    navigate: jest.fn(),
  };
  let tree;
  await act(async () => {
    tree = TestRenderer.create(<Wallets navigation={navigation} />);
  });
  const buttons = tree.root.findAllByType(TouchableOpacity);
  const card = buttons.find(button =>
    button.findAllByType(Text).some(text => text.props.children === 'Savings'),
  );
  const more = card.findAllByType(TouchableOpacity).at(-1);
  mockIsLocked = true;
  await act(async () => card.props.onPress());
  await act(async () => more.props.onPress({stopPropagation: jest.fn()}));
  expect(navigation.popTo).toHaveBeenCalledTimes(opened);
  expect(navigation.navigate).toHaveBeenCalledTimes(opened);
  act(() => tree.unmount());
  mockIsLocked = false;
});

// A hidden wallet that was opened can have the name of another one.
it('does not mix up two wallets with one name', async () => {
  const names = ['Main', 'Savings', 'Main'];
  mockWallets = ['a', 'b', 'h'].map((clientId, index) => ({
    clientId,
    walletName: names[index],
    coins: [],
  }));
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <Wallets navigation={{setOptions: jest.fn()}} />,
    );
  });
  expect(
    tree.root
      .findAllByType(Text)
      .filter(text => text.props.children === 'Active'),
  ).toHaveLength(1);

  let moveUp = tree.root.findAllByProps({name: 'caretup'})[2];
  while (!moveUp.props.onPress) {
    moveUp = moveUp.parent;
  }
  act(() => moveUp.props.onPress());
  expect(mockDispatched).toEqual([['order', ['a', 'h', 'b']]]);
  act(() => tree.unmount());
});

it('says so when too many codes were tried', async () => {
  jest.useFakeTimers();
  findHiddenWalletByCode.mockResolvedValue({matched: false, isLimited: true});
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <Wallets navigation={{setOptions: jest.fn()}} />,
    );
  });
  await act(async () =>
    tree.root.findByType(Searchbar).props.onChangeText('guess 11'),
  );
  await act(async () => jest.advanceTimersByTime(400));
  expect(showToast).toHaveBeenLastCalledWith(
    expect.objectContaining({title: 'Search paused'}),
  );
  act(() => tree.unmount());
  jest.useRealTimers();
});
