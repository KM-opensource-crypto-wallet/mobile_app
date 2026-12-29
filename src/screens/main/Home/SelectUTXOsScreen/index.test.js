/**
 * Coins to pick by hand: the sum of an address is exact, and a refresh that
 * gets no answer does not leave the spinner.
 *
 *   npx jest src/screens/main/Home/SelectUTXOsScreen
 */
import React from 'react';
import {RefreshControl, Text} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import SelectUTXOsScreen from '.';

let mockRefresh;
jest.mock('react-redux', () => ({
  useDispatch: () => () => {
    const answer = mockRefresh();
    return Object.assign(
      answer.catch(() => {}),
      {unwrap: () => answer},
    );
  },
  useSelector: selector => selector(),
}));
const mockCoin = {
  _id: 'btc',
  address: 'bc1qme',
  chain_name: 'bitcoin',
  UTXOs: [
    {
      label: 'bc1qme',
      data: [
        {txid: 'ab', vout: 0, value: 0.1},
        {txid: 'ab', vout: 1, value: 0.2},
      ],
    },
  ],
};
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: () => mockCoin}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({clearSelectedUTXOs: jest.fn(), setCurrentTransferData: jest.fn()}),
);
jest.mock('@rneui/themed', () => ({CheckBox: 'CheckBox'}));
jest.mock('components/AddressTypeBadge', () => 'Badge');
jest.mock('components/Loading', () => 'Loading');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'SafeArea'}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

let screen;
beforeEach(async () => {
  mockRefresh = async () => {};
  await act(async () => {
    screen = TestRenderer.create(
      <SelectUTXOsScreen
        navigation={{setOptions: jest.fn(), navigate: jest.fn()}}
      />,
    );
  });
});
afterEach(() => act(() => screen.unmount()));

it('adds the coins of an address without rounding noise', () => {
  const texts = screen.root
    .findAllByType(Text)
    .map(({props}) => [props.children].flat().join(''));
  // Not 0.30000000000000004.
  expect(texts.find(text => text.includes('bc1qme'))).toMatch(/\(0\.3\)$/);
});

it('stops the spinner when a refresh gets no answer', async () => {
  mockRefresh = async () => {
    throw new Error('offline');
  };
  const spinner = () => screen.root.findAllByType(RefreshControl)[0].props;
  await act(async () => spinner().onRefresh());
  expect(spinner().refreshing).toBe(false);
});

it('a tap on a tick box selects, for one coin and for the whole address', () => {
  // The library knows onPress only: with onChange a tap on it was lost.
  const ticks = () =>
    screen.root.findAllByType('CheckBox').map(({props}) => props.checked);
  const tap = index =>
    act(() => screen.root.findAllByType('CheckBox')[index].props.onPress());
  const before = ticks();
  expect(before.length).toBeGreaterThan(2);
  expect(before).not.toContain(true);

  tap(1);
  expect(ticks()[1]).toBe(true);
  expect(ticks()[2]).toBe(false);
  tap(1);
  expect(ticks()).toEqual(before);

  tap(0);
  expect(ticks().slice(0, 3)).toEqual([true, true, true]);
});
