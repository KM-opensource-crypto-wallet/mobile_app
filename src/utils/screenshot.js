import ScreenGuardModule from 'react-native-screenguard';
import screen_prevent from 'assets/images/screenshot_prevent.png';
import {IS_ANDROID} from 'utils/dimensions';

export const enablePreventScreenshot = async () => {
  try {
    if (IS_ANDROID) {
      // Android: FLAG_SECURE only. This blocks screenshots and screen
      // recording without launching ScreenGuardColorActivity (a second
      // ReactActivity), which otherwise races MainActivity's lifecycle and
      // crashes RN with "Pausing an activity that is not the current activity".
      await ScreenGuardModule.registerWithoutEffect();
      return;
    }
    // iOS has no FLAG_SECURE, so it needs the overlay image to obscure the
    // app snapshot, and it isn't affected by the Android multi-activity crash.
    const dataRequire = {
      height: 668,
      width: 375,
      source: screen_prevent,
      backgroundColor: 'white',
    };
    await ScreenGuardModule.registerWithImage(dataRequire);
  } catch (error) {
    console.error('error in enablePreventScreenshot', error);
  }
};

export const disabledPreventScreenshot = async () => {
  try {
    await ScreenGuardModule.unregister();
  } catch (error) {
    console.error('error in disabledPreventScreenshot', error);
  }
};

// Several screens and dialogs can ask for the guard at the same time (a
// protected screen with the lock dialog over it). Each one holds it with its
// own token; the guard goes on with the first holder and off with the last,
// so one of them closing never switches it off for the others.
const holders = new Set();

export const holdScreenshotGuard = holder => {
  if (holders.has(holder)) {
    return;
  }
  holders.add(holder);
  if (holders.size === 1) {
    enablePreventScreenshot().then(() => {});
  }
};

export const releaseScreenshotGuard = holder => {
  if (!holders.delete(holder)) {
    return;
  }
  if (holders.size === 0) {
    disabledPreventScreenshot().then(() => {});
  }
};
