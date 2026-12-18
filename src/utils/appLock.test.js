/**
 * When the app asks for the password on its return to the front.
 *
 *   npx jest src/utils/appLock.test.js
 */
import {
  SELF_INITIATED_GRACE_MS,
  isPreAuthRoute,
  shouldLockOnReturn,
  shouldShowHomeAfterRehide,
} from 'utils/appLock';

const MIN = 60 * 1000;
const away = {wall: 1_800_000_000_000, monotonic: 5000};
const after = (wallMs, monotonicMs = wallMs) => ({
  wall: away.wall + wallMs,
  monotonic: away.monotonic + monotonicMs,
});
const check = (now, lockMinutes, selfInitiated = false) =>
  shouldLockOnReturn({away, now, lockMinutes, selfInitiated});

describe('shouldLockOnReturn', () => {
  it('locks at once with the "Immediate" setting', () => {
    expect(check(after(1), 0)).toBe(true);
    expect(check(after(0), 0)).toBe(true);
  });

  it('locks once the chosen time has passed', () => {
    expect(check(after(4 * MIN), 5)).toBe(false);
    expect(check(after(5 * MIN), 5)).toBe(true);
  });

  it('locks when either clock says the time has passed', () => {
    // The device clock was moved forward: locks sooner, which is safe.
    expect(check(after(10 * MIN, 1000), 5)).toBe(true);
    // The phone slept and the app-start clock stood still: the device
    // clock still counts.
    expect(check(after(10 * MIN, 2000), 5)).toBe(true);
  });

  it('locks whenever the device clock was set back while away', () => {
    expect(check(after(-60 * MIN, 1000), 60)).toBe(true);
    // Set back by less than the time away: still caught.
    expect(check(after(1 * MIN, 10 * MIN), 60)).toBe(true);
    // Small differences between the clocks are not a change.
    expect(check(after(1 * MIN, 1 * MIN + 3000), 60)).toBe(false);
  });

  it('no longer skips the lock for a trip the app started itself', () => {
    // A quick look at the explorer: no password again.
    expect(check(after(SELF_INITIATED_GRACE_MS - 1), 0, true)).toBe(false);
    // Away longer than that: locked, even with "Immediate".
    expect(check(after(SELF_INITIATED_GRACE_MS), 0, true)).toBe(true);
    // A longer setting still applies as it is.
    expect(check(after(4 * MIN), 5, true)).toBe(false);
    expect(check(after(5 * MIN), 5, true)).toBe(true);
    // The clock rule applies to these trips too.
    expect(check(after(-1000, 1000), 0, true)).toBe(true);
  });

  it('does nothing when the app was not away, and reads a bad setting as Immediate', () => {
    expect(
      shouldLockOnReturn({away: null, now: after(MIN), lockMinutes: 0}),
    ).toBe(false);
    expect(check(after(1000), undefined)).toBe(true);
    expect(check(after(1000), 'x')).toBe(true);
  });
});

describe('isPreAuthRoute', () => {
  it('is true for the sign-in screen and the screens before an account exists', () => {
    for (const route of [
      'Login',
      'CarouselCards',
      'Registration',
      'RestoreFromDevice',
    ]) {
      expect(isPreAuthRoute(route)).toBe(true);
    }
  });

  it('is false for the wallet screens', () => {
    expect(isPreAuthRoute('Home')).toBe(false);
    expect(isPreAuthRoute('Sidebar')).toBe(false);
    expect(isPreAuthRoute('Transfer')).toBe(false);
  });
});

describe('shouldShowHomeAfterRehide', () => {
  const changed = {walletBefore: 'hidden', walletAfter: 'visible'};

  it('shows Home when hiding on background changed the current wallet', () => {
    expect(shouldShowHomeAfterRehide({...changed, routeName: 'Transfer'})).toBe(
      true,
    );
  });

  it('never leaves the sign-in screen, or a screen before it', () => {
    expect(shouldShowHomeAfterRehide({...changed, routeName: 'Login'})).toBe(
      false,
    );
    expect(
      shouldShowHomeAfterRehide({...changed, routeName: 'Registration'}),
    ).toBe(false);
  });

  it('stays put when the current wallet did not change', () => {
    expect(
      shouldShowHomeAfterRehide({
        walletBefore: 'visible',
        walletAfter: 'visible',
        routeName: 'Transfer',
      }),
    ).toBe(false);
  });

  it('stays put while no screen is shown yet', () => {
    expect(shouldShowHomeAfterRehide({...changed, routeName: ''})).toBe(false);
  });
});
