/**
 * A found coin with an amount of 18 decimals: the symbol keeps its place, as
 * in the list of Home (components/CoinItem).
 *
 *   npx jest src/components/CoinSyncItem
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {StyleSheet, Text} from 'react-native';
import CoinSyncItem from 'components/CoinSyncItem';

jest.mock('react-redux', () => ({useSelector: () => 'USD'}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  isBitcoinChain: () => false,
  capitalizeFirstLetter: text => text,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: jest.fn()}),
);
jest.mock('components/CoinIcon/CoinIcon', () => 'CoinIcon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

it('a long amount takes no room from the symbol', async () => {
  let screen;
  await act(async () => {
    screen = TestRenderer.create(
      <CoinSyncItem
        theme={{}}
        coin={{
          type: 'token',
          symbol: 'USDT',
          name: 'Binance-Peg BSC-USD',
          chain_name: 'binance_smart_chain',
          chain_display_name: 'Binance Smart Chain',
          totalBalance: '11.641994285645425446',
          totalBalanceCourse: '11.63',
        }}
      />,
    );
  });
  const find = text =>
    screen.root
      .findAllByType(Text)
      .find(({props}) => [props.children].flat().join('') === text);

  expect(StyleSheet.flatten(find('USDT').props.style).flexShrink).toBe(0);
  expect(find('Binance Smart Chain').props.numberOfLines).toBe(1);
  expect(find('11.641994285645425446 USDT').props.numberOfLines).toBe(1);
  act(() => screen.unmount());
});
