import {OneSignal} from 'react-native-onesignal';

jest.mock('utils/wlData', () => ({ONESIGNAL_APP_ID: 'app-id'}));
jest.mock('react-native-onesignal', () => ({
  LogLevel: {Verbose: 6},
  OneSignal: {
    Debug: {setLogLevel: jest.fn()},
    initialize: jest.fn(),
    login: jest.fn(),
    logout: jest.fn(),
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
    await jest.advanceTimersByTimeAsync(10000);
    await expect(id).resolves.toBeNull();
  });

  it('starts OneSignal only once', async () => {
    OneSignal.User.getOnesignalId.mockResolvedValue('os-1');
    const {initOneSignal, setupOneSignal} = load();
    setupOneSignal();
    await initOneSignal();
    expect(OneSignal.initialize).toHaveBeenCalledTimes(1);
  });

  it('gives the phone a new user when the account is removed', () => {
    const {logoutOneSignal} = load();
    logoutOneSignal();
    logoutOneSignal();
    const ids = OneSignal.login.mock.calls.map(([id]) => id);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).not.toBe(ids[0]);
    expect(OneSignal.login.mock.invocationCallOrder[0]).toBeLessThan(
      OneSignal.logout.mock.invocationCallOrder[0],
    );
    expect(OneSignal.logout).toHaveBeenCalledTimes(2);
  });
});
