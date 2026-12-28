/**
 * The link asks for money to an address, so address and amount must be those
 * of the wallet that is open and of the coin that is chosen. The page stays
 * open in the side menu while the wallet changes.
 *
 *   npx jest src/screens/main/ReceivePaymentUrl
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import ReceivePaymentUrl from '.';

let mockWallet;
jest.mock('react-redux', () => ({
  shallowEqual: jest.fn(),
  useDispatch: () => jest.fn(),
  useSelector: selector => selector(mockWallet),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: ({currency = 'USD'}) => currency}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    getUserCoinsOptions: wallet => wallet.coins,
    selectCurrentWalletClientId: wallet => wallet.clientId,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice',
  () => ({setCryptoProviderLoading: jest.fn()}),
);
jest.mock('utils/wlData', () => ({URLData: {appUrl: 'https://app.test'}}));
jest.mock('utils/hapticFeedback', () => ({
  triggerHapticFeedbackLight: jest.fn(),
}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('@d11/react-native-fast-image', () => 'FastImage');
jest.mock('assets/images/icons/copy.svg', () => 'Icon');
jest.mock('components/ModalAddCoins', () => 'ModalAddCoins');
jest.mock('components/DokDropdown', () => 'DokDropdown');
jest.mock('components/CryptoCurrencyOptionItem', () => 'Option');
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'TextInput',
);
const mockPassThrough = ({children}) => children;
jest.mock(
  'react-native-paper/lib/module/components/Portal/Portal',
  () => props => mockPassThrough(props),
);
jest.mock(
  'react-native-paper/lib/module/core/PaperProvider',
  () => props => mockPassThrough(props),
);
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const coin = (chain_name, symbol, options) => ({
  value: `${chain_name}_${symbol}`,
  options: {chain_name, symbol, type: 'coin', decimal: 4, ...options},
});
const wallet = (clientId, end) => ({
  clientId,
  coins: [
    coin('bitcoin', 'BTC', {walletAddress: `btc-${end}`, currencyRate: 50000}),
    coin('ethereum', 'ETH', {walletAddress: `eth-${end}`, currencyRate: 2000}),
    coin('solana', 'NEW', {
      walletAddress: `new-${end}`,
      type: 'token',
      contractAddress: 'MINT',
    }),
  ],
});

let screen;
let mockLeave;
const navigation = {
  addListener: (name, listener) => {
    if (name === 'blur') {
      mockLeave = listener;
    }
    return () => {};
  },
};
const input = name => screen.root.findByProps({name}).props;
const type = (name, text) => act(async () => input(name).onChangeText(text));
const choose = index =>
  act(async () =>
    screen.root
      .findByType('DokDropdown')
      .props.onChangeValue(mockWallet.coins[index]),
  );
const values = () => [input('amount').value, input('currencyAmount').value];
const link = () =>
  screen.root
    .findAllByType('Text')
    .flatMap(node => node.children)
    .find(child => /^https:/.test(child));
const show = next =>
  act(async () => {
    mockWallet = next;
    screen.update(<ReceivePaymentUrl navigation={navigation} />);
  });

beforeEach(async () => {
  mockWallet = wallet('w1', 'one');
  await act(async () => {
    screen = TestRenderer.create(<ReceivePaymentUrl navigation={navigation} />);
  });
});
afterEach(() => act(() => screen.unmount()));

it('works the amount out again for another coin', async () => {
  await choose(0);
  await type('currencyAmount', '100');
  expect(values()).toEqual(['0.0020', '100']);
  await choose(1);
  expect(values()).toEqual(['0.0500', '100']);
  expect(link()).toBe(
    'https://app.test/wallet/home/send/ethereum-eth/send-funds?address=eth-one&amount=0.0500',
  );
});

it('names the contract of a token, and needs no price', async () => {
  await choose(0);
  await type('currencyAmount', '100');
  await choose(2);
  expect(values()).toEqual(['', '']);
  expect(link()).toBeUndefined();
  await type('amount', '5');
  expect(link()).toMatch(/address=new-one&amount=5&contract=MINT$/);
});

it('starts again when another wallet is opened', async () => {
  await choose(0);
  await type('amount', '1');
  expect(link()).toContain('btc-one');
  await show(wallet('w2', 'two'));
  expect(values()).toEqual(['', '']);
  expect(link()).toBeUndefined();
});

it('keeps an amount typed before the coin is chosen', async () => {
  await type('amount', '0.5');
  await choose(1);
  expect(values()).toEqual(['0.5', '1000.00']);
  // For the next coin it would be another sum of money.
  await choose(0);
  expect(values()).toEqual(['0.0200', '1000.00']);
});

// Days later the page is still there, with the old price in its amount.
it.each([
  ['another currency', () => show({...mockWallet, currency: 'JPY'})],
  ['the page was left', () => act(async () => mockLeave())],
])('starts again after %s', async (_, change) => {
  await choose(1);
  await type('currencyAmount', '100');
  expect(link()).toContain('amount=0.0500');
  await change();
  expect(values()).toEqual(['', '']);
  expect(link()).toBeUndefined();
});

it('always uses the address and price the wallet has now', async () => {
  await choose(0);
  await type('amount', '1');
  const changed = wallet('w1', 'new');
  changed.coins[0].options.currencyRate = 60000;
  await show(changed);
  expect(link()).toContain('btc-new');
  await type('amount', '2');
  expect(values()).toEqual(['2', '120000.00']);
});
