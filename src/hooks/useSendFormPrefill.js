import {useEffect, useRef} from 'react';
import {
  multiplyBNWithFixed,
  truncateToCoinDecimals,
} from 'dok-wallet-blockchain-networks/helper';
import {getBolt11InvoiceAmount} from 'dok-wallet-blockchain-networks/helper/bolt11';
import {setSendFormFields} from 'utils/sendFormFields';

/**
 * Prefill a send form from route params (QR scan, deep link, memo scan).
 * Only the params that are present are applied, so a memo-scan round trip
 * that comes back with just {memo} leaves the rest of the form untouched.
 * `refreshKey` (the scanner's newDateToString) re-applies the same address
 * when it is scanned again. An amount from the code or link is cut to the
 * coin's `decimals` (never rounded up), so the form shows what is signed.
 * A new rate only updates the fiat value of that amount, of Max and of a
 * fixed-amount invoice: the form keeps what the user changed since.
 * A code for another coin (`isOtherCoin`) fills in no amount and takes out the
 * one in the form, also Max: it was meant for another recipient, and the
 * screen says that no amount was filled in.
 * The memo or tag of a code or link belongs to its address: it goes when the
 * recipient changes, and comes back with that address, unless the user
 * deleted or changed it before. On a chain without memos it is ignored
 * (`isMemoSupported`).
 */
const useSendFormPrefill = (
  formik,
  {address, amount, memo: givenMemo, refreshKey, isOtherCoin},
  {isLightning, isMemoSupported, currencyRate, decimals},
) => {
  // The form shows no memo field for the other chains: a memo there would be
  // sent without the user seeing it.
  const memo = isMemoSupported ? givenMemo : undefined;
  const {values, setValues, setFieldValue, setFieldTouched} = formik;
  const {amount: formAmount, isMax, memo: formMemo} = values;
  const recipient = values.toAddress?.trim();
  const rateRef = useRef(currencyRate);
  const filledAmountRef = useRef(null);
  // {address, memo, isAway, isTaken} of the code or link that brought a memo:
  // whether the form shows another recipient, and whether the memo was in the
  // form then and was taken out for it.
  const filledMemoRef = useRef(null);

  // Both before the prefill below: it reads the rate, and they must see the
  // code or link the form was filled from, not the one that is coming in.
  useEffect(() => {
    if (rateRef.current === currencyRate) {
      return;
    }
    rateRef.current = currencyRate;
    if (
      formAmount &&
      (isMax ||
        formAmount === filledAmountRef.current ||
        (isLightning && getBolt11InvoiceAmount(recipient)))
    ) {
      setSendFormFields(setValues, {
        currencyAmount: multiplyBNWithFixed(formAmount, currencyRate, 2),
      });
    }
  }, [currencyRate, formAmount, isMax, isLightning, recipient, setValues]);

  useEffect(() => {
    const filled = filledMemoRef.current;
    const isAway = recipient !== filled?.address;
    if (!filled || filled.isAway === isAway) {
      return;
    }
    filled.isAway = isAway;
    // One field only: setValues would write the whole form as this render has
    // it, over the fiat value the effect above may just have set.
    if (isAway) {
      filled.isTaken = formMemo === filled.memo;
      if (filled.isTaken) {
        setFieldValue('memo', '');
      }
    } else if (filled.isTaken && !formMemo) {
      setFieldValue('memo', filled.memo);
    }
  }, [recipient, formMemo, setFieldValue]);

  useEffect(() => {
    // A fixed-amount invoice must be paid exactly and locks the amount field,
    // so it outranks any amount carried by the QR/deep link.
    const invoiceAmount = isLightning ? getBolt11InvoiceAmount(address) : null;
    const localAmount =
      invoiceAmount || truncateToCoinDecimals(amount, decimals);
    if (!address && !localAmount && !memo) {
      return undefined;
    }
    const prefilled = {};
    if (address) {
      prefilled.toAddress = address;
    }
    if (memo) {
      prefilled.memo = memo;
      filledMemoRef.current = address
        ? {address: address.trim(), memo, isAway: false, isTaken: false}
        : null;
    }
    if (localAmount) {
      filledAmountRef.current = localAmount;
      prefilled.amount = localAmount;
      prefilled.isMax = false;
      prefilled.currencyAmount = multiplyBNWithFixed(
        localAmount,
        rateRef.current,
        2,
      );
    } else if (isOtherCoin) {
      filledAmountRef.current = null;
      prefilled.amount = '';
      prefilled.isMax = false;
      prefilled.currencyAmount = '';
    }
    setSendFormFields(setValues, prefilled);
    const timer = setTimeout(() => {
      setFieldTouched('toAddress', true);
      setFieldTouched('amount', true);
      setFieldTouched('currencyAmount', true);
      setFieldTouched('memo', true);
    }, 0);
    return () => clearTimeout(timer);
  }, [
    address,
    amount,
    memo,
    refreshKey,
    isOtherCoin,
    isLightning,
    decimals,
    setValues,
    setFieldTouched,
  ]);
};

export default useSendFormPrefill;
