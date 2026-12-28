/**
 *   npx jest src/utils/appBlock.test.js
 */
import {getAppBlock} from 'utils/appBlock';

const blockOf = values =>
  getAppBlock({
    appVersion: '0.0.45',
    disableMessage: '',
    isUpdateRequired: false,
    statusAppVersion: '0.0.45',
    latestVersion: '',
    ...values,
  });

it('lets the app open when nothing speaks against it', () => {
  expect(blockOf()).toBe(null);
  expect(blockOf({latestVersion: '0.0.45'})).toBe(null);
  expect(blockOf({latestVersion: '0.0.44'})).toBe(null);
  // Nothing was ever asked.
  expect(getAppBlock({appVersion: '0.0.45'})).toBe(null);
});

it('shows the text of a disabled app, without an update button', () => {
  expect(blockOf({disableMessage: 'Closed.'})).toEqual({
    isUpdate: false,
    message: 'Closed.',
  });
  // Also when there is a newer version: it would be closed too.
  expect(blockOf({disableMessage: 'Closed.', latestVersion: '0.0.46'})).toEqual(
    {isUpdate: false, message: 'Closed.'},
  );
});

it('asks for the update the server wants, with its text', () => {
  expect(
    blockOf({disableMessage: 'Please update.', isUpdateRequired: true}),
  ).toEqual({isUpdate: true, message: 'Please update.'});
});

it.each(['0.0.46', '0.1', '1.0.0', '0.0.100'])(
  'asks for the update to %s',
  latestVersion => {
    expect(blockOf({latestVersion})).toEqual({isUpdate: true, message: ''});
  },
);

it('a block sent to the version before an update does not count', () => {
  const before = {disableMessage: 'Please update.', isUpdateRequired: true};
  expect(blockOf({...before, statusAppVersion: '0.0.44'})).toBe(null);
  expect(blockOf({...before, statusAppVersion: null})).toBe(null);
  // The version it asked for is not there yet.
  expect(
    blockOf({...before, statusAppVersion: '0.0.44', latestVersion: '0.0.46'}),
  ).toEqual({isUpdate: true, message: ''});
});
