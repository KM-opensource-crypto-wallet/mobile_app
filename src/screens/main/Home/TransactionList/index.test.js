/**
 * "Hide transactions under 1 dollar" is on from the start. It must not hide a
 * payment that still waits: Speed up and Cancel are reached through this list
 * only. Very small amounts are written out.
 *
 *   npx jest src/screens/main/Home/TransactionList/index.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {RefreshControl, Text} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';
import TransactionList from './index';

let mockState;
let mockRefresh = () => ({unwrap: async () => ({})});

jest.mock('assets/images/icons/filter-list.svg', () => 'FilterIcon');
jest.mock('assets/images/send//trans.svg', () => 'TransactionsIcon');
jest.mock('utils/wlData', () => ({WL_APP_NAME: 'Test'}));
jest.mock('react-redux', () => ({
  useSelector: selector => selector(mockState),
  useDispatch: () => action => action,
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: jest.fn()}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentCoin: state => state.coin,
    selectTransactionsByType: () => state => state.coin.transactions,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: () => mockRefresh(),
  sendPendingTransactions: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector',
  () => ({getPendingTransferData: () => mockState.pending}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({calculateEstimateFeeForPendingTransaction: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({
    getLocalCurrency: () => 'USD',
    getHideSmallTransactions: () => true,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSlice',
  () => ({
    setHideSmallTransactions: jest.fn(),
  }),
);
jest.mock('components/SortTransactions', () => 'SortTransactions');
jest.mock('components/ModalCancelPendingTransaction', () => () => null);
jest.mock('components/Spinner', () => () => null);
jest.mock('components/Loading', () => () => null);
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('utils/common', () => ({}));
jest.mock('utils/inAppBrowser', () => ({openInAppBrowser: jest.fn()}));

const row = (amount, extra) => ({
  amount,
  date: 1700000000000,
  status: 'SUCCESS',
  totalCourse: '0.00',
  transactionType: 'regular',
  from: 'me',
  to: 'a',
  ...extra,
});
let screen;
afterEach(() => {
  act(() => screen.unmount());
});

const shown = () =>
  screen.root
    .findAllByType(Text)
    .map(({props}) => [].concat(props.children).join(''));

const open = async (transactions, currencyRate, coin) => {
  mockState = {
    pending: {},
    coin: {
      _id: '1',
      chain_name: 'ethereum',
      type: 'coin',
      symbol: 'ETH',
      address: 'me',
      currencyRate,
      transactions,
      ...coin,
    },
  };
  await act(async () => {
    screen = TestRenderer.create(
      <ThemeContext.Provider value={{theme: {}}}>
        <TransactionList />
      </ThemeContext.Provider>,
    );
  });
  return shown();
};

it('hides small payments, but none that still waits', async () => {
  const texts = await open(
    [
      row('7'),
      row('0.1'),
      row('0.2', {status: 'PENDING'}),
      row('0.3', {status: 'QUEUE'}),
    ],
    2,
  );
  expect(texts.filter(text => text.endsWith(' ETH')).sort()).toEqual([
    '-0.2 ETH',
    '-0.3 ETH',
    '-7 ETH',
  ]);
  expect(texts).toContain('Speed Up');
});

it.each([
  ['0.000000774', '-0.000000774 ETH'],
  ['0.000000000000001239', '-0.00000000000000123 ETH'],
  ['0.0000015', '-0.000002 ETH'],
  ['1234.5678', '-1234.57 ETH'],
])('writes the amount %s out', async (amount, text) => {
  expect(await open([row(amount)], undefined)).toContain(text);
});

// The history of a Bitcoin coin holds all of its addresses, not only the one
// that is shown.
it('sorts Bitcoin payments of every own address into Received and Send', async () => {
  await open(
    [
      row('1', {from: 'payer', to: 'shown'}),
      row('2', {from: 'payer', to: 'other'}),
      row('3', {from: 'other', to: 'shop'}),
    ],
    undefined,
    {
      chain_name: 'bitcoin',
      symbol: 'BTC',
      address: 'shown',
      deriveAddresses: [{address: 'shown'}, {address: 'other'}],
    },
  );
  const amountsOf = filter => {
    act(() =>
      screen.root
        .findByType('SortTransactions')
        .props.onPressAppy('Amount Ascending', filter, false),
    );
    return shown().filter(text => text.endsWith(' BTC'));
  };
  expect(amountsOf('Received')).toEqual(['+1 BTC', '+2 BTC']);
  expect(amountsOf('Send')).toEqual(['-3 BTC']);
});

it('ends the spinner when a refresh gets no answer', async () => {
  await open([row('1')], undefined);
  const spinner = () => screen.root.findByType(RefreshControl).props;
  mockRefresh = () => {
    const failed = Promise.reject(new Error('offline'));
    return Object.assign(
      failed.catch(() => {}),
      {unwrap: () => failed},
    );
  };
  await act(async () =>
    spinner()
      .onRefresh()
      .catch(() => {}),
  );
  expect(spinner().refreshing).toBe(false);
});
