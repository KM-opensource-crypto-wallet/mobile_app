/**
 * Where a page starts on the screen, for KeyboardAvoidingView. A wrong number
 * leaves the button at the end of the page behind the keyboard. The values are
 * those of the devices.
 *
 *   npx jest src/hooks/useKeyboardOffset
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {HeaderHeightContext} from '@react-navigation/elements';
import {SafeAreaFrameContext} from 'react-native-safe-area-context';
import {useKeyboardOffset} from './useKeyboardOffset';

it.each([
  // The app is drawn behind the status bar: the header holds it.
  ['Android 16', 116, 0, 116],
  ['iPhone 18 Pro', 100.7, 0, 100.7],
  // The app starts below the status bar: the header knows nothing of it.
  ['Android 13', 64, 48.8, 112.8],
])('%s: a page starts below status bar and header', (_, header, y, offset) => {
  let result;
  const Page = () => {
    result = useKeyboardOffset();
    return null;
  };
  act(() => {
    TestRenderer.create(
      <SafeAreaFrameContext.Provider value={{x: 0, y, width: 400, height: 800}}>
        <HeaderHeightContext.Provider value={header}>
          <Page />
        </HeaderHeightContext.Provider>
      </SafeAreaFrameContext.Provider>,
    );
  });
  expect(result).toBeCloseTo(offset);
});
