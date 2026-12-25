import {LogLevel, OneSignal} from 'react-native-onesignal';
import {v4} from 'uuid';
import {ONESIGNAL_APP_ID} from 'utils/wlData';

let _initialized = false;

// A new OneSignal user has an id only once OneSignal's server created it.
const ID_WAIT_TRIES = 10;
const ID_WAIT_MS = 500;

export const setupOneSignal = () => {
  if (!ONESIGNAL_APP_ID || _initialized) {
    return;
  }
  if (__DEV__) {
    OneSignal.Debug.setLogLevel(LogLevel.Verbose);
  }
  // Android is initialized natively in MainApplication.kt via initWithContext.
  // iOS has no native init, so initialize() must be called from JS.
  OneSignal.initialize(ONESIGNAL_APP_ID);
  OneSignal.Notifications.addEventListener('foregroundWillDisplay', event => {
    event.getNotification().display();
  });
  _initialized = true;
};

const waitForOnesignalId = async () => {
  for (let i = 0; i < ID_WAIT_TRIES; i++) {
    const id = await OneSignal.User.getOnesignalId();
    if (id) {
      return id;
    }
    await new Promise(resolve => setTimeout(resolve, ID_WAIT_MS));
  }
  return null;
};

// Turns the push subscription on and returns the OneSignal id the price
// alerts are sent to. No device id or other identity is given to OneSignal.
export const initOneSignal = async () => {
  if (!ONESIGNAL_APP_ID) {
    return null;
  }
  try {
    setupOneSignal();
    OneSignal.User.pushSubscription.optIn();
    return await waitForOnesignalId();
  } catch (error) {
    console.error('OneSignal init error:', error);
    return null;
  }
};

// Gives this phone a new OneSignal user, so nothing sent to the old one (the
// transaction notifications of a removed account) arrives here. logout() alone
// does nothing for a user without an external id, and we never give OneSignal
// one: a random id is signed in first.
export const logoutOneSignal = () => {
  if (!ONESIGNAL_APP_ID) {
    return;
  }
  OneSignal.login(v4());
  OneSignal.logout();
};

export const addNotificationClickListener = callback => {
  OneSignal.Notifications.addEventListener('click', callback);
};

export const removeNotificationClickListener = callback => {
  OneSignal.Notifications.removeEventListener('click', callback);
};
