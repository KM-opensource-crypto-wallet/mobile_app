import {useEffect, useState} from 'react';
import {Platform} from 'react-native';
import {useStore} from 'react-redux';
import {AppLifecycle} from 'react-native-applifecycle';
import {getBuildNumber, getVersion} from 'react-native-device-info';
import {getCountry} from 'react-native-localize';
import {createRetryingTasks} from 'dok-wallet-blockchain-networks/helper/retryingTasks';
import {
  fetchSupportedBuyCryptoCurrency,
  setCountry,
  setStoreVersion,
} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice';
import {
  checkNewsAvailable,
  fetchCurrencies,
} from 'dok-wallet-blockchain-networks/redux/currency/currencySlice';
import {
  ensureAlertOwner,
  getAlertOwnerIds,
} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {fetchRPCUrl} from 'dok-wallet-blockchain-networks/rpcUrls/rpcUrls';
import {IS_ANDROID} from 'utils/dimensions';
import {retryPendingAlertDeletions} from 'utils/pendingAlertDeletion';
import {IS_STORE_CHECKED, fetchStoreVersion} from 'utils/storeVersion';
import {IS_KIML_WALLET} from 'utils/wlData';

const MINUTE = 60 * 1000;

// The Android app of KIML is not in a store: its newest version comes with the
// settings.
const IS_IN_STORE = IS_STORE_CHECKED && !(IS_KIML_WALLET && IS_ANDROID);

const createLaunchTasks = ({dispatch, getState}) => [
  // Disabled, the oldest version that may be used, the settings of the brand.
  {
    run: () =>
      dispatch(
        fetchSupportedBuyCryptoCurrency({
          fromDevice: Platform.OS,
          appVersion: getVersion(),
          isBackground: true,
        }),
      ).unwrap(),
    refreshMs: 10 * MINUTE,
  },
  ...(IS_IN_STORE
    ? [
        {
          run: async () => dispatch(setStoreVersion(await fetchStoreVersion())),
          refreshMs: 60 * MINUTE,
        },
      ]
    : []),
  {run: fetchRPCUrl, refreshMs: 10 * MINUTE},
  {
    run: () =>
      dispatch(
        checkNewsAvailable({
          key: `${Platform.OS}_${getVersion()}_${getBuildNumber()}`,
        }),
      ).unwrap(),
  },
  {
    run: () =>
      dispatch(
        fetchCurrencies({checkNewCoins: true, ignoreLimit: true}),
      ).unwrap(),
  },
  // Transaction notifications get an owner id of their own, once.
  {run: () => dispatch(ensureAlertOwner()).unwrap()},
  // Alerts of an account that was removed while the server could not be asked.
  {run: () => retryPendingAlertDeletions(getAlertOwnerIds(getState()))},
];

/**
 * What every start asks the server for. A new call belongs in the list above,
 * and its promise must reject when it failed: then it is repeated until it
 * worked, also after a start without internet.
 */
export const useLaunchTasks = isOnline => {
  const store = useStore();
  const [tasks] = useState(() => createRetryingTasks(createLaunchTasks(store)));
  const [isInBackground, setIsInBackground] = useState(false);

  useEffect(() => {
    const subscription = AppLifecycle.addEventListener('change', state =>
      setIsInBackground(state === 'background'),
    );
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    tasks.setPaused(!isOnline || isInBackground);
  }, [tasks, isOnline, isInBackground]);

  useEffect(() => {
    store.dispatch(setCountry(getCountry()));
    tasks.start();
    return tasks.stop;
  }, [store, tasks]);
};
