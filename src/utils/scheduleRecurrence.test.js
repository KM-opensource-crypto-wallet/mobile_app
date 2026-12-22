import dayjs from 'dayjs';
import {
  REPEAT_TYPE,
  MAX_OCCURRENCES,
  SCHEDULED_PAYMENT_STALE_AFTER_MS,
  getLastOccurrence,
  getNextOccurrence,
  getOccurrenceToOpen,
  getOccurrenceToPay,
  getPaidScheduleChange,
  getRemindedOccurrence,
  isScheduledPaymentExpired,
  isScheduledPaymentStale,
} from './scheduleRecurrence';

const NOW = dayjs('2026-09-11T10:00:00').valueOf();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('getNextOccurrence', () => {
  it('returns the start itself for a future one-time payment', () => {
    const payment = {
      scheduledAt: NOW + HOUR,
      recurrence: {type: REPEAT_TYPE.NONE},
    };
    expect(getNextOccurrence(payment, NOW)).toEqual({
      timestamp: NOW + HOUR,
      index: 0,
      total: 1,
    });
  });

  it('returns null for a past one-time payment', () => {
    const payment = {
      scheduledAt: NOW - HOUR,
      recurrence: {type: REPEAT_TYPE.NONE},
    };
    expect(getNextOccurrence(payment, NOW)).toBeNull();
  });

  it('treats a missing recurrence as one-time', () => {
    expect(getNextOccurrence({scheduledAt: NOW - 1}, NOW)).toBeNull();
    expect(getNextOccurrence({scheduledAt: NOW + 1}, NOW)?.timestamp).toBe(
      NOW + 1,
    );
  });

  it('skips past occurrences of a recurring payment and reports the index', () => {
    const start = NOW - 2 * DAY - HOUR; // fired 3 times already (day -2, -1, 0 at 09:00)
    const payment = {
      scheduledAt: start,
      recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
    };
    const next = getNextOccurrence(payment, NOW);
    expect(next.index).toBe(3);
    expect(next.total).toBe(MAX_OCCURRENCES);
    expect(dayjs(next.timestamp).format('YYYY-MM-DD HH:mm')).toBe(
      '2026-09-12 09:00',
    );
  });

  it('returns an occurrence exactly at now (not yet missed)', () => {
    const payment = {scheduledAt: NOW, recurrence: {type: REPEAT_TYPE.NONE}};
    expect(getNextOccurrence(payment, NOW)?.timestamp).toBe(NOW);
  });

  it('returns null once a recurring series is exhausted', () => {
    const start = NOW - (MAX_OCCURRENCES + 1) * DAY;
    const payment = {
      scheduledAt: start,
      recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
    };
    expect(getNextOccurrence(payment, NOW)).toBeNull();
  });

  it('returns null for invalid input', () => {
    expect(getNextOccurrence(null, NOW)).toBeNull();
    expect(getNextOccurrence({scheduledAt: 'abc'}, NOW)).toBeNull();
  });
});

describe('isScheduledPaymentExpired', () => {
  it('is false while a future occurrence exists', () => {
    expect(
      isScheduledPaymentExpired(
        {
          scheduledAt: NOW - DAY,
          recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
        },
        NOW,
      ),
    ).toBe(false);
  });

  it('is true for a past one-time payment', () => {
    expect(
      isScheduledPaymentExpired(
        {scheduledAt: NOW - 1, recurrence: {type: REPEAT_TYPE.NONE}},
        NOW,
      ),
    ).toBe(true);
  });

  it('is true for an exhausted recurring series', () => {
    expect(
      isScheduledPaymentExpired(
        {
          scheduledAt: NOW - (MAX_OCCURRENCES + 1) * DAY,
          recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
        },
        NOW,
      ),
    ).toBe(true);
  });

  it('is true for a payment with no valid scheduledAt', () => {
    expect(isScheduledPaymentExpired({}, NOW)).toBe(true);
  });
});

describe('getLastOccurrence', () => {
  it('is the scheduled time itself for a one-time payment', () => {
    expect(
      getLastOccurrence({
        scheduledAt: NOW,
        recurrence: {type: REPEAT_TYPE.NONE},
      }),
    ).toBe(NOW);
  });

  it('is the final occurrence of a recurring series', () => {
    expect(
      getLastOccurrence({
        scheduledAt: NOW,
        recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
      }),
    ).toBe(
      dayjs(NOW)
        .add(MAX_OCCURRENCES - 1, 'day')
        .valueOf(),
    );
  });

  it('is null when there is no computable occurrence', () => {
    expect(getLastOccurrence({})).toBeNull();
    expect(getLastOccurrence(null)).toBeNull();
  });
});

