/**
 * The first screen waits for the app check, but not for ever.
 *
 *   npx jest src/components/MainApp.test.js
 */
import React from 'react';
import {act, create} from 'react-test-renderer';
import {initializeDokApiIntegrity} from 'utils/apiIntegrity';
import Main from 'components/main';
import MainApp from 'components/MainApp';

jest.mock('utils/apiIntegrity', () => ({
  initializeDokApiIntegrity: jest.fn(),
  setupDokApiIntegrity: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/config/dokApi', () => ({DokApi: {}}));
jest.mock('services/logger', () => ({
  attachDokApiLogging: jest.fn(),
  captureError: jest.fn(),
}));
jest.mock('redux/store', () => ({
  store: {getState: () => ({}), subscribe: () => () => {}, dispatch: () => {}},
  persistor: {
    getState: () => ({bootstrapped: true}),
    subscribe: () => () => {},
  },
}));
jest.mock('react-native-bootsplash', () => ({hide: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeProvider: ({children}) => children,
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('providers/LocalNotificationProvider', () => ({
  LocalNotificationProvider: ({children}) => children,
}));
jest.mock('components/main', () => () => null);
jest.mock('components/Toasts', () => () => null);
jest.mock('components/ErrorComponent', () => () => null);

let app;
const open = () => act(async () => (app = create(<MainApp />)));
const isOpen = () => app.root.findAllByType(Main).length > 0;
const pass = ms => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => app.unmount());
  jest.useRealTimers();
});

it('opens after 5 seconds when the app check gives no answer', async () => {
  initializeDokApiIntegrity.mockReturnValue(new Promise(() => {}));
  await open();
  await pass(4999);
  expect(isOpen()).toBe(false);
  await pass(1);
  expect(isOpen()).toBe(true);
});

it('opens at once when the app check is done', async () => {
  initializeDokApiIntegrity.mockResolvedValue();
  await open();
  expect(isOpen()).toBe(true);
});
