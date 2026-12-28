import React, {useContext, useMemo, useState} from 'react';
import {
  Keyboard,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import {Portal, Provider} from 'react-native-paper';
import {useFormik} from 'formik';
import {useDispatch, useSelector} from 'react-redux';
import BigNumber from 'bignumber.js';
import {KeyboardAwareScrollView} from 'react-native-keyboard-aware-scroll-view';
import {v4} from 'uuid';
import myStyles from './SendFundsStyles';
import sendFundsFormStyles from 'components/SendFundsForm/SendFundsFormStyles';
import ModalSend from 'components/ModalSend';
import ModalAddressPoisoningWarning from 'components/ModalAddressPoisoningWarning';
import SendFundsForm from 'components/SendFundsForm';
import InscriptionsNotice from 'components/InscriptionsNotice';
import useSendFundsForm from 'hooks/useSendFundsForm';
import useSendFormPrefill from 'hooks/useSendFormPrefill';
import {getLocalCurrency} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {IS_ANDROID, useFloatingHeight} from 'utils/dimensions';
import {ThemeContext} from 'theme/ThemeContext';
import {
  calculateEstimateFee,
  updateCurrentTransferData,
} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import {
  selectCurrentCoin,
  selectCurrentWallet,
  selectUserCoins,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {
  isBatchSupportedChain,
  multiplyBNWithFixed,
  truncateToCoinDecimals,
  validateBigNumberStr,
} from 'dok-wallet-blockchain-networks/helper';
import {getInvalidAddressMessage} from 'dok-wallet-blockchain-networks/helper/polkadotMinimum';
import {setExchangeSuccess} from 'dok-wallet-blockchain-networks/redux/exchange/exchangeSlice';
import {parseBoolean} from 'utils/common';
import {getQrPrefill} from 'utils/qrScan';
import {addBatchTransaction} from 'dok-wallet-blockchain-networks/redux/batchTransaction/batchTransactionSlice';

const SendFunds = ({navigation, route}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const formStyles = sendFundsFormStyles(theme);
  const dispatch = useDispatch();
  const currentCoin = useSelector(selectCurrentCoin);
  const userCoins = useSelector(selectUserCoins);
  const currentWallet = useSelector(selectCurrentWallet);
  const localCurrency = useSelector(getLocalCurrency);
  const floatingHeight = useFloatingHeight();

  const {
    qrAddress,
    qrAmount,
    qrScheme,
    qrSplToken,
    address: linkAddress,
    amount: linkAmount,
    memo: linkMemo,
    newDateToString: newDate,
    redirect_url,
    meta,
    isFromChat,
  } = route?.params || {};
  const fieldDisable = parseBoolean(route?.params?.fieldDisable);
  // A scanned code for another coin leaves the form without an amount and
  // shows a warning.
  const qrPrefill = useMemo(
    () =>
      getQrPrefill({
        coins: userCoins,
        coin: currentCoin,
        scheme: qrScheme,
        splToken: qrSplToken,
        amount: qrAmount,
      }),
    [userCoins, currentCoin, qrScheme, qrSplToken, qrAmount],
  );
  const prefillAmount = qrAmount ? qrPrefill.amount : linkAmount;
  const initialAmount =
    truncateToCoinDecimals(prefillAmount, currentCoin?.decimal) || '';
  const uuid = useMemo(() => v4(), []);

  const [modal, setModal] = useState(false);

  const form = useSendFundsForm({coin: currentCoin, wallet: currentWallet});
  const {availableAmount} = form;

  const proceedToTransfer = (values, validAddress) => {
    const toAddress = validAddress || values?.toAddress?.trim();
    const amount = validateBigNumberStr(values?.amount);
    const memo = values?.memo?.trim();
    dispatch(
      // Full reset+merge: drops whatever a previous flow (exchange quote,
      // staking, NFT, batch) left behind in transferData. The UTXO fields are
      // the one thing set before this dispatch (SelectUTXOsScreen) that the
      // fee poll, the max clamp and the send itself still read from the
      // store, so they must be carried through the reset.
      updateCurrentTransferData({
        toAddress,
        currentCoin,
        amount,
        initialAmount: currentCoin?.type !== 'token' && amount,
        // Max follows the balance on Transfer; a typed, scanned or invoice
        // amount never goes above itself, also when it is the whole balance.
        // Coins picked after Max can leave the amount below what is available:
        // then it is a plain amount again.
        sendsAll: !!values?.isMax && new BigNumber(amount).gte(availableAmount),
        isSendFunds: true,
        validName: validAddress ? values?.toAddress : null,
        memo,
        ...form.pickedUtxos,
      }),
    );
    dispatch(
      calculateEstimateFee({
        isFetchNonce: true,
        fromAddress: currentCoin?.address,
        toAddress,
        amount,
        contractAddress: currentCoin?.contractAddress,
        balance: availableAmount,
        memo,
        selectedUTXOs: form.pickedUtxos.selectedUTXOs,
      }),
    );
    dispatch(setExchangeSuccess(false));
    navigation.navigate('Transfer', {
      fromScreen: 'SendFunds',
      redirect_url,
      meta,
      isFromChat,
    });
  };

  const formik = useFormik({
    initialValues: {
      toAddress: qrAddress || linkAddress || '',
      amount: initialAmount,
      currencyAmount: initialAmount
        ? multiplyBNWithFixed(initialAmount, currentCoin?.currencyRate, 2)
        : '',
      memo: (form.isMemoSupported && linkMemo) || '',
    },
    validationSchema: form.validationSchema,
    onSubmit: async (values, helpers) => {
      if (form.applyChainRules(values, helpers)) {
        return;
      }
      if (new BigNumber(values.amount).gt(availableAmount)) {
        setModal(true);
        return;
      }
      const {validAddress, resolvedAddress} = await form.resolveRecipient(
        values.toAddress,
      );
      if (!resolvedAddress) {
        helpers.setFieldError(
          'toAddress',
          getInvalidAddressMessage(currentCoin?.chain_name),
        );
        return;
      }
      form.checkPoisoningThenProceed(resolvedAddress, () =>
        proceedToTransfer(values, validAddress),
      );
    },
  });

  const fillContact = useSendFormPrefill(
    formik,
    {
      address: qrAddress || linkAddress,
      amount: prefillAmount,
      memo: linkMemo,
      refreshKey: newDate,
      isOtherCoin: !!qrPrefill.warning,
    },
    {
      isLightning: form.isLightning,
      isMemoSupported: form.isMemoSupported,
      currencyRate: currentCoin?.currencyRate,
      decimals: currentCoin?.decimal,
    },
  );

  const addToBatch = async () => {
    const values = formik.values;
    const {resolvedAddress} = await form.resolveRecipient(values.toAddress);
    if (!resolvedAddress) {
      // Bypasses handleSubmit, so the field must be touched for the error
      // to show.
      formik.setFieldTouched('toAddress', true, false);
      formik.setFieldError(
        'toAddress',
        getInvalidAddressMessage(currentCoin?.chain_name),
      );
      return;
    }
    form.checkPoisoningThenProceed(resolvedAddress, () => {
      dispatch(
        addBatchTransaction({
          transactionId: uuid,
          selectedCoin: currentCoin,
          transferData: {
            contractAddress: currentCoin?.contractAddress,
            fromAddress: currentCoin?.address,
            toAddress: resolvedAddress,
            decimals: currentCoin?.decimal,
            amount: validateBigNumberStr(values?.amount),
            fiatAmount: values?.currencyAmount || '0',
          },
          isERC20Token: currentCoin?.type?.toLowerCase() === 'token',
          navigation,
        }),
      );
    });
  };

  const {isValid} = formik;

  return (
    <Provider>
      <Portal>
        <KeyboardAwareScrollView
          enableOnAndroid={true}
          enableAutomaticScroll={true}
          bounces={false}
          keyboardShouldPersistTaps={'always'}
          {...(IS_ANDROID ? {extraScrollHeight: 30} : {})}
          keyboardOpeningTime={Number.MAX_SAFE_INTEGER}
          contentContainerStyle={styles.contentContainerStyle}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={{flex: 1}}>
              <View
                style={{
                  ...styles.container,
                  paddingVertical: floatingHeight > 400 ? 40 : 10,
                }}>
                <View style={styles.formInput}>
                  {!!qrPrefill.warning && (
                    <Text style={formStyles.textConfirm}>
                      {qrPrefill.warning}
                    </Text>
                  )}
                  <SendFundsForm
                    formik={formik}
                    form={form}
                    coin={currentCoin}
                    wallet={currentWallet}
                    localCurrency={localCurrency}
                    navigation={navigation}
                    scannerPage="SendFunds"
                    onSelectContact={fillContact}
                    fieldDisable={fieldDisable}
                  />
                </View>
                <InscriptionsNotice chainName={currentCoin?.chain_name} />
                {isBatchSupportedChain(currentCoin?.chain_name) && (
                  <TouchableOpacity
                    disabled={!isValid}
                    style={{
                      ...styles.button,
                      backgroundColor: isValid ? 'transparent' : theme.gray,
                      borderColor: isValid ? theme.background : theme.gray,
                      borderWidth: 1,
                    }}
                    onPress={addToBatch}>
                    <Text
                      style={[
                        styles.buttonTitle,
                        isValid && {color: theme.background},
                      ]}>
                      Add to batch
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  disabled={!isValid}
                  style={{
                    ...styles.button,
                    backgroundColor: isValid ? theme.background : theme.gray,
                  }}
                  onPress={formik.handleSubmit}>
                  <Text style={styles.buttonTitle}>Next</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAwareScrollView>

        <ModalSend
          visible={modal}
          hideModal={setModal}
          navigation={navigation}
        />
        <ModalAddressPoisoningWarning
          visible={!!form.poisonWarning}
          suspiciousAddress={form.poisonWarning?.suspiciousAddress}
          matchedAddress={form.poisonWarning?.matchedAddress}
          onCancel={form.cancelPoisonWarning}
          onContinue={form.confirmPoisonWarning}
        />
      </Portal>
    </Provider>
  );
};

export default SendFunds;
