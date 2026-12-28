import {Alert, Linking} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {getSupportId} from 'services/logger';
import {consumeExpectedBackground} from 'utils/expectedBackground';
import {
  buildSupportEmailUrl,
  buildSupportTelegramUrl,
  openSupportEmail,
  openSupportTelegram,
} from './contactSupport';

jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('services/logger', () => ({getSupportId: jest.fn()}));
jest.mock('utils/wlData', () => ({
  CONTACT_DETAILS: {
    email: 'support@dokwallet.com',
    telegram: 'https://t.me/dokwallet',
  },
  WL_APP_NAME: 'Dok Wallet',
}));

const SUPPORT_ID = '1a0fc14f-b769-48e7-9df8-b9605282da40';
const DRAFT = 'Support%20ID%3A%201a0fc14f-b769-48e7-9df8-b9605282da40%0A%0A';

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('prefills the full Support ID in the support email', () => {
  getSupportId.mockReturnValue(SUPPORT_ID);
  expect(buildSupportEmailUrl()).toBe(
    `mailto:support@dokwallet.com?subject=Dok%20Wallet%20support&body=${DRAFT}`,
  );
});

it('prefills the full Support ID as the Telegram draft', () => {
  getSupportId.mockReturnValue(SUPPORT_ID);
  expect(buildSupportTelegramUrl()).toBe(
    `https://t.me/dokwallet?text=${DRAFT}`,
  );
});

it('leaves the draft out when there is no Support ID yet', () => {
  getSupportId.mockReturnValue('');
  expect(buildSupportEmailUrl()).toBe(
    'mailto:support@dokwallet.com?subject=Dok%20Wallet%20support',
  );
  expect(buildSupportTelegramUrl()).toBe('https://t.me/dokwallet');
});

it('opens the email and Telegram links', async () => {
  getSupportId.mockReturnValue(SUPPORT_ID);
  await openSupportEmail();
  await openSupportTelegram();
  expect(Linking.openURL).toHaveBeenNthCalledWith(1, buildSupportEmailUrl());
  expect(Linking.openURL).toHaveBeenNthCalledWith(2, buildSupportTelegramUrl());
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
