/**
 * The password window: a right password confirms, unless the window was closed
 * while it was being checked.
 *
 *   npx jest src/components/ModalConfirmTransaction
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {useSelector} from 'react-redux';
import ModalConfirmTransaction from 'components/ModalConfirmTransaction';
import {render, theme} from 'components/WalletConnectRequest/testUtils';
import {
  verifySecretAccessBiometric,
  verifySecretAccessPassword,
} from 'security/secretAccess';
import {ThemeContext} from 'theme/ThemeContext';

jest.mock('react-redux', () => ({useSelector: jest.fn()}));
jest.mock('assets/images/icons/close.svg', () => 'CloseIcon');
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({}));
jest.mock('security/biometricPrompt', () => ({}));
jest.mock('security/secretAccess', () => ({
  secretAccessMessage: jest.requireActual('security/secretAccess')
    .secretAccessMessage,
  verifySecretAccessBiometric: jest.fn(),
  verifySecretAccessPassword: jest.fn(),
}));
// The paths react-native-paper/babel turns its imports into.
jest.mock('react-native-paper/lib/module/components/Modal', () => 'Modal');
jest.mock(
  'react-native-paper/lib/module/components/Portal/Portal',
  () => 'Portal',
);
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => 'PaperText',
);
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'TextInput',
);
jest.mock('formik', () => ({
  Formik: ({onSubmit, children}) =>
    children({
      handleChange: () => jest.fn(),
      handleBlur: () => jest.fn(),
      handleSubmit: () => onSubmit({currentPassword: 'pw'}),
      values: {currentPassword: 'pw'},
      errors: {},
      touched: {},
    }),
}));
jest.mock('hooks/useKeyboardHeight', () => ({useKeyboardHeight: () => 0}));
jest.mock('utils/dimensions', () => ({useFloatingHeight: () => 500}));

const setUp = () => {
  let answer;
  const checked = new Promise(resolve => {
    answer = resolve;
  });
  verifySecretAccessPassword.mockReturnValueOnce(checked);
  verifySecretAccessBiometric.mockReturnValueOnce(checked.then(r => r.ok));
  const onSuccess = jest.fn();
  // A new function on every render, as the screens pass it.
  const element = visible => (
    <ModalConfirmTransaction
      visible={visible}
      hideModal={jest.fn()}
      onSuccess={() => onSuccess()}
    />
  );
  const screen = render(element(true));
  return {
    onSuccess,
    submit: () =>
      act(() => {
        screen.root.findByType('TextInput').props.onSubmitEditing();
      }),
    setVisible: visible =>
      act(() => {
        screen.update(
          <ThemeContext.Provider value={{theme}}>
            {element(visible)}
          </ThemeContext.Provider>,
        );
      }),
    answer: (result = {ok: true}) => act(async () => answer(result)),
    shows: text =>
      screen.root
        .findAllByType('PaperText')
        .some(({props}) => props.children === text),
  };
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  useSelector.mockReturnValue(false);
});
afterEach(() => jest.useRealTimers());

it('confirms once the password is right', async () => {
  const modal = setUp();
  modal.submit();
  await modal.answer();
  expect(modal.onSuccess).toHaveBeenCalledTimes(1);
});

it.each([
  [{ok: false, waitSeconds: 0}, '* Wrong password'],
  [
    {ok: false, waitSeconds: 0, error: new Error('storage unavailable')},
    'Your password could not be checked. Please try again.',
  ],
  [
    {ok: false, waitSeconds: 30},
    'Too many wrong passwords. Try again in 30 seconds.',
  ],
])('says why it did not confirm: %j', async (result, text) => {
  const modal = setUp();
  modal.submit();
  await modal.answer(result);
  expect(modal.shows(text)).toBe(true);
  expect(modal.onSuccess).not.toHaveBeenCalled();
});

it('confirms nothing when it was closed during the check', async () => {
  const modal = setUp();
  modal.submit();
  modal.setVisible(false);
  await modal.answer();
  expect(modal.onSuccess).not.toHaveBeenCalled();
});

it('confirms nothing for an opening that was closed and opened again', async () => {
  const modal = setUp();
  modal.submit();
  modal.setVisible(false);
  modal.setVisible(true);
  await modal.answer();
  expect(modal.onSuccess).not.toHaveBeenCalled();
});

it('confirms nothing with a fingerprint that comes after closing', async () => {
  useSelector.mockReturnValue(true);
  const modal = setUp();
  act(() => jest.advanceTimersByTime(200));
  modal.setVisible(false);
  await modal.answer();
  expect(verifySecretAccessBiometric).toHaveBeenCalled();
  expect(modal.onSuccess).not.toHaveBeenCalled();
});

it('asks for no fingerprint when it was closed right away', () => {
  useSelector.mockReturnValue(true);
  const modal = setUp();
  act(() => jest.advanceTimersByTime(100));
  modal.setVisible(false);
  act(() => jest.advanceTimersByTime(1000));
  expect(verifySecretAccessBiometric).not.toHaveBeenCalled();
});

it('asks for the fingerprint once, however often the screen renders', () => {
  useSelector.mockReturnValue(true);
  const modal = setUp();
  act(() => jest.advanceTimersByTime(200));
  modal.setVisible(true);
  modal.setVisible(true);
  act(() => jest.advanceTimersByTime(1000));
  expect(verifySecretAccessBiometric).toHaveBeenCalledTimes(1);
});
