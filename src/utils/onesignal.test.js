/**
 * OneSignal collects data as soon as it runs, so it runs only for a user who
 * has a transaction notification.
 *
 *   npx jest src/utils/onesignal.test.js
 */
import {NativeModules, Settings} from 'react-native';
import {OneSignal} from 'react-native-onesignal';

let mockIsIos = true;
jest.mock('react-native', () => ({
  Settings: {set: jest.fn()},
  NativeModules: {NativeKeygen: {setOneSignalReceivers: jest.fn()}},
}));
jest.mock('utils/dimensions', () => ({
  get IS_IOS() {
    return mockIsIos;
  },
}));
jest.mock('utils/wlData', () => ({ONESIGNAL_APP_ID: 'app-id'}));
jest.mock('react-native-onesignal', () => ({
  LogLevel: {Verbose: 6},
  OneSignal: {
    Debug: {setLogLevel: jest.fn()},
    initialize: jest.fn(),
    login: jest.fn(),
    logout: jest.fn(),
    setConsentRequired: jest.fn(),
    setConsentGiven: jest.fn(),
    Notifications: {
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    },
    User: {
      getOnesignalId: jest.fn(),
      pushSubscription: {optIn: jest.fn(), optOut: jest.fn()},
    },
  },
}));

// A fresh module per test: whether OneSignal started is module state.
const load = () => {
  let mod;
  jest.isolateModules(() => {
    mod = require('./onesignal');
  });
  return mod;
};

