import {useCallback, useEffect, useRef} from 'react';
import {
  multiplyBNWithFixed,
  truncateToCoinDecimals,
} from 'dok-wallet-blockchain-networks/helper';
import {getBolt11InvoiceAmount} from 'dok-wallet-blockchain-networks/helper/bolt11';
import useAddressMemo from 'hooks/useAddressMemo';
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
 * The memo or tag of a code, link or contact belongs to its address
 * (useAddressMemo). On a chain without memos it is ignored
 * (`isMemoSupported`).
 *
 * @returns {Function} fillContact({address, memo}) for a contact that was
 *   chosen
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

  // After the effect above: that one writes the whole form as this render has
  // it, and would bring back a memo that was just taken out.
  const takeMemo = useAddressMemo({
    address: values.toAddress,
    memo: formMemo,
    setFieldValue,
  });

  useEffect(() => {
    // A fixed-amount invoice must be paid exactly and locks the amount field,
    // so it outranks any amount carried by the QR/deep link.
    const invoiceAmount = isLightning ? getBolt11InvoiceAmount(address) : null;
    const localAmount =
      invoiceAmount || truncateToCoinDecimals(amount, decimals);
    if (!address && !localAmount && !memo) {
      return undefined;
    }
    const prefilled = takeMemo(address, memo);
    if (address) {
      prefilled.toAddress = address;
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
    takeMemo,
    setValues,
    setFieldTouched,
  ]);

  return useCallback(
    contact =>
      setSendFormFields(setValues, {
        toAddress: contact.address,
        ...takeMemo(contact.address, isMemoSupported ? contact.memo : ''),
      }),
    [isMemoSupported, takeMemo, setValues],
  );
};

export default useSendFormPrefill;
