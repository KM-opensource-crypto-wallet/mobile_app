import {useCallback, useMemo, useState} from 'react';
import {useSelector} from 'react-redux';
import {getChain} from 'dok-wallet-blockchain-networks/cryptoChain';
import {
  isBitcoinChain,
  isMemoSupportChain,
  multiplyBNWithFixed,
} from 'dok-wallet-blockchain-networks/helper';
import {
  getCustomRPCWithData,
  selectAllCustomRpc,
} from 'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors';
import {getTransferData} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector';
import {getBolt11InvoiceAmount} from 'dok-wallet-blockchain-networks/helper/bolt11';
import {getPickedUtxos} from 'dok-wallet-blockchain-networks/helper/pickedUtxos';
import {resolveRecipientAddress} from 'dok-wallet-blockchain-networks/helper/recipientAddress';
import {useAvailableAmount} from 'hooks/useAvailableAmount';
import {validateChainRules} from 'utils/sendFormRules';
import {validationSchemaSendFunds} from 'utils/validationSchema';
import {setSendFormFields} from 'utils/sendFormFields';
import {showToast} from 'utils/toast';
import useAddressPoisoningCheck from 'hooks/useAddressPoisoningCheck';

/**
 * Everything a "send" form needs that isn't rendering: spendable balance,
 * chain capabilities, recipient resolution, address-poisoning detection,
 * chain-specific submit rules and the BOLT11 amount lock. Pair with
 * <SendFundsForm/> and a useFormik() whose fields are
 * toAddress / amount / currencyAmount / memo.
 */
const useSendFundsForm = ({coin, wallet}) => {
  const allCustomRPC = useSelector(selectAllCustomRpc);
  const transferData = useSelector(getTransferData);

  const chain_name = coin?.chain_name;
  const currencyRate = coin?.currencyRate;
  const isBitcoin = isBitcoinChain(chain_name);
  const isLightning = chain_name === 'bitcoin_lightning';
  const isHedera = chain_name === 'hedera';
  const isMemoSupported = useMemo(
    () => isMemoSupportChain(chain_name),
    [chain_name],
  );

  // Coins picked by hand count only for the coin they were picked for.
  const pickedUtxos = useMemo(
    () => getPickedUtxos(coin, transferData),
    [coin, transferData],
  );
  const {availableAmount, availableAmountCurrency} = useAvailableAmount(
    coin,
    pickedUtxos,
  );

  const decimals = coin?.decimal;
  const validationSchema = useMemo(
    () => validationSchemaSendFunds({balanceAmount: availableAmount, decimals}),
    [availableAmount, decimals],
  );

  const customRPC = useMemo(
    () => getCustomRPCWithData(allCustomRPC, chain_name, wallet?.clientId),
    [allCustomRPC, chain_name, wallet?.clientId],
  );

  const getChainInstance = useCallback(
    () => getChain(chain_name, wallet?.phrase, customRPC),
    [chain_name, wallet?.phrase, customRPC],
  );

  // Directly valid address, or (on name-support chains) a resolvable name.
  const resolveRecipient = useCallback(
    address =>
      resolveRecipientAddress({
        chain_name,
        phrase: wallet?.phrase,
        customRPC,
        address,
      }),
    [chain_name, wallet?.phrase, customRPC],
  );

  // Address-poisoning detection on the resolved recipient. If a lookalike is
  // found, hold the action and expose the warning (proceed runs only after the
  // user confirms); otherwise proceed immediately.
  const {
    poisonWarning,
    checkPoisoningThenProceed,
    cancelPoisonWarning,
    confirmPoisonWarning,
  } = useAddressPoisoningCheck(chain_name);

  // Chain-specific submit rules (polkadot reserve, cardano minimums, ripple
  // numeric memo). Returns true when the submit must stop; the message has
  // already been shown as a toast or a field error.
  const applyChainRules = useCallback(
    (values, formik) => {
      const result = validateChainRules({
        chain_name,
        values,
        availableAmount,
        minimumBalance: coin?.minimumBalance,
      });
      if (!result) {
        return false;
      }
      if (result.toast) {
        showToast({type: 'errorToast', ...result.toast});
      } else if (result.field) {
        formik?.setFieldTouched?.(result.field, true, false);
        formik?.setFieldError?.(result.field, result.message);
      }
      return true;
    },
    [chain_name, availableAmount, coin?.minimumBalance],
  );

  // Fixed-amount BOLT11 invoices must be paid exactly, so the amount fields
  // stay locked while such an invoice is the recipient.
  const isInvoiceAmountLocked = useCallback(
    values => isLightning && !!getBolt11InvoiceAmount(values?.toAddress),
    [isLightning],
  );

  const handleRecipientChange = useCallback(
    (formik, text) => {
      const invoiceAmount = isLightning ? getBolt11InvoiceAmount(text) : null;
      if (invoiceAmount) {
        setSendFormFields(formik.setValues, {
          toAddress: text,
          amount: invoiceAmount,
          currencyAmount: multiplyBNWithFixed(invoiceAmount, currencyRate, 2),
          isMax: false,
        });
        return;
      }
      // The previous recipient was a fixed-amount invoice; its amount no
      // longer applies to this recipient. Read it before the write, which is
      // also how the old value was read when toAddress was set first.
      if (isLightning && getBolt11InvoiceAmount(formik.values?.toAddress)) {
        setSendFormFields(formik.setValues, {
          toAddress: text,
          amount: '',
          currencyAmount: '',
          isMax: false,
        });
        return;
      }
      formik.setFieldValue('toAddress', text);
    },
    [isLightning, currencyRate],
  );

  return {
    availableAmount,
    availableAmountCurrency,
    pickedUtxos,
    validationSchema,
    isBitcoin,
    isLightning,
    isHedera,
    isMemoSupported,
    getChainInstance,
    resolveRecipient,
    checkPoisoningThenProceed,
    poisonWarning,
    cancelPoisonWarning,
    confirmPoisonWarning,
    applyChainRules,
    isInvoiceAmountLocked,
    handleRecipientChange,
  };
};

export default useSendFundsForm;
