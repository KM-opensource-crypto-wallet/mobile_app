/**
 * A start of the app, with and without internet: what is asked again when the
 * connection is back, and what is shown instead of the app. Real reducers and
 * the real retry module; only the phone and the server are played.
 *
 *   npx jest src/hooks/launch.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Provider} from 'react-redux';
import {combineReducers, configureStore} from '@reduxjs/toolkit';
import {cryptoProviderSlice} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice';
import {currencySlice} from 'dok-wallet-blockchain-networks/redux/currency/currencySlice';
import {
  currentTransferSlice,
  setCurrentTransferSubmitting,
} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import {notificationAlertsSlice} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import * as api from 'dok-wallet-blockchain-networks/service/dokApi';
import {fetchStoreVersion} from 'utils/storeVersion';
import {useAppBlock} from 'hooks/useAppBlock';
import {useIsOnline} from 'hooks/useIsOnline';
import {useLaunchTasks} from 'hooks/useLaunchTasks';

const mockPhone = {version: '0.0.45', onNetwork: null, onAppState: null};
jest.mock('@react-native-community/netinfo', () => ({
  configure: jest.fn(),
  refresh: jest.fn(async () => {}),
  addEventListener: listener => {
    mockPhone.onNetwork = listener;
    return () => {};
  },
}));
jest.mock('react-native-applifecycle', () => ({
  AppLifecycle: {
    addEventListener: (_, listener) => {
      mockPhone.onAppState = listener;
      return {remove: () => {}};
    },
  },
}));
jest.mock('react-native-device-info', () => ({
  // Also read while the files load, before the line above has run.
  getVersion: () => mockPhone?.version,
  getBuildNumber: () => '7',
}));
jest.mock('react-native-localize', () => ({getCountry: () => 'DE'}));
jest.mock('utils/wlData', () => ({IS_KIML_WALLET: true}));
jest.mock('utils/dimensions', () => ({IS_ANDROID: false, IS_IOS: true}));
jest.mock('utils/storeVersion', () => ({
  IS_STORE_CHECKED: true,
  fetchStoreVersion: jest.fn(),
}));
jest.mock('utils/pendingAlertDeletion', () => ({
  retryPendingAlertDeletions: jest.fn(async () => {}),
}));
jest.mock('dok-wallet-blockchain-networks/service/dokApi', () => ({
  getiOSBuyCryptoCountries: jest.fn(),
  getNewsAPI: jest.fn(),
  fetchCurrenciesAPI: jest.fn(),
  fetchRpcUrls: jest.fn(),
  getSubscriptionsByUser: jest.fn(),
}));

const MINUTE = 60 * 1000;
const LAUNCH_CALLS = [
  'getiOSBuyCryptoCountries',
  'getNewsAPI',
  'fetchCurrenciesAPI',
  'fetchRpcUrls',
  'getSubscriptionsByUser',
];
const calls = () => LAUNCH_CALLS.map(name => api[name].mock.calls.length);

// The server as it is now.
let server;
const respond = async value => {
  if (!server.isReachable || server.isDown) {
    // Without a stack: looking up its lines takes most of the time here.
    throw Object.assign(new Error('Network Error'), {stack: ''});
  }
  return {data: value};
};

let store;
let screen;
let block;
const Host = () => {
  const isOnline = useIsOnline();
  useLaunchTasks(isOnline);
  block = useAppBlock(isOnline);
  return null;
};
const pass = ms => act(() => jest.advanceTimersByTimeAsync(ms));
const network = async (isConnected, type = 'wifi') => {
  server.isReachable = isConnected === true;
  await act(async () => mockPhone.onNetwork({isConnected, type}));
  await pass(0);
};
const appState = async state => {
  await act(async () => mockPhone.onAppState(state));
  await pass(0);
};
const start = async ({savedStatus, isConnected = true} = {}) => {
  store = configureStore({
    reducer: combineReducers({
      cryptoProvider: cryptoProviderSlice.reducer,
      currency: currencySlice.reducer,
      currentTransfer: currentTransferSlice.reducer,
      notificationAlerts: notificationAlertsSlice.reducer,
      wallets: (state = {masterClientId: 'install', allWallets: []}) => state,
    }),
    preloadedState: {
      cryptoProvider: {
        ...cryptoProviderSlice.getInitialState(),
        ...savedStatus,
      },
    },
    middleware: getDefault =>
      getDefault({serializableCheck: false, immutableCheck: false}),
  });
  server.isReachable = isConnected === true;
  await act(async () => {
    screen = TestRenderer.create(
      <Provider store={store}>
        <Host />
      </Provider>,
    );
  });
  await act(async () => mockPhone.onNetwork({isConnected}));
  await pass(0);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Math, 'random').mockReturnValue(1);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockPhone.version = '0.0.45';
  server = {isReachable: true, settings: {disableMessage: ''}};
  api.getiOSBuyCryptoCountries.mockImplementation(() =>
    respond(server.settings),
  );
  api.getNewsAPI.mockImplementation(key =>
    respond([{key, message: 'Good news'}]),
  );
  api.fetchCurrenciesAPI.mockImplementation(() => respond({data: []}));
  api.fetchRpcUrls.mockImplementation(() => respond({url: {}, free_url: {}}));
  api.getSubscriptionsByUser.mockImplementation(() => respond([]));
  fetchStoreVersion.mockImplementation(async () => (await respond('')).data);
});
afterEach(async () => {
  await act(async () => screen.unmount());
  jest.restoreAllMocks();
  LAUNCH_CALLS.forEach(name => api[name].mockReset());
  jest.useRealTimers();
});

const DISABLED = {disableMessage: 'This wallet is closed.'};

describe('the calls of a start', () => {
  it('with internet: each one once', async () => {
    await start();
    expect(calls()).toEqual([1, 1, 1, 1, 1]);
    expect(store.getState().currency.newsMessage).toBe('Good news');
    expect(api.getiOSBuyCryptoCountries).toHaveBeenCalledWith({
      country: 'DE',
      fromDevice: 'ios',
      appVersion: '0.0.45',
    });
    expect(api.getNewsAPI).toHaveBeenCalledWith('ios_0.0.45_7');
  });

  it('without internet: all of them as soon as it is back', async () => {
    await start({isConnected: false});
    const offline = calls();
    await pass(60 * MINUTE);
    // Nothing is asked while there is no connection.
    expect(calls()).toEqual(offline);
    expect(store.getState().currency.newsMessage).toBeFalsy();

    await network(true);
    expect(calls()).toEqual(offline.map(count => count + 1));
    expect(store.getState().currency.newsMessage).toBe('Good news');
  });

  it('the server is down: asked again until it answers', async () => {
    server.isDown = true;
    await start();
    expect(api.getNewsAPI).toHaveBeenCalledTimes(1);
    // 2 + 4 + 8 + 16 seconds.
    await pass(31 * 1000);
    expect(api.getNewsAPI).toHaveBeenCalledTimes(5);
    server.isDown = false;
    await pass(5 * MINUTE);
    expect(store.getState().currency.newsMessage).toBe('Good news');
  });

  it('news that was read and closed does not come back', async () => {
    await start();
    await act(async () =>
      store.dispatch(currencySlice.actions.setNewsMessage('')),
    );
    await network(false);
    await network(true);
    await appState('background');
    await pass(60 * MINUTE);
    await appState('active');
    expect(api.getNewsAPI).toHaveBeenCalledTimes(1);
    expect(store.getState().currency.newsMessage).toBe('');
  });

  it('in the background nothing is asked, afterwards what is old', async () => {
    await start();
    await appState('background');
    await pass(60 * MINUTE);
    expect(calls()).toEqual([1, 1, 1, 1, 1]);
    await appState('active');
    // The settings and the server list only.
    expect(calls()).toEqual([2, 1, 1, 2, 1]);
  });
});

describe('a disabled app', () => {
  it('started offline opens, and is blocked once the internet is back', async () => {
    server.settings = DISABLED;
    await start({isConnected: false});
    expect(block).toBe(null);
    await pass(10 * MINUTE);
    expect(block).toBe(null);
    await network(true);
    expect(block).toEqual({
      isUpdate: false,
      message: 'This wallet is closed.',
    });
  });

  const KNOWN = {...DISABLED, statusAppVersion: '0.0.45'};

  it('known from before: blocked at once, also when our server is cut off', async () => {
    api.getiOSBuyCryptoCountries.mockImplementation(
      () => new Promise(() => {}),
    );
    await start({savedStatus: KNOWN});
    expect(block?.message).toBe('This wallet is closed.');
    await pass(60 * MINUTE);
    expect(block?.message).toBe('This wallet is closed.');
  });

  it('known from before: opens offline, and is back with the connection', async () => {
    server.settings = DISABLED;
    await start({savedStatus: KNOWN, isConnected: false});
    expect(block).toBe(null);
    // The server is not even asked yet.
    server.isReachable = false;
    await act(async () => mockPhone.onNetwork({isConnected: true}));
    expect(block?.message).toBe('This wallet is closed.');
    await network(false);
    expect(block).toBe(null);
  });

  it('a network of an unknown kind counts as online', async () => {
    await start({savedStatus: KNOWN, isConnected: false});
    // What NetInfo sends for it, on both platforms.
    await act(async () =>
      mockPhone.onNetwork({isConnected: false, type: 'unknown'}),
    );
    expect(block?.message).toBe('This wallet is closed.');
    await network(false, 'none');
    expect(block).toBe(null);
  });

  it('an app that is never closed hears of it, and of its end', async () => {
    await start();
    expect(block).toBe(null);
    server.settings = DISABLED;
    await pass(10 * MINUTE);
    expect(block?.message).toBe('This wallet is closed.');
    server.settings = {disableMessage: ''};
    await pass(10 * MINUTE);
    expect(block).toBe(null);
  });

  it('waits for a payment on its way', async () => {
    await start();
    server.settings = DISABLED;
    await pass(9 * MINUTE);
    await act(async () => store.dispatch(setCurrentTransferSubmitting(true)));
    await pass(2 * MINUTE);
    expect(store.getState().cryptoProvider.disableMessage).toBe(
      'This wallet is closed.',
    );
    expect(block).toBe(null);
    await act(async () => store.dispatch(setCurrentTransferSubmitting(false)));
    expect(block?.message).toBe('This wallet is closed.');
  });

  it('a payment flag that is never taken back holds it 3 minutes', async () => {
    await start({savedStatus: KNOWN, isConnected: false});
    await act(async () => store.dispatch(setCurrentTransferSubmitting(true)));
    server.settings = DISABLED;
    await network(true);
    expect(block).toBe(null);
    await pass(3 * MINUTE);
    expect(block?.message).toBe('This wallet is closed.');
  });
});

describe('a newer version in the store', () => {
  it('is asked for in the next hour, and offline the wallet still opens', async () => {
    await start();
    expect(block).toBe(null);
    fetchStoreVersion.mockResolvedValue('0.0.46');
    await pass(60 * MINUTE);
    expect(block).toEqual({isUpdate: true, message: ''});
    await network(false);
    expect(block).toBe(null);
    await network(true);
    expect(block).toEqual({isUpdate: true, message: ''});
    // Taken back in the store.
    fetchStoreVersion.mockResolvedValue('0.0.45');
    await pass(60 * MINUTE);
    expect(block).toBe(null);
  });

  it('is known at the next start, also when that comes at once', async () => {
    fetchStoreVersion.mockResolvedValue('0.0.46');
    await start();
    const {cryptoProvider} = store.getState();
    await act(async () => screen.unmount());
    fetchStoreVersion.mockReturnValue(new Promise(() => {}));
    await start({savedStatus: cryptoProvider});
    expect(block).toEqual({isUpdate: true, message: ''});
  });
});

describe('an update the server wants', () => {
  const TOO_OLD = {disableMessage: 'Please update.', update_required: true};

  it('is asked for, and is over after the update, before any answer', async () => {
    server.settings = TOO_OLD;
    await start();
    expect(block).toEqual({isUpdate: true, message: 'Please update.'});

    const {cryptoProvider} = store.getState();
    await act(async () => screen.unmount());
    mockPhone.version = '0.0.46';
    await start({savedStatus: cryptoProvider, isConnected: false});
    await act(async () => mockPhone.onNetwork({isConnected: true}));
    expect(block).toBe(null);
  });
});