describe('onesignal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockIsIos = true;
    NativeModules.NativeKeygen.setOneSignalReceivers.mockResolvedValue(null);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts and opts in without giving OneSignal a device id', async () => {
    OneSignal.User.getOnesignalId.mockResolvedValue('os-1');
    const {initOneSignal} = load();
    await expect(initOneSignal()).resolves.toBe('os-1');
    expect(OneSignal.initialize).toHaveBeenCalledWith('app-id');
    expect(OneSignal.User.pushSubscription.optIn).toHaveBeenCalledTimes(1);
    expect(OneSignal.login).not.toHaveBeenCalled();
  });

  it('waits for the id of a new OneSignal user', async () => {
    OneSignal.User.getOnesignalId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValue('os-2');
    const {initOneSignal} = load();
    const id = initOneSignal();
    await jest.advanceTimersByTimeAsync(1000);
    await expect(id).resolves.toBe('os-2');
  });

  it('gives up on the id after a few seconds', async () => {
    OneSignal.User.getOnesignalId.mockResolvedValue(null);
    const {initOneSignal} = load();
    const id = initOneSignal();
    await jest.advanceTimersByTimeAsync(15000);
    await expect(id).resolves.toBeNull();
  });

  // Android's library sends 5 s after the last call, and nothing without the
  // consent. Then the push messages of the removed account still arrive.
  it('waits longer for the new user than the library on Android', async () => {
    let sentAt = Infinity;
    OneSignal.User.getOnesignalId.mockImplementation(async () =>
      Date.now() >= sentAt ? 'new' : 'old',
    );
    OneSignal.logout.mockImplementationOnce(() => {
      sentAt = Date.now() + 5000 + 2000;
    });
    const {setupOneSignal, logoutOneSignal} = load();
    setupOneSignal();
    OneSignal.setConsentGiven.mockClear();
    const done = logoutOneSignal();
    await jest.advanceTimersByTimeAsync(6900);
    expect(OneSignal.setConsentGiven.mock.calls).toEqual([[true]]);
    await jest.advanceTimersByTimeAsync(1000);
    await done;
    expect(OneSignal.setConsentGiven.mock.calls).toEqual([[true], [false]]);
  });

  it('starts OneSignal only once', async () => {
    OneSignal.User.getOnesignalId.mockResolvedValue('os-1');
    const {initOneSignal, setupOneSignal} = load();
    setupOneSignal();
    await initOneSignal();
    expect(OneSignal.initialize).toHaveBeenCalledTimes(1);
  });

  it('gives the consent before it starts, and the mark for the iPhone', () => {
    const {setupOneSignal} = load();
    setupOneSignal();
    expect(OneSignal.setConsentRequired).toHaveBeenCalledWith(true);
    expect(OneSignal.setConsentGiven).toHaveBeenCalledWith(true);
    expect(OneSignal.setConsentGiven.mock.invocationCallOrder[0]).toBeLessThan(
      OneSignal.initialize.mock.invocationCallOrder[0],
    );
    expect(Settings.set).toHaveBeenCalledWith({oneSignalInUse: true});
  });

  it('without a notification it takes both back and does not start', () => {
    const {stopOneSignal} = load();
    stopOneSignal();
    expect(OneSignal.setConsentGiven.mock.calls).toEqual([[false]]);
    expect(Settings.set.mock.calls).toEqual([[{oneSignalInUse: false}]]);
    expect(OneSignal.initialize).not.toHaveBeenCalled();
  });

  it('runs again for a new notification after the last one was deleted', () => {
    const {setupOneSignal, stopOneSignal} = load();
    setupOneSignal();
    stopOneSignal();
    setupOneSignal();
    expect(OneSignal.setConsentGiven).toHaveBeenLastCalledWith(true);
    expect(OneSignal.initialize).toHaveBeenCalledTimes(1);
  });

  // On Android the consent alone is not enough: without it the library still
  // reads its settings from its server, with the id of the phone. It does so
  // when one of its receivers starts it.
  it('Android switches its receivers on and off instead', () => {
    mockIsIos = false;
    const {setOneSignalReceivers} = NativeModules.NativeKeygen;
    const {setupOneSignal, stopOneSignal} = load();
    setupOneSignal();
    expect(setOneSignalReceivers.mock.calls).toEqual([[true]]);
    expect(setOneSignalReceivers.mock.invocationCallOrder[0]).toBeLessThan(
      OneSignal.initialize.mock.invocationCallOrder[0],
    );
    stopOneSignal();
    expect(setOneSignalReceivers).toHaveBeenLastCalledWith(false);
    expect(Settings.set).not.toHaveBeenCalled();
  });

  it('a phone that cannot switch them does not stop the app', async () => {
    mockIsIos = false;
    NativeModules.NativeKeygen.setOneSignalReceivers.mockRejectedValue(
      new Error('no'),
    );
    const {setupOneSignal} = load();
    setupOneSignal();
    await Promise.resolve();
    expect(OneSignal.initialize).toHaveBeenCalledTimes(1);
  });

  it('the iPhone has no receivers', () => {
    const {setupOneSignal} = load();
    setupOneSignal();
    expect(
      NativeModules.NativeKeygen.setOneSignalReceivers,
    ).not.toHaveBeenCalled();
  });

  it('gives the phone a new user when the account is removed, then stops', async () => {
    OneSignal.User.getOnesignalId
      .mockResolvedValueOnce('old')
      .mockResolvedValueOnce('old')
      .mockResolvedValueOnce(null)
      .mockResolvedValue('new');
    const {setupOneSignal, stopOneSignal, logoutOneSignal} = load();
    setupOneSignal();
    // Its last notification is gone by then.
    stopOneSignal();
    OneSignal.setConsentGiven.mockClear();
    const done = logoutOneSignal();
    await jest.advanceTimersByTimeAsync(500);
    expect(OneSignal.login).toHaveBeenCalledWith(
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    );
    expect(OneSignal.login.mock.invocationCallOrder[0]).toBeLessThan(
      OneSignal.logout.mock.invocationCallOrder[0],
    );
    // Not before the new user is there: nothing would be sent any more.
    expect(OneSignal.setConsentGiven.mock.calls).toEqual([[true]]);
    await jest.advanceTimersByTimeAsync(1000);
    await done;
    expect(OneSignal.setConsentGiven.mock.calls).toEqual([[true], [false]]);
  });

  // "Delete all data" on the error page: a start that crashed never got to
  // OneSignal, but the phone still has the user of the old account.
  it('is started for the new user when only an earlier start used it', async () => {
    OneSignal.User.getOnesignalId
      .mockResolvedValueOnce('old')
      .mockResolvedValue('new');
    const {logoutOneSignal} = load();
    await logoutOneSignal({isInUse: true});
    expect(OneSignal.initialize).toHaveBeenCalledWith('app-id');
    expect(OneSignal.initialize.mock.invocationCallOrder[0]).toBeLessThan(
      OneSignal.login.mock.invocationCallOrder[0],
    );
    expect(OneSignal.logout).toHaveBeenCalledTimes(1);
    expect(OneSignal.setConsentGiven).toHaveBeenLastCalledWith(false);
    expect(Settings.set).toHaveBeenLastCalledWith({oneSignalInUse: false});
  });

  it('removing an account that never used it does not touch it', async () => {
    const {logoutOneSignal} = load();
    await logoutOneSignal();
    expect(OneSignal.login).not.toHaveBeenCalled();
    expect(OneSignal.setConsentGiven).not.toHaveBeenCalled();
  });
});
