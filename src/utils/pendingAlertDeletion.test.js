/**
 * Alerts of a removed account are asked for again at every start. The alerts
 * of the account in use are never deleted, also when the phone's storage
 * fails, and a list that cannot be read is left alone.
 *
 *   npx jest src/utils/pendingAlertDeletion.test.js
 */
import {deleteSubscriptionsBulk} from 'dok-wallet-blockchain-networks/service/dokApi';
import {
  addPendingAlertOwners,
  removePendingAlertOwners,
  retryPendingAlertDeletions,
} from 'utils/pendingAlertDeletion';

const mockSaved = {};
const mockFailNext = {read: false, write: false};
jest.mock('react-native-mmkv', () => {
  const failOnce = op => {
    if (mockFailNext[op]) {
      mockFailNext[op] = false;
      throw new Error(`${op} failed`);
    }
  };
  return {
    createMMKV: () => ({
      getString: key => {
        failOnce('read');
        return mockSaved[key];
      },
      set: (key, value) => {
        failOnce('write');
        mockSaved[key] = value;
      },
      remove: key => {
        failOnce('write');
        delete mockSaved[key];
      },
    }),
  };
});
jest.mock('dok-wallet-blockchain-networks/service/dokApi', () => ({
  deleteSubscriptionsBulk: jest.fn(),
}));
jest.mock('services/logger', () => ({captureError: jest.fn()}));

const saved = () => JSON.parse(mockSaved.ownerIds ?? '[]');
const askedFor = () =>
  deleteSubscriptionsBulk.mock.calls.map(([{userId}]) => userId);

beforeEach(() => {
  jest.clearAllMocks();
  mockFailNext.read = false;
  mockFailNext.write = false;
  mockSaved.ownerIds = JSON.stringify(['in-use', 'removed']);
  deleteSubscriptionsBulk.mockResolvedValue(undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => console.warn.mockRestore());

it('deletes the alerts of a removed account only', async () => {
  await retryPendingAlertDeletions(['in-use']);
  expect(askedFor()).toEqual(['removed']);
  expect(saved()).toEqual([]);
});

it('keeps an id the server did not confirm', async () => {
  deleteSubscriptionsBulk.mockRejectedValue(new Error('offline'));
  await retryPendingAlertDeletions(['in-use']);
  expect(saved()).toEqual(['removed']);
});

it('never asks for the account in use, also when saving fails', async () => {
  mockFailNext.write = true;
  await retryPendingAlertDeletions(['in-use']);
  expect(askedFor()).toEqual(['removed']);
});

it('leaves a list it cannot read alone', async () => {
  deleteSubscriptionsBulk.mockRejectedValue(new Error('offline'));
  mockFailNext.read = true;
  await retryPendingAlertDeletions(['in-use']);
  expect(saved()).toContain('removed');

  mockSaved.ownerIds = JSON.stringify(['removed', 'other']);
  mockFailNext.read = true;
  removePendingAlertOwners(['other']);
  expect(saved()).toContain('removed');
});

it('adds an id once', () => {
  addPendingAlertOwners(['removed', 'new']);
  expect(saved()).toEqual(['in-use', 'removed', 'new']);
});
