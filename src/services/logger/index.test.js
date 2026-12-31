/**
 * Developer builds print what a file notes, a released version writes nothing,
 * and nothing is ever sent.
 *
 *   npx jest src/services/logger
 */
import {addBreadcrumb, captureError, logger} from 'services/logger';

const METHODS = ['log', 'warn', 'error'];
const printed = () => METHODS.flatMap(name => console[name].mock.calls);
const noteAll = () => {
  logger.debug('a', {n: 1});
  logger.info('b');
  logger.warn('c', {n: 2});
  logger.error('d');
  captureError(new Error('e'), {tags: {area: 'x'}, extra: {n: 3}});
  captureError('without options');
  addBreadcrumb('page', 'Home', {n: 4}, 'info');
};

beforeEach(() => {
  METHODS.forEach(name =>
    jest.spyOn(console, name).mockImplementation(() => {}),
  );
  global.fetch = jest.fn();
});
afterEach(() => {
  global.__DEV__ = true;
  jest.restoreAllMocks();
});

it('prints in a developer build', () => {
  noteAll();
  expect(console.log.mock.calls).toEqual([
    ['[debug] a', {n: 1}],
    ['[info] b'],
    ['[page] Home', {n: 4}],
  ]);
  expect(console.warn.mock.calls).toEqual([['[warn] c', {n: 2}]]);
  expect(console.error.mock.calls).toEqual([
    ['[error] d'],
    ['[captureError]', new Error('e'), {area: 'x'}, {n: 3}],
    ['[captureError]', 'without options'],
  ]);
});

it('writes nothing in a released version', () => {
  global.__DEV__ = false;
  noteAll();
  expect(printed()).toEqual([]);
});

it('never sends anything', () => {
  noteAll();
  global.__DEV__ = false;
  noteAll();
  expect(global.fetch).not.toHaveBeenCalled();
});
