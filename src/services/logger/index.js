// Error reporting and logs (Sentry). This is the only module the rest of the
// app should import for observability; call sites never touch `@sentry/*`.
//
// What is captured:
//   - uncaught JS errors + unhandled rejections (SDK default handlers)
//   - native crashes (SDK default)
//   - every console.* call as a Sentry Log (Console Logging integration)
//   - structured `logger.*` calls, `captureError`, `addBreadcrumb` from a small
//     number of chokepoints (send, wallet create/import, WalletConnect, DokApi,
//     rejected thunks, navigation, lifecycle, toasts)
//
// What never leaves the device: mnemonics, private keys, passwords, request
// bodies/headers. `scrub.js` enforces this in beforeSend / beforeBreadcrumb /
// beforeSendLog, and call sites must still not pass addresses or amounts.
import {supportIdOf} from 'dok-wallet-blockchain-networks/helper/supportId';
import * as Sentry from '@sentry/react-native';
import DeviceInfo from 'react-native-device-info';
import {IS_SANDBOX} from 'dok-wallet-blockchain-networks/config/config';
import {maskPathIds, scrubObject, scrubString, stripQuery} from './scrub';
import {ignoreErrors} from './ignoreErrors';

const IS_DEV = typeof __DEV__ !== 'undefined' && __DEV__;
const ENABLE_IN_DEV = process.env.SENTRY_ENABLE_IN_DEV === 'true';
// Support searches for the `tx_hash` of a failed payment.
const EVENT_ALLOW_KEYS = ['tx_hash'];
// Console breadcrumbs are context for an error, not the log stream; the full
// stream is in Logs. Dropping `log`/`debug` keeps the 50-entry ring useful.
const CONSOLE_BREADCRUMB_LEVELS = new Set([
  'info',
  'warning',
  'error',
  'fatal',
]);

export const isSentryEnabled = () => !IS_DEV || ENABLE_IN_DEV;

const safeStringify = value => {
  try {
    return JSON.stringify(value);
  } catch (e) {
    return String(value);
  }
};

// Prints to Metro/Xcode/logcat without being re-captured as a Sentry log.
const devPrint = (method, ...args) => {
  if (!IS_DEV) {
    return;
  }
  Sentry.consoleSandbox(() => {
    (console[method] || console.log)(...args);
  });
};

// Sentry log attributes must be primitives; flatten objects to scrubbed JSON.
const compact = attrs => {
  if (!attrs || typeof attrs !== 'object') {
    return undefined;
  }
  const out = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null) {
      continue;
    }
    out[key] =
      typeof value === 'object' ? scrubString(safeStringify(value)) : value;
  }
  return out;
};

// The native part of the SDK adds its entries after beforeBreadcrumb, on iOS
// one for every request. An entry that cannot be filtered is left out: an error
// thrown here would lose the whole report.
const filterBreadcrumbs = breadcrumbs =>
  breadcrumbs.flatMap(breadcrumb => {
    try {
      return breadcrumb.type === 'http'
        ? []
        : beforeBreadcrumb(breadcrumb) ?? [];
    } catch (e) {
      return [];
    }
  });

const beforeSend = event => {
  if (event.message) {
    event.message = scrubString(event.message);
  }
  if (event.exception?.values) {
    event.exception.values.forEach(exception => {
      if (exception.value) {
        exception.value = scrubString(exception.value);
      }
    });
  }
  if (event.extra) {
    event.extra = scrubObject(event.extra, {allowKeys: EVENT_ALLOW_KEYS});
  }
  if (event.tags) {
    event.tags = scrubObject(event.tags, {allowKeys: EVENT_ALLOW_KEYS});
  }
  if (event.user) {
    event.user = event.user.id ? {id: event.user.id} : undefined;
  }
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = filterBreadcrumbs(event.breadcrumbs);
  }
  delete event.request;
  return event;
};

// Entries of touches. Beside the names of elements they can have a label, and a
// label can hold what is on the screen.
const TOUCH_CATEGORIES = new Set(['touch', 'ui.click', 'ui.multiClick']);
const keepElementNames = breadcrumb => {
  const path = (
    Array.isArray(breadcrumb.data?.path) ? breadcrumb.data.path : []
  )
    .filter(item => item?.name)
    .map(({name, element, file}) => ({name, element, file}));
  return {
    ...breadcrumb,
    message: `Touch event within element: ${path[0]?.name ?? 'unknown'}`,
    data: {path},
  };
};

