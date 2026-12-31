/**
 * A disabled app, or one that is too old: the block takes the place of the
 * whole app, whatever is open at that moment.
 *
 *   npx jest src/components/main.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import Main from 'components/main';
import {checkNotifications} from 'react-native-permissions';
import * as oneSignal from 'utils/onesignal';

const mockState = {
  // The spinner is on.
  auth: {loading: true, hasAccount: true},
  settings: {},
  walletConnect: {isReduxStoreLoaded: false},
  notificationAlerts: {notificationAlerts: []},
};
let mockBlock = null;
const mockNotification = {
  // A tapped reminder: the lock window opens for it.
  pendingScheduledPaymentData: {},
  consumePendingLoginRedirect: () => {},
};
jest.mock('react-redux', () => ({
  useDispatch: () => () => {},
  useSelector: selector => selector(mockState),
}));
jest.mock('hooks/useAppBlock', () => ({useAppBlock: () => mockBlock}));
jest.mock('hooks/useIsOnline', () => ({useIsOnline: () => true}));
jest.mock('hooks/useLaunchTasks', () => ({useLaunchTasks: () => {}}));
jest.mock('providers/hooks/useLocalNotification', () => ({
  useLocalNotification: () => mockNotification,
}));
jest.mock('routers/router', () => ({useRoute: () => null}));
jest.mock('redux/store', () => ({}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  resetNfts: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    hasWalletConnectSessions: () => false,
  }),
);
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({}));
jest.mock('security/walletConnectStorage', () => ({}));
jest.mock('utils/wlData', () => ({}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('utils/navigation', () => ({
  MainNavigation: {getCurrentRouteName: () => 'Home'},
}));
jest.mock('utils/onesignal', () => ({
  setupOneSignal: jest.fn(),
  initOneSignal: jest.fn(),
  stopOneSignal: jest.fn(),
  addNotificationClickListener: jest.fn(),
  removeNotificationClickListener: jest.fn(),
}));
jest.mock('utils/inAppBrowser', () => ({}));
jest.mock('utils/pushLink', () => ({}));
jest.mock('react-native-bootsplash', () => ({}));
jest.mock('rn-android-keyboard-adjust', () => ({}));
jest.mock('react-native-applifecycle', () => ({
  AppLifecycle: {addEventListener: () => ({remove: () => {}})},
}));
jest.mock('react-native-permissions', () => ({
  checkNotifications: jest.fn(async () => ({status: 'denied'})),
  RESULTS: {GRANTED: 'granted'},
}));
jest.mock('@react-navigation/native', () => ({NavigationContainer: 'Pages'}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: 'Root',
}));
jest.mock('@gorhom/bottom-sheet', () => ({BottomSheetModalProvider: 'Sheets'}));
jest.mock('react-native-popup-menu', () => ({MenuProvider: 'Menus'}));
jest.mock('react-native-safe-area-context', () => ({}));
jest.mock('components/LoginModal', () => 'LockWindow');
jest.mock('components/CoinSyncWidget', () => 'ScanButton');
jest.mock('components/Spinner', () => 'Spinner');
jest.mock('components/UpdateRequired', () => 'UpdateRequired');
jest.mock('components/DisableComponent', () => 'Disabled');

let main;
const show = block =>
  act(async () => {
    mockBlock = block;
    main.update(<Main />);
  });
const onScreen = () => main.toJSON().children.map(({type}) => type);
const isWindowOpen = type => main.root.findByType(type).props.visible;

beforeEach(async () => {
  // The start waits two seconds before it cleans up.
  jest.useFakeTimers();
  mockBlock = null;
  mockState.notificationAlerts = {notificationAlerts: []};
  jest.clearAllMocks();
  await act(async () => {
    main = TestRenderer.create(<Main />);
  });
});
afterEach(() => act(() => main.unmount()));

it.each([
  ['the update page', 'UpdateRequired', {isUpdate: true}],
  ['the disabled page', 'Disabled', {isUpdate: false}],
])('nothing of the app stays beside %s', async (_, page, block) => {
  expect(onScreen()).toEqual(['Pages', 'ScanButton', 'Spinner']);
  await show(block);
  expect(onScreen()).toEqual([page]);
});

it('no second sign-in lies over the first one after a block', async () => {
  expect(isWindowOpen('LockWindow')).toBe(true);
  await show({isUpdate: true});
  await show(null);
  expect(isWindowOpen('LockWindow')).toBe(false);
});

// It collects data about the phone as soon as it runs.
it('OneSignal runs only while there is a transaction notification', async () => {
  const setAlerts = async alerts => {
    mockState.notificationAlerts = {notificationAlerts: alerts};
    await show(null);
  };
  expect(oneSignal.setupOneSignal).not.toHaveBeenCalled();
  // Its native part would throw on Android before it was started.
  expect(oneSignal.addNotificationClickListener).not.toHaveBeenCalled();
  expect(oneSignal.stopOneSignal).toHaveBeenCalledTimes(1);

  await setAlerts([{id: 'a'}]);
  expect(oneSignal.setupOneSignal).toHaveBeenCalledTimes(1);
  expect(oneSignal.addNotificationClickListener).toHaveBeenCalledTimes(1);
  await setAlerts([{id: 'a'}, {id: 'b'}]);
  expect(oneSignal.setupOneSignal).toHaveBeenCalledTimes(1);

  await setAlerts([]);
  expect(oneSignal.removeNotificationClickListener).toHaveBeenCalledTimes(1);
  expect(oneSignal.stopOneSignal).toHaveBeenCalledTimes(2);
});

describe('OneSignal, when the phone answers late about the permission', () => {
  let answer;
  beforeEach(async () => {
    checkNotifications.mockReturnValueOnce(
      new Promise(resolve => (answer = resolve)),
    );
    mockState.notificationAlerts = {notificationAlerts: [{id: 'a'}]};
    await show(null);
  });
  const allow = () => act(async () => answer({status: 'granted'}));

  it('takes the pushes', async () => {
    await allow();
    expect(oneSignal.initOneSignal).toHaveBeenCalledTimes(1);
  });

  it('does not start again after the last notification is gone', async () => {
    mockState.notificationAlerts = {notificationAlerts: []};
    await show(null);
    await allow();
    expect(oneSignal.initOneSignal).not.toHaveBeenCalled();
  });
});
