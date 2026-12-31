import {NativeModules, Settings} from 'react-native';
import {LogLevel, OneSignal} from 'react-native-onesignal';
import {v4} from 'uuid';
import {ONESIGNAL_APP_ID} from 'utils/wlData';
import {IS_IOS} from 'utils/dimensions';

/*
 * OneSignal collects data about the phone as soon as it runs. So it runs only
 * for a user who has a transaction notification (components/main.js), or who
 * is saving the first one.
 *
 * Its libraries also start without us, once they have saved the app id:
 * - iPhone: at every launch. AppDelegate.swift drops that start unless the mark
 *   below is set.
 * - Android: after a restart of the phone, after an update, in the background
 *   and when a push arrives. The parts that do this are switched on and off
 *   here (setOneSignalReceivers). The consent alone is not enough: without it
 *   the library sends nothing, but it still asks its server for its settings
 *   and names the phone.
 */
const IN_USE_KEY = 'oneSignalInUse';

let _initialized = false;

// A new OneSignal user has an id only once OneSignal's server created it. On
// Android the library waits 5 s after the last call before it asks its server,
// so 12 s in all. Given up earlier, the consent is taken back before anything
// was sent.
const ID_WAIT_TRIES = 24;
const ID_WAIT_MS = 500;

const setInUse = isInUse => {
  if (IS_IOS) {
    Settings.set({[IN_USE_KEY]: isInUse});
  } else {
    NativeModules.NativeKeygen?.setOneSignalReceivers?.(isInUse)?.catch(error =>
      console.error('OneSignal receivers error:', error),
    );
  }
  OneSignal.setConsentGiven(isInUse);
};

export const setupOneSignal = () => {
  if (!ONESIGNAL_APP_ID) {
    return;
  }
  OneSignal.setConsentRequired(true);
  setInUse(true);
  if (_initialized) {
    return;
  }
  if (__DEV__) {
    OneSignal.Debug.setLogLevel(LogLevel.Verbose);
  }
  OneSignal.initialize(ONESIGNAL_APP_ID);
  OneSignal.Notifications.addEventListener('foregroundWillDisplay', event => {
    event.getNotification().display();
  });
  _initialized = true;
};

/** Nobody uses it (any more): nothing is sent, and the next start is without it. */
export const stopOneSignal = () => {
  if (ONESIGNAL_APP_ID) {
    setInUse(false);
  }
};

const waitForOnesignalId = async oldId => {
  for (let i = 0; i < ID_WAIT_TRIES; i++) {
    const id = await OneSignal.User.getOnesignalId();
    if (id && id !== oldId) {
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
// one: a random id is signed in first. `isInUse`: the account has transaction
// notifications. Then there is an old user, also when this start of the app
// crashed before it got to OneSignal.
export const logoutOneSignal = async ({isInUse = false} = {}) => {
  if (!ONESIGNAL_APP_ID || !(_initialized || isInUse)) {
    return;
  }
  try {
    if (_initialized) {
      // The emptied list of notifications may have stopped it already.
      OneSignal.setConsentGiven(true);
    } else {
      setupOneSignal();
    }
    const oldId = await OneSignal.User.getOnesignalId();
    OneSignal.login(v4());
    OneSignal.logout();
    await waitForOnesignalId(oldId);
  } finally {
    stopOneSignal();
  }
};

export const addNotificationClickListener = callback => {
  OneSignal.Notifications.addEventListener('click', callback);
};

export const removeNotificationClickListener = callback => {
  OneSignal.Notifications.removeEventListener('click', callback);
};
