/**
 * The swap button needs both coins. A coin that was switched off meanwhile is
 * gone from the form, but the amounts and provider of its quote are not.
 *
 *   npx jest src/screens/main/Exchange/index.test.js
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import Exchange from 'screens/main/Exchange';

const mockCoin = symbol => ({
  _id: symbol,
  symbol,
  chain_name: 'ethereum',
  totalAmount: '5',
  decimal: 18,
});
let mockForm;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => () => {},
}));
jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentWalletClientId: () => 'w1',
    getCoinsOptions: () => [],
    selectVisibleWallets: () => [],
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/exchange/exchangeSelectors',
  () => ({
    getExchange: () => mockForm,
    getExchangeApproveLoading: () => false,
    getExchangePermitApproveLoading: () => false,
    selectProviderRows: () => [],
    selectIsQuoteFetching: () => false,
    selectQuoteError: () => null,
    selectQuoteFetchedAt: () => 1,
    selectLowestPairMinimum: () => null,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/exchange/exchangeSlice',
  () => ({
    fetchPairMinimums: jest.fn(),
    fetchExchangeQuotes: jest.fn(),
    refreshExchangeFromBalance: jest.fn(),
    setExchangeFields: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({setCurrentTransferSuccess: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors',
  () => ({getExchangeProviders: () => ''}),
);
jest.mock('hooks/useKeyboardHeight', () => ({useKeyboardHeight: () => 0}));
jest.mock('hooks/useAddressPoisoningCheck', () => () => ({}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('react-native-paper', () => ({TextInput: () => null}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('components/DokDropdown', () => () => null);
jest.mock('components/ModalAddCoins', () => () => null);
jest.mock('components/AllowanceInfoSheet', () => () => null);
jest.mock('components/PermitInfoSheet', () => () => null);
jest.mock('components/ModalAddressPoisoningWarning', () => () => null);
jest.mock('screens/main/Exchange/components/SwapCard', () => () => null);
jest.mock('screens/main/Exchange/components/FlipButton', () => () => null);
jest.mock('screens/main/Exchange/components/AmountChips', () => () => null);
jest.mock(
  'screens/main/Exchange/components/CoinSelectorSheet',
  () => () => null,
);
jest.mock('screens/main/Exchange/components/ProviderList', () => () => null);
jest.mock('screens/main/Exchange/components/SlippageEditor', () => () => null);

it.each([
  ['both coins', {}, false],
  ['no coin to receive', {selectedToAsset: {}}, true],
  ['no coin to pay with', {selectedFromAsset: {totalAmount: '5'}}, true],
])('with %s', async (_, form, isDisabled) => {
  mockForm = {
    selectedFromAsset: mockCoin('ETH'),
    selectedToAsset: mockCoin('BNB'),
    amountFrom: '1',
    amountTo: '3',
    lastQuotedAmount: '1',
    selectedExchangeChain: {title: 'Provider'},
    customOption: '',
    ...form,
  };
  let tree;
  await act(async () => {
    tree = TestRenderer.create(<Exchange navigation={{navigate: jest.fn()}} />);
  });
  const next = tree.root
    .findAllByType(TouchableOpacity)
    .find(button =>
      button.findAllByType(Text).some(text => text.props.children === 'Next'),
    );
  expect(next.props.disabled).toBe(isDisabled);
  expect(
    tree.root
      .findAllByType(Text)
      .some(
        text => text.props.children === 'Select the coins you want to swap.',
      ),
  ).toBe(isDisabled);
  act(() => tree.unmount());
});
