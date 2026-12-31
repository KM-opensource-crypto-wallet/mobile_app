import Toast from 'react-native-toast-message';
import {addBreadcrumb} from 'services/logger';

const TOAST_BREADCRUMB_LEVEL = {
  errorToast: 'error',
  warningToast: 'warning',
};

// The messages on the screen that belong to one wallet: how to close them
// (components/Toasts) and whose they are.
const walletToasts = new Map();

/** A message with `props.walletClientId` is there. Returns how to forget it. */
export const addWalletToast = (hide, walletClientId) => {
  walletToasts.set(hide, walletClientId);
  return () => walletToasts.delete(hide);
};

let isClosingWithWallet = false;

/** Closes the messages of all wallets but these (security/vaultSync). */
export const closeWalletToasts = ({except}) => {
  isClosingWithWallet = true;
  try {
    walletToasts.forEach((walletClientId, hide) => {
      if (!except.includes(walletClientId)) {
        hide();
      }
    });
  } finally {
    isClosingWithWallet = false;
  }
};

// `isMessagePrivate`: the message names something of the user (a wallet name)
// and stays out of the reports.
// `onDismiss`: the user closed the message, not closeWalletToasts.
export const showToast = ({
  type,
  title,
  message,
  isMessagePrivate,
  onDismiss,
  ...options
}) => {
  // Every error/warning the user sees becomes context on the next report.
  const level = TOAST_BREADCRUMB_LEVEL[type];
  if (level) {
    addBreadcrumb(
      'ui.toast',
      title,
      message && !isMessagePrivate ? {message} : undefined,
      level,
    );
  }
  return Toast.show({
    type: type,
    text1: title,
    text2: message,
    ...options,
    ...(onDismiss && {
      onHide: () => {
        if (!isClosingWithWallet) {
          onDismiss();
        }
      },
    }),
  });
};
