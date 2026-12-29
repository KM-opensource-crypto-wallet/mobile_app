/**
 * The Speed up / Cancel dialog: Yes waits for the quote whose gas limit and
 * fee caps get signed.
 *
 *   npx jest src/components/ModalCancelPendingTransaction
 */
import React from 'react';
import {
  render,
  findText,
  texts,
} from 'components/WalletConnectRequest/testUtils';
import ModalCancelPendingTransactions from 'components/ModalCancelPendingTransaction';

// The paths react-native-paper/babel turns its imports into.
jest.mock('react-native-paper/lib/module/components/Modal', () => 'Modal');
jest.mock(
  'react-native-paper/lib/module/components/Portal/Portal',
  () => 'Portal',
);
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => require('react-native').Text,
);
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));

const QUOTED = {gasLimit: '21000', maxFeePerGas: '5'};
const coin = {chain_name: 'ethereum', chain_symbol: 'ETH'};
// A payment the app signed itself: no receiver check is asked.
const transaction = {
  extraPendingTransactionData: {isLocallyVerified: true, txHash: '0xb'},
};
// The dialog is open for a Cancel of 0xb.
const FOR_THIS = {pendingTxHash: '0xb', isCancelTransaction: true};

const yesDisabled = pendingTransferData => {
  const renderer = render(
    <ModalCancelPendingTransactions
      visible
      onPressYes={jest.fn()}
      onPressNo={jest.fn()}
      pendingTransferData={pendingTransferData}
      currentCoin={coin}
      localCurrency="USD"
      isCancelTransaction
      transaction={transaction}
    />,
  );
  let node = findText(renderer, 'Yes');
  while (node && typeof node.props.onPress !== 'function') {
    node = node.parent;
  }
  return node.props.disabled;
};

describe('ModalCancelPendingTransaction Yes', () => {
  it.each([
    ['while the quote is on its way', {isLoading: true, quoted: null}],
    [
      'when the quote failed',
      {isLoading: false, success: false, error: 'nodes down', quoted: null},
    ],
    [
      'when a quote came without its caps',
      {isLoading: false, success: true, transactionFee: '0.001', quoted: null},
    ],
    [
      'with the quote of another payment',
      {
        isLoading: false,
        success: true,
        quoted: QUOTED,
        quoteFor: {...FOR_THIS, pendingTxHash: '0xa'},
      },
    ],
    [
      'with the quote of the other action',
      {
        isLoading: false,
        success: true,
        quoted: QUOTED,
        quoteFor: {...FOR_THIS, isCancelTransaction: false},
      },
    ],
  ])('stays disabled %s', (_, data) => {
    expect(yesDisabled(data)).toBe(true);
  });

  it('is enabled once the quote and its caps are in', () => {
    expect(
      yesDisabled({
        isLoading: false,
        success: true,
        transactionFee: '0.001',
        fiatEstimateFee: '3.00',
        quoted: QUOTED,
        quoteFor: FOR_THIS,
      }),
    ).toBe(false);
  });
});

it('says that the fee could not be worked out', () => {
  const renderer = render(
    <ModalCancelPendingTransactions
      visible
      pendingTransferData={{isLoading: false, success: false, error: 'x'}}
      currentCoin={coin}
      localCurrency="USD"
      isCancelTransaction
      transaction={transaction}
    />,
  );
  expect(texts(renderer).join()).toContain('could not be worked out');
});
