// Notes for developers. The wallet has no error reporting and no analytics:
// nothing written here leaves the phone, and a released version writes nothing
// at all (see also shims/silentConsole.js). utils/noTracking.test.js fails when
// a tracking service is added.
//
// The shared code imports this path too, so the functions are the same as in
// the web wallet's services/logger.

const print = (method, ...args) => {
  if (__DEV__) {
    console[method](...args.filter(arg => arg !== undefined));
  }
};

export const logger = {
  debug: (event, details) => print('log', `[debug] ${event}`, details),
  info: (event, details) => print('log', `[info] ${event}`, details),
  warn: (event, details) => print('warn', `[warn] ${event}`, details),
  error: (event, details) => print('error', `[error] ${event}`, details),
};

/** An error that was handled. `tags` and `extra` say where it happened. */
export const captureError = (error, {tags, extra} = {}) =>
  print('error', '[captureError]', error, tags, extra);

/** A step on the way to an error, e.g. a page change. */
export const addBreadcrumb = (category, message, data) =>
  print('log', `[${category}] ${message}`, data);
