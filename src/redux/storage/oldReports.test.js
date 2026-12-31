/**
 *   npx jest src/redux/storage/oldReports.test.js
 */
import * as mmkv from 'react-native-mmkv';
import {unlink} from 'react-native-fs';
import {OLD_ANSWER_MMKV_ID, removeOldReports} from 'redux/storage/oldReports';

const {createMMKV, existsMMKV} = mmkv;
const mockFiles = new Set();
jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  DocumentDirectoryPath: '/files',
  exists: jest.fn(async path => mockFiles.has(path)),
  unlink: jest.fn(async path => {
    mockFiles.delete(path);
  }),
}));

const OLD = {
  android: ['/cache/sentry', '/files/INSTALLATION'],
  iphone: ['/cache/io.sentry', '/cache/SentryCrash', '/cache/INSTALLATION'],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFiles.clear();
  mockFiles.add('/files/mmkv');
  createMMKV({id: OLD_ANSWER_MMKV_ID}).set('enabled', true);
});

it.each(Object.entries(OLD))(
  'removes what older versions left on %s, and nothing else',
  async (_, paths) => {
    paths.forEach(path => mockFiles.add(path));
    await removeOldReports();
    expect([...mockFiles]).toEqual(['/files/mmkv']);
    expect(existsMMKV(OLD_ANSWER_MMKV_ID)).toBe(false);
  },
);

it('does nothing on a phone without them', async () => {
  await removeOldReports();
  await removeOldReports();
  expect(unlink).not.toHaveBeenCalled();
});

it('one that cannot be removed does not keep the others', async () => {
  OLD.android.forEach(path => mockFiles.add(path));
  unlink.mockRejectedValueOnce(new Error('busy'));
  await expect(removeOldReports()).rejects.toThrow('busy');
  expect([...mockFiles]).toEqual(['/files/mmkv', '/cache/sentry']);
  expect(existsMMKV(OLD_ANSWER_MMKV_ID)).toBe(false);
  // The next start tries again.
  await removeOldReports();
  expect([...mockFiles]).toEqual(['/files/mmkv']);
});

it('says so when the saved answer could not be deleted', async () => {
  const deleteMMKV = jest.spyOn(mmkv, 'deleteMMKV').mockReturnValue(false);
  await expect(removeOldReports()).rejects.toThrow(OLD_ANSWER_MMKV_ID);
  deleteMMKV.mockRestore();
});
