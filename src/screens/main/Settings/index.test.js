/**
 * The chat library is not part of the app any more, so Settings must not offer
 * to switch the chat on. It does again once the library is back.
 *
 *   npx jest src/screens/main/Settings/index.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Linking, Text, TouchableOpacity} from 'react-native';
import InAppReview from 'react-native-in-app-review';
import FingerprintScanner from 'react-native-fingerprint-scanner';
import {showToast} from 'utils/toast';
import {consumeExpectedBackground} from 'utils/expectedBackground';
import Settings from '.';

let mockIsChatAvailable = false;

jest.mock('utils/xmtp', () => ({
  get IS_CHAT_AVAILABLE() {
    return mockIsChatAvailable;
  },
}));
const mockState = {settings: {chatsOptions: true}, auth: {}};
const mockDispatch = jest.fn();
const mockDisableBiometric = jest.fn(async () => {});
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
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
jest.mock('react-native-in-app-review', () => ({
  isAvailable: jest.fn(() => false),
  RequestInAppReview: jest.fn(async () => true),
}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  getFingerprintName: () => 'Fingerprint',
}));
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  disableBiometric: () => mockDisableBiometric(),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  fingerprintAuthOut: () => 'signed out of fingerprint',
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSlice',
  () => ({updateFingerprint: value => ['fingerprint', value]}),
);
jest.mock('components/ModalFingerprint', () => 'ModalFingerprint');
jest.mock('components/ModalFingerprintVerification', () => 'ModalVerification');
jest.mock('components/ModalConfirmEnableChatModal', () => 'ModalChat');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'SafeArea'}));
jest.mock('utils/common', () => ({inAppBrowserOptions: {}}));
jest.mock('utils/inAppBrowser', () => ({openInAppBrowser: jest.fn()}));
jest.mock('utils/wlData', () => ({
  URLData: {},
  IOS_APPSTORE_URL: 'https://apps.apple.com/app/id1',
}));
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

describe('fingerprint', () => {
  const toggle = async isOn => {
    mockState.settings.fingerprint = isOn;
    FingerprintScanner.isSensorAvailable.mockRejectedValueOnce(
      new Error('DeviceLocked'),
    );
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await rows(false);
    const [first] = screen.root.findAllByType('Switch');
    await act(async () => first.props.onValueChange(!isOn));
  };
  beforeEach(() => jest.clearAllMocks());

  it('can be switched off while the sensor does not work', async () => {
    await toggle(true);
    expect(mockDispatch).toHaveBeenCalledWith(['fingerprint', false]);
    expect(mockDisableBiometric).toHaveBeenCalledTimes(1);
  });

  it('is not switched on without a sensor', async () => {
    await toggle(false);
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(mockDisableBiometric).not.toHaveBeenCalled();
  });
});

describe('Rate', () => {
  const press = async () => {
    await rows(false);
    const row = screen.root
      .findAllByType(TouchableOpacity)
      .find(item =>
        item
          .findAllByType(Text)
          .some(({props}) => /^Rate/.test(String(props.children))),
      );
    await act(() => row.props.onPress());
  };
  let openURL;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  it('asks for a review in the app when the phone can', async () => {
    InAppReview.isAvailable.mockReturnValueOnce(true);
    await press();
    expect(InAppReview.RequestInAppReview).toHaveBeenCalledTimes(1);
    expect(openURL).not.toHaveBeenCalled();
  });

  it.each([
    ['is not there', () => {}],
    [
      'fails',
      () => {
        InAppReview.isAvailable.mockReturnValueOnce(true);
        InAppReview.RequestInAppReview.mockRejectedValueOnce(new Error('no'));
      },
    ],
  ])('opens the store when the review %s', async (_, prepare) => {
    prepare();
    await press();
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(openURL.mock.lastCall[0]).toMatch(/^https:\/\//);
    expect(consumeExpectedBackground()).toBe(true);
  });

  it('says when the store cannot be opened', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    openURL.mockRejectedValue(new Error('no browser'));
    await press();
    expect(showToast.mock.lastCall[0].title).toBe(
      'The store could not be opened',
    );
    expect(consumeExpectedBackground()).toBe(false);
  });
});
