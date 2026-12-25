import BootSplash from 'react-native-bootsplash';
import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {Platform, Linking, Text, TextInput, StatusBar} from 'react-native';
import {shallowEqual, useDispatch, useSelector} from 'react-redux';
import {NavigationContainer} from '@react-navigation/native';
import {useRoute} from 'routers/router';
import {
  getHasAccount,
  getIsVaultUnlocked,
  getLoading,
} from 'dok-wallet-blockchain-networks/redux/auth/authSelectors';
import Spinner from 'components/Spinner';
import {MainNavigation} from 'utils/navigation';
import {
  checkNewsAvailable,
  fetchCurrencies,
} from 'dok-wallet-blockchain-networks/redux/currency/currencySlice';
import {BottomSheetModalProvider} from '@gorhom/bottom-sheet';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {initWalletConnect} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {AppLifecycle} from 'react-native-applifecycle';
import {
  isNewerVersion,
  safelyJsonParse,
} from 'dok-wallet-blockchain-networks/helper';
import {
  getErrorReporting,
  getLockTime,
} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {
  createClientIdIfNotExist,
  createIfNotExistsMasterClientId,
  rehideWalletsOnBackground,
  resetNfts,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {selectCurrentWalletClientId} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {persistor, store, vaultSync} from 'redux/store';
import {
  setupOneSignal,
  initOneSignal,
  addNotificationClickListener,
  removeNotificationClickListener,
} from 'utils/onesignal';
import {isReduxStoreLoaded} from 'dok-wallet-blockchain-networks/redux/walletConnect/walletConnectSelectors';
import {hasWalletConnectSessions} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {clearWalletConnectStorage} from 'security/walletConnectStorage';
import LoginModal from 'components/LoginModal';
import {fetchRPCUrl} from 'dok-wallet-blockchain-networks/rpcUrls/rpcUrls';
import {
  fetchSupportedBuyCryptoCurrency,
  setCountry,
} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice';
import {
  getBuildNumber,
  getBundleId,
  getVersion,
} from 'react-native-device-info';
import {IS_ANDROID, IS_IOS} from 'utils/dimensions';
import {consumeExpectedBackground} from 'utils/expectedBackground';
import {
  isPreAuthRoute,
  markBackground,
  shouldLockOnReturn,
  shouldShowHomeAfterRehide,
} from 'utils/appLock';
import {isInAppBrowserSessionActive} from 'utils/inAppBrowser';
import {openPushLink} from 'utils/pushLink';
import {getCountry} from 'react-native-localize';
import {MenuProvider} from 'react-native-popup-menu';
import {parsePaymentUrl, parseUrlQS, validateWCUrl} from 'utils/common';
import {
  setIsUpdateAvailable,
  setIsWalletConnectInitialized,
  setPaymentData,
  setWcUri,
} from 'dok-wallet-blockchain-networks/redux/extraData/extraDataSlice';
import {checkNotifications, RESULTS} from 'react-native-permissions';
import ModalAppUpdate from 'components/ModalAppUpdates';
import dayjs from 'dayjs';
import axios from 'axios';
import {isTestFlight} from 'react-native-test-flight';
import {setAdjustPan} from 'rn-android-keyboard-adjust';
import {
  getAndroidLatestVersion,
  getDisableMessage,
} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors';
import DisableComponent from 'components/DisableComponent';
import {getLastUpdateCheckTimestamp} from 'dok-wallet-blockchain-networks/redux/auth/authSelectors';
import {setLastUpdateCheckTimestamp} from 'dok-wallet-blockchain-networks/redux/auth/authSlice';
import {IS_KIML_WALLET, WALLET_CONNECT_DATA} from 'utils/wlData';
import {ThemeContext} from 'theme/ThemeContext';
import ModalApkDownload from 'components/ModalApkDownload';
import ModalErrorReporting from 'components/ModalErrorReporting';
import {setErrorReporting} from 'dok-wallet-blockchain-networks/redux/settings/settingsSlice';
import {SafeAreaView} from 'react-native-safe-area-context';
import CoinSyncWidget from 'components/CoinSyncWidget';
import {useLocalNotification} from 'providers/hooks/useLocalNotification';
import {
  ensureAlertOwner,
  getAlertOwnerIds,
} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {retryPendingAlertDeletions} from 'utils/pendingAlertDeletion';
import {getMasterClientId} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {
  addBreadcrumb,
  captureError,
  logger,
  setSentryEnabled,
  setUserContext,
} from 'services/logger';

let lastCallTimeStamp;

Text.defaultProps = Text.defaultProps || {};
Text.defaultProps.allowFontScaling = false;
TextInput.defaultProps = TextInput.defaultProps || {};
TextInput.defaultProps.allowFontScaling = false;

const Main = () => {
  // persistor.purge();
  // const localCurrency = useSelector(getLocalCurrency);
  // const newKey = useSelector(getNewKey);
  // const totalWallets = useSelector(getTotalWallets);
  // const currentWallet = useSelector(getCurrentWallet);
  // const allCoins = useSelector(getAllCoins);
  // const allWallets = useSelector(getWallets);
  // const currentWalletName = useSelector(getWalletName);
  const [loginModalVisible, setLoginModalVisible] = useState(false);
  const navigationRef = React.useRef();
  const isLoading = useSelector(getLoading);
  const dispatch = useDispatch();
  const hasAccount = useSelector(getHasAccount);
  const isVaultUnlocked = useSelector(getIsVaultUnlocked);
  const lockTime = useSelector(getLockTime);
  const isReduxStoreLoad = useSelector(isReduxStoreLoaded);
  const kimlWalletLatestVersion = useSelector(getAndroidLatestVersion);
  // Of every wallet: leftovers are cleared only when no wallet has one.
  const hasConnectedSites = useSelector(hasWalletConnectSessions);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  // const phrase = useSelector(getWalletPhrase);
  const routing = useRoute(hasAccount);
  const appState = useRef(AppLifecycle.currentState);
  // When the app went to the background (see utils/appLock).
  const backgroundAt = useRef(null);
  const lockTimeRef = useRef(lockTime);
  const lastBackgroundSelfInitiated = useRef(false);
  const compareRpcUrlsIntervalRef = useRef(null);
  const disableMessage = useSelector(getDisableMessage);
  const lastUpdateCheckTimestamp = useSelector(getLastUpdateCheckTimestamp);
  const {
    pendingScheduledPaymentData,
    setPendingNotificationData,
    consumePendingLoginRedirect,
    syncHiddenWalletsScheduledPayments,
  } = useLocalNotification();
  const masterClientId = useSelector(getMasterClientId);
  const errorReporting = useSelector(getErrorReporting);
  const lastRouteNameRef = useRef(null);

  // Attribute every event/log to this install. The id is created after
  // rehydrate (createIfNotExistsMasterClientId) and cleared on wallet reset.
  useEffect(() => {
    setUserContext(masterClientId);
  }, [masterClientId]);

  // Transaction notifications get an owner id of their own, once (best effort).
  useEffect(() => {
    if (masterClientId) {
      dispatch(ensureAlertOwner());
    }
  }, [masterClientId, dispatch]);

  // Alerts of an account that was removed while the server could not be asked.
  useEffect(() => {
    retryPendingAlertDeletions(getAlertOwnerIds(store.getState()));
  }, []);

  useEffect(() => {
    setSentryEnabled(errorReporting === true);
  }, [errorReporting]);

  const recordRouteChange = useCallback(() => {
    const routeName = navigationRef.current?.getCurrentRoute?.()?.name;
    if (routeName && routeName !== lastRouteNameRef.current) {
      lastRouteNameRef.current = routeName;
      addBreadcrumb('navigation', routeName);
    }
  }, []);

  const fetchAndCompareRpcUrls = useCallback(() => {
    fetchRPCUrl();
    compareRpcUrlsIntervalRef.current = setInterval(() => {
      fetchRPCUrl();
    }, 1000 * 60 * 10);
  }, []);

  const initializeWalletConnect = useCallback(async () => {
    try {
      if (!hasConnectedSites) {
        await clearWalletConnectStorage();
      }
      await initWalletConnect(WALLET_CONNECT_DATA);
      dispatch(setIsWalletConnectInitialized(true));
    } catch (e) {
      captureError(e, {tags: {area: 'walletconnect', op: 'init'}});
    }
  }, [dispatch, hasConnectedSites]);

  const getInitialUrlLink = async () => {
    try {
      const url = await Linking.getInitialURL();
      const qsObj = parseUrlQS(url);
      if (validateWCUrl(url, qsObj)) {
        dispatch(setWcUri(decodeURIComponent(qsObj?.uri)));
        return;
      }
      const data = parsePaymentUrl(url);
      if (data) {
        dispatch(
          setPaymentData({
            ...data,
            meta: safelyJsonParse(data?.meta) || null,
            date: new Date().toISOString(),
          }),
        );
      }
    } catch (e) {
      console.warn('error in getInitialUrlLink', e);
    }
  };

  const getLiveVersion = useCallback(async () => {
    try {
      let latestVersion = '';
      if (IS_IOS) {
        const resp = await axios.get(
          `https://itunes.apple.com/lookup?bundleId=${getBundleId()}`,
        );
        latestVersion = resp.data?.results?.[0]?.version;
      } else if (IS_ANDROID) {
        const playstore = await axios.get(
          `https://play.google.com/store/apps/details?id=${getBundleId()}&hl=en`,
        );
        const data = playstore.data;
        latestVersion = data.match(/Current Version.+?>([\d.-]+)<\/span>/);
        if (!latestVersion) {
          const matchNewLayout = data.match(/\[\[\["([\d-.]+?)"]]/);
          latestVersion = matchNewLayout[1].trim();
        }
      }
      return latestVersion;
    } catch (e) {
      console.error('Error in fetching latest version', e);
      throw e;
    }
  }, []);
  const checkInAppUpdates = async isAppLaunched => {
    const isDevelopmentOrTestFlight = __DEV__ || isTestFlight;
    const hasRecentUpdateCheck =
      lastUpdateCheckTimestamp &&
      dayjs().diff(dayjs(lastUpdateCheckTimestamp), 'minutes') <= 10;
    const hasRecentCallWhenNotLaunched =
      lastCallTimeStamp &&
      dayjs().diff(dayjs(lastCallTimeStamp), 'minutes') <= 60;

    if (
      !isDevelopmentOrTestFlight &&
      ((isAppLaunched && !hasRecentUpdateCheck) ||
        (!isAppLaunched && !hasRecentCallWhenNotLaunched))
    ) {
      console.log('checking');
      try {
        lastCallTimeStamp = new Date();
        if (isAppLaunched) {
          dispatch(setLastUpdateCheckTimestamp(new Date()));
        }
        const liveVersion =
          IS_ANDROID && IS_KIML_WALLET
            ? kimlWalletLatestVersion
            : await getLiveVersion();
        if (!liveVersion) {
          dispatch(setIsUpdateAvailable('no'));
          return;
        }
        const currentVersion = getVersion();
        if (isNewerVersion(liveVersion, currentVersion)) {
          setShowUpdateModal(true);
        } else {
          dispatch(setIsUpdateAvailable('no'));
        }
      } catch (e) {
        // Store scraping is flaky; a warning is enough.
        logger.warn('app.update_check_failed', {message: e?.message});
      }
    } else {
      dispatch(setIsUpdateAvailable('no'));
    }
  };

  useEffect(() => {
    if (IS_KIML_WALLET && IS_ANDROID && kimlWalletLatestVersion) {
      checkInAppUpdates(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kimlWalletLatestVersion]);

  useEffect(() => {
    let unsubscribe = null;
    if (IS_ANDROID) {
      setAdjustPan();
    }
    if (isReduxStoreLoad) {
      BootSplash.hide({fade: true}).catch(e =>
        captureError(e, {tags: {area: 'bootsplash'}}),
      );
      if (!IS_KIML_WALLET || !IS_ANDROID) {
        checkInAppUpdates(true);
      }
      getInitialUrlLink();
      dispatch(createIfNotExistsMasterClientId());
      dispatch(createClientIdIfNotExist());
      // resetCoinsToDefaultAddressForPrivacyMode and reassignCurrentWalletIfHidden
      // moved to unlockFlow: the privacy reset must see the hydrated derive keys,
      // otherwise it pairs the default address with a different address's key.
      // Legacy wallets migrated without a password have no vault yet; their
      // keys stay parked until Registration → unlockFlow.createAccount.
      // Cold start's persist-rehydrate transform force-hides every
      // non-MANUAL-relock wallet again - delete the scheduled payments (and
      // reminders) of any wallet that reveals as hidden+locked with "Delete
      // schedule notifications" on.
      syncHiddenWalletsScheduledPayments();
      const onUrlGet = event => {
        try {
          const url = event.url;
          const qsObj = parseUrlQS(url);
          if (validateWCUrl(url, qsObj)) {
            dispatch(setWcUri(decodeURIComponent(qsObj?.uri)));
            return;
          }
          const data = parsePaymentUrl(url);
          if (data) {
            navigationRef.current?.navigate('Home');
            dispatch(
              setPaymentData({
                ...data,
                meta: safelyJsonParse(data?.meta) || null,
                date: new Date().toISOString(),
              }),
            );
          }
        } catch (e) {
          console.warn('error in getInitialUrlLink', e);
        }
      };
      unsubscribe = Linking.addEventListener('url', onUrlGet);
      const key = `${
        IS_IOS ? 'ios' : 'android'
      }_${getVersion()}_${getBuildNumber()}`;
      dispatch(checkNewsAvailable({key}));
    }
    return () => {
      unsubscribe?.remove && unsubscribe.remove();
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReduxStoreLoad]);

  // WalletConnect needs signing keys: a session_request arriving while the
  // user sits on Login would open the request modal over it with no key to
  // sign (spec §12.2.2). Start it once per session, after the vault unlocked.
  const walletConnectStarted = useRef(false);
  useEffect(() => {
    if (isReduxStoreLoad && isVaultUnlocked && !walletConnectStarted.current) {
      walletConnectStarted.current = true;
      initializeWalletConnect();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReduxStoreLoad, isVaultUnlocked]);

  useEffect(() => {
    const fromDevice = Platform.OS;
    const country = getCountry();
    dispatch(setCountry(country));
    dispatch(fetchSupportedBuyCryptoCurrency({fromDevice, country}));
    fetchAndCompareRpcUrls();
    dispatch(fetchCurrencies({checkNewCoins: true, ignoreLimit: true}));
    // The NFT screens are gone; this only clears what older versions saved.
    setTimeout(() => {
      dispatch(resetNfts({}));
    }, 2000);
    return () => {
      clearInterval(compareRpcUrlsIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    lockTimeRef.current = lockTime;
  }, [lockTime]);

  useEffect(() => {
    // Hides the "re-hide in background" wallets again.
    const rehideWallets = currentRouteName => {
      const walletClientIdBeforeRehide = selectCurrentWalletClientId(
        store.getState(),
      );
      dispatch(rehideWalletsOnBackground());
      // BACKGROUND-relock wallets just went hidden+locked outside of
      // HideWallet's own Save flow - delete the scheduled payments
      // that their "Delete schedule notifications" setting says to.
      syncHiddenWalletsScheduledPayments();
      const walletClientIdAfterRehide = selectCurrentWalletClientId(
        store.getState(),
      );

      // Not from the sign-in screen: Home would open without the
      // password.
      if (
        shouldShowHomeAfterRehide({
          routeName: currentRouteName,
          walletBefore: walletClientIdBeforeRehide,
          walletAfter: walletClientIdAfterRehide,
        })
      ) {
        MainNavigation.reset({
          index: 0,
          routes: [{name: 'Sidebar'}],
        });
      }
    };
    const subscription = AppLifecycle.addEventListener(
      'change',
      nextAppState => {
        const currentRouteName =
          navigationRef?.current?.getCurrentRoute?.()?.name || '';
        console.log('current  state ->', appState.current);
        console.log('current app state ->', currentRouteName, nextAppState);
        if (appState.current.match(/background/) && nextAppState === 'active') {
          addBreadcrumb('app.lifecycle', 'foreground', {
            route: currentRouteName,
          });
          // Time away by the device clock and by a clock it cannot change;
          // a trip the app started itself locks too after a short grace.
          if (
            !isPreAuthRoute(currentRouteName) &&
            shouldLockOnReturn({
              away: backgroundAt.current,
              now: markBackground(),
              lockMinutes: lockTimeRef.current,
              selfInitiated: lastBackgroundSelfInitiated.current,
            })
          ) {
            addBreadcrumb('app.lifecycle', 'lock');
            // A trip the app started itself did not hide them on the way out.
            if (lastBackgroundSelfInitiated.current) {
              rehideWallets(currentRouteName);
            }
            setLoginModalVisible(true);
          }
          backgroundAt.current = null;
          // One-shot: the next background decides again.
          lastBackgroundSelfInitiated.current = false;
          checkInAppUpdates();
          fetchRPCUrl();
        } else if (nextAppState === 'background') {
          // Persist writes are throttled and the vault write debounced; push
          // both out before the OS suspends the process.
          persistor.flush().catch(() => {});
          vaultSync.flush().catch(() => {});
          // consumeExpectedBackground() must run unconditionally so a
          // one-shot mark (Linking flows) is always cleared here.
          const isSelfInitiatedBackground =
            consumeExpectedBackground() || isInAppBrowserSessionActive();
          lastBackgroundSelfInitiated.current = isSelfInitiatedBackground;
          addBreadcrumb('app.lifecycle', 'background', {
            route: currentRouteName,
            selfInitiated: isSelfInitiatedBackground,
          });
          if (!isSelfInitiatedBackground) {
            rehideWallets(currentRouteName);
          }
          // Arming the login modal here (while still backgrounding) used to
          // race the in-app browser's own native modal presentation/dismissal,
          // leaving the app unresponsive to touches after returning from it
          // (most visible from TransactionDetails' "View on Explorer"). The
          // `active` branch's shouldLockOnReturn check shows it safely once
          // the transition is fully settled, so only the time is noted here.
          backgroundAt.current = markBackground();
        }
        appState.current = nextAppState;
      },
    );
    return () => {
      subscription.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onNotificationClick = useCallback(
    event => {
      // The SDK no longer opens a push's link by itself: a web link is
      // opened here as a web page, anything else is ignored.
      openPushLink(event?.notification?.launchURL);
      const data = event?.notification?.additionalData;
      if (!data?.chainName || !data?.coin) {
        return;
      }
      // Store notification data and show login modal
      setPendingNotificationData(data);
      // On a cold start the base Login screen is still the active route and
      // will consume this itself (via consumePendingLoginRedirect) once the
      // user signs in there - showing the modal on top of it would mount a
      // second LoginComponent and double the biometric prompt.
      if (MainNavigation.getCurrentRouteName() !== 'Login') {
        setLoginModalVisible(true);
      }
    },
    [setPendingNotificationData],
  );

  useEffect(() => {
    if (
      pendingScheduledPaymentData &&
      MainNavigation.getCurrentRouteName() !== 'Login'
    ) {
      setLoginModalVisible(true);
    }
  }, [pendingScheduledPaymentData]);

  useEffect(() => {
    setupOneSignal();
    checkNotifications().then(({status}) => {
      if (status === RESULTS.GRANTED || status === RESULTS.LIMITED) {
        initOneSignal();
      }
    });
    addNotificationClickListener(onNotificationClick);
    return () => {
      removeNotificationClickListener(onNotificationClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {theme} = useContext(ThemeContext);
  const handleClose = useCallback(() => {
    // No-op if the base Login screen (mounted underneath this modal at cold
    // start) already claimed and handled the pending notification itself.
    consumePendingLoginRedirect();
    setLoginModalVisible(false);
  }, [consumePendingLoginRedirect]);

  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <StatusBar
        backgroundColor={theme.backgroundColor}
        barStyle={
          theme.backgroundColor === '#121212' ? 'light-content' : 'dark-content'
        }
      />
      {disableMessage ? (
        <DisableComponent />
      ) : (
        <NavigationContainer
          ref={navigationRef}
          onReady={() => {
            MainNavigation.setNavigationObject(navigationRef.current);
            recordRouteChange();
          }}
          onStateChange={recordRouteChange}>
          <MenuProvider SafeAreaComponent={SafeAreaView}>
            <BottomSheetModalProvider>{routing}</BottomSheetModalProvider>
            {(!IS_KIML_WALLET || !IS_ANDROID) && (
              <ModalAppUpdate visible={showUpdateModal} />
            )}
            {IS_KIML_WALLET && IS_ANDROID && (
              <ModalApkDownload visible={showUpdateModal} />
            )}
            <ModalErrorReporting
              visible={errorReporting === null}
              onChoose={enabled => dispatch(setErrorReporting(enabled))}
            />
          </MenuProvider>
          <LoginModal visible={loginModalVisible} onClose={handleClose} />
        </NavigationContainer>
      )}
      {/*<Delete />*/}
      <CoinSyncWidget />
      {isLoading && <Spinner />}
    </GestureHandlerRootView>
  );
};

export default Main;
