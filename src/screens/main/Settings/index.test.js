/**
 * The chat library is not part of the app any more, so Settings must not offer
 * to switch the chat on. It does again once the library is back.
 *
 *   npx jest src/screens/main/Settings/index.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import Settings from '.';

let mockIsChatAvailable = false;

jest.mock('utils/xmtp', () => ({
  get IS_CHAT_AVAILABLE() {
    return mockIsChatAvailable;
  },
}));
const mockState = {settings: {chatsOptions: true}};
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: selector => {
    try {
      return selector(mockState);
    } catch (e) {
      return undefined;
    }
  },
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));
jest.mock('assets/images/settings/local-currency.svg', () => 'Icon');
jest.mock('assets/images/settings/set-currency.svg', () => 'Icon');
jest.mock('assets/images/settings/notifications.svg', () => 'Icon');
jest.mock('assets/images/settings/change-pass.svg', () => 'Icon');
jest.mock('assets/images/settings/show-phrase.svg', () => 'Icon');
jest.mock('assets/images/settings/rate.svg', () => 'Icon');
jest.mock('assets/images/settings/privacy.svg', () => 'Icon');
jest.mock('assets/images/settings/mail.svg', () => 'Icon');
jest.mock('assets/images/sidebarIcons/Add.svg', () => 'Icon');
jest.mock(
  'react-native-paper/lib/module/components/Switch/Switch',
  () => 'Switch',
);
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-vector-icons/Entypo', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-vector-icons/FontAwesome6', () => 'Icon');
jest.mock('react-native-fingerprint-scanner', () => ({
  isSensorAvailable: jest.fn(async () => 'Touch ID'),
  release: jest.fn(),
}));
jest.mock('react-native-in-app-review', () => ({isAvailable: () => false}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  getFingerprintName: () => 'Fingerprint',
}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSlice',
  () => ({}),
);
jest.mock('components/ModalFingerprint', () => 'ModalFingerprint');
jest.mock('components/ModalFingerprintVerification', () => 'ModalVerification');
jest.mock('components/ModalConfirmEnableChatModal', () => 'ModalChat');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'SafeArea'}));
jest.mock('utils/common', () => ({inAppBrowserOptions: {}}));
jest.mock('utils/inAppBrowser', () => ({openInAppBrowser: jest.fn()}));
jest.mock('utils/wlData', () => ({URLData: {}}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('services/logger', () => ({logger: {}, captureError: jest.fn()}));
jest.mock('redux/storage/persistTiming', () => ({}));

let screen;
afterEach(async () => {
  await act(async () => screen.unmount());
});

const rows = async isChatAvailable => {
  mockIsChatAvailable = isChatAvailable;
  await act(async () => {
    screen = TestRenderer.create(
      <Settings navigation={{navigate: jest.fn()}} />,
    );
  });
  return screen.root
    .findAllByType(Text)
    .map(({props}) => [props.children].flat().join(''))
    .filter(text => /chat/i.test(text));
};

it('offers no chat, also when it was switched on in an older version', async () => {
  expect(await rows(false)).toEqual([]);
});

it('offers the chat again once it is available', async () => {
  expect(await rows(true)).toContain('Blockchain Chat');
});
