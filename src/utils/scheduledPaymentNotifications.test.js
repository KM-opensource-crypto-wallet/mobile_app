import {Platform} from 'react-native';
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
    cancelTriggerNotification: jest.fn(),
    getTriggerNotifications: jest.fn(() => Promise.resolve([])),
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
    notifee.getTriggerNotifications.mockResolvedValue([]);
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

// An edited payment keeps its reminder ids, so what is armed is compared by
// content too: a reminder with the old time or amount is armed again.
describe('reminders of an edited payment', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const HOUR = 60 * 60 * 1000;
  // Fixed, so that an hour later is never the next day.
  const NOW = new Date('2026-09-11T10:00:00').getTime();
  const once = {
    id: 'p',
    amount: '1',
    asset: {symbol: 'ETH'},
    recipientAddress: 'recipient',
    scheduledAt: NOW + DAY,
    recurrence: {type: REPEAT_TYPE.NONE},
  };
  // Inside one period, so each run is armed as a repeat.
  const daily = {
    ...once,
    scheduledAt: NOW + 2 * HOUR,
    recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
  };
  const weekly = {
    ...daily,
    recurrence: {
      type: REPEAT_TYPE.WEEKLY,
      interval: 1,
      weeklyDays: [new Date(daily.scheduledAt).getDay()],
    },
  };

  // The device: what is armed, by id. A new one replaces one with its id.
  let device;
  const sync = payment =>
    reconcileScheduledPaymentNotifications(() => ({
      schedulePayment: {scheduledPayments: {w1: payment ? [payment] : []}},
    }));
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    device = new Map();
    notifee.getDisplayedNotifications.mockResolvedValue([]);
    notifee.getTriggerNotifications.mockImplementation(async () => [
      ...device.values(),
    ]);
    notifee.createTriggerNotification.mockImplementation(
      async (notification, trigger) =>
        device.set(notification.id, {notification, trigger}),
    );
    notifee.cancelNotification.mockImplementation(async id =>
      device.delete(id),
    );
    notifee.cancelTriggerNotification.mockImplementation(async id =>
      device.delete(id),
    );
  });
  afterAll(() => {
    Date.now.mockRestore();
    notifee.createTriggerNotification.mockReset();
    notifee.cancelNotification.mockReset();
    notifee.cancelTriggerNotification.mockReset();
  });
  const armed = () => [...device.values()];

  it.each([
    ['one-time', once],
    ['daily', daily],
    ['weekly', weekly],
  ])('a %s one gets the new amount and the new time', async (_, payment) => {
    await sync(payment);
    expect(armed()).toHaveLength(1);
    const [before] = armed();

    await sync({...payment, amount: '2'});
    expect(armed()).toHaveLength(1);
    expect(armed()[0].notification.body).toContain('Send 2 ETH');
    expect(armed()[0].trigger).toEqual(before.trigger);

    const scheduledAt = payment.scheduledAt + HOUR;
    await sync({...payment, amount: '2', scheduledAt});
    expect(armed()).toHaveLength(1);
    expect(armed()[0].trigger.timestamp).toBe(scheduledAt);
  });

  it.each([
    ['one-time', once],
    ['daily', daily],
    ['weekly', weekly],
  ])('an unchanged %s one is left alone', async (_, payment) => {
    await sync(payment);
    notifee.createTriggerNotification.mockClear();
    // A repeat that has fired holds its next time on Android and its first
    // time on iOS: that is not a change.
    device.forEach(item => {
      if (item.trigger.repeatFrequency) {
        item.trigger = {
          ...item.trigger,
          timestamp: item.trigger.timestamp - 7 * DAY,
        };
      }
    });
    await sync(payment);
    expect(notifee.createTriggerNotification).not.toHaveBeenCalled();
    expect(notifee.cancelNotification).not.toHaveBeenCalled();
  });

  // Android counts an updated repeat's delay from when the old one was armed.
  it.each([
    ['android', 'daily', daily, ['cancel', 'create']],
    ['android', 'one-time', once, ['create']],
    ['ios', 'daily', daily, ['create']],
  ])('on %s a %s one is replaced safely', async (os, _, payment, expected) => {
    const original = Platform.OS;
    Platform.OS = os;
    try {
      await sync(payment);
      const calls = [];
      notifee.cancelTriggerNotification.mockImplementation(async id => {
        calls.push('cancel');
        device.delete(id);
      });
      notifee.createTriggerNotification.mockImplementation(async () =>
        calls.push('create'),
      );
      await sync({...payment, scheduledAt: payment.scheduledAt + HOUR});
      expect(calls).toEqual(expected);
      // The reminder in the tray is left alone.
      expect(notifee.cancelNotification).not.toHaveBeenCalled();
    } finally {
      Platform.OS = original;
    }
  });

  it('one armed by an older version is armed again, once', async () => {
    await sync(weekly);
    const [{notification}] = armed();
    const {type, scheduledPaymentId, walletClientId} = notification.data;
    notification.data = {type, scheduledPaymentId, walletClientId};
    notifee.createTriggerNotification.mockClear();
    await sync(weekly);
    await sync(weekly);
    expect(notifee.createTriggerNotification).toHaveBeenCalledTimes(1);
  });

  it('still cancels one whose payment is gone, and no foreign one', async () => {
    await sync(once);
    device.set('foreign', {notification: {id: 'foreign'}, trigger: {}});
    await sync(null);
    expect([...device.keys()]).toEqual(['foreign']);
  });
});
