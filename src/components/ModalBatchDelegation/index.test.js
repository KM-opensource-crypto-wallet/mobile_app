/**
 * "Turn off now" costs a network fee. The user is told what is known about the
 * removal, so nobody pays twice and nobody thinks that the account is safe
 * while it is not.
 *
 *   npx jest src/components/ModalBatchDelegation
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {Provider} from 'react-redux';
import {configureStore} from '@reduxjs/toolkit';
import Toast from 'react-native-toast-message';
import {getCoin} from 'dok-wallet-blockchain-networks/cryptoChain';
import {markMaybeSent} from 'dok-wallet-blockchain-networks/helper/sendErrors';
import {walletsSlice} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import ModalBatchDelegation from 'components/ModalBatchDelegation';

jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({
  getCoin: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/service/dokApi', () => ({}));
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({}));
jest.mock('myWallet/wallet.service', () => ({}));
jest.mock('utils/scheduledPaymentNotifications', () => ({}));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const ADDRESS = '0x2222222222222222222222222222222222222222';
const HASH = `0x${'cd'.repeat(32)}`;
const eth = {
  _id: 'eth',
  chain_name: 'ethereum',
  type: 'coin',
  symbol: 'ETH',
  address: ADDRESS,
};
const notice = {coinId: 'eth', chain_symbol: 'ETH', address: ADDRESS};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

// Presses "Turn off now"; `network` is what the nodes answer.
const turnOff = async network => {
  getCoin.mockResolvedValue({
    revokeDelegation: async () => HASH,
    ...network,
  });
  Toast.show.mockClear();
  const onClose = jest.fn();
  const store = configureStore({
    reducer: (state = {}) => state,
    preloadedState: {
      wallets: {
        ...walletsSlice.reducer(undefined, {type: '@@init'}),
        allWallets: [{clientId: 'w1', phrase: 'x', coins: [eth]}],
        currentWalletClientId: 'w1',
      },
      settings: {localCurrency: 'USD'},
      customRpc: {},
    },
  });
  let screen;
  await act(async () => {
    screen = TestRenderer.create(
      <Provider store={store}>
        <ModalBatchDelegation notice={notice} onClose={onClose} />
      </Provider>,
    );
  });
  await act(async () =>
    screen.root.findAllByType(TouchableOpacity)[1].props.onPress(),
  );
  const error = screen.root
    .findAllByType(Text)
    .map(({props}) => String(props.children))
    .find(text => text.startsWith('Failed'));
  act(() => screen.unmount());
  return {
    toasts: Toast.show.mock.calls.map(([{text1, text2}]) => [text1, text2]),
    error,
    isClosed: onClose.mock.calls.length === 1,
  };
};

it('says only what is known about the removal', async () => {
  const lostAnswer = await turnOff({
    revokeDelegation: async () => {
      throw markMaybeSent(new Error('request timeout'), HASH);
    },
  });
  expect(lostAnswer).toEqual({
    toasts: [
      [
        'Removal not confirmed',
        expect.stringContaining('check your history before you try again'),
      ],
    ],
    error: undefined,
    isClosed: true,
  });

  const waiting = await turnOff({waitForConfirmation: async () => 'pending'});
  expect(waiting).toEqual({
    toasts: [['Removal submitted', 'It should finish within a minute.']],
    error: undefined,
    isClosed: true,
  });

  const done = await turnOff({
    waitForConfirmation: async () => ({status: 'success'}),
  });
  expect(done.toasts).toEqual([['Batch sending switched off', undefined]]);

  // A toast would lie behind the window, so the window says it.
  const refused = await turnOff({
    revokeDelegation: async () => {
      throw new Error('insufficient funds for gas');
    },
  });
  expect(refused).toEqual({
    toasts: [],
    error: 'Failed to switch off batch sending: insufficient funds for gas',
    isClosed: false,
  });
});
