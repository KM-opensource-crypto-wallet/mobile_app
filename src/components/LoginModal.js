import React, {useContext, useEffect, useLayoutEffect, useState} from 'react';
import {Keyboard, Modal, StyleSheet, View} from 'react-native';
import {FullWindowOverlay} from 'react-native-screens';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {Provider as PaperProvider} from 'react-native-paper';
import LoginComponent from 'components/LoginComponent';
import Toasts from 'components/Toasts';
import {usePreventScreenshotWhile} from 'hooks/usePreventScreenshot';
import {ThemeContext} from 'theme/ThemeContext';
import {setAppLocked} from 'hooks/useVisibleUnlessLocked';
import {IS_ANDROID} from 'utils/dimensions';

// An Android window takes the screenshot block over from the app only when it
// is made, and the block is switched on in a call that gives no answer.
const SCREENSHOT_BLOCK_MS = 100;

/**
 * The lock: the sign-in form over everything.
 *
 * iPhone: a view on top of the app's window, not a Modal. iOS shows one Modal
 * at a time, so with another one open (QR code, sale page, a question) the
 * lock was dropped, and never came back because it counted as open.
 */
const LoginModal = ({visible, onClose}) => {
  const {theme} = useContext(ThemeContext);
  const [isBlockOn, setIsBlockOn] = useState(false);
  // The lock password is typed here: no screenshots while it is open.
  usePreventScreenshotWhile(visible);

  // Windows that open by themselves wait until it is closed.
  useLayoutEffect(() => {
    setAppLocked(!!visible);
    return () => setAppLocked(false);
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      setIsBlockOn(false);
      return undefined;
    }
    // Typing goes to the form, not to a field behind the lock.
    Keyboard.dismiss();
    const timer = setTimeout(() => setIsBlockOn(true), SCREENSHOT_BLOCK_MS);
    return () => clearTimeout(timer);
  }, [visible]);

  const cover = [
    StyleSheet.absoluteFill,
    {backgroundColor: theme.backgroundColor},
  ];
  const form = (
    <PaperProvider>
      <LoginComponent onClose={onClose} visible={visible} />
      <Toasts />
    </PaperProvider>
  );

  if (!IS_ANDROID) {
    return visible ? (
      <FullWindowOverlay>
        <SafeAreaProvider style={cover}>{form}</SafeAreaProvider>
      </FullWindowOverlay>
    ) : null;
  }
  return (
    <>
      {visible && !isBlockOn && <View style={cover} testID="lock-cover" />}
      <Modal
        visible={visible && isBlockOn}
        animated={true}
        animationType={'slide'}
        statusBarTranslucent={true}>
        {form}
      </Modal>
    </>
  );
};

export default LoginModal;