describe('isScheduledPaymentStale', () => {
  const oneTimeAt = scheduledAt => ({
    scheduledAt,
    recurrence: {type: REPEAT_TYPE.NONE},
  });

  // The regression this whole guard exists for: a reminder fires, the payment
  // is instantly "expired", and a prune moments later used to delete it out
  // from under the notification still waiting to be tapped.
  it('is false for a payment whose reminder just fired', () => {
    const payment = oneTimeAt(NOW - 60 * 1000);
    expect(isScheduledPaymentExpired(payment, NOW)).toBe(true);
    expect(isScheduledPaymentStale(payment, NOW)).toBe(false);
  });

  it('is false right up to the staleness cutoff', () => {
    expect(
      isScheduledPaymentStale(
        oneTimeAt(NOW - SCHEDULED_PAYMENT_STALE_AFTER_MS),
        NOW,
      ),
    ).toBe(false);
  });

  it('is true once the cutoff is passed', () => {
    expect(
      isScheduledPaymentStale(
        oneTimeAt(NOW - SCHEDULED_PAYMENT_STALE_AFTER_MS - 1),
        NOW,
      ),
    ).toBe(true);
  });

  it('is false for an upcoming payment', () => {
    expect(isScheduledPaymentStale(oneTimeAt(NOW + DAY), NOW)).toBe(false);
  });

  it('is false for a recurring series mid-run', () => {
    expect(
      isScheduledPaymentStale(
        {
          scheduledAt: NOW - DAY,
          recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
        },
        NOW,
      ),
    ).toBe(false);
  });

  it('follows an exhausted series from its last occurrence, not its first', () => {
    const ranOutAt = NOW - DAY;
    const payment = {
      scheduledAt: ranOutAt - (MAX_OCCURRENCES - 1) * DAY,
      recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
    };
    expect(isScheduledPaymentExpired(payment, NOW)).toBe(true);
    expect(isScheduledPaymentStale(payment, NOW)).toBe(false);
    expect(
      isScheduledPaymentStale(
        payment,
        ranOutAt + SCHEDULED_PAYMENT_STALE_AFTER_MS + 1,
      ),
    ).toBe(true);
  });

  it('is true for a payment with no valid scheduledAt', () => {
    expect(isScheduledPaymentStale({}, NOW)).toBe(true);
  });
});

