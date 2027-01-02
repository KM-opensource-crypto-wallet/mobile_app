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
import {initWalletConnect} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {setWcUri} from 'dok-wallet-blockchain-networks/redux/extraData/extraDataSlice';
import {clearWalletConnectStorage} from 'security/walletConnectStorage';
import {showConnectError} from 'utils/connectToSite';

const mockState = {
  // The spinner is on.
  auth: {loading: true, hasAccount: true},
  settings: {},
  walletConnect: {isReduxStoreLoaded: false},
  notificationAlerts: {notificationAlerts: []},
  extraData: {wcUri: ''},
};
let mockBlock = null;
let mockHasSites = false;
const mockDispatch = jest.fn();
const mockNotification = {
  // A tapped reminder: the lock window opens for it.
  pendingScheduledPaymentData: {},
  consumePendingLoginRedirect: () => {},
  syncHiddenWalletsScheduledPayments: () => {},
};
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: selector => selector(mockState),
}));
jest.mock('hooks/useAppBlock', () => ({useAppBlock: () => mockBlock}));
jest.mock('hooks/useIsOnline', () => ({useIsOnline: () => true}));
jest.mock('hooks/useLaunchTasks', () => ({useLaunchTasks: () => {}}));
jest.mock('providers/hooks/useLocalNotification', () => ({
  useLocalNotification: () => mockNotification,
}));
jest.mock('routers/router', () => ({useRoute: () => null}));
jest.mock('redux/store', () => ({store: {getState: () => mockState}}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  resetNfts: jest.fn(),
  createClientIdIfNotExist: jest.fn(),
  createIfNotExistsMasterClientId: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    hasWalletConnectSessions: () => mockHasSites,
  }),
);
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({
  initWalletConnect: jest.fn(),
}));
jest.mock('security/walletConnectStorage', () => ({
  clearWalletConnectStorage: jest.fn(async () => {}),
}));
jest.mock('services/logger', () => ({
  addBreadcrumb: jest.fn(),
  captureError: jest.fn(),
}));
jest.mock('utils/connectToSite', () => ({showConnectError: jest.fn()}));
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
jest.mock('react-native-bootsplash', () => ({hide: async () => {}}));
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

describe('the start of WalletConnect', () => {
  const error = new Error('no storage');
  const unlock = () => {
    mockState.auth = {...mockState.auth, isVaultUnlocked: true};
    return show(null);
  };
  const openLink = uri => {
    mockState.extraData = {wcUri: uri};
    return show(null);
  };
  beforeEach(() => {
    initWalletConnect.mockResolvedValue(undefined);
    mockDispatch.mockImplementation(action => {
      if (action?.type === setWcUri.type) {
        mockState.extraData = {wcUri: action.payload};
      }
    });
    mockState.walletConnect = {isReduxStoreLoaded: true};
  });
  afterEach(() => {
    mockDispatch.mockReset();
    mockHasSites = false;
    mockState.auth = {...mockState.auth, isVaultUnlocked: false};
    mockState.walletConnect = {isReduxStoreLoaded: false};
    mockState.extraData = {wcUri: ''};
  });

  it('waits for the unlock when a site is connected', async () => {
    mockHasSites = true;
    await show(null);
    expect(initWalletConnect).not.toHaveBeenCalled();
    await unlock();
    expect(initWalletConnect).toHaveBeenCalledTimes(1);
    expect(clearWalletConnectStorage).not.toHaveBeenCalled();
  });

  it('only removes leftovers without a site, until the first link', async () => {
    await unlock();
    expect(clearWalletConnectStorage).toHaveBeenCalledTimes(1);
    expect(initWalletConnect).not.toHaveBeenCalled();
    await openLink('wc:abc@2');
    await openLink('wc:def@2');
    expect(initWalletConnect).toHaveBeenCalledTimes(1);
  });

  it('says so when it fails for a link, and the next link tries again', async () => {
    initWalletConnect.mockRejectedValue(error);
    await unlock();
    await openLink('wc:abc@2');
    expect(showConnectError).toHaveBeenCalledWith(error);
    expect(mockState.extraData.wcUri).toBe('');
    await show(null);
    expect(initWalletConnect).toHaveBeenCalledTimes(1);
    await openLink('wc:def@2');
    expect(initWalletConnect).toHaveBeenCalledTimes(2);
  });

  it('says nothing when it fails and no link waits', async () => {
    mockHasSites = true;
    initWalletConnect.mockRejectedValue(error);
    await unlock();
    expect(initWalletConnect).toHaveBeenCalledTimes(1);
    expect(showConnectError).not.toHaveBeenCalled();
  });
});
