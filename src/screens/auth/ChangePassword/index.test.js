/**
 * Changing the password and switching the fingerprint on ask for the current
 * password with the same limit as in front of a payment, or it could be
 * guessed there as often as one likes.
 *
 *   npx jest src/screens/auth/ChangePassword
 */
import React from 'react';
import {Text} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import {Formik} from 'formik';
import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {verifySecretAccessPassword} from 'security/secretAccess';
import {captureError} from 'services/logger';
import {showToast} from 'utils/toast';
import ChangePassword from 'screens/auth/ChangePassword';
import ModalFingerprintVerification from 'components/ModalFingerprintVerification';

jest.mock('react-redux', () => ({useDispatch: () => jest.fn()}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  changePassword: jest.fn(async () => {}),
  enableBiometric: jest.fn(async () => {}),
}));
jest.mock('security/secretAccess', () => ({
  verifySecretAccessPassword: jest.fn(),
  secretAccessWaitMessage: seconds => `Wait ${seconds} seconds.`,
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  changePasswordSuccess: jest.fn(),
  fingerprintAuthSuccess: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  getFingerprintName: () => 'Fingerprint',
}));
jest.mock('services/logger', () => ({captureError: jest.fn()}));
jest.mock('security/biometricPrompt', () => ({BIOMETRIC_PROMPT: {}}));
jest.mock('utils/dimensions', () => ({useFloatingHeight: () => 800}));
jest.mock('utils/validationSchema', () => ({}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('hooks/usePreventScreenshot', () => ({
  usePreventScreenshot: jest.fn(),
}));
jest.mock('hooks/useKeyboardHeight', () => ({useKeyboardHeight: () => 0}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: 'DokSafeAreaView',
}));
jest.mock('assets/images/icons/close.svg', () => 'CloseIcon');
// react-native-paper/babel turns each import into its own path.
jest.mock('react-native-paper/lib/module/components/Modal', () => 'Modal');
jest.mock(
  'react-native-paper/lib/module/components/Portal/Portal',
  () => 'Portal',
);
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => require('react-native').Text,
);
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => {
    const TextInput = () => null;
    TextInput.Icon = () => null;
    return TextInput;
  },
);

const values = {currentPassword: 'old', newPassword: 'new'};
const submit = async element => {
  let screen;
  await act(async () => {
    screen = TestRenderer.create(element);
  });
  await act(() => screen.root.findByType(Formik).props.onSubmit(values));
  return screen.root
    .findAllByType(Text)
    .map(node => [node.props.children].flat().join(''));
};

beforeEach(() => jest.clearAllMocks());

describe.each([
  [
    'ChangePassword',
    () => <ChangePassword navigation={{goBack: jest.fn()}} />,
    () => vault.changePassword,
    '* You have entered an invalid password',
  ],
  [
    'ModalFingerprintVerification',
    () => <ModalFingerprintVerification visible hideModal={jest.fn()} />,
    () => vault.enableBiometric,
    '* Wrong password',
  ],
])('%s', (_, element, action, wrongText) => {
  it('a wrong password is counted and changes nothing', async () => {
    verifySecretAccessPassword.mockResolvedValue({ok: false, waitSeconds: 0});
    expect(await submit(element())).toContain(wrongText);
    expect(verifySecretAccessPassword).toHaveBeenCalledWith('old');
    expect(action()).not.toHaveBeenCalled();
  });

  it('says how long to wait after too many wrong ones', async () => {
    verifySecretAccessPassword.mockResolvedValue({ok: false, waitSeconds: 30});
    expect(await submit(element())).toContain('* Wait 30 seconds.');
    expect(action()).not.toHaveBeenCalled();
  });

  it('one that could not be checked is no wrong one', async () => {
    verifySecretAccessPassword.mockResolvedValue({
      ok: false,
      waitSeconds: 0,
      error: new Error('storage'),
    });
    expect(await submit(element())).not.toContain(wrongText);
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(action()).not.toHaveBeenCalled();
  });

  it('sent twice, one password is checked once', async () => {
    let answer;
    verifySecretAccessPassword.mockImplementation(
      () => new Promise(resolve => (answer = resolve)),
    );
    let screen;
    await act(async () => {
      screen = TestRenderer.create(element());
    });
    const {onSubmit} = screen.root.findByType(Formik).props;
    await act(async () => {
      const running = [onSubmit(values), onSubmit(values)];
      answer({ok: false, waitSeconds: 0});
      await Promise.all(running);
    });
    expect(verifySecretAccessPassword).toHaveBeenCalledTimes(1);
  });

  it('the right one goes on', async () => {
    verifySecretAccessPassword.mockResolvedValue({ok: true, waitSeconds: 0});
    await submit(element());
    expect(action()).toHaveBeenCalledTimes(1);
  });
});
