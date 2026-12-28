/**
 * A history that could not be read says so: it never looks like a new wallet
 * without payments.
 *
 *   npx jest src/components/Transactions
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import Transactions from 'components/Transactions';

let mockCoin;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => jest.fn(),
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: jest.fn()}),
}));
jest.mock('assets/images/send//trans.svg', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: () => mockCoin}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  sendPendingTransactions: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
const mockTransfer = {};
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector',
  () => ({getPendingTransferData: () => mockTransfer}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({calculateEstimateFeeForPendingTransaction: jest.fn()}),
);
jest.mock('components/ModalCancelPendingTransaction', () => () => null);
jest.mock('components/Spinner', () => () => null);

const ROW = {link: '0x1', status: 'SUCCESS', amount: '1', to: '0xme'};
let screen;
const show = async (transactions, isHistoryUnread, coin) => {
  mockCoin = {
    chain_name: 'ethereum',
    type: 'coin',
    symbol: 'ETH',
    address: '0xMe',
    transactions,
    isHistoryUnread,
    ...coin,
  };
  await act(async () => {
    screen = TestRenderer.create(<Transactions renderList={transactions} />);
  });
  return screen.root
    .findAllByType(Text)
    .map(({props}) => [props.children].flat().join(''))
    .join('|');
};
afterEach(async () => {
  await act(async () => screen.unmount());
});

it('says that an empty list could not be loaded', async () => {
  const text = await show([], true);
  expect(text).toMatch(/could not be loaded/);
  expect(text).not.toMatch(/Make a payment/);
});

it('keeps the known payments and says that new ones may be missing', async () => {
  const text = await show([ROW], true);
  expect(text).toMatch(/may be missing/);
  expect(text).toMatch(/Received/);
});

it('invites to a first payment when there really is none', async () => {
  const text = await show([], false);
  expect(text).not.toMatch(/could not/);
  expect(text).toMatch(/Make a payment/);
});

// The history of a Bitcoin coin holds all of its addresses, not only the one
// that is shown.
it('shows what came in on another Bitcoin address as received', async () => {
  const text = await show([{...ROW, to: 'bc1qother'}], false, {
    chain_name: 'bitcoin',
    symbol: 'BTC',
    address: 'bc1qshown',
    deriveAddresses: [{address: 'bc1qshown'}, {address: 'bc1qother'}],
  });
  expect(text).toMatch(/Received.*\+1 BTC/);
  expect(text).not.toMatch(/Sent/);
});
