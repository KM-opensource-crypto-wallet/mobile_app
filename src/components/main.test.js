/**
 * A disabled app, or one that is too old: the block takes the place of the
 * whole app, whatever is open at that moment.
 *
 *   npx jest src/components/main.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import Main from 'components/main';

const mockState = {
  // The spinner is on.
  auth: {loading: true, hasAccount: true},
  settings: {errorReporting: null},
  walletConnect: {isReduxStoreLoaded: false},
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
    getMasterClientId: () => 'install',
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
  setupOneSignal: () => {},
  addNotificationClickListener: () => {},
  removeNotificationClickListener: () => {},
}));
jest.mock('utils/inAppBrowser', () => ({}));
jest.mock('utils/pushLink', () => ({}));
jest.mock('react-native-bootsplash', () => ({}));
jest.mock('rn-android-keyboard-adjust', () => ({}));
jest.mock('react-native-applifecycle', () => ({
  AppLifecycle: {addEventListener: () => ({remove: () => {}})},
}));
jest.mock('react-native-permissions', () => ({
  checkNotifications: async () => ({status: 'denied'}),
  RESULTS: {},
}));
jest.mock('@react-navigation/native', () => ({NavigationContainer: 'Pages'}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: 'Root',
}));
jest.mock('@gorhom/bottom-sheet', () => ({BottomSheetModalProvider: 'Sheets'}));
jest.mock('react-native-popup-menu', () => ({MenuProvider: 'Menus'}));
jest.mock('react-native-safe-area-context', () => ({}));
jest.mock('components/LoginModal', () => 'LockWindow');
jest.mock('components/ModalErrorReporting', () => 'ReportsWindow');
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
  expect(isWindowOpen('ReportsWindow')).toBe(true);
  await show(block);
  expect(onScreen()).toEqual([page]);
});

it('no second sign-in lies over the first one after a block', async () => {
  expect(isWindowOpen('LockWindow')).toBe(true);
  await show({isUpdate: true});
  await show(null);
  expect(isWindowOpen('LockWindow')).toBe(false);
});
