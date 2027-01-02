/**
 * The swap button needs both coins. A coin that was switched off meanwhile is
 * gone from the form, but the amounts and provider of its quote are not.
 *
 *   npx jest src/screens/main/Exchange/index.test.js
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Keyboard, Text, TouchableOpacity} from 'react-native';
import {
  calculateExchange,
  checkSwapOrder,
  estimateExchangeFee,
  fetchSwapMaxAmount,
  setExchangeFields,
} from 'dok-wallet-blockchain-networks/redux/exchange/exchangeSlice';
import {getSlippageProblem} from 'dok-wallet-blockchain-networks/helper/slippage';
import {MainNavigation} from 'utils/navigation';
import Exchange from 'screens/main/Exchange';

const mockCoin = symbol => ({
  _id: symbol,
  symbol,
  chain_name: 'ethereum',
  totalAmount: '5',
  decimal: 18,
});
let mockForm;
let mockWallets = [];
let mockFlip;
let mockSelectFraction;
let mockReadsPermit = false;
let mockMaxAmount;
const mockDispatch = action => action;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => mockDispatch,
}));
jest.mock('@react-navigation/native', () => ({useIsFocused: () => true}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentWalletClientId: () => 'w1',
    getCoinsOptions: () => [],
    selectVisibleWallets: () => mockWallets,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/exchange/exchangeSelectors',
  () => ({
    getExchange: () => mockForm,
    getExchangeApproveLoading: () => false,
    getExchangePermitApproveLoading: () => false,
    getExchangePermitAllowanceLoading: () => mockReadsPermit,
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
    calculateExchange: jest.fn(),
    checkSwapOrder: jest.fn(() => true),
    estimateExchangeFee: jest.fn(),
    fetchPairMinimums: jest.fn(),
    fetchExchangeQuotes: jest.fn(),
    fetchSwapMaxAmount: jest.fn(() => ({unwrap: async () => mockMaxAmount()})),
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
jest.mock(
  'screens/main/Exchange/components/SwapCard',
  () =>
    ({children}) =>
      children || null,
);
jest.mock('screens/main/Exchange/components/FlipButton', () => props => {
  mockFlip = props.onPress;
  return null;
});
jest.mock('screens/main/Exchange/components/AmountChips', () => props => {
  mockSelectFraction = props.onSelectFraction;
  return null;
});
jest.mock(
  'screens/main/Exchange/components/CoinSelectorSheet',
  () => () => null,
);
jest.mock('screens/main/Exchange/components/ProviderList', () => () => null);
jest.mock('screens/main/Exchange/components/SlippageEditor', () => props => {
  mockSlippage = props;
  return null;
});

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

let mockSlippage;
let screen;
const mockNavigate = jest.fn();
const open = () =>
  act(async () => {
    screen = TestRenderer.create(
      <Exchange navigation={{navigate: mockNavigate}} />,
    );
  });
const isLocked = () =>
  screen.root.findByProps({testID: 'swap-form'}).props.pointerEvents === 'none';
const submit = () =>
  act(async () => {
    screen.root
      .findAllByType(TouchableOpacity)
      .find(button =>
        button.findAllByType(Text).some(text => text.props.children === 'Next'),
      )
      .props.onPress();
  });

// The same coins in two wallets; "open" is the one on the screen.
const address = (clientId, symbol) => `${clientId}-${symbol}`;
const walletWith = clientId => ({
  clientId,
  walletName: clientId,
  coins: ['ETH', 'BNB'].map(symbol => ({
    ...mockCoin(symbol),
    address: address(clientId, symbol),
    isInWallet: true,
  })),
});
const option = symbol => ({
  value: symbol,
  options: {symbol, chain_name: 'ethereum'},
});
const pickedForm = extra => ({
  selectedCoinFromOptions: option('ETH'),
  selectedCoinToOptions: option('BNB'),
  selectedFromAsset: {...mockCoin('ETH'), address: address('other', 'ETH')},
  selectedFromWallet: {clientId: 'other'},
  selectedToAsset: {...mockCoin('BNB'), address: address('other', 'BNB')},
  openWalletClientId: 'w1',
  amountFrom: '1',
  amountTo: '3',
  lastQuotedAmount: '1',
  selectedExchangeChain: {title: 'Provider'},
  customOption: '',
  ...extra,
});
// What the screen stored last for the two sides of the swap.
const stored = () => {
  const fields = Object.assign(
    {},
    ...setExchangeFields.mock.calls.map(([payload]) => payload),
  );
  return [fields.selectedFromWallet?.clientId, fields.selectedToAsset?.address];
};

describe('the wallets picked for a swap', () => {
  beforeEach(() => {
    mockWallets = [walletWith('w1'), walletWith('other')];
    setExchangeFields.mockClear();
  });

  it('stay picked when the screen opens again', async () => {
    mockForm = pickedForm();
    await open();
    expect(stored()).toEqual(['other', 'other-BNB']);
  });

  it('are taken from the open wallet once another one was opened', async () => {
    mockForm = pickedForm({openWalletClientId: 'other'});
    await open();
    expect(stored()).toEqual(['w1', 'w1-BNB']);
  });

  it('change sides with the coins', async () => {
    mockForm = pickedForm({
      selectedToAsset: {...mockCoin('BNB'), address: address('w1', 'BNB')},
    });
    await open();
    setExchangeFields.mockClear();
    await act(async () => mockFlip());
    expect(stored()).toEqual(['w1', 'other-ETH']);
  });
});

describe('the slippage', () => {
  const says = text =>
    screen.root.findAllByType(Text).some(node => node.props.children === text);

  it('holds the order back while its field is open', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    calculateExchange.mockReset().mockReturnValue({unwrap: async () => null});
    mockForm = pickedForm({slippage: '1'});
    await open();
    // The keyboard is open: this tap closes the field, the order is the next.
    await act(async () => mockSlippage.onDraftChange('3'));
    await submit();
    expect(dismiss).toHaveBeenCalled();
    expect(calculateExchange).not.toHaveBeenCalled();
    await act(async () => mockSlippage.onDraftChange(null));
    await submit();
    expect(calculateExchange).toHaveBeenCalledTimes(1);
  });

  it('says why it is refused, beside the grey button', async () => {
    mockForm = pickedForm({slippage: '1'});
    await open();
    await act(async () => mockSlippage.onDraftChange('80'));
    expect(says(getSlippageProblem('80'))).toBe(true);
  });

  it('can be changed back also when no provider can swap with it', async () => {
    mockSlippage = null;
    mockForm = pickedForm({slippage: '0.01', selectedExchangeChain: null});
    await open();
    expect(mockSlippage?.slippage).toBe('0.01');
  });
});

// After the token approval: the Permit2 allowance is read from a node.
it('locks the form while the second approval is looked up', async () => {
  mockForm = pickedForm();
  mockReadsPermit = true;
  await open();
  mockReadsPermit = false;
  expect(isLocked()).toBe(true);
});

it('locks the form while the order is made', async () => {
  let answer;
  calculateExchange.mockReturnValue({
    unwrap: () =>
      new Promise(resolve => {
        answer = resolve;
      }),
  });
  mockForm = pickedForm();
  await open();
  expect(isLocked()).toBe(false);
  await submit();
  expect(isLocked()).toBe(true);
  await act(async () => answer(null));
  expect(isLocked()).toBe(false);
});

it.each([
  ['Login', 0],
  ['Exchange', 1],
])('opens the payment from its page only: %s', async (route, opened) => {
  mockNavigate.mockClear();
  calculateExchange.mockReturnValue({
    unwrap: async () => {
      MainNavigation.setNavigationObject({
        getCurrentRoute: () => ({name: route}),
      });
      return {allowanceData: {isApproved: true}};
    },
  });
  mockForm = pickedForm();
  await open();
  await submit();
  expect(mockNavigate).toHaveBeenCalledTimes(opened);
});

// Another payment can be opened while the order or its approval is made.
it.each([
  ['opens the confirm page of its order', true],
  ['opens nothing once another payment took its place', false],
])('%s', async (_, isOrderOpen) => {
  [mockNavigate, estimateExchangeFee].forEach(mock => mock.mockClear());
  calculateExchange.mockReturnValue({unwrap: async () => ({})});
  checkSwapOrder.mockReturnValue(isOrderOpen);
  mockForm = pickedForm();
  await open();
  await submit();
  expect(mockNavigate).toHaveBeenCalledTimes(isOrderOpen ? 1 : 0);
  expect(estimateExchangeFee).toHaveBeenCalledTimes(isOrderOpen ? 1 : 0);
});

// The network keeps a part of the balance in the account (XRP, Stellar).
describe('a coin with a part that must stay', () => {
  const xrp = {...mockCoin('XRP'), totalAmount: '20', minimumBalance: '1.2'};
  const form = amountFrom => ({
    selectedFromAsset: xrp,
    selectedToAsset: mockCoin('BNB'),
    amountFrom,
    amountTo: '3',
    lastQuotedAmount: amountFrom,
    selectedExchangeChain: {title: 'Provider'},
    customOption: '',
  });
  const NOTE =
    "You don't have enough XRP. Your balance is 20 XRP. 1.2 XRP must stay in the account.";

  const isShown = text =>
    screen.root.findAllByType(Text).some(node => node.props.children === text);

  it.each([
    ['18.8', false],
    ['18.9', true],
  ])('swaps %s: refused %s', async (amountFrom, isRefused) => {
    mockForm = form(amountFrom);
    await open();
    expect(isShown(NOTE)).toBe(isRefused);
  });

  const selectFraction = async (fraction, asset = xrp) => {
    mockForm = {...form('1'), selectedFromAsset: asset};
    await open();
    setExchangeFields.mockClear();
    await act(async () => mockSelectFraction(fraction));
  };
  const filledIn = amountFrom =>
    expect(setExchangeFields).toHaveBeenCalledWith(
      expect.objectContaining({amountFrom}),
    );

  it('fills in only what can be sent', async () => {
    await selectFraction(0.5);
    filledIn('9.4');
  });

  it('asks for the largest amount, which keeps the fee back', async () => {
    mockMaxAmount = () => '18.799988';
    await selectFraction(1);
    filledIn('18.799988');
  });

  it('changes nothing when the coin changed while it asked', async () => {
    mockMaxAmount = () => null;
    await selectFraction(1);
    expect(setExchangeFields).not.toHaveBeenCalled();
    mockMaxAmount = () => {
      throw new Error('stopped');
    };
    await selectFraction(1);
    expect(setExchangeFields).not.toHaveBeenCalled();
  });

  it('fills in a whole token balance at once', async () => {
    fetchSwapMaxAmount.mockClear();
    const token = {...mockCoin('USDT'), type: 'token', totalAmount: '7.5'};
    await selectFraction(1, {...token, decimal: 6});
    filledIn('7.5');
    await selectFraction(1, {...token, decimal: 0});
    filledIn('7');
    expect(fetchSwapMaxAmount).not.toHaveBeenCalled();
  });
});
