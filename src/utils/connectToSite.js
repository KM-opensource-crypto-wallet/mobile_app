import {
  createWalletConnection,
  getConnectErrorMessage,
} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {showToast} from 'utils/toast';

export const showConnectError = error =>
  showToast({
    type: 'errorToast',
    title: 'Could not connect',
    message: getConnectErrorMessage(error),
  });

// Connects to a site by its WalletConnect link: a scanned code, or a link that
// opened the app. Says so when that fails.
export const connectToSite = async uri => {
  try {
    await createWalletConnection({uri});
  } catch (e) {
    console.warn('WalletConnect pairing failed', e?.message);
    showConnectError(e);
  }
};
