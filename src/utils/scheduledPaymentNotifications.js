import {Platform} from 'react-native';
import dayjs from 'dayjs';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
  AuthorizationStatus,
  RepeatFrequency,
  TriggerType,
} from '@notifee/react-native';
import {getCustomizePublicAddress} from 'dok-wallet-blockchain-networks/helper';
import {
  isWalletHiddenAndLocked,
  selectAllWallets,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {
  TRIGGER_KIND,
  TRIGGER_REPEAT,
  applyTriggerLimit,
  countTriggersForPayments,
  diffTriggerIds,
  parseTriggerId,
  planScheduledPaymentTriggers,
} from 'utils/scheduledPaymentTriggerPlan';

export const SCHEDULED_PAYMENT_NOTIFICATION_TYPE = 'scheduledPayment';
// AsyncStorage key under which index.js parks a scheduled-payment PRESS it
// received while the app was backgrounded (not killed); LocalNotificationProvider
// consumes it once JS is active. Lives here (not in the provider) so index.js
// can import it without evaluating redux/store at startup.
export const SCHEDULED_PAYMENT_BACKGROUND_PRESS_STORAGE_KEY =
  'scheduledPaymentBackgroundPress';
const SCHEDULED_PAYMENT_CHANNEL_ID = 'scheduled-payments';

// Pending local notifications the OS will hold for one app: Apple's
// long-standing limit of 64 requests; notifee documents 50 timestamp
// triggers on Android. This feature is the only creator of trigger
// notifications in the app, so the whole allowance is ours.
export const MAX_PENDING_TRIGGER_NOTIFICATIONS =
  Platform.OS === 'android' ? 50 : 64;

const REPEAT_FREQUENCY_BY_REPEAT = {
  [TRIGGER_REPEAT.DAILY]: RepeatFrequency.DAILY,
  [TRIGGER_REPEAT.WEEKLY]: RepeatFrequency.WEEKLY,
};

let androidChannelCreated = false;

const ensureAndroidChannel = async () => {
  if (androidChannelCreated) {
    return;
  }
  await notifee.createChannel({
    id: SCHEDULED_PAYMENT_CHANNEL_ID,
    name: 'Scheduled Payments',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PRIVATE,
  });
  androidChannelCreated = true;
};

export const requestLocalNotificationPermission = async () => {
  try {
    const settings = await notifee.requestPermission();
    const granted =
      settings?.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
      settings?.authorizationStatus === AuthorizationStatus.PROVISIONAL;
    return {
      granted,
      // DENIED after a request call (as opposed to NOT_DETERMINED) means
      // the OS won't show the permission dialog again — the user has to
      // flip it on from system settings.
      blocked:
        !granted &&
        settings?.authorizationStatus === AuthorizationStatus.DENIED,
    };
  } catch (e) {
    console.warn('Failed to request local notification permission', e);
    return {granted: false, blocked: false};
  }
};

// Every payment that should have reminders, each tagged with its
// walletClientId (the redux record is keyed by wallet, not tagged). A hidden
// wallet with "Delete schedule notifications" on gets none — its payments
// are deleted on relock anyway, and this keeps a payment scheduled while it
// was revealed from ever arming a reminder. `include` is a payment being
// created or edited right now (not yet in redux); it replaces any stored
// version of itself. `excludeId` leaves a stored payment out instead.
export const collectPaymentsForReminders = (
  state,
  {include, excludeId} = {},
) => {
  const skipId = include?.id ?? excludeId;
  const wallets = selectAllWallets(state) || [];
  const scheduledPayments = state.schedulePayment?.scheduledPayments || {};
  const payments = [];
  Object.entries(scheduledPayments).forEach(([walletClientId, list]) => {
    const wallet = wallets.find(w => w.clientId === walletClientId);
    if (
      wallet &&
      isWalletHiddenAndLocked(wallet) &&
      wallet?.hideSettings?.deleteScheduleNotification
    ) {
      return;
    }
    (Array.isArray(list) ? list : []).forEach(item => {
      if (item?.id && item.id !== skipId) {
        payments.push({...item, walletClientId});
      }
    });
  });
  if (include?.id) {
    payments.push(include);
  }
  return payments;
};

// Pending-notification slots in use vs. the device limit. The one
// definition of "used" for both the create-time limit check and the list
// header, so the numbers the user sees always add up.
export const getReminderSlotUsage = (state, {excludeId} = {}) => ({
  used: countTriggersForPayments(
    collectPaymentsForReminders(state, {excludeId}),
  ),
  limit: MAX_PENDING_TRIGGER_NOTIFICATIONS,
});

// The single place a reminder's content is built.
const buildTriggerNotification = entry => {
  const {payment} = entry;
  const target = `Send ${payment?.amount ?? ''} ${
    payment?.asset?.symbol ?? ''
  } to ${getCustomizePublicAddress(payment?.recipientAddress)} now`;
  // A repeating trigger's text is fixed for every firing, so only a
  // one-shot can carry its position in the series.
  const body =
    entry.kind === TRIGGER_KIND.ONCE && entry.total > 1
      ? `${target} (${entry.index + 1} of ${entry.total})`
      : target;
  return {
    id: entry.id,
    title: 'Scheduled payment ready',
    body,
    data: {
      type: SCHEDULED_PAYMENT_NOTIFICATION_TYPE,
      scheduledPaymentId: entry.paymentId,
      walletClientId: entry.walletClientId ?? '',
      // The occurrence a tap pays. A repeating trigger shows the same data at
      // every firing, so it names none and the tap pays the latest one due; a
      // weekly one says its weekday, because each day has its own trigger.
      // It also says its time of day, which isSameReminder compares.
      ...(entry.kind === TRIGGER_KIND.ONCE
        ? {occurrenceAt: String(entry.timestamp)}
        : {
            time: dayjs(Number(payment?.scheduledAt)).format('HH:mm'),
            ...(entry.repeat === TRIGGER_REPEAT.WEEKLY
              ? {weekday: entry.key}
              : {}),
          }),
    },
    android: {
      channelId: SCHEDULED_PAYMENT_CHANNEL_ID,
      pressAction: {id: 'default'},
    },
    ios: {
      sound: 'default',
    },
  };
};

const buildTrigger = entry => ({
  type: TriggerType.TIMESTAMP,
  timestamp: entry.timestamp,
  ...(entry.kind === TRIGGER_KIND.REPEAT
    ? {repeatFrequency: REPEAT_FREQUENCY_BY_REPEAT[entry.repeat]}
    : {}),
});

// Whether an armed reminder still says what the payment says now. An edited
// payment keeps its trigger ids, so only the content tells its old reminders
// apart. The data carries the time: the trigger's own timestamp does not say
// it, because a repeat moves on to its next firing on Android only.
const isSameReminder = (armed, wanted) => {
  const keys = new Set([
    ...Object.keys(armed?.data ?? {}),
    ...Object.keys(wanted.data),
  ]);
  return (
    armed?.title === wanted.title &&
    armed?.body === wanted.body &&
    [...keys].every(
      key => (armed?.data?.[key] ?? '') === (wanted.data[key] ?? ''),
    )
  );
};

const armReminder = async (entry, notification, isReplacing) => {
  // Arming the same id again replaces the old trigger, except a repeat on
  // Android: WorkManager updates it but counts the new delay from when the
  // old one was armed, so it would fire at the wrong time. Cancelled first,
  // it starts afresh. Only the trigger: a reminder in the tray stays.
  if (
    isReplacing &&
    entry.kind === TRIGGER_KIND.REPEAT &&
    Platform.OS === 'android'
  ) {
    await notifee.cancelTriggerNotification(entry.id);
  }
  await notifee.createTriggerNotification(notification, buildTrigger(entry));
};

// `id` is optional on DisplayedNotification; the payload we created it from
// always carries one.
const getDisplayedId = entry => entry?.id || entry?.notification?.id;

/**
 * Payment ids whose reminder is still sitting in the notification tray.
 *
 * A fired one-time reminder leaves its payment with no upcoming occurrence, so
 * every expiry check calls it dead - but the notification is still there to be
 * tapped, and that tap needs the payment to prefill the transfer. "Still
 * displayed" is the device's own answer to "has the user acted on this yet",
 * and it costs no extra persisted state and no DELIVERED callback (iOS has
 * none while the app is away).
 *
 * A read failure is left to the caller to handle: a prune that cannot see the
 * tray must not assume it is empty.
 */
export const getPaymentIdsWithDisplayedReminders = async () => {
  const displayed = await notifee.getDisplayedNotifications();
  const paymentIds = new Set();
  (displayed || []).forEach(entry => {
    const parsed = parseTriggerId(getDisplayedId(entry));
    if (parsed) {
      paymentIds.add(parsed.paymentId);
    }
  });
  return paymentIds;
};

// Always cancelDisplayedNotification, never cancelNotification: a repeating
// payment's displayed entry and its next pending trigger share one id
// (`<paymentId>::rd`), so cancelNotification would take the future repeat down
// with the tray entry.
const cancelDisplayedReminders = async shouldCancel => {
  let displayed;
  try {
    displayed = await notifee.getDisplayedNotifications();
  } catch (e) {
    // Clearing the tray is housekeeping; never fail a caller over it.
    console.warn('Failed to read displayed notifications', e);
    return;
  }
  await Promise.all(
    (displayed || [])
      .map(entry => ({
        id: getDisplayedId(entry),
        parsed: parseTriggerId(getDisplayedId(entry)),
      }))
      .filter(({id, parsed}) => id && parsed && shouldCancel(parsed.paymentId))
      .map(({id}) => notifee.cancelDisplayedNotification(id)),
  );
};

/** Drop the tray entries for one payment, e.g. once its transfer is prefilled. */
export const cancelDisplayedRemindersForPayment = paymentId =>
  cancelDisplayedReminders(id => id === paymentId);

/**
 * Make the OS's pending trigger notifications match what the payments in
 * redux (plus `include`) call for: create what is missing, arm again what an
 * edit has changed, cancel what is stale, leave the rest alone. Idempotent,
 * so it runs on app start, foreground, list focus, after every create / edit
 * / delete / prune and when a reminder is delivered — any of which can change
 * the desired set (a fired one-shot frees a slot, a repeat run may need to
 * hand over to its final one-shot, a far-future run may now be within range
 * of a repeat).
 * Returns how many triggers the plan holds for `include`.
 */
export const reconcileScheduledPaymentNotifications = async (
  getState,
  {include} = {},
) => {
  const payments = collectPaymentsForReminders(getState(), {include});
  const plan = applyTriggerLimit(
    planScheduledPaymentTriggers({payments}),
    MAX_PENDING_TRIGGER_NOTIFICATIONS,
  );
  const entries = [...plan.repeats, ...plan.onces];
  const armed = new Map(
    (await notifee.getTriggerNotifications())
      .map(({notification}) => [notification?.id, notification])
      .filter(([id]) => parseTriggerId(id)),
  );
  const {toCancel} = diffTriggerIds(
    entries.map(entry => entry.id),
    [...armed.keys()],
  );
  const toArm = entries
    .map(entry => ({entry, notification: buildTriggerNotification(entry)}))
    .filter(
      ({entry, notification}) =>
        !isSameReminder(armed.get(entry.id), notification),
    );
  if (toArm.length) {
    await ensureAndroidChannel();
  }
  await Promise.all([
    ...toArm.map(({entry, notification}) =>
      armReminder(entry, notification, armed.has(entry.id)),
    ),
    ...toCancel.map(id => notifee.cancelNotification(id)),
  ]);
  // `toCancel` only covers pending triggers; an already-delivered notification
  // is not one. Without this a deleted payment leaves a notification in the
  // tray that resolves to nothing when tapped - the same dead end from the
  // other direction.
  const livePaymentIds = new Set(payments.map(payment => payment.id));
  await cancelDisplayedReminders(paymentId => !livePaymentIds.has(paymentId));
  return {
    armedForInclude: include?.id
      ? entries.filter(entry => entry.paymentId === include.id).length
      : 0,
    cancelled: toCancel.length,
  };
};

/**
 * Called by submitScheduledPayment before the payment is persisted. Refuses
 * (without touching the OS) when the payment would push the app past the
 * platform's pending-notification limit, then requires permission, then
 * reconciles with the payment included.
 */
export const createScheduledPaymentNotification = async (payment, getState) => {
  if (!payment?.id) {
    return {scheduled: false, blocked: false};
  }
  const state = getState();
  // In edit mode the payment's current reminders are being replaced, so
  // they don't count against it.
  const {used: existing, limit} = getReminderSlotUsage(state, {
    excludeId: payment.id,
  });
  const total = countTriggersForPayments(
    collectPaymentsForReminders(state, {include: payment}),
  );
  const required = total - existing;
  if (required <= 0) {
    // Nothing left to remind about (every occurrence is in the past, or the
    // wallet suppresses reminders).
    return {scheduled: false, blocked: false};
  }
  if (total > limit) {
    return {
      scheduled: false,
      blocked: false,
      limitExceeded: {existing, required, limit},
    };
  }
  const {granted, blocked} = await requestLocalNotificationPermission();
  if (!granted) {
    return {scheduled: false, blocked};
  }
  try {
    const {armedForInclude} = await reconcileScheduledPaymentNotifications(
      getState,
      {include: payment},
    );
    return {scheduled: armedForInclude > 0, blocked: false};
  } catch (e) {
    console.warn('Failed to schedule local payment notification', e);
    return {scheduled: false, blocked: false};
  }
};
