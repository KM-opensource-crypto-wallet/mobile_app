import BigNumber from 'bignumber.js';
import {
  leavesTooLittleDot,
  POLKADOT_KEEP_MESSAGE,
} from 'dok-wallet-blockchain-networks/helper/polkadotMinimum';
import {
  parseXrpDestinationTag,
  XRP_TAG_ERROR,
} from 'dok-wallet-blockchain-networks/helper/xrpTag';

/**
 * Chain-specific rules that Yup can't express, checked at submit time by every
 * screen that builds a send (SendFunds, SchedulePayment).
 *
 * @returns null when the values pass, otherwise one of
 *   {field: 'amount'|'memo', message}  -> show under that field
 *   {toast: {title, message}}          -> show as an error toast
 */
export const validateChainRules = ({
  chain_name,
  values,
  availableAmount,
  minimumBalance,
}) => {
  const amount = new BigNumber(values?.amount || 0);
  const availableAmountBN = new BigNumber(availableAmount || 0);

  if (
    chain_name === 'polkadot' &&
    leavesTooLittleDot({
      balance: availableAmountBN,
      amount,
      kept: minimumBalance,
    })
  ) {
    return {
      toast: {
        title: 'Polkadot warning',
        message: POLKADOT_KEEP_MESSAGE,
      },
    };
  }

  if (chain_name === 'cardano') {
    if (amount.lt(new BigNumber(1))) {
      return {
        field: 'amount',
        message: 'minimum 1 ADA is required for transaction',
      };
    }
    if (
      !amount.eq(availableAmountBN) &&
      availableAmountBN.minus(amount).lt(new BigNumber(1))
    ) {
      return {
        field: 'amount',
        message: 'Remaining balance is less than 1 ADA, please send max amount',
      };
    }
  }

  // XRP: the memo field is the destination tag. Anything that is not a tag
  // is refused here (the send refuses it too) so it is never left out.
  if (
    chain_name === 'ripple' &&
    parseXrpDestinationTag(values?.memo) === undefined
  ) {
    return {
      toast: {
        title: 'Invalid MEMO or TAG',
        message: XRP_TAG_ERROR,
      },
    };
  }

  return null;
};
