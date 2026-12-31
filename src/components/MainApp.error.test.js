/**
 * A page that crashes: the user must see the error page, never a
 * white page or the splash.
 *
 *   npx jest src/components/MainApp.error.test.js
 */
import React from 'react';
import {act, create} from 'react-test-renderer';
import BootSplash from 'react-native-bootsplash';
import {press, texts} from 'components/WalletConnectRequest/testUtils';
import {captureError} from 'services/logger';
import {wipeAccountAndRestart} from 'utils/wipeAccount';
import MainApp from 'components/MainApp';

let mockCrash;
jest.mock('components/main', () => () => {
  if (mockCrash) {
    throw mockCrash;
  }
  return null;
});
jest.mock('utils/apiIntegrity', () => ({
  initializeDokApiIntegrity: jest.fn(async () => {}),
  setupDokApiIntegrity: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/config/dokApi', () => ({DokApi: {}}));
jest.mock('services/logger', () => ({
  captureError: jest.fn(),
}));
jest.mock('redux/store', () => ({
  store: {getState: () => ({}), subscribe: () => () => {}, dispatch: jest.fn()},
  persistor: {
    getState: () => ({bootstrapped: true}),
    subscribe: () => () => {},
  },
}));
jest.mock('react-native-bootsplash', () => ({hide: jest.fn(async () => {})}));
jest.mock('theme/ThemeContext', () => {
  const {createContext} = require('react');
  return {
    ThemeProvider: ({children}) => children,
    ThemeContext: createContext({theme: {}}),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('providers/LocalNotificationProvider', () => ({
  LocalNotificationProvider: ({children}) => children,
}));
jest.mock('components/Toasts', () => () => null);
jest.mock('utils/contactSupport', () => ({
  openSupportEmail: jest.fn(),
  openSupportTelegram: jest.fn(),
}));
jest.mock('utils/wipeAccount', () => ({
  wipeAccountAndRestart: jest.fn(async () => {}),
}));

let app;
beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockCrash = new Error('page crashed');
  await act(async () => (app = create(<MainApp />)));
});
afterEach(() => {
  act(() => app.unmount());
  console.error.mockRestore();
});

it('shows the error page', () => {
  expect(texts(app)).toContain('Something went wrong');
  expect(captureError).toHaveBeenCalledTimes(1);
  expect(captureError.mock.calls[0][0]).toBe(mockCrash);
});

// Only the screen that crashed would have hidden it.
it('does not leave the splash over it', () => {
  expect(BootSplash.hide).toHaveBeenCalled();
});

it('can still delete all data from there', async () => {
  const text = texts(app).find(value => /close and reopen/.test(value));
  for (let i = 0; i < 5; i += 1) {
    press(app, text);
  }
  press(app, 'Delete all data');
  await act(async () => press(app, 'Yes'));
  expect(wipeAccountAndRestart).toHaveBeenCalledWith({
    dispatch: expect.any(Function),
    reason: 'delete_all_data',
  });
});
