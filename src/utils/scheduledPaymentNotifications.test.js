import notifee from '@notifee/react-native';
import {
  cancelDisplayedRemindersForPayment,
  getPaymentIdsWithDisplayedReminders,
  reconcileScheduledPaymentNotifications,
} from 'utils/scheduledPaymentNotifications';
import {REPEAT_TYPE} from 'utils/scheduleRecurrence';

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    getDisplayedNotifications: jest.fn(),
    cancelDisplayedNotification: jest.fn(() => Promise.resolve()),
    createChannel: jest.fn(),
    createTriggerNotification: jest.fn(),
    cancelNotification: jest.fn(),
    getTriggerNotificationIds: jest.fn(() => Promise.resolve([])),
    requestPermission: jest.fn(),
  },
  AndroidImportance: {HIGH: 4},
  AndroidVisibility: {PRIVATE: 0},
  AuthorizationStatus: {AUTHORIZED: 1, PROVISIONAL: 2, DENIED: 0},
  RepeatFrequency: {DAILY: 1, WEEKLY: 2},
  TriggerType: {TIMESTAMP: 0},
}));

// The module pulls these in only for building notification copy / hidden-wallet
// filtering; neither is exercised here and both drag in chain code.
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  getCustomizePublicAddress: address => address,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    isWalletHiddenAndLocked: () => false,
    selectAllWallets: () => [],
  }),
);

const displayed = ids => ids.map(id => ({id, notification: {id}}));

describe('getPaymentIdsWithDisplayedReminders', () => {
  beforeEach(() => jest.clearAllMocks());

  it('maps trigger ids back to their payment ids', async () => {
    notifee.getDisplayedNotifications.mockResolvedValue(
      displayed(['pay-1::0', 'pay-1::3', 'pay-2::rd']),
    );
    await expect(getPaymentIdsWithDisplayedReminders()).resolves.toEqual(
      new Set(['pay-1', 'pay-2']),
    );
  });

  it('ignores notifications this feature did not create', async () => {
    notifee.getDisplayedNotifications.mockResolvedValue(
      displayed(['marketing-blast', 'pay-1::0']),
    );
    await expect(getPaymentIdsWithDisplayedReminders()).resolves.toEqual(
      new Set(['pay-1']),
    );
  });

  it('rejects rather than reporting an empty tray', async () => {
    notifee.getDisplayedNotifications.mockRejectedValue(new Error('denied'));
    await expect(getPaymentIdsWithDisplayedReminders()).rejects.toThrow(
      'denied',
    );
  });
});

describe('cancelDisplayedRemindersForPayment', () => {
  beforeEach(() => jest.clearAllMocks());

  it('clears only that payment, and never its pending trigger', async () => {
    notifee.getDisplayedNotifications.mockResolvedValue(
      displayed(['pay-1::0', 'pay-1::rd', 'pay-2::0', 'other']),
    );
    await cancelDisplayedRemindersForPayment('pay-1');
    expect(
      notifee.cancelDisplayedNotification.mock.calls.map(([id]) => id).sort(),
    ).toEqual(['pay-1::0', 'pay-1::rd']);
    // cancelNotification would also drop pay-1's next daily repeat.
    expect(notifee.cancelNotification).not.toHaveBeenCalled();
  });

  it('stays quiet when the tray cannot be read', async () => {
    notifee.getDisplayedNotifications.mockRejectedValue(new Error('denied'));
    await expect(
      cancelDisplayedRemindersForPayment('pay-1'),
    ).resolves.toBeUndefined();
    expect(notifee.cancelDisplayedNotification).not.toHaveBeenCalled();
  });
});

// A tap pays the occurrence its reminder was for, so each one-shot reminder
// names it. A repeating trigger shows the same data at every firing, so it
// names none; a weekly one says which weekday it is for.
describe('reminder data', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const base = {
    amount: '1',
    asset: {symbol: 'ETH'},
    recipientAddress: 'recipient',
  };
  const armed = async payment => {
    jest.clearAllMocks();
    notifee.getTriggerNotificationIds.mockResolvedValue([]);
    notifee.getDisplayedNotifications.mockResolvedValue([]);
    await reconcileScheduledPaymentNotifications(() => ({
      schedulePayment: {scheduledPayments: {w1: [payment]}},
    }));
    return notifee.createTriggerNotification.mock.calls.map(
      ([notification, trigger]) => ({data: notification.data, trigger}),
    );
  };

  it('names the occurrence in a one-shot reminder', async () => {
    const scheduledAt = Date.now() + DAY;
    const [reminder] = await armed({
      ...base,
      id: 'once',
      scheduledAt,
      recurrence: {type: REPEAT_TYPE.NONE},
    });
    expect(reminder.data).toEqual({
      type: 'scheduledPayment',
      scheduledPaymentId: 'once',
      walletClientId: 'w1',
      occurrenceAt: String(scheduledAt),
    });
  });

  it('names none in a repeating trigger', async () => {
    const reminders = await armed({
      ...base,
      id: 'daily',
      scheduledAt: Date.now() + DAY,
      recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
    });
    const repeating = reminders.filter(r => r.trigger.repeatFrequency);
    expect(repeating.length).toBeGreaterThan(0);
    repeating.forEach(r => expect(r.data.occurrenceAt).toBeUndefined());
  });

  it('names the weekday in a weekly trigger', async () => {
    const scheduledAt = Date.now() + DAY;
    const days = [
      new Date(scheduledAt).getDay(),
      new Date(scheduledAt + DAY).getDay(),
    ];
    const reminders = await armed({
      ...base,
      id: 'weekly',
      scheduledAt,
      recurrence: {type: REPEAT_TYPE.WEEKLY, interval: 1, weeklyDays: days},
    });
    expect(reminders.map(r => r.data.weekday).sort()).toEqual(
      days.map(String).sort(),
    );
  });
});
