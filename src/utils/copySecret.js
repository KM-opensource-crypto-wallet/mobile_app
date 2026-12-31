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

// The copied keys that wait to be removed: {order, secret, expiresAt, timer}.
// More than one only while it is not clear whether the newest one was copied:
// until then the one before can still be in the clipboard.
let pending = [];
let newestOrder = 0;
// The newest one that is known to be copied. It took the place of all before.
let copiedOrder = 0;
const forget = records => {
  records.forEach(({timer}) => clearTimeout(timer));
  pending = pending.filter(record => !records.includes(record));
};
let appStateSubscription = null;
let newestCopy = 0;
// The app's own method answers at once. Later than this the user can have
// copied something else.
const FALLBACK_LIMIT_MS = 1000;

// The app's own method keeps the key on this device and out of previews
// (CustomMethods.swift, NativeKeygenModule.java). Older builds do not have it.
// Resolves true, or false when nothing was written, or undefined when that no
// longer matters, because something newer was written meanwhile.
const writeClipboard = async text => {
  const native = NativeModules.NativeKeygen || NativeModules.CustomMethods;
  if (!native?.setSecretClipboard) {
    Clipboard.setString(text);
    return true;
  }
  const copy = ++newestCopy;
  const startedAt = Date.now();
  try {
    await native.setSecretClipboard(text, SECRET_CLIPBOARD_SECONDS);
    return true;
  } catch (e) {
    if (copy !== newestCopy) {
      return undefined;
    }
    if (Date.now() - startedAt >= FALLBACK_LIMIT_MS) {
      return false;
    }
    Clipboard.setString(text);
    return true;
  }
};

const removeExpiredSecrets = async () => {
  const expired = pending.filter(({expiresAt}) => Date.now() >= expiresAt);
  // In the background: tried again by the listener below when it is active.
  if (!expired.length || AppState.currentState !== 'active') {
    return;
  }
  forget(expired);
  let isDone = false;
  try {
    const value = await Clipboard.getString();
    isDone =
      !expired.some(({secret}) => secret === value) ||
      (await writeClipboard('')) !== false;
  } catch (e) {
    // The clipboard could not be read.
  }
  if (!isDone) {
    // Tried again when the app comes back to the front, unless a newer key took
    // its place meanwhile.
    pending = [
      ...expired.filter(({order}) => order >= copiedOrder),
      ...pending,
    ];
  }
};

/**
 * Copies a secret and schedules its removal. Resolves true when it was copied,
 * false when there is none or it could not be copied, and undefined when a
 * newer copy took its place, which has its own answer.
 */
export const copySecret = async secret => {
  if (typeof secret !== 'string' || !secret) {
    return false;
  }
  const written = writeClipboard(secret);
  const lifetime = SECRET_CLIPBOARD_SECONDS * 1000;
  const order = ++newestOrder;
  const copied = {
    order,
    secret,
    expiresAt: Date.now() + lifetime,
    timer: setTimeout(removeExpiredSecrets, lifetime),
  };
  pending = [...pending, copied];
  if (!appStateSubscription) {
    appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        removeExpiredSecrets().catch(() => {});
      }
    });
  }
  const isCopied = await written;
  if (isCopied) {
    copiedOrder = Math.max(copiedOrder, order);
    forget(pending.filter(record => record.order < order));
  }
  return isCopied;
};