const beforeBreadcrumb = original => {
  const breadcrumb = TOUCH_CATEGORIES.has(original.category)
    ? keepElementNames(original)
    : original;
  if (
    breadcrumb.category === 'console' &&
    !CONSOLE_BREADCRUMB_LEVELS.has(breadcrumb.level)
  ) {
    return null;
  }
  if (breadcrumb.message) {
    breadcrumb.message = scrubString(breadcrumb.message);
  }
  if (breadcrumb.data) {
    breadcrumb.data = scrubObject(breadcrumb.data, {
      allowKeys: EVENT_ALLOW_KEYS,
    });
  }
  return breadcrumb;
};

const beforeSendLog = log => {
  if (log.message) {
    log.message = scrubString(log.message);
  }
  if (log.attributes) {
    log.attributes = scrubObject(log.attributes, {allowKeys: EVENT_ALLOW_KEYS});
  }
  return log;
};

// Sentry notes what was touched before an error: names of elements only, text
// from the screen never belongs into a report (keepElementNames has the labels).
export const wrapApp = App =>
  Sentry.wrap(App, {touchEventBoundaryProps: {extractTextFromChildren: false}});

let supportUserId = '';
let isSentryRunning = false;
let closingSentry = Promise.resolve();
let isReportingWanted = false;

const initSentry = () => {
  // Resolved here rather than at import time: this module is imported by redux
  // slices, and wlData pulls in variant assets that only exist in the app.
  const {SENTRY_DSN, wlName} = require('utils/wlData');
  if (!SENTRY_DSN) {
    devPrint('warn', `[sentry] no DSN configured for variant "${wlName}"`);
    return;
  }
  Sentry.init({
    dsn: SENTRY_DSN,
    enabled: isSentryEnabled(),
    // SDK internals (envelope sends, dropped events) in Metro; dev only.
    debug: IS_DEV && process.env.SENTRY_DEBUG === 'true',
    environment: IS_DEV ? 'development' : IS_SANDBOX ? 'sandbox' : 'production',
    enableLogs: true,
    // Errors + logs + breadcrumbs only. No tracing, profiling or replay.
    tracesSampleRate: 0,
    maxBreadcrumbs: 50,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    ignoreErrors,
    integrations: [
      // Chain SDKs fire hundreds of RPC calls per screen and RPC URLs can carry
      // provider keys; the DokApi interceptor is the one HTTP signal we want.
      Sentry.breadcrumbsIntegration({xhr: false, fetch: false}),
    ],
    // The same for the native part on iOS: the report of a native crash never
    // passes the filters below.
    enableNetworkBreadcrumbs: false,
    beforeSend,
    beforeBreadcrumb,
    beforeSendLog,
  });
  // Tags reach events; attributes reach logs. Set both so either view can be
  // filtered by variant. `device_model` is the marketing name ("iPhone Air");
  // the SDK only sends the identifier ("iPhone18,4"). The user-assigned device
  // name is not an option: iOS 16+ returns "iPhone" without an entitlement
  // Apple forbids passing on to third-party SDKs.
  const deviceModel = DeviceInfo.getModel();
  Sentry.setTag('variant', wlName);
  Sentry.setTag('device_model', deviceModel);
  Sentry.setAttributes({variant: wlName, device_model: deviceModel});
  if (supportUserId) {
    Sentry.setUser({id: supportUserId});
  }
  isSentryRunning = true;
};

// A copy of the user's choice outside the encrypted state store. The settings
// slice can only be read after the storage bootstrap, and startup and storage
// failures happen before it; index.js reads this copy to start Sentry first
// thing for users who agreed. One boolean, nothing secret. MMKV reads are
// synchronous; the file sits in `<documents>/mmkv/`, which Android backups
// already exclude.
const CHOICE_STORE_ID = 'dok.errorReporting';
const CHOICE_KEY = 'enabled';
let choiceStore;

const getChoiceStore = () => {
  if (choiceStore === undefined) {
    try {
      const {createMMKV} = require('react-native-mmkv');
      choiceStore = createMMKV({id: CHOICE_STORE_ID});
    } catch (e) {
      choiceStore = null;
      devPrint('warn', '[sentry] error-report choice store unavailable', e);
    }
  }
  return choiceStore;
};

