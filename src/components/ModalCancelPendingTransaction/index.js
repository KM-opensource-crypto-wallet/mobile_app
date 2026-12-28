import React, {useContext, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  TouchableOpacity,
  View,
} from 'react-native';
import {Modal, Portal, Text} from 'react-native-paper';
import {ThemeContext} from 'theme/ThemeContext';
import myStyles from './ModalConfirmEnableChatModalStyles';
import {currencySymbol} from 'data/currency';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {getSpeedUpCheck} from 'dok-wallet-blockchain-networks/helper/pendingPayment';

const WIDTH = Dimensions.get('window').width + 80;

const isIpad = WIDTH >= 768;

let ITEM_WIDTH;

if (isIpad) {
  ITEM_WIDTH = Math.round(WIDTH * 0.6);
} else {
  ITEM_WIDTH = Math.round(WIDTH * 0.7);
}

const ModalCancelPendingTransactions = ({
  visible,
  onPressYes,
  onPressNo,
  pendingTransferData,
  currentCoin,
  localCurrency,
  isCancelTransaction,
  transaction,
}) => {
  const {isLoading, fiatEstimateFee, transactionFee, success} =
    pendingTransferData;

  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  // A Speed up of a payment the app has no copy of its own for: the user
  // confirms the receiver first (read from the fields that get signed), and
  // anything that is not a plain transfer cannot be sped up.
  const check = getSpeedUpCheck(transaction, isCancelTransaction, currentCoin);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    setChecked(false);
  }, [visible, transaction]);
  // Yes waits for the quote of this payment and action: its gas limit and
  // fee caps are what is signed.
  const quoteFor = pendingTransferData?.quoteFor;
  const isQuoteReady =
    !isLoading &&
    !!success &&
    !!pendingTransferData?.quoted &&
    quoteFor?.pendingTxHash ===
      transaction?.extraPendingTransactionData?.txHash &&
    quoteFor?.isCancelTransaction === !!isCancelTransaction;
  const isYesDisabled =
    !isQuoteReady || (!!check && (check.blocked || !checked));

  return (
    <Portal>
      <Modal
        visible={visible}
        contentContainerStyle={{
          backgroundColor: theme.secondaryBackgroundColor,
          width: ITEM_WIDTH,
          alignSelf: 'center',
          borderRadius: 10,
          paddingVertical: 16,
        }}
        dismissable={false}>
        <View style={styles.infoList}>
          <Text style={styles.titleInfo}>{`${
            isCancelTransaction ? 'Cancel' : 'Speed Up'
          } Transaction?`}</Text>
          <Text style={styles.info}>
            {`Are you sure you want to ${
              isCancelTransaction ? 'cancel' : 'speed up'
            } the pending transaction? Please note that a fee may apply.`}
          </Text>
          <View style={styles.paddingView}>
            {isLoading ? (
              <ActivityIndicator size="large" color={theme.background} />
            ) : success ? (
              <View>
                <Text style={styles.feeTitle}>{'Max fee:'}</Text>
                <Text
                  style={
                    styles.feeDescription
                  }>{`${transactionFee} ${currentCoin?.chain_symbol}`}</Text>
                <Text style={styles.feeDescription}>
                  {currencySymbol[localCurrency] + fiatEstimateFee}
                </Text>
              </View>
            ) : pendingTransferData?.error ? (
              <Text style={styles.checkNotice}>
                {
                  'The network fee could not be worked out. Close this window and try again.'
                }
              </Text>
            ) : null}
          </View>
          {!!check && (
            <View style={styles.checkView}>
              <Text style={styles.checkNotice}>{check.message}</Text>
              {!check.blocked && (
                <>
                  <Text style={styles.feeTitle}>{'Receiver:'}</Text>
                  <Text style={styles.checkAddress} selectable>
                    {check.receiver}
                  </Text>
                  <Text style={styles.feeTitle}>{'Amount:'}</Text>
                  <Text style={styles.checkAddress}>{check.amount}</Text>
                  {!!check.contract && (
                    <>
                      <Text style={styles.feeTitle}>{'Token contract:'}</Text>
                      <Text style={styles.checkAddress} selectable>
                        {check.contract}
                      </Text>
                    </>
                  )}
                  <TouchableOpacity
                    style={styles.checkRow}
                    onPress={() => setChecked(value => !value)}
                    accessibilityRole="checkbox"
                    accessibilityState={{checked}}
                    activeOpacity={0.7}>
                    <MaterialCommunityIcons
                      name={
                        checked ? 'checkbox-marked' : 'checkbox-blank-outline'
                      }
                      size={24}
                      color={checked ? theme.background : theme.gray}
                    />
                    <Text style={styles.checkLabel}>{check.label}</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>
        <View style={styles.btnList}>
          <View style={styles.learnBorder}>
            <TouchableOpacity style={styles.learnBox} onPress={onPressNo}>
              <Text style={styles.learnText}>No</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.learnBox, isYesDisabled && styles.disabledBox]}
            disabled={isYesDisabled}
            onPress={onPressYes}>
            <Text style={styles.learnText}>Yes</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </Portal>
  );
};

export default ModalCancelPendingTransactions;
