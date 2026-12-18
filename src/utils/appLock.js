/*
 * Whether the app must ask for the password when it comes back to the front
 * (pure).
 *
 * The time away is measured twice: by the device clock and by a clock that
 * counts from app start (performance.now), which the device clock setting
 * cannot change. The app locks when either says the lock time has passed,
 * and whenever the device clock went backwards while it was away: setting
 * the clock back must never skip the lock.
 *
 * A trip the app started itself (in-app browser, share sheet, support mail,
 * system settings) used to skip the lock completely. It now locks too, after
 * at least SELF_INITIATED_GRACE_MS, so a quick look at a block explorer does
 * not ask for the password again while a phone left in that state does.
 */
export const SELF_INITIATED_GRACE_MS = 60 * 1000;
// Small differences between the two clocks are normal.
const CLOCK_SLACK_MS = 5 * 1000;

export const monotonicNow = () =>
  typeof globalThis.performance?.now === 'function'
    ? globalThis.performance.now()
    : Date.now();

/** What to remember when the app goes to the background. */
export const markBackground = () => ({
  wall: Date.now(),
  monotonic: monotonicNow(),
});

/**
 * `away`: what markBackground returned (null: the app was not away).
 * `now`: {wall, monotonic} at the return. `lockMinutes`: the auto-lock
 * setting (0 = immediately).
 */
export const shouldLockOnReturn = ({away, now, lockMinutes, selfInitiated}) => {
  if (!away) {
    return false;
  }
  const wallElapsed = now.wall - away.wall;
  const monotonicElapsed = now.monotonic - away.monotonic;
  if (wallElapsed < 0 || wallElapsed + CLOCK_SLACK_MS < monotonicElapsed) {
    // The device clock was set back.
    return true;
  }
  const minutes = Number(lockMinutes);
  let limit = Number.isFinite(minutes) && minutes > 0 ? minutes * 60000 : 0;
  if (selfInitiated) {
    limit = Math.max(limit, SELF_INITIATED_GRACE_MS);
  }
  return Math.max(wallElapsed, monotonicElapsed) >= limit;
};

// Only truly pre-auth screens belong here: the sign-in screen and the ones
// shown before an account exists. Screens whose buttons redirect outside the
// app (in-app browser, Linking, permission dialogs) are handled by the
// click-driven self-initiated-background suppression in the AppState listener
// instead of a blanket route exclusion, so a genuine background on them still
// locks the app.
export const PRE_AUTH_ROUTES = Object.freeze([
  'Login',
  'CarouselCards',
  'Registration',
  'RestoreFromDevice',
]);

/** The auto-lock does not apply on these, and nothing leaves them for the wallet. */
export const isPreAuthRoute = routeName => PRE_AUTH_ROUTES.includes(routeName);

/**
 * After the background re-hide: whether to reset to Home because the current
 * wallet changed. Never from the sign-in screen (or one before it): that would
 * open the wallet without the password.
 */
export const shouldShowHomeAfterRehide = ({
  routeName,
  walletBefore,
  walletAfter,
}) => walletBefore !== walletAfter && !!routeName && !isPreAuthRoute(routeName);
