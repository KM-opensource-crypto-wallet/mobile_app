import {Alert, Linking} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {consumeExpectedBackground} from 'utils/expectedBackground';
import {openSupportEmail, openSupportTelegram} from './contactSupport';

jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('utils/wlData', () => ({
  CONTACT_DETAILS: {
    email: 'support@dokwallet.com',
    telegram: 'https://t.me/dokwallet',
  },
  WL_APP_NAME: 'Dok Wallet',
}));

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Nothing about the user or the phone is filled in for them.
it('opens the plain addresses', async () => {
  await openSupportEmail();
  await openSupportTelegram();
  expect(Linking.openURL.mock.calls).toEqual([
    ['mailto:support@dokwallet.com?subject=Dok%20Wallet%20support'],
    ['https://t.me/dokwallet'],
  ]);
});

it.each([
  ['email', openSupportEmail],
  ['Telegram', openSupportTelegram],
])(
  'leaves no mark for a later trip when %s does not open',
  async (_name, open) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await open();
    expect(consumeExpectedBackground()).toBe(true);
    Linking.openURL.mockRejectedValueOnce(new Error('no app for this link'));
    await open();
    expect(consumeExpectedBackground()).toBe(false);
  },
);

it.each([
  ['email', openSupportEmail, 'support@dokwallet.com'],
  ['Telegram', openSupportTelegram, 'https://t.me/dokwallet'],
])('shows the address when %s does not open', async (_name, open, contact) => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await open();
  expect(Alert.alert).not.toHaveBeenCalled();
  Linking.openURL.mockRejectedValueOnce(new Error('no app for this link'));
  await open();
  const [, message, buttons] = Alert.alert.mock.lastCall;
  expect(message).toContain(contact);
  buttons.find(button => button.text === 'Copy').onPress();
  expect(Clipboard.setString).toHaveBeenLastCalledWith(contact);
});
