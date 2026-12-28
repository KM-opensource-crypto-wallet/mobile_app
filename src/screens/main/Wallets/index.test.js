/**
 * Opening a wallet from the list refreshes that wallet: its rates can be gone
 * (the currency changed while it was hidden, or its refresh failed).
 *
 *   npx jest src/screens/main/Wallets/index.test.js
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import Wallets from 'screens/main/Wallets';

let mockWallets = [
  {clientId: 'a', walletName: 'Main', coins: []},
  {clientId: 'b', walletName: 'Savings', coins: []},
];
const mockDispatched = [];
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => action => {
    mockDispatched.push(action);
  },
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    isWalletHiddenAndLocked: () => false,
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
  refreshCoins: payload => ['refresh', payload],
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
jest.mock('redux/store', () => ({store: {}}));
jest.mock('providers/hooks/useLocalNotification', () => ({
  useLocalNotification: () => ({}),
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/hideWallet', () => ({}));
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