const saveChoice = enabled => {
  try {
    getChoiceStore()?.set(CHOICE_KEY, enabled === true);
  } catch (e) {
    // Never let observability break the app.
  }
};

/** index.js: starts Sentry before the app loads if the user agreed earlier. */
export const startSentryIfChosen = () => {
  let chosen = false;
  try {
    chosen = getChoiceStore()?.getBoolean(CHOICE_KEY) === true;
  } catch (e) {
    // Never let observability break the app.
  }
  if (chosen && !isSentryRunning) {
    isReportingWanted = true;
    initSentry();
  }
};

/** "Delete all data": the next launch asks again before anything is sent. */
export const clearErrorReportingChoice = () => {
  getChoiceStore()?.remove(CHOICE_KEY);
};

// Sentry starts only once the user has agreed to error reports. close()
// flushes what is queued, then stops the JS client and the native crash
// reporter; turning reports back on waits for that, or the native shutdown
// would also stop the new client, and then follows the latest choice.
// Main calls this with the rehydrated setting, which also keeps the copy
// above in step with it.
export const setSentryEnabled = async enabled => {
  isReportingWanted = enabled;
  saveChoice(enabled);
  if (enabled) {
    await closingSentry;
    if (isReportingWanted && !isSentryRunning) {
      initSentry();
    }
    return;
  }
  if (isSentryRunning) {
    isSentryRunning = false;
    closingSentry = Sentry.close();
    await closingSentry;
  }
};

const emitLog = level => (message, attrs) => {
  const attributes = compact(attrs);
  devPrint(
    level === 'warn' || level === 'error' ? level : 'log',
    `[${level}] ${message}`,
    attributes || '',
  );
  try {
    Sentry.logger[level](message, attributes);
  } catch (e) {
    // Never let observability break the app.
  }
};

export const logger = {
  debug: emitLog('debug'),
  info: emitLog('info'),
  warn: emitLog('warn'),
  error: emitLog('error'),
};

const toError = value => {
  if (value instanceof Error) {
    return value;
  }
  return new Error(typeof value === 'string' ? value : safeStringify(value));
};

// `tags` are indexed/searchable (short strings); `extra` is free-form context.
export const captureError = (error, {tags, extra, level} = {}) => {
  const err = toError(error);
  devPrint('error', '[captureError]', err, tags || '', extra || '');
  try {
    Sentry.captureException(err, {tags, extra, level});
  } catch (e) {
    // Never let observability break the app.
  }
};

export const addBreadcrumb = (category, message, data, level = 'info') => {
  try {
    Sentry.addBreadcrumb({category, message, data, level});
  } catch (e) {
    // Never let observability break the app.
  }
};

// The wallet's persisted masterClientId: stable per install, not tied to any
// address. Support can look up a user's events once they share it.
export const setUserContext = masterClientId => {
  // A one-way id from the install id: the install id is also the key for the
  // user's alerts, so it is never shown or reported itself.
  supportUserId = supportIdOf(masterClientId);
  try {
    // Reaches both events and logs as `user.id`.
    Sentry.setUser(supportUserId ? {id: supportUserId} : null);
  } catch (e) {
    // Never let observability break the app.
  }
};

// What the user gives support: the full `user.id`, found in Sentry with
// `user.id:<id>`. Worked out one way from the install id (helper/supportId),
// so it reveals nothing the backend accepts. Kept here rather than read from the store because the
// crash screen renders outside the redux Provider.
export const getSupportId = () => supportUserId;

// One structured log per failed backend call: method, path, status. No body,
// no headers, no query string, and ids in the path become `:id`.
export const attachDokApiLogging = axiosInstance => {
  axiosInstance.interceptors.response.use(
    response => response,
    error => {
      const config = error?.config || {};
      const response = error?.response;
      logger.warn('dokapi.failed', {
        method: config.method ? String(config.method).toUpperCase() : undefined,
        path: maskPathIds(stripQuery(config.url)),
        status: response?.status,
        code: error?.code,
        backend_code: response?.data?.code,
        backend_message:
          typeof response?.data?.message === 'string'
            ? response.data.message.slice(0, 200)
            : undefined,
      });
      return Promise.reject(error);
    },
  );
};
