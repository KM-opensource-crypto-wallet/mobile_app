/**
 * The details screen asks the node for a transaction every 30 s only while it
 * is not settled.
 *
 *   npx jest src/components/TransactionDetails
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {fetchTransactionByHash} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import TransactionDetails from './index';

const TX = '0xabc';
const ETH = {_id: 'eth', chain_name: 'ethereum', name: 'ETH'};
const mockState = {coin: ETH};

jest.mock('react-redux', () => ({
  useSelector: selector => selector(mockState),
  useDispatch: () => action => action,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentCoin: state => state.coin,
    selectCurrentWallet: () => null,
    selectVisibleWallets: () => [
      {clientId: 'w1'},
      {clientId: 'w2', walletName: 'Second'},
    ],
    selectUserCoins: () => [],
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  // The node has nothing for it: the thunk resolves with no data.
  fetchTransactionByHash: jest.fn(() => ({
    unwrap: async () => ({recentTransaction: {data: null}}),
  })),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock('dok-wallet-blockchain-networks/helper/evmCalldata', () => ({
  decodeEvmCalldata: () => null,
}));
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('utils/common', () => ({inAppBrowserOptions: {}}));
jest.mock('utils/inAppBrowser', () => ({openInAppBrowser: jest.fn()}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

let renderer;
const open = async (status, transaction, params) => {
  await act(async () => {
    renderer = TestRenderer.create(
      <TransactionDetails
        navigation={{setOptions: jest.fn()}}
        route={{
          params: {
            transaction: {
              link: TX,
              status,
              amount: '1',
              date: Date.now(),
              ...transaction,
            },
            ...params,
          },
        }}
      />,
    );
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  fetchTransactionByHash.mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  act(() => renderer.unmount());
  jest.useRealTimers();
  console.error.mockRestore();
  mockState.coin = ETH;
});

it('does not ask again for a settled transaction from the list', async () => {
  await open('SUCCESS');
  await act(async () => jest.advanceTimersByTime(90000));
  expect(fetchTransactionByHash).toHaveBeenCalledTimes(1);
});

it('asks for the wallet that paid', async () => {
  await open('PENDING', {}, {walletClientId: 'w2'});
  expect(fetchTransactionByHash).toHaveBeenLastCalledWith(
    expect.objectContaining({
      currentWallet: expect.objectContaining({clientId: 'w2'}),
    }),
  );
});

it('keeps asking when a slow first answer says pending', async () => {
  let answer;
  fetchTransactionByHash.mockImplementationOnce(() => ({
    unwrap: () => new Promise(resolve => (answer = resolve)),
  }));
  await open('SUCCESS');
  await act(async () => jest.advanceTimersByTime(35000));
  await act(async () =>
    answer({
      recentTransaction: {data: {link: TX, status: 'PENDING', amount: '1'}},
    }),
  );
  await act(async () => jest.advanceTimersByTime(30000));
  expect(fetchTransactionByHash).toHaveBeenCalledTimes(2);
});

it.each([
  ['a payment that went back', 'RETURNED', 'Returned'],
  ['a failed payment', 'FAIL', 'Failed'],
])('shows %s, and does not ask for it again', async (_, status, label) => {
  await open(status);
  const page = renderer.root
    .findAll(node => node.type === 'Text')
    .map(node => [node.props.children].flat().join(''))
    .join('\n');
  expect(page).toContain(label);
  await act(async () => jest.advanceTimersByTime(90000));
  expect(fetchTransactionByHash).toHaveBeenCalledTimes(1);
});

// The history of a Bitcoin coin holds all of its addresses, not only the one
// that is shown.
it('says that Bitcoin came in on another address of the coin', async () => {
  mockState.coin = {
    chain_name: 'bitcoin',
    symbol: 'BTC',
    address: 'bc1qshown',
    deriveAddresses: [{address: 'bc1qshown'}, {address: 'bc1qother'}],
  };
  await open('SUCCESS', {amount: '0.5', from: 'bc1qpayer', to: 'bc1qother'});
  const page = renderer.root
    .findAll(node => node.type === 'Text')
    .map(node => [node.props.children].flat().join(''));
  expect(page).toContain('Received');
  expect(page).toContain('+0.5 BTC');
  expect(page).not.toContain('Sent');
});

// COMP for staked USDC.
it('names the coin of a reward', async () => {
  await open('SUCCESS', {
    isStakingRewards: true,
    amount: '1.5',
    rewardSymbol: 'COMP',
  });
  const page = renderer.root
    .findAll(node => node.type === 'Text')
    .map(node => [node.props.children].flat().join(''));
  expect(page).toContain('1.5 COMP');
});

it('shows how a stake ended, and keeps its own amount', async () => {
  fetchTransactionByHash.mockImplementation(() => ({
    unwrap: async () => ({
      recentTransaction: {
        data: {
          isStatusOnly: true,
          link: TX,
          status: 'FAILED',
          blockNumber: 100,
          blockTimestamp: '0x6553f100',
          confirmations: 3,
        },
      },
    }),
  }));
  await open('PENDING', {isCreateStaking: true, amount: '25.5'});
  const page = renderer.root
    .findAll(node => node.type === 'Text')
    .map(node => [node.props.children].flat().join(''))
    .join('\n');
  expect(page).toContain('Failed');
  expect(page).not.toContain('Pending');
  expect(page).toContain('25.5');
  // Settled: not asked again.
  await act(async () => jest.advanceTimersByTime(90000));
  expect(fetchTransactionByHash).toHaveBeenCalledTimes(1);
});
