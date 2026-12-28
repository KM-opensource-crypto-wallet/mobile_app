import {useEffect, useState} from 'react';
import {useSelector} from 'react-redux';
import {getVersion} from 'react-native-device-info';
import {
  getAndroidLatestVersion,
  getDisableMessage,
  getIsUpdateRequired,
  getStatusAppVersion,
  getStoreVersion,
} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors';
import {isPaymentRunning} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector';
import {getAppBlock} from 'utils/appBlock';
import {IS_ANDROID} from 'utils/dimensions';
import {IS_STORE_CHECKED} from 'utils/storeVersion';
import {IS_KIML_WALLET} from 'utils/wlData';

// Longer than any payment waits for its confirmation: a flag that stays on
// must not keep the app open.
const PAYMENT_LIMIT_MS = 3 * 60 * 1000;

const usePaymentRunning = () => {
  const isRunning = useSelector(isPaymentRunning);
  const [isTooLong, setIsTooLong] = useState(false);
  useEffect(() => {
    if (!isRunning) {
      return undefined;
    }
    const timer = setTimeout(() => setIsTooLong(true), PAYMENT_LIMIT_MS);
    return () => {
      clearTimeout(timer);
      setIsTooLong(false);
    };
  }, [isRunning]);
  return isRunning && !isTooLong;
};

// Our own site has the Android app of KIML, the stores all others.
const selectLatestVersion =
  IS_KIML_WALLET && IS_ANDROID ? getAndroidLatestVersion : getStoreVersion;

/**
 * What is shown instead of the app, or null (see utils/appBlock). Without a
 * connection the wallet opens; a payment on its way is shown to its end.
 */
export const useAppBlock = isOnline => {
  const disableMessage = useSelector(getDisableMessage);
  const isUpdateRequired = useSelector(getIsUpdateRequired);
  const statusAppVersion = useSelector(getStatusAppVersion);
  const latestVersion = useSelector(selectLatestVersion);
  const isPaying = usePaymentRunning();

  if (!isOnline || isPaying) {
    return null;
  }
  return getAppBlock({
    appVersion: getVersion(),
    disableMessage,
    isUpdateRequired,
    statusAppVersion,
    latestVersion: IS_STORE_CHECKED ? latestVersion : '',
  });
};
