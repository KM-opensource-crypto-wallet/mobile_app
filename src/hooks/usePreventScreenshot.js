import {useEffect} from 'react';
import {useIsFocused} from '@react-navigation/native';
import {holdScreenshotGuard, releaseScreenshotGuard} from 'utils/screenshot';

// FLAG_SECURE (Android) / snapshot overlay (iOS) while `active` is true.
// For dialogs that show or take secrets (lock dialog, backup password):
// pass their `visible` flag. Works outside a navigator.
export const usePreventScreenshotWhile = active => {
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const holder = {};
    holdScreenshotGuard(holder);
    // Also runs on unmount, so the guard can't be left on.
    return () => releaseScreenshotGuard(holder);
  }, [active]);
};

// The same while the screen is focused. For screens that show or take
// secrets: seed phrase, private keys, passwords, secret codes.
export const usePreventScreenshot = () => {
  usePreventScreenshotWhile(useIsFocused());
};
