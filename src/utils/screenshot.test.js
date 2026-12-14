/**
 * The screenshot guard is shared: it goes on with the first screen or dialog
 * that asks for it and off with the last one.
 *
 *   npx jest src/utils/screenshot.test.js
 */
jest.mock('react-native-screenguard', () => ({
  __esModule: true,
  default: {
    registerWithoutEffect: jest.fn(async () => {}),
    registerWithImage: jest.fn(async () => {}),
    unregister: jest.fn(async () => {}),
  },
}));
jest.mock('assets/images/screenshot_prevent.png', () => 1, {virtual: true});
jest.mock('utils/dimensions', () => ({IS_ANDROID: true}));

const load = () => {
  jest.resetModules();
  return {
    ...require('utils/screenshot'),
    guard: require('react-native-screenguard').default,
  };
};

describe('shared screenshot guard', () => {
  it('goes on with the first holder and off with the last', () => {
    const {holdScreenshotGuard, releaseScreenshotGuard, guard} = load();
    const screen = {};
    const lockDialog = {};

    holdScreenshotGuard(screen);
    expect(guard.registerWithoutEffect).toHaveBeenCalledTimes(1);

    holdScreenshotGuard(lockDialog);
    expect(guard.registerWithoutEffect).toHaveBeenCalledTimes(1);

    // The dialog closes: the screen under it stays protected.
    releaseScreenshotGuard(lockDialog);
    expect(guard.unregister).not.toHaveBeenCalled();

    releaseScreenshotGuard(screen);
    expect(guard.unregister).toHaveBeenCalledTimes(1);
  });

  it('counts each holder once and ignores a release without a hold', () => {
    const {holdScreenshotGuard, releaseScreenshotGuard, guard} = load();
    const screen = {};

    releaseScreenshotGuard(screen);
    expect(guard.unregister).not.toHaveBeenCalled();

    holdScreenshotGuard(screen);
    holdScreenshotGuard(screen);
    expect(guard.registerWithoutEffect).toHaveBeenCalledTimes(1);

    releaseScreenshotGuard(screen);
    releaseScreenshotGuard(screen);
    expect(guard.unregister).toHaveBeenCalledTimes(1);
  });

  it('goes on again for a later holder', () => {
    const {holdScreenshotGuard, releaseScreenshotGuard, guard} = load();
    const first = {};
    const second = {};
    holdScreenshotGuard(first);
    releaseScreenshotGuard(first);
    holdScreenshotGuard(second);
    expect(guard.registerWithoutEffect).toHaveBeenCalledTimes(2);
    expect(guard.unregister).toHaveBeenCalledTimes(1);
  });
});
