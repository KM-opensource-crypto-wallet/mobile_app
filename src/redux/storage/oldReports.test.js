/**
 *   npx jest src/redux/storage/oldReports.test.js
 */
import * as mmkv from 'react-native-mmkv';
import {unlink} from 'react-native-fs';
import {deleteItem} from 'react-native-sensitive-info';
import {OLD_ANSWER_MMKV_ID, removeOldReports} from 'redux/storage/oldReports';

const {createMMKV, existsMMKV} = mmkv;
const mockFiles = new Set();
let mockIsIos = false;
jest.mock('utils/dimensions', () => ({
  get IS_IOS() {
    return mockIsIos;
  },
}));
jest.mock('react-native-sensitive-info', () => ({
  deleteItem: jest.fn(async () => false),
}));
jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/data/app/cache',
  DocumentDirectoryPath: '/data/app/files',
  exists: jest.fn(async path => mockFiles.has(path)),
  unlink: jest.fn(async path => {
    mockFiles.delete(path);
  }),
}));

const OLD = {
  android: [
    '/data/app/cache/sentry',
    '/data/app/files/INSTALLATION',
    '/data/app/app_bugfender',
    '/data/app/shared_prefs/bugfender.preferences.xml',
  ],
  iphone: [
    '/data/app/cache/io.sentry',
    '/data/app/cache/SentryCrash',
    '/data/app/cache/INSTALLATION',
    '/data/app/cache/com.bugfender.BugfenderSDK',
    '/data/app/cache/KSCrash',
  ],
};
const OURS = [
  '/data/app/files/mmkv',
  '/data/app/shared_prefs/sensitive_info.xml',
];

beforeEach(() => {
  jest.clearAllMocks();
  mockFiles.clear();
  OURS.forEach(path => mockFiles.add(path));
  mockIsIos = false;
  createMMKV({id: OLD_ANSWER_MMKV_ID}).set('enabled', true);
});

it.each(Object.entries(OLD))(
  'removes what older versions left on %s, and nothing else',
  async (_, paths) => {
    paths.forEach(path => mockFiles.add(path));
    await removeOldReports();
    expect([...mockFiles]).toEqual(OURS);
    expect(existsMMKV(OLD_ANSWER_MMKV_ID)).toBe(false);
  },
);

it('removes the id the iPhone keeps in its Keychain', async () => {
  mockIsIos = true;
  await removeOldReports();
  expect(deleteItem.mock.calls).toEqual([
    [
      'com.bugfender.BugfenderSDK.BFLoggerAccount',
      {service: 'com.bugfender.BugfenderSDK.BFDeviceIdentifier'},
    ],
  ]);
});

it('does nothing on a phone without them', async () => {
  await removeOldReports();
  await removeOldReports();
  expect(unlink).not.toHaveBeenCalled();
  // Android: asking would make a file of its own.
  expect(deleteItem).not.toHaveBeenCalled();
});

it('one that cannot be removed does not keep the others', async () => {
  OLD.android.forEach(path => mockFiles.add(path));
  unlink.mockRejectedValueOnce(new Error('busy'));
  await expect(removeOldReports()).rejects.toThrow('busy');
  expect([...mockFiles]).toEqual([...OURS, OLD.android[0]]);
  expect(existsMMKV(OLD_ANSWER_MMKV_ID)).toBe(false);
  // The next start tries again.
  await removeOldReports();
  expect([...mockFiles]).toEqual(OURS);
});

it('says so when the saved answer could not be deleted', async () => {
  const deleteMMKV = jest.spyOn(mmkv, 'deleteMMKV').mockReturnValue(false);
  await expect(removeOldReports()).rejects.toThrow(OLD_ANSWER_MMKV_ID);
  deleteMMKV.mockRestore();
});
