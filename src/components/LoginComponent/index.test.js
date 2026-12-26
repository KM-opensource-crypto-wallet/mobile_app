/**
 * The lock window after a fingerprint sign-in: it closes, also for someone
 * who has hidden wallets only and is sent to create or import one.
 *
 *   npx jest src/components/LoginComponent
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Provider} from 'react-redux';
import {configureStore} from '@reduxjs/toolkit';
import LoginComponent from 'components/LoginComponent';
import {biometricGate} from 'security/biometricPromptGate';

const mockReset = jest.fn();
// A function declaration, because the mocks below are lifted above a const.
function mockAction(type) {
  return () => ({type});
}
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({reset: mockReset}),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('react-native-paper', () => ({TextInput: 'TextInput'}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('components/ModalReset', () => 'ModalReset');
jest.mock('components/ModalInfo', () => 'ModalInfo');
jest.mock('utils/wlData', () => ({
  LOGO: 'Logo',
  LOGO_DARK: 'Logo',
  WL_APP_NAME: 'Wallet',
}));
jest.mock('utils/common', () => ({Constants: {lastAttempt: {}}}));
jest.mock('utils/validationSchema', () => ({}));
jest.mock('providers/hooks/useLocalNotification', () => ({
  useLocalNotification: () => ({consumePendingLoginRedirect: () => false}),
}));
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
}));
jest.mock('security/unlockFlow', () => ({
  UNLOCK_ERROR_CODES: {},
  getBiometricUnlockState: async () => 'ready',
  isInvalidPassword: () => false,
  unlockWithBiometric: () => async () => {},
  unlockWithPassword: () => async () => {},
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  fingerprintAuthSuccess: mockAction('fingerprint'),
  handleAttempts: mockAction('attempts'),
  loadingOff: mockAction('loadingOff'),
  loadingOn: mockAction('loadingOn'),
  logInSuccess: mockAction('logIn'),
  resetAttempts: mockAction('resetAttempts'),
  setLastAttempt: mockAction('lastAttempt'),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSelectors', () => ({
  getLastAttempt: () => null,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({isFingerprint: () => true, isWalletReset: () => false}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/extraData/extraSelectors',
  () => ({isNoUpdateAvailable: () => true}),
);

const open = {clientId: 'a', walletName: 'Open', coins: []};
const hidden = {
  clientId: 'h',
  walletName: 'Hidden',
  coins: [],
  hideSettings: {isHidden: true},
};

const signInWithFingerprint = async allWallets => {
  const wallets = {allWallets, currentWalletClientId: allWallets[0]?.clientId};
  const store = configureStore({reducer: {wallets: () => wallets}});
  const onClose = jest.fn();
  await act(async () => {
    TestRenderer.create(
      <Provider store={store}>
        <LoginComponent onClose={onClose} visible />
      </Provider>,
    );
  });
  return onClose;
};

beforeEach(() => {
  mockReset.mockClear();
  biometricGate.__resetForTests();
});

it('closes over the page that was open', async () => {
  expect(await signInWithFingerprint([open])).toHaveBeenCalledTimes(1);
  expect(mockReset).not.toHaveBeenCalled();
});

it.each([
  ['hidden wallets only', [hidden]],
  ['no wallet', []],
])('closes over the page to create a wallet: %s', async (_, wallets) => {
  expect(await signInWithFingerprint(wallets)).toHaveBeenCalledTimes(1);
  expect(mockReset.mock.lastCall[0].routes[0].name).toBe('ResetWallet');
});
