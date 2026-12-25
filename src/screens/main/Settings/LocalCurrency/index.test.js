/**
 * A new currency drops the rates of every wallet, so every wallet gets new
 * ones: the open wallet first, then the others.
 *
 *   npx jest src/screens/main/Settings/LocalCurrency
 */
import TestRenderer, {act} from 'react-test-renderer';
import {TouchableOpacity} from 'react-native';
import LocalCurrency from 'screens/main/Settings/LocalCurrency';

let mockCurrency = 'USD';
const mockDispatched = [];
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => async action => {
    mockDispatched.push(action);
  },
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => mockCurrency}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSlice',
  () => ({
    setLocalCurrency: id => `currency ${id}`,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCoins: () => 'open wallet',
  refreshAllWalletsCoins: () => 'all wallets',
}));
jest.mock('data/currency', () => ({
  localCurrencyList: [
    {id: 'USD', label: 'Dollar'},
    {id: 'EUR', label: 'Euro'},
  ],
}));
jest.mock('@rneui/themed', () => ({CheckBox: () => null}));
jest.mock('assets/images/icons/radio-button-on.svg', () => () => null);
jest.mock('react-native-vector-icons/FontAwesome', () => () => null);
jest.mock('components/ThemedIcon', () => () => null);
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

let tree;
const press = async index => {
  await act(async () => {
    tree.root.findAllByType(TouchableOpacity)[index].props.onPress();
  });
  await act(async () => tree.update(<LocalCurrency />));
};

beforeEach(async () => {
  mockCurrency = 'USD';
  mockDispatched.length = 0;
  await act(async () => {
    tree = TestRenderer.create(<LocalCurrency />);
  });
});
afterEach(() => act(() => tree.unmount()));

it('refreshes the open wallet, then all wallets', async () => {
  mockCurrency = 'EUR';
  await press(1);
  expect(mockDispatched).toEqual([
    'currency EUR',
    'open wallet',
    'all wallets',
  ]);
});

it('does nothing for the currency already set', async () => {
  await press(0);
  expect(mockDispatched).toEqual([]);
});
