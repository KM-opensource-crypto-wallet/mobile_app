/** The message after a tap on "Copy private key" says what really happened. */
import Toast from 'react-native-toast-message';
import {copySecret} from 'utils/copySecret';
import {copyPrivateKey} from 'utils/copyPrivateKey';

jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: {show: jest.fn()},
}));
jest.mock('utils/hapticFeedback', () => ({
  triggerHapticFeedbackLight: jest.fn(),
}));
jest.mock('utils/copySecret', () => ({
  copySecret: jest.fn(),
  getSecretCopiedNote: () => 'note',
}));

describe('copyPrivateKey', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    [true, {type: 'successToast', text1: 'Private key copied', text2: 'note'}],
    [false, {type: 'errorToast', text1: 'Private key not copied'}],
  ])('copySecret gave %s', async (answer, toast) => {
    copySecret.mockResolvedValue(answer);
    await copyPrivateKey('key');
    expect(copySecret).toHaveBeenCalledWith('key');
    expect(Toast.show).toHaveBeenCalledTimes(1);
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining(toast));
  });

  it.each([
    ['a newer copy, which has its own message', 'key', undefined],
    ['no key', undefined, false],
  ])('says nothing for %s', async (_name, key, answer) => {
    copySecret.mockResolvedValue(answer);
    await copyPrivateKey(key);
    expect(Toast.show).not.toHaveBeenCalled();
  });
});
