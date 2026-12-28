/**
 * The lock window. After a fingerprint sign-in it closes, also for someone
 * who has hidden wallets only and is sent to create or import one. Wrong
 * passwords are counted one by one, and the last one removes the account.
 *
 *   npx jest src/components/LoginComponent
 */
import React from 'react';
import {AppState} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import {Formik} from 'formik';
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
const mockUnlock = jest.fn(async () => {});
const mockAttempts = jest.fn();
const mockWipe = jest.fn(async () => {});
let mockIsResetOn = false;
jest.mock('utils/wipeAccount', () => ({
  wipeAccountAndRestart: (...args) => mockWipe(...args),
}));
jest.mock('security/unlockFlow', () => ({
  UNLOCK_ERROR_CODES: {},
  getBiometricUnlockState: async () => 'ready',
  isInvalidPassword: error => error?.code === 'invalid_password',
  unlockWithBiometric: () => async () => {},
  unlockWithPassword: password => () => mockUnlock(password),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  fingerprintAuthSuccess: mockAction('fingerprint'),
  // The real one notes the wipe before it answers.
  handleAttempts: () => dispatch => ({
    unwrap: async () => {
      const answer = mockAttempts();
      if (answer?.isWipeDue) {
        dispatch({type: 'auth/setWipeDue'});
      }
      return answer;
    },
  }),
  loadingOff: mockAction('loadingOff'),
  loadingOn: mockAction('loadingOn'),
  logInSuccess: mockAction('logIn'),
  resetAttempts: mockAction('resetAttempts'),
  setLastAttempt: mockAction('lastAttempt'),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSelectors', () => ({
  getIsWipeDue: state => state.auth.isWipeDue,
  getLastAttempt: () => null,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({
    isFingerprint: () => !mockIsResetOn,
    isWalletReset: () => mockIsResetOn,
  }),
);

const open = {clientId: 'a', walletName: 'Open', coins: []};
const hidden = {
  clientId: 'h',
  walletName: 'Hidden',
  coins: [],
  hideSettings: {isHidden: true},
};

let mockIsWipeDue = false;
let isStarted;
const openLock = async allWallets => {
  const wallets = {allWallets, currentWalletClientId: allWallets[0]?.clientId};
  const auth = (state = {isWipeDue: mockIsWipeDue}, {type}) =>
    type === 'auth/setWipeDue' ? {isWipeDue: true} : state;
  // Whether the start is over. Nothing here says whether the store or the
  // server ever answered: without internet the fingerprint opens the wallet too.
  const walletConnect = (state = {isReduxStoreLoaded: isStarted}, {type}) =>
    type === 'started' ? {isReduxStoreLoaded: true} : state;
  const store = configureStore({
    reducer: {auth, walletConnect, wallets: () => wallets},
  });
  const onClose = jest.fn();
  let screen;
  await act(async () => {
    screen = TestRenderer.create(
      <Provider store={store}>
        <LoginComponent onClose={onClose} visible />
      </Provider>,
    );
  });
  return {onClose, screen, store};
};
const signInWithFingerprint = async allWallets =>
  (await openLock(allWallets)).onClose;

beforeEach(() => {
  jest.clearAllMocks();
  mockIsResetOn = false;
  mockIsWipeDue = false;
  isStarted = true;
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

it('closes over that page after the password, too', async () => {
  // Switches the fingerprint off.
  mockIsResetOn = true;
  const {onClose, screen} = await openLock([hidden]);
  await act(() =>
    screen.root.findByType(Formik).props.onSubmit({password: 'right'}),
  );
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockReset.mock.lastCall[0].routes[0].name).toBe('ResetWallet');
});

it('asks for no fingerprint behind the splash screen', async () => {
  isStarted = false;
  AppState.currentState = 'background';
  const {onClose, store} = await openLock([open]);
  const [, onAppState] = AppState.addEventListener.mock.lastCall;
  await act(async () => onAppState('active'));
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => store.dispatch({type: 'started'}));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('no fingerprint opens a wallet that is being deleted', async () => {
  mockIsWipeDue = true;
  expect(await signInWithFingerprint([open])).not.toHaveBeenCalled();
  expect(mockWipe).toHaveBeenCalledTimes(1);
});

describe('with "Wallet Reset on Failure" on', () => {
  const wrongPassword = {code: 'invalid_password'};
  const enterPassword = async () => {
    mockIsResetOn = true;
    const {onClose, screen} = await openLock([open]);
    const form = screen.root.findByType(Formik);
    return {onClose, submit: () => form.props.onSubmit({password: 'typo'})};
  };

  it('pressing the button several times counts one wrong password', async () => {
    let answer;
    mockUnlock.mockReturnValueOnce(
      new Promise((_, reject) => (answer = () => reject(wrongPassword))),
    );
    const {submit} = await enterPassword();
    await act(async () => {
      const running = [submit(), submit(), submit()];
      answer();
      await Promise.all(running);
    });
    expect(mockUnlock).toHaveBeenCalledTimes(1);
    expect(mockAttempts).toHaveBeenCalledTimes(1);
    expect(mockWipe).not.toHaveBeenCalled();
    // The next one is checked again.
    mockUnlock.mockImplementationOnce(() => Promise.reject(wrongPassword));
    await act(() => submit());
    expect(mockAttempts).toHaveBeenCalledTimes(2);
  });

  it('the last wrong password removes the account, like "Delete all data"', async () => {
    mockUnlock.mockImplementationOnce(() => Promise.reject(wrongPassword));
    mockAttempts.mockReturnValueOnce({isWipeDue: true});
    const {onClose, submit} = await enterPassword();
    await act(() => submit());
    expect(mockWipe).toHaveBeenCalledTimes(1);
    expect(mockWipe).toHaveBeenCalledWith({
      dispatch: expect.any(Function),
      reason: 'failed_attempts',
    });
    expect(onClose).not.toHaveBeenCalled();
    // No other guess while it runs.
    await act(() => submit());
    expect(mockUnlock).toHaveBeenCalledTimes(1);
  });

  it('goes on with the wipe when the app was closed during it', async () => {
    mockIsWipeDue = true;
    const {onClose, submit} = await enterPassword();
    expect(mockWipe).toHaveBeenCalledTimes(1);
    await act(() => submit());
    expect(mockUnlock).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
