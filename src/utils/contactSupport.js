import {Alert, Linking} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {CONTACT_DETAILS, WL_APP_NAME} from 'utils/wlData';
import {
  consumeExpectedBackground,
  markExpectedBackground,
} from 'utils/expectedBackground';

const SUPPORT_EMAIL_URL = `mailto:${
  CONTACT_DETAILS.email
}?subject=${encodeURIComponent(`${WL_APP_NAME} support`)}`;

// An alert, because the page after a crash has no toasts.
const showContact = (title, message, contact) =>
  Alert.alert(title, `${message}\n\n${contact}`, [
    {text: 'Copy', onPress: () => Clipboard.setString(contact)},
    {text: 'OK', style: 'cancel'},
  ]);

export const openSupportEmail = async () => {
  try {
    markExpectedBackground();
    await Linking.openURL(SUPPORT_EMAIL_URL);
  } catch (e) {
    consumeExpectedBackground();
    console.error('error in open emails', e);
    showContact(
      'No mail app found',
      'Please write to us at:',
      CONTACT_DETAILS.email,
    );
  }
};

export const openSupportTelegram = async () => {
  try {
    if (CONTACT_DETAILS.telegram) {
      markExpectedBackground();
      await Linking.openURL(CONTACT_DETAILS.telegram);
    }
  } catch (e) {
    consumeExpectedBackground();
    console.error('error in open Telegram', e);
    showContact(
      'Telegram could not be opened',
      'You find us here:',
      CONTACT_DETAILS.telegram,
    );
  }
};
