/**
 * What a tap on a row of the staking list opens. A stake whose status is not
 * known opens nothing: unstaking what is already unstaked fails.
 *
 *   npx jest src/components/StakingItem.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {TouchableOpacity} from 'react-native';
import Toast from 'react-native-toast-message';
import StakingItem from './StakingItem';

const mockNavigate = jest.fn();
let mockChain;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: mockNavigate}),
}));
jest.mock('react-redux', () => ({useSelector: selector => selector()}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: () => ({chain_name: mockChain, symbol: 'X'})}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  isShowVoteButton: chain => chain === 'tron',
}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('@d11/react-native-fast-image', () => 'Image');
jest.mock('assets/images/icons/keyboard-arrow-right.svg', () => () => null);
jest.mock('data/currency', () => ({currencySymbol: {}}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const tap = async (chain, status) => {
  mockChain = chain;
  mockNavigate.mockClear();
  Toast.show.mockClear();
  let row;
  await act(async () => {
    row = TestRenderer.create(
      <StakingItem
        item={{amount: '1', status}}
        isWithdraw
        isEvmChain={chain === 'ethereum'}
      />,
    );
  });
  await act(async () => row.root.findByType(TouchableOpacity).props.onPress());
  const [, params] = mockNavigate.mock.lastCall ?? [];
  return (
    Toast.show.mock.lastCall?.[0].text1 ??
    ['isWithdrawStaking', 'isDeactivateStaking'].find(key => params?.[key])
  );
};

it.each([
  ['solana', 'active', 'isDeactivateStaking'],
  ['solana', 'inactive', 'isWithdrawStaking'],
  ['solana', 'deactivating', 'Already deactivating'],
  ['solana', null, 'Status not loaded'],
  ['ethereum', undefined, 'isDeactivateStaking'],
  // A row of votes: TRX is unstaked with the button above the list.
  ['tron', undefined, undefined],
])('%s, status %s: %s', async (chain, status, result) => {
  expect(await tap(chain, status)).toBe(result);
});
