import Toast from 'react-native-toast-message';
import {copySecret, getSecretCopiedNote} from 'utils/copySecret';
import {triggerHapticFeedbackLight} from 'utils/hapticFeedback';

/** Copies a private key and tells the user whether it worked. */
export const copyPrivateKey = async privateKey => {
  const isCopied = await copySecret(privateKey);
  if (isCopied) {
    triggerHapticFeedbackLight();
    Toast.show({
      type: 'successToast',
      text1: 'Private key copied',
      text2: getSecretCopiedNote(),
    });
  } else if (isCopied === false && privateKey) {
    Toast.show({
      type: 'errorToast',
      text1: 'Private key not copied',
      text2: 'Your phone did not allow it. Try again.',
    });
  }
};
