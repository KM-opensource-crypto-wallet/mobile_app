/**
 * "Clear transaction cache" forgets the waiting payments of the open token.
 * Two tokens of one symbol share a saved list: those of the other one stay,
 * or it could not be sped up or cancelled any more.
 *
 *   npx jest SortTransactions
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import SortTransactions from '.';
import {setPendingTransactions} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';

const mockCoin = {
  chain_name: 'ethereum',
  symbol: 'USDT',
  address: '0xme',
  contractAddress: '0xAA',
};
const mockKey = 'ethereum_USDT_0xme';
const mockState = {
  coin: mockCoin,
  pending: {
    [mockKey]: [
      {hash: '1', contractAddress: '0xaa'},
      {hash: '2', contractAddress: '0xbb'},
      {hash: '3'},
    ],
  },
};
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: selector => selector(mockState),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    getPendingTransactions: state => state.pending,
    getPendingTransactionsWithKey: (pending, key) => pending[key] ?? [],
    selectCurrentCoin: state => state.coin,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: jest.fn(),
  setPendingTransactions: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  createPendingTransactionKey: ({chain_name, symbol, address}) =>
    `${chain_name}_${symbol}_${address}`,
}));
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

it('keeps the waiting payments of another token of the same symbol', async () => {
  let screen;
  await act(async () => {
    screen = TestRenderer.create(
      <SortTransactions
        visible
        hideModal={jest.fn()}
        onPressAppy={jest.fn()}
      />,
    );
  });
  const clear = screen.root
    .findAll(node => typeof node.props.onPress === 'function')
    .filter(node =>
      node
        .findAllByType('Text')
        .some(text => /clear.*cache/i.test(text.children.join(''))),
    )
    .at(-1);
  await act(async () => clear.props.onPress());
  expect(setPendingTransactions).toHaveBeenCalledWith({
    key: mockKey,
    value: [{hash: '2', contractAddress: '0xbb'}],
  });
  await act(async () => screen.unmount());
});
