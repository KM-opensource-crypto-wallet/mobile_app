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
 * A new rate only updates the fiat value of that amount: the form keeps what
 * the user changed since.
 */
const useSendFormPrefill = (
  formik,
  {address, amount, memo, refreshKey},
  {isLightning, currencyRate, decimals},
) => {
  const {setValues, setFieldTouched} = formik;
  const rateRef = useRef(currencyRate);
  const filledAmountRef = useRef(null);

  // Before the prefill below, which reads the rate.
  useEffect(() => {
    rateRef.current = currencyRate;
    const filled = filledAmountRef.current;
    if (filled) {
      setValues(prev =>
        prev.amount === filled
          ? {
              ...prev,
              currencyAmount: multiplyBNWithFixed(filled, currencyRate, 2),
            }
          : prev,
      );
    }
  }, [currencyRate, setValues]);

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
    }
    filledAmountRef.current = localAmount || null;
    if (localAmount) {
      prefilled.amount = localAmount;
      prefilled.isMax = false;
      prefilled.currencyAmount = multiplyBNWithFixed(
        localAmount,
        rateRef.current,
        2,
      );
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
    isLightning,
    decimals,
    setValues,
    setFieldTouched,
  ]);
};

export default useSendFormPrefill;