// "Send now" or a reminder tap pays one occurrence; the payment changes only
// after the send has a transaction hash (completeScheduledPayment).
describe('paying a scheduled payment', () => {
  const daily = {
    scheduledAt: NOW + HOUR,
    recurrence: {type: REPEAT_TYPE.DAILY, interval: 1},
  };

  it('pays the next occurrence early when none is due', () => {
    expect(getOccurrenceToPay(daily, NOW)).toBe(NOW + HOUR);
    const oneTime = {
      scheduledAt: NOW + DAY,
      recurrence: {type: REPEAT_TYPE.NONE},
    };
    expect(getOccurrenceToPay(oneTime, NOW)).toBe(NOW + DAY);
  });

  it('pays the occurrence the card shows on a running series', () => {
    const weekly = {
      scheduledAt: NOW - 8 * DAY,
      recurrence: {type: REPEAT_TYPE.WEEKLY, interval: 1},
    };
    const shown = getNextOccurrence(weekly, NOW).timestamp;
    expect(shown).toBe(NOW + 6 * DAY);
    expect(getOccurrenceToPay(weekly, NOW)).toBe(shown);
    // Once paid, the card moves on to the occurrence after it.
    const paid = {...weekly, ...getPaidScheduleChange(weekly, shown)};
    expect(getNextOccurrence(paid, NOW).timestamp).toBe(NOW + 13 * DAY);
  });

  it('pays a payment whose last occurrence has passed unpaid', () => {
    const due = {scheduledAt: NOW - HOUR, recurrence: {type: REPEAT_TYPE.NONE}};
    expect(getOccurrenceToPay(due, NOW)).toBe(NOW - HOUR);
    const last = getLastOccurrence(daily);
    expect(getOccurrenceToPay(daily, last + HOUR)).toBe(last);
    expect(getOccurrenceToPay({...daily, paidThrough: last}, last + HOUR)).toBe(
      null,
    );
  });

  it('a reminder tap pays the occurrence it reminded of', () => {
    const running = {...daily, scheduledAt: NOW - 2 * DAY - HOUR};
    expect(getRemindedOccurrence(running, NOW)).toBe(NOW - HOUR);
    // Already paid: nothing fired since, so the occurrence the card shows.
    expect(
      getRemindedOccurrence({...running, paidThrough: NOW - HOUR}, NOW),
    ).toBe(NOW + DAY - HOUR);
  });

  it('opens Send now for the occurrence its card showed', () => {
    const weekly = {
      scheduledAt: NOW - 8 * DAY,
      recurrence: {type: REPEAT_TYPE.WEEKLY, interval: 1},
    };
    const shownAt = getOccurrenceToPay(weekly, NOW);
    // Its time passes before Transfer opens: still the one the card showed.
    const later = shownAt + HOUR;
    expect(getOccurrenceToOpen(weekly, {sendNow: true, shownAt}, later)).toBe(
      shownAt,
    );
    // Without it, the one the card shows when Transfer opens.
    expect(getOccurrenceToOpen(weekly, {sendNow: true}, later)).toBe(
      getOccurrenceToPay(weekly, later),
    );
    // A reminder tap pays what it reminded of.
    expect(getOccurrenceToOpen(weekly, {shownAt}, later)).toBe(shownAt);
    expect(getOccurrenceToOpen(weekly, {}, NOW)).toBe(NOW - DAY);
  });

  // An older reminder tapped after a later one fired pays its own
  // occurrence; once that one is paid, or no longer in the schedule, nothing
  // is chosen and the schedule opens for review.
  it('a reminder that names its occurrence pays exactly that one', () => {
    const running = {...daily, scheduledAt: NOW - 2 * DAY - HOUR};
    const older = String(NOW - DAY - HOUR);
    expect(getOccurrenceToOpen(running, {shownAt: older}, NOW)).toBe(
      NOW - DAY - HOUR,
    );
    const paid = {...running, paidThrough: NOW - DAY - HOUR};
    expect(getOccurrenceToOpen(paid, {shownAt: older}, NOW)).toBeNull();
    // The payment was moved by more than a clock change can explain.
    const moved = String(NOW - DAY + 2 * HOUR);
    expect(getOccurrenceToOpen(running, {shownAt: moved}, NOW)).toBeNull();
    // A reminder from before the field: the latest unpaid one that fired.
    expect(getOccurrenceToOpen(running, {}, NOW)).toBe(NOW - HOUR);
  });

  // A weekly series on two days has one repeating reminder per day. The one
  // tapped pays the latest occurrence on its own day, also when the other
  // day's reminder came later.
  it('a weekly reminder pays the occurrence of its own weekday', () => {
    const monday = dayjs('2026-09-07T10:00:00').valueOf();
    const friday = dayjs('2026-09-11T10:00:00').valueOf();
    const now = friday + HOUR;
    const series = {
      scheduledAt: monday,
      recurrence: {type: REPEAT_TYPE.WEEKLY, interval: 1, weeklyDays: [1, 5]},
    };
    const open = (payment, weekday) =>
      getOccurrenceToOpen(payment, {weekday}, now);
    expect(open(series, '1')).toBe(monday);
    expect(open(series, '5')).toBe(friday);
    // Paid: nothing is chosen, never the other day or the next week.
    expect(open({...series, paidThrough: monday}, '1')).toBeNull();
    expect(open({...series, paidThrough: monday}, '5')).toBe(friday);
    // No occurrence on that day (its days were edited): nothing is chosen.
    expect(open(series, '3')).toBeNull();
  });

  // Summer time starts on other dates in the new time zone, so the occurrence
  // is now an hour from the time the reminder was armed for.
  it('a reminder from before a time-zone change still finds its occurrence', () => {
    const running = {...daily, scheduledAt: NOW - 2 * DAY - HOUR};
    const occurrence = NOW - DAY - HOUR;
    for (const shift of [HOUR, -HOUR]) {
      const shownAt = String(occurrence + shift);
      expect(getOccurrenceToOpen(running, {shownAt}, NOW)).toBe(occurrence);
      // Paid before or after the change: nothing is chosen.
      for (const paidThrough of [occurrence, occurrence + shift]) {
        expect(
          getOccurrenceToOpen({...running, paidThrough}, {shownAt}, NOW),
        ).toBeNull();
      }
    }
  });

  // A one-time payment keeps its exact time in every time zone, so another
  // time means the user moved the payment.
  it('a reminder for the old time of a moved one-time payment pays nothing', () => {
    const moved = {
      scheduledAt: NOW + HOUR,
      recurrence: {type: REPEAT_TYPE.NONE},
    };
    expect(getOccurrenceToOpen(moved, {shownAt: String(NOW)}, NOW)).toBeNull();
    const shownAt = String(moved.scheduledAt);
    expect(getOccurrenceToOpen(moved, {shownAt}, NOW)).toBe(moved.scheduledAt);
  });

  // Paid early, then a move to a time zone where the same occurrence comes
  // out an hour later than it was when it was paid.
  it('an occurrence paid before a time-zone change stays paid', () => {
    const occurrence = NOW + HOUR;
    const series = {
      ...daily,
      scheduledAt: occurrence - 2 * DAY,
      paidThrough: occurrence - HOUR,
    };
    const next = occurrence + DAY;
    expect(getNextOccurrence(series, NOW).timestamp).toBe(next);
    expect(getOccurrenceToPay(series, NOW)).toBe(next);
    const later = occurrence + HOUR;
    expect(getRemindedOccurrence(series, later)).toBe(next);
    const shownAt = String(occurrence);
    expect(getOccurrenceToOpen(series, {shownAt}, later)).toBeNull();
    const weekday = String(dayjs(occurrence).day());
    expect(
      getOccurrenceToOpen(
        {
          ...series,
          scheduledAt: occurrence - 14 * DAY,
          recurrence: {type: REPEAT_TYPE.WEEKLY, interval: 1},
        },
        {weekday},
        later,
      ),
    ).toBeNull();
  });

  it('an edit that starts the series after the paid occurrence is not paid', () => {
    const edited = {...daily, paidThrough: daily.scheduledAt - HOUR};
    expect(getNextOccurrence(edited, NOW).timestamp).toBe(daily.scheduledAt);
  });

  it('removes a series whose last occurrence was paid before a time-zone change', () => {
    const last = getLastOccurrence(daily);
    expect(getPaidScheduleChange(daily, last - HOUR)).toEqual({remove: true});
  });

  it('pays the next occurrence once the due one is paid', () => {
    const running = {
      ...daily,
      scheduledAt: NOW - DAY - HOUR,
      paidThrough: NOW - HOUR,
    };
    expect(getOccurrenceToPay(running, NOW)).toBe(NOW + DAY - HOUR);
  });

  it('removes a one-time payment once it is paid, early or due', () => {
    const oneTime = {
      scheduledAt: NOW + DAY,
      recurrence: {type: REPEAT_TYPE.NONE},
    };
    expect(getPaidScheduleChange(oneTime, NOW + DAY)).toEqual({remove: true});
    expect(
      getPaidScheduleChange({scheduledAt: NOW - HOUR}, NOW - HOUR),
    ).toEqual({remove: true});
  });

  it('moves a repeating payment past the paid occurrence', () => {
    const change = getPaidScheduleChange(daily, NOW + HOUR);
    expect(change).toEqual({paidThrough: NOW + HOUR});
    const paid = {...daily, ...change};
    // The paid occurrence is not shown or reminded again.
    expect(getNextOccurrence(paid, NOW).timestamp).toBe(NOW + DAY + HOUR);
    expect(isScheduledPaymentExpired(paid, NOW)).toBe(false);
    // Never moves back.
    expect(getPaidScheduleChange(paid, NOW - DAY)).toEqual({
      paidThrough: NOW + HOUR,
    });
  });

  it('removes a repeating payment once its last occurrence is paid', () => {
    const last = getLastOccurrence(daily);
    expect(getPaidScheduleChange(daily, last)).toEqual({remove: true});
  });

  it('changes nothing for a repeating payment without a paid occurrence', () => {
    expect(getPaidScheduleChange(daily, undefined)).toBeNull();
    expect(getPaidScheduleChange(null, NOW)).toBeNull();
  });
});
