import BootSplash from 'react-native-bootsplash';
import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {Linking, Text, TextInput, StatusBar} from 'react-native';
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
import {BottomSheetModalProvider} from '@gorhom/bottom-sheet';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {initWalletConnect} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {AppLifecycle} from 'react-native-applifecycle';
import {safelyJsonParse} from 'dok-wallet-blockchain-networks/helper';
import {getLockTime} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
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
  stopOneSignal,
  addNotificationClickListener,
  removeNotificationClickListener,
} from 'utils/onesignal';
import {isReduxStoreLoaded} from 'dok-wallet-blockchain-networks/redux/walletConnect/walletConnectSelectors';
import {hasWalletConnectSessions} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {clearWalletConnectStorage} from 'security/walletConnectStorage';
import LoginModal from 'components/LoginModal';
import {IS_ANDROID} from 'utils/dimensions';
import {consumeExpectedBackground} from 'utils/expectedBackground';
import {
  isPreAuthRoute,
  markBackground,
  shouldLockOnReturn,
  shouldShowHomeAfterRehide,
} from 'utils/appLock';
import {showConnectError} from 'utils/connectToSite';
import {isInAppBrowserSessionActive} from 'utils/inAppBrowser';
import {openPushLink} from 'utils/pushLink';
import {MenuProvider} from 'react-native-popup-menu';
import {parsePaymentUrl, parseUrlQS, validateWCUrl} from 'utils/common';
import {
  setIsWalletConnectInitialized,
  setPaymentData,
  setWcUri,
} from 'dok-wallet-blockchain-networks/redux/extraData/extraDataSlice';
import {getWCUri} from 'dok-wallet-blockchain-networks/redux/extraData/extraSelectors';
import {checkNotifications, RESULTS} from 'react-native-permissions';
import {setAdjustPan} from 'rn-android-keyboard-adjust';
import DisableComponent from 'components/DisableComponent';
import UpdateRequired from 'components/UpdateRequired';
import {WALLET_CONNECT_DATA} from 'utils/wlData';
import {ThemeContext} from 'theme/ThemeContext';
import {SafeAreaView} from 'react-native-safe-area-context';
import CoinSyncWidget from 'components/CoinSyncWidget';
import {useLocalNotification} from 'providers/hooks/useLocalNotification';
import {useAppBlock} from 'hooks/useAppBlock';
import {useIsOnline} from 'hooks/useIsOnline';
import {useLaunchTasks} from 'hooks/useLaunchTasks';
import {getNotificationAlerts} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSelector';
import {addBreadcrumb, captureError} from 'services/logger';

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
  // Of every wallet: leftovers are cleared only when no wallet has one.
  const hasConnectedSites = useSelector(hasWalletConnectSessions);
  const wcUri = useSelector(getWCUri);
  // const phrase = useSelector(getWalletPhrase);
  const routing = useRoute(hasAccount);
  const appState = useRef(AppLifecycle.currentState);
  // When the app went to the background (see utils/appLock).
  const backgroundAt = useRef(null);
  const lockTimeRef = useRef(lockTime);
  const lastBackgroundSelfInitiated = useRef(false);
  const isOnline = useIsOnline();
  useLaunchTasks(isOnline);
  const appBlock = useAppBlock(isOnline);
  const isBlocked = !!appBlock;
  const {
    pendingScheduledPaymentData,
    setPendingNotificationData,
    consumePendingLoginRedirect,
    syncHiddenWalletsScheduledPayments,
  } = useLocalNotification();
  const hasAlerts = useSelector(getNotificationAlerts).length > 0;
  const lastRouteNameRef = useRef(null);

  // After a block the app starts at its sign-in page: no second one over it.
  useEffect(() => {
    if (!isBlocked) {
      setLoginModalVisible(false);
    }
  }, [isBlocked]);

  const recordRouteChange = useCallback(() => {
    const routeName = navigationRef.current?.getCurrentRoute?.()?.name;
    if (routeName && routeName !== lastRouteNameRef.current) {
      lastRouteNameRef.current = routeName;
      addBreadcrumb('navigation', routeName);
    }
  }, []);

  const initializeWalletConnect = useCallback(async () => {
    try {
      if (!hasConnectedSites) {
        await clearWalletConnectStorage();
        // Nothing to connect yet: the first link starts it.
        if (!getWCUri(store.getState())) {
          walletConnectStarted.current = false;
          return;
        }
      }
      await initWalletConnect(WALLET_CONNECT_DATA);
      dispatch(setIsWalletConnectInitialized(true));
    } catch (e) {
      captureError(e, {tags: {area: 'walletconnect', op: 'init'}});
      walletConnectStarted.current = false;
      if (getWCUri(store.getState())) {
        dispatch(setWcUri(''));
        showConnectError(e);
      }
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

  useEffect(() => {
    let unsubscribe = null;
    if (IS_ANDROID) {
      setAdjustPan();
    }
    if (isReduxStoreLoad) {
      BootSplash.hide({fade: true}).catch(e =>
        captureError(e, {tags: {area: 'bootsplash'}}),
      );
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
  }, [isReduxStoreLoad, isVaultUnlocked, wcUri]);

  useEffect(() => {
    // The NFT screens are gone; this only clears what older versions saved.
    setTimeout(() => {
      dispatch(resetNfts({}));
    }, 2000);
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

  // OneSignal runs only for who has a transaction notification.
  useEffect(() => {
    if (!hasAlerts) {
      stopOneSignal();
      return;
    }
    setupOneSignal();
    let isInUse = true;
    checkNotifications().then(({status}) => {
      if (
        isInUse &&
        (status === RESULTS.GRANTED || status === RESULTS.LIMITED)
      ) {
        initOneSignal();
      }
    });
    addNotificationClickListener(onNotificationClick);
    return () => {
      isInUse = false;
      removeNotificationClickListener(onNotificationClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAlerts]);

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
      {appBlock?.isUpdate && <UpdateRequired message={appBlock.message} />}
      {appBlock && !appBlock.isUpdate && <DisableComponent />}
      {!appBlock && (
        <NavigationContainer
          ref={navigationRef}
          onReady={() => {
            MainNavigation.setNavigationObject(navigationRef.current);
            recordRouteChange();
          }}
          onStateChange={recordRouteChange}>
          <MenuProvider SafeAreaComponent={SafeAreaView}>
            <BottomSheetModalProvider>{routing}</BottomSheetModalProvider>
          </MenuProvider>
          <LoginModal visible={loginModalVisible} onClose={handleClose} />
        </NavigationContainer>
      )}
      {/*<Delete />*/}
      {!appBlock && <CoinSyncWidget />}
      {!appBlock && isLoading && <Spinner />}
    </GestureHandlerRootView>
  );
};

export default Main;
