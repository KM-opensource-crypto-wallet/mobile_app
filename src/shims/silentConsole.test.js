/**
 *   npx jest src/shims/silentConsole.test.js
 */
import fs from 'fs';

const NAMES = Object.keys(console).filter(
  name => typeof console[name] === 'function',
);
const original = {...console};
const load = isDev => {
  global.__DEV__ = isDev;
  jest.isolateModules(() => require('./silentConsole'));
};

afterEach(() => {
  global.__DEV__ = true;
  Object.assign(console, original);
});

it('a released version writes nothing into the log of the phone', () => {
  const write = jest.spyOn(process.stdout, 'write').mockReturnValue(true);
  const writeError = jest.spyOn(process.stderr, 'write').mockReturnValue(true);
  load(false);
  ['log', 'info', 'debug', 'warn', 'error', 'trace', 'table', 'dir'].forEach(
    name => console[name]('words of a phrase'),
  );
  console.assert(false, 'words of a phrase');
  const calls = write.mock.calls.length + writeError.mock.calls.length;
  write.mockRestore();
  writeError.mockRestore();
  expect(calls).toBe(0);
});

it('a developer build prints as before', () => {
  load(true);
  NAMES.forEach(name => expect(console[name]).toBe(original[name]));
});

it('comes before every other import of the app', () => {
  const [first] = fs.readFileSync('index.js', 'utf8').match(/^import .*$/m);
  expect(first).toBe("import './src/shims/silentConsole';");
});
