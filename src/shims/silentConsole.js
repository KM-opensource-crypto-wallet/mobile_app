/*
 * A released version writes nothing into the log of the phone: other programs
 * can read it there (adb, Console.app). Imported before everything else, so it
 * also covers the libraries. Developer builds print as usual.
 */
const PRINTING = [
  'assert',
  'debug',
  'dir',
  'error',
  'group',
  'groupCollapsed',
  'groupEnd',
  'info',
  'log',
  'table',
  'trace',
  'warn',
];

if (!__DEV__) {
  PRINTING.forEach(name => {
    console[name] = () => {};
  });
}
