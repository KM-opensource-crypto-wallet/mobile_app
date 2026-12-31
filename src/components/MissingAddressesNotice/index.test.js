/**
 * A restore could not bring back some addresses. Each wallet names its own, all
 * of them, until the user has closed the list, and only while it is open.
 *
 *   npx jest src/components/MissingAddressesNotice
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Modal, Text, TouchableOpacity} from 'react-native';
import {Provider} from 'react-redux';
import {configureStore} from '@reduxjs/toolkit';
import {
  setCurrentWalletClientId,
  setWalletRevealed,
  walletsSlice,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import MissingAddressesNotice from 'components/MissingAddressesNotice';

jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({}));
jest.mock('dok-wallet-blockchain-networks/service/dokApi', () => ({}));
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({}));
jest.mock('myWallet/wallet.service', () => ({}));
jest.mock('utils/scheduledPaymentNotifications', () => ({}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const TITLE = 'Some addresses of this wallet are missing';
const ETH = {chain_name: 'ethereum', derivePath: "m/44'/60'/7'/0/0"};
const many = Array.from({length: 40}, (_, i) => ({
  chain_name: 'ethereum',
  derivePath: `m/44'/60'/${i + 1}'/0/0`,
}));
const makeStore = () =>
  configureStore({
    reducer: {wallets: walletsSlice.reducer},
    preloadedState: {
      wallets: {
        ...walletsSlice.reducer(undefined, {type: '@@init'}),
        allWallets: [
          {
            clientId: 'a',
            walletName: 'Savings',
            coins: [],
            hideSettings: {isHidden: false},
            missingAddresses: many,
          },
          {clientId: 'b', walletName: 'Main', coins: []},
          {
            clientId: 'c',
            walletName: 'Other',
            coins: [],
            missingAddresses: [ETH],
          },
        ],
        currentWalletClientId: 'a',
      },
    },
  });

let store;
let screen;
beforeEach(() => {
  store = makeStore();
  act(() => {
    screen = TestRenderer.create(
      <Provider store={store}>
        <MissingAddressesNotice />
      </Provider>,
    );
  });
});
afterEach(() => act(() => screen.unmount()));

const textsIn = root =>
  root.findAllByType(Text).map(({props}) => props.children);
const texts = () => textsIn(screen.root);
// What the open window shows; '' while it is closed.
const listed = () =>
  screen.root
    .findAllByType(Modal)
    .filter(({props}) => props.visible)
    .map(window => textsIn(window).join('\n'))
    .join('');
const press = label =>
  act(() =>
    screen.root
      .findAllByType(TouchableOpacity)
      .find(button => textsIn(button).includes(label))
      .props.onPress(),
  );
const dispatch = action => act(() => store.dispatch(action));

it('names all addresses of the open wallet, and nothing of another one', () => {
  expect(texts()).toContain(TITLE);
  expect(listed()).toBe('');
  press('View');
  many.forEach(({derivePath}) =>
    expect(listed()).toContain(`Ethereum ${derivePath}`),
  );
  dispatch(setCurrentWalletClientId('b'));
  expect(texts()).not.toContain(TITLE);
  expect(listed()).toBe('');
});

it('comes again after "Later", not after "Done"', () => {
  press('View');
  press('Later');
  expect(listed()).toBe('');
  expect(texts()).toContain(TITLE);
  press('View');
  press('Done');
  expect(texts()).not.toContain(TITLE);
  const [a, , c] = store.getState().wallets.allWallets;
  expect(a).not.toHaveProperty('missingAddresses');
  expect(c.missingAddresses).toEqual([ETH]);
});

it('goes away with a wallet that hides itself, and stays closed after that', () => {
  press('View');
  dispatch(setWalletRevealed({clientId: 'a', isHidden: true}));
  // Another wallet is open now, with a list of its own that nobody opened.
  dispatch(setCurrentWalletClientId('c'));
  expect(texts()).toContain(TITLE);
  expect(listed()).toBe('');
  dispatch(setWalletRevealed({clientId: 'a', isHidden: false}));
  dispatch(setCurrentWalletClientId('a'));
  expect(texts()).toContain(TITLE);
  expect(listed()).toBe('');
});

it('cuts no line of the list', () => {
  press('View');
  const [list] = screen.root
    .findAllByType(Text)
    .filter(({props}) => String(props.children).includes('Ethereum'));
  expect(list.props.numberOfLines).toBeUndefined();
});
