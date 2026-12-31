import {AppState, NativeModules, Platform} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';

/*
 * Copying a private key. The key is removed from the clipboard again after a
 * short time, so it does not stay there for every later paste and every app
 * that reads the clipboard.
 *
 * It is removed only when the clipboard still holds that key: something the
 * user copied afterwards is never touched. The clipboard cannot be read while
 * the app is in the background, so a key that expired there is removed when
 * the app comes back to the front. An iPhone also removes it by itself, and
 * then it does not matter whether the app still runs.
 */
const SECRET_CLIPBOARD_SECONDS = 60;

/** For the message after copySecret. Android has no end time for a copy. */
export const getSecretCopiedNote = () => {
  const note = `It is removed from the clipboard after ${SECRET_CLIPBOARD_SECONDS} seconds.`;
  return Platform.OS === 'android'
    ? `${note} Do not close the app before then.`
    : note;
};

// The one copied key that is waiting to be removed: {secret, expiresAt, timer}.
let pending = null;
let appStateSubscription = null;
let newestCopy = 0;
// The app's own method answers at once. Later than this the user can have
// copied something else.
const FALLBACK_LIMIT_MS = 1000;

// The app's own method keeps the key on this device and out of previews
// (CustomMethods.swift, NativeKeygenModule.java). Older builds do not have it.
const writeClipboard = text => {
  const native = NativeModules.NativeKeygen || NativeModules.CustomMethods;
  if (!native?.setSecretClipboard) {
    Clipboard.setString(text);
    return;
  }
  const copy = ++newestCopy;
  const startedAt = Date.now();
  native.setSecretClipboard(text, SECRET_CLIPBOARD_SECONDS).catch(() => {
    if (copy === newestCopy && Date.now() - startedAt < FALLBACK_LIMIT_MS) {
      Clipboard.setString(text);
    }
  });
};

const removeExpiredSecret = async () => {
  const current = pending;
  if (!current || Date.now() < current.expiresAt) {
    return;
  }
  if (AppState.currentState !== 'active') {
    // Tried again by the listener below when the app is active.
    return;
  }
  pending = null;
  clearTimeout(current.timer);
  try {
    const value = await Clipboard.getString();
    if (value === current.secret) {
      writeClipboard('');
    }
  } catch (e) {
    // The clipboard could not be read: nothing to remove.
  }
};

/**
 * Copies a secret and schedules its removal. Returns false (and copies
 * nothing) when there is no secret to copy.
 */
export const copySecret = secret => {
  if (typeof secret !== 'string' || !secret) {
    return false;
  }
  writeClipboard(secret);
  if (pending) {
    clearTimeout(pending.timer);
  }
  const lifetime = SECRET_CLIPBOARD_SECONDS * 1000;
  pending = {
    secret,
    expiresAt: Date.now() + lifetime,
    timer: setTimeout(removeExpiredSecret, lifetime),
  };
  if (!appStateSubscription) {
    appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        removeExpiredSecret();
      }
    });
  }
  return true;
};
