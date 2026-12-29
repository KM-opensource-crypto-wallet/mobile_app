/**
 * A coin row with an amount of 18 decimals: the symbol keeps its place, the
 * network and the amount give way. A row without its symbol does not say which
 * coin it is.
 *
 *   npx jest src/components/CoinItem
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {StyleSheet, Text} from 'react-native';
import CoinItem from 'components/CoinItem/CoinItem';

jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  checkValidChainForWalletImportWithPrivateKey: () => true,
  isBitcoinChain: () => false,
  validateSupportedChain: () => true,
  capitalizeFirstLetter: text => text,
}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  addOrToggleCoinInWallet: jest.fn(),
  setCurrentCoin: jest.fn(),
  setCurrentWalletCoinsPosition: jest.fn(),
}));
jest.mock('components/CoinIcon/CoinIcon', () => 'CoinIcon');
jest.mock('assets/images/icons/keyboard-arrow-right.svg', () => 'Arrow');
jest.mock('react-native-vector-icons/FontAwesome6', () => 'Icon');
jest.mock('react-native-vector-icons/AntDesign', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const USDT = {
  _id: 'usdt',
  type: 'token',
  symbol: 'USDT',
  name: 'Binance-Peg BSC-USD',
  chain_name: 'binance_smart_chain',
  chain_display_name: 'Binance Smart Chain',
  totalBalance: '11.641994285645425446',
  totalBalanceCourse: '11.63',
};

it('a long amount takes no room from the symbol', async () => {
  let screen;
  await act(async () => {
    screen = TestRenderer.create(
      <CoinItem item={USDT} index={0} number={1} localCurrency="USD" />,
    );
  });
  const find = text =>
    screen.root
      .findAllByType(Text)
      .find(({props}) => [props.children].flat().join('') === text);

  expect(StyleSheet.flatten(find('USDT').props.style).flexShrink).toBe(0);
  const network = find('Binance Smart Chain');
  expect(network.props.numberOfLines).toBe(1);
  expect(StyleSheet.flatten(network.parent.props.style).flexShrink).toBe(1);
  // The whole amount stays in the text, the phone cuts it at the end.
  expect(find(USDT.totalBalance).props.numberOfLines).toBe(1);
  act(() => screen.unmount());
});
