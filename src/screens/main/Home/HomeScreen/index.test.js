/**
 * Home, the page that is always there: what could not be read without
 * internet is read again, and a site link that cannot connect says so.
 *
 *   npx jest src/screens/main/Home/HomeScreen
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Provider} from 'react-redux';
import {configureStore} from '@reduxjs/toolkit';
import {
  extraDataSlice,
  setIsWalletConnectInitialized,
  setWcUri,
} from 'dok-wallet-blockchain-networks/redux/extraData/extraDataSlice';
import {createWalletConnection} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {showToast} from 'utils/toast';
import HomeScreen from 'screens/main/Home/HomeScreen';

let mockOnNetwork;
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: listener => {
    mockOnNetwork = listener;
    return () => {};
  },
}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  checkBatchDelegation: () => () => ({unwrap: async () => null}),
  refreshCoins: () => ({type: 'refreshCoins'}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/currency/currencySlice',
  () => ({}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/messages/messageSlice',
  () => ({}),
);
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({
  createWalletConnection: jest.fn(),
  getConnectErrorMessage: () => 'The link was used already.',
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/navigation', () => ({
  MainNavigation: {getCurrentRouteName: () => 'Home'},
}));
jest.mock('utils/xmtp', () => ({XMTP: {unSubscribeStream: jest.fn()}}));
jest.mock('utils/openSendForm', () => ({}));
jest.mock('utils/hapticFeedback', () => ({}));
jest.mock('utils/wlData', () => ({LOGO_SINGLE: 'Logo'}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('react-native-paper', () => ({Portal: 'View', Provider: 'View'}));
jest.mock('@react-native-clipboard/clipboard', () => ({}));
jest.mock('assets/images/sidebarIcons/QRCode.svg', () => 'Icon');
jest.mock('assets/images/sidebarIcons/BurgerMenu.svg', () => 'Icon');
jest.mock('assets/images/icons/filter-list.svg', () => 'Icon');
jest.mock('assets/images/icons/add-circle.svg', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'View'}));
jest.mock('components/ModalQR', () => ({ModalQR: 'Window'}));
jest.mock('components/VerifyInfo', () => ({VerifyInfoModal: 'Window'}));
jest.mock('components/ModalBatchDelegation', () => 'Window');
jest.mock('components/NewsBottomSheet', () => 'Window');
jest.mock('components/SortMenu', () => 'Window');
jest.mock('components/AddCoins', () => 'Window');
jest.mock('components/MessageBubble', () => 'Bubble');
jest.mock('components/Coins', () => 'Coins');

let store;
let sent;
let screen;
const wallets = coin => ({
  allWallets: [{clientId: 'w1', isBackedup: true, coins: [coin]}],
  currentWalletClientId: 'w1',
});
const open = () =>
  act(async () => {
    screen = TestRenderer.create(
      <Provider store={store}>
        <HomeScreen navigation={{navigate: jest.fn()}} route={{}} />
      </Provider>,
    );
  });

beforeEach(async () => {
  jest.clearAllMocks();
  sent = [];
  store = configureStore({
    reducer: (state, action) => {
      sent.push(action.type);
      return {
        currency: {},
        message: {},
        settings: {},
        walletConnect: {},
        wallets: wallets({}),
        ...state,
        ...(action.type === 'refreshed' && {wallets: wallets(action.coin)}),
        extraData: extraDataSlice.reducer(state?.extraData, action),
      };
    },
  });
  await open();
});
afterEach(() => act(() => screen.unmount()));

const network = isConnected => act(async () => mockOnNetwork({isConnected}));

it('the coins are shown', () => {
  expect(screen.root.findAllByType('Coins')).toHaveLength(1);
});

it.each([
  ['a balance', 'isBalanceUnread'],
  ['a price', 'isPriceUnread'],
])('%s that was not read offline does not stay old', async (_, mark) => {
  await network(false);
  await act(async () =>
    store.dispatch({type: 'refreshed', coin: {[mark]: true}}),
  );
  expect(sent).not.toContain('refreshCoins');
  await network(true);
  expect(sent.filter(type => type === 'refreshCoins')).toHaveLength(1);
});

it('nothing is asked again when everything was read', async () => {
  await network(false);
  await network(true);
  expect(sent).not.toContain('refreshCoins');
});

it('a site link that cannot connect does not fail in silence, or twice', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  createWalletConnection.mockRejectedValue(new Error('used'));
  await act(async () => {
    store.dispatch(setIsWalletConnectInitialized(true));
    store.dispatch(setWcUri('wc:1'));
  });
  expect(createWalletConnection).toHaveBeenCalledWith({uri: 'wc:1'});
  expect(showToast).toHaveBeenCalledWith(
    expect.objectContaining({title: 'Could not connect'}),
  );
  act(() => screen.unmount());
  await open();
  expect(createWalletConnection).toHaveBeenCalledTimes(1);
});
