import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {View} from 'react-native';
import BigNumber from 'bignumber.js';
import {useDispatch, useSelector} from 'react-redux';
import {CommonActions} from '@react-navigation/native';
import {ThemeContext} from 'theme/ThemeContext';
import myStyles from './AddNotificationAlertStyles';
import {
  isWalletHiddenAndLocked,
  selectAllWallets,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {getNotificationAlerts} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSelector';
import {
  createCustomAlert,
  deleteAlertThunk,
  findCoinOfAlert,
  updateAlertThunk,
} from 'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice';
import {validateNumberInInput} from 'dok-wallet-blockchain-networks/helper';
import {v4} from 'uuid';
import {showToast} from 'utils/toast';
import {initOneSignal, stopOneSignal} from 'utils/onesignal';
import {
  coinKey,
  getDefaultMinAmount,
  isAmountBelowThreshold,
} from 'utils/notificationAlertHelpers';
import {
  isBitcoinChain,
  isEVMChain,
} from 'dok-wallet-blockchain-networks/helper';
import {useUsdRates} from 'hooks/useUsdRates';
import NotificationConfigStep from 'components/NotificationConfigStep';
import NotificationCoinPickerModal from 'components/NotificationCoinPickerModal';
import NotificationAmountWarningModal from 'components/NotificationAmountWarningModal';

// EVM tokens and Bitcoin use a 15-min subscription refresh on the server.
// Other chains (Solana, Ripple, etc.) refresh addresses every 15 s and activate instantly.
const needsDelayWarning = entry =>
  isBitcoinChain(entry.coin.chain_name) ||
  (isEVMChain(entry.coin.chain_name) && entry.coin.type === 'token');

// An alert read from the server carries its amount as a number.
const amountText = amount =>
  typeof amount === 'number' ? new BigNumber(amount).toFixed() : amount;

const AddNotificationAlertConfig = ({navigation, route}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const dispatch = useDispatch();

  const existingAlert = route?.params?.alert;
  const isEditMode = !!existingAlert?.id;

  // Create-mode params
  const walletClientId = route?.params?.walletClientId;
  const initialAddressMap = route?.params?.addressMap || {};
  const initialConfigCoinKey = route?.params?.configCoinKey || null;

  const allWallets = useSelector(selectAllWallets);
  const notificationAlerts = useSelector(getNotificationAlerts);

  const selectedWallet = useMemo(
    () => allWallets.find(w => w.clientId === walletClientId),
    [allWallets, walletClientId],
  );

  const walletCoins = useMemo(
    () =>
      (selectedWallet?.coins || [])
        .filter(c => c.isInWallet)
        .map(c => ({
          coin: c,
          walletClientId: selectedWallet.clientId,
          walletId: selectedWallet.clientId,
          walletName: selectedWallet.walletName,
        })),
    [selectedWallet],
  );

  const createModeCoinEntries = useMemo(() => {
    const keys = route?.params?.selectedCoinKeysArr || [];
    return walletCoins.filter(e =>
      keys.includes(coinKey(e.walletClientId, e.coin._id)),
    );
  }, [walletCoins, route?.params?.selectedCoinKeysArr]);

  // Edit-mode coin entries derived from the existing alert
  const editModeCoinEntries = useMemo(() => {
    if (!isEditMode || !existingAlert) {
      return [];
    }
    const wallet = allWallets.find(
      w => w.clientId === existingAlert.walletClientId,
    );
    // A hidden (locked) wallet's name must never render here - treat it
    // like a missing wallet if this screen is ever reached for one.
    if (!wallet || isWalletHiddenAndLocked(wallet)) {
      return [];
    }
    const coin = findCoinOfAlert(wallet, existingAlert);
    if (!coin) {
      return [];
    }
    return [
      {
        coin,
        walletClientId: wallet.clientId,
        walletId: wallet.clientId,
        walletName: wallet.walletName,
      },
    ];
  }, [isEditMode, existingAlert, allWallets]);

  const selectedCoinEntries = isEditMode
    ? editModeCoinEntries
    : createModeCoinEntries;

  const [configCoinKey, setConfigCoinKey] = useState(initialConfigCoinKey);
  const [addressMap, setAddressMap] = useState(initialAddressMap);
  // What the user typed, by coin.
  const [typedAmounts, setTypedAmounts] = useState({});
  const [notifyOnReceive, setNotifyOnReceive] = useState(true);
  const [notifyOnSend, setNotifyOnSend] = useState(true);
  const [toggleError, setToggleError] = useState('');
  const [amountError, setAmountError] = useState('');
  const [showCoinPicker, setShowCoinPicker] = useState(false);
  const [showAmountWarning, setShowAmountWarning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // The form is filled once: a refresh of the wallets must not put the saved
  // values back over what the user changes.
  const filledFor = useRef(null);
  useEffect(() => {
    if (!isEditMode || filledFor.current === existingAlert.id) {
      return;
    }
    const wallet = allWallets.find(
      w => w.clientId === existingAlert.walletClientId,
    );
    if (!wallet) {
      return;
    }
    const coin = findCoinOfAlert(wallet, existingAlert);
    if (!coin) {
      return;
    }
    filledFor.current = existingAlert.id;
    const key = coinKey(wallet.clientId, coin._id);
    setAddressMap({[key]: existingAlert.wallet});
    setTypedAmounts({});
    setConfigCoinKey(key);
    setNotifyOnReceive(existingAlert.notifyOnReceive ?? true);
    setNotifyOnSend(existingAlert.notifyOnSend ?? true);
  }, [isEditMode, existingAlert, allWallets]);

  const selectedCoins = useMemo(
    () => selectedCoinEntries.map(entry => entry.coin),
    [selectedCoinEntries],
  );
  const getUsdRate = useUsdRates(selectedCoins);

  const getMinAmount = useCallback(
    entry =>
      typedAmounts[coinKey(entry.walletClientId, entry.coin._id)] ??
      amountText(existingAlert?.minAmount) ??
      getDefaultMinAmount(entry.coin, getUsdRate(entry.coin)),
    [typedAmounts, existingAlert?.minAmount, getUsdRate],
  );
  const isBelowThreshold = useCallback(
    entry =>
      isAmountBelowThreshold(getMinAmount(entry), getUsdRate(entry.coin)),
    [getMinAmount, getUsdRate],
  );

  const currentEntry = selectedCoinEntries.find(
    entry => coinKey(entry.walletClientId, entry.coin._id) === configCoinKey,
  );

  const onMinAmountChange = useCallback(
    val => {
      if (!configCoinKey) {
        return;
      }
      // Some keyboards write "1,5".
      const amount = validateNumberInInput(
        val,
        Number(currentEntry?.coin?.decimal ?? 18),
      );
      setTypedAmounts(prev => ({...prev, [configCoinKey]: amount}));
      setAmountError('');
    },
    [configCoinKey, currentEntry?.coin?.decimal],
  );

  const validate = useCallback(() => {
    if (!notifyOnReceive && !notifyOnSend) {
      setToggleError('At least one notification type must be enabled');
      return false;
    }
    setToggleError('');
    for (const entry of selectedCoinEntries) {
      const key = coinKey(entry.walletClientId, entry.coin._id);
      const amt = Number.parseFloat(getMinAmount(entry));
      if (!amt || amt <= 0) {
        setAmountError('All amounts must be greater than 0');
        setConfigCoinKey(key);
        return false;
      }
    }
    setAmountError('');
    return true;
  }, [notifyOnReceive, notifyOnSend, selectedCoinEntries, getMinAmount]);

  const hasBelowThreshold = useCallback(
    () => selectedCoinEntries.some(isBelowThreshold),
    [selectedCoinEntries, isBelowThreshold],
  );

  const doSave = useCallback(async () => {
    setIsSaving(true);
    let hasAlert = notificationAlerts.length > 0;

    const basePayload = (entry, wallet) => {
      const hideSettings = allWallets.find(
        w => w.clientId === entry.walletClientId,
      )?.hideSettings;
      const hideNotification =
        !!hideSettings?.isHidden && (hideSettings?.hideNotification ?? true);
      return {
        walletClientId: entry.walletClientId,
        walletId: entry.walletId,
        walletName: entry.walletName,
        coinId: entry.coin._id,
        coinSymbol: entry.coin.symbol,
        coinName: entry.coin.name,
        coinIcon: entry.coin.icon,
        chainName: entry.coin.chain_name,
        chainDisplayName: entry.coin.chain_display_name || '',
        coinType: entry.coin.type,
        coinDecimal: entry.coin.decimal ?? 18,
        contractAddress:
          entry.coin.type === 'token' ? entry.coin.contractAddress : null,
        wallet,
        minAmount: getMinAmount(entry),
        notifyOnReceive,
        notifyOnSend,
        hideNotification,
      };
    };

    try {
      const oneSignalPlayerId = await initOneSignal();

      if (isEditMode) {
        const entry = selectedCoinEntries[0];
        const key = coinKey(entry.walletClientId, entry.coin._id);
        const payload = {
          id: existingAlert.id,
          backendId: existingAlert.backendId ?? null,
          ...basePayload(entry, addressMap[key] || existingAlert.wallet),
        };
        if (payload.hideNotification) {
          await dispatch(deleteAlertThunk({item: payload})).unwrap();
          showToast({
            type: 'successToast',
            title: 'Alert removed',
            message: `${payload.coinSymbol}: this wallet has notifications hidden, so the alert was deleted.`,
          });
        } else {
          await dispatch(
            updateAlertThunk({payload, oneSignalPlayerId}),
          ).unwrap();
          showToast({
            type: 'successToast',
            title: 'Alert updated',
            message: `${payload.coinSymbol} · Min ${payload.minAmount} ${payload.coinSymbol}`,
          });
        }
      } else {
        const payloads = selectedCoinEntries.map(entry => {
          const key = coinKey(entry.walletClientId, entry.coin._id);
          return {
            id: v4(),
            backendId: null,
            createdAt: Date.now(),
            ...basePayload(entry, addressMap[key] || entry.coin.address || ''),
          };
        });
        const toCreate = payloads.filter(payload => !payload.hideNotification);
        const skippedCount = payloads.length - toCreate.length;
        const s = n => (n > 1 ? 's' : '');

        if (toCreate.length === 0) {
          showToast({
            type: 'errorToast',
            title: 'No alerts created',
            message:
              'This wallet has notifications hidden, so no alert was created, go to hidden wallet configuration and change hide notification setting.',
          });
          return;
        }

        // Without its id the server could send nothing to this phone.
        if (!oneSignalPlayerId) {
          showToast({
            type: 'errorToast',
            title: 'No alerts created',
            message:
              'Notifications could not be switched on. Please check your connection and try again.',
          });
          return;
        }

        const promises = toCreate.map(payload =>
          dispatch(createCustomAlert({payload, oneSignalPlayerId})).unwrap(),
        );
        const results = await Promise.allSettled(promises);
        const failed = results.filter(r => r.status === 'rejected');
        const successCount = results.length - failed.length;
        if (successCount === 0) {
          const reason = failed[0]?.reason?.message || failed[0]?.reason;
          showToast({
            type: 'errorToast',
            title: 'Failed to create alerts',
            message:
              typeof reason === 'string'
                ? reason
                : 'Please check your connection and try again.',
          });
          return;
        }
        hasAlert = true;
        showToast(
          failed.length > 0
            ? {
                type: 'errorToast',
                title: `${failed.length} alert${s(failed.length)} failed`,
                message: `${successCount} created, ${failed.length} could not be saved.`,
              }
            : {
                type: 'successToast',
                title: `${successCount} alert${s(successCount)} created`,
                message:
                  skippedCount > 0
                    ? `${skippedCount} coin${s(
                        skippedCount,
                      )} skipped - wallet has notifications hidden.`
                    : 'You will receive notifications for the selected coins.',
              },
        );
      }
      const stepScreens = new Set([
        'AddNotificationAlert',
        'AddNotificationAlertCoins',
        'AddNotificationAlertAddresses',
        'AddNotificationAlertConfig',
      ]);
      navigation.dispatch(state => {
        const routes = state.routes.filter(r => !stepScreens.has(r.name));
        return CommonActions.reset({
          ...state,
          routes,
          index: routes.length - 1,
        });
      });
    } catch (err) {
      showToast({
        type: 'errorToast',
        title: isEditMode ? 'Failed to update alert' : 'Failed to create alert',
        message:
          (typeof err === 'string' ? err : err?.message) ||
          'Please check your connection and try again.',
      });
    } finally {
      // Started for the id above, and there is still nothing to notify about.
      if (!hasAlert) {
        stopOneSignal();
      }
      setIsSaving(false);
    }
  }, [
    notificationAlerts,
    getMinAmount,
    notifyOnReceive,
    notifyOnSend,
    allWallets,
    isEditMode,
    navigation,
    selectedCoinEntries,
    existingAlert,
    addressMap,
    dispatch,
  ]);

  const onSubmit = useCallback(() => {
    if (!selectedCoinEntries.length) {
      showToast({
        type: 'errorToast',
        title: 'Coin not found',
        message:
          'The coin of this alert is no longer in your wallet. Add it again, or delete the alert.',
      });
      return;
    }
    if (!validate()) {
      return;
    }
    if (hasBelowThreshold()) {
      setShowAmountWarning(true);
      return;
    }
    doSave();
  }, [selectedCoinEntries.length, validate, hasBelowThreshold, doSave]);

  return (
    <View style={styles.container}>
      {!isEditMode && (
        <View style={styles.stepIndicator}>
          {[1, 2, 3, 4].map(i => (
            <View key={i} style={[styles.stepDot, styles.stepDotActive]} />
          ))}
        </View>
      )}

      <NotificationConfigStep
        selectedCoinEntries={selectedCoinEntries}
        configCoinKey={configCoinKey}
        addressMap={addressMap}
        currentMinAmount={currentEntry ? getMinAmount(currentEntry) : ''}
        isBelowThreshold={!!currentEntry && isBelowThreshold(currentEntry)}
        onMinAmountChange={onMinAmountChange}
        amountError={amountError}
        notifyOnReceive={notifyOnReceive}
        onReceiveChange={val => {
          setNotifyOnReceive(val);
          setToggleError('');
        }}
        notifyOnSend={notifyOnSend}
        onSendChange={val => {
          setNotifyOnSend(val);
          setToggleError('');
        }}
        toggleError={toggleError}
        alertsCount={notificationAlerts.length}
        isEditMode={isEditMode}
        isSaving={isSaving}
        onSubmit={onSubmit}
        onOpenCoinPicker={() => setShowCoinPicker(true)}
      />

      <NotificationCoinPickerModal
        visible={showCoinPicker}
        selectedCoinEntries={selectedCoinEntries}
        configCoinKey={configCoinKey}
        onSelect={key => {
          setConfigCoinKey(key);
          setShowCoinPicker(false);
        }}
        onDismiss={() => setShowCoinPicker(false)}
      />

      <NotificationAmountWarningModal
        visible={showAmountWarning}
        onConfirm={() => {
          setShowAmountWarning(false);
          doSave();
        }}
        onDismiss={() => setShowAmountWarning(false)}
      />
    </View>
  );
};

export default AddNotificationAlertConfig;
