// this package already there in node_modules so ignore the warning
// noinspection NpmUsedModulesInstalled
import {useHeaderHeight} from '@react-navigation/elements';
import {useSafeAreaFrame} from 'react-native-safe-area-context';

/**
 * Where a page starts on the screen: `keyboardVerticalOffset` of a
 * KeyboardAvoidingView that fills the page. The header holds the status bar
 * only when the app is drawn behind it (iPhone, Android 15 and newer). On older
 * Android the app starts below the status bar, and `y` says how far.
 */
export const useKeyboardOffset = () => {
  const headerHeight = useHeaderHeight();
  const {y} = useSafeAreaFrame();
  return headerHeight + y;
};
