/**
 * What can be sent: the coins picked by hand, but only for the coin they were
 * picked for. A code or a link can open the form of another one.
 *
 *   npx jest src/hooks/useSendFundsForm.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import useSendFundsForm from 'hooks/useSendFundsForm';

const picked = [{txid: 'a', vout: 0, fromAddress: 'bc1me'}];
const mockTransferData = {selectedUTXOs: picked, selectedUTXOsValue: '0.2'};
jest.mock('react-redux', () => ({useSelector: selector => selector()}));
jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors',
  () => ({getCustomRPCWithData: () => null, selectAllCustomRpc: () => ({})}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector',
  () => ({getTransferData: () => mockTransferData}),
);
jest.mock('dok-wallet-blockchain-networks/helper/recipientAddress', () => ({}));
jest.mock('hooks/useAddressPoisoningCheck', () => () => ({}));
jest.mock('utils/validationSchema', () => ({
  validationSchemaSendFunds: () => null,
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));

const formOf = coin => {
  let form;
  const Host = () => {
    form = useSendFundsForm({coin, wallet: {clientId: 'w1'}});
    return null;
  };
  let screen;
  act(() => {
    screen = TestRenderer.create(<Host />);
  });
  act(() => screen.unmount());
  return form;
};

it.each([
  ['their own coin', 'bitcoin', 'bc1me', '0.2', picked],
  ['another wallet', 'bitcoin', 'bc1other', '1.5', undefined],
  ['another network', 'litecoin', 'ltc1me', '1.5', undefined],
])('counts them for %s', (_, chain_name, address, amount, used) => {
  const form = formOf({chain_name, address, totalAmount: '1.5', decimal: 8});
  expect(form.availableAmount).toBe(amount);
  expect(form.pickedUtxos.selectedUTXOs).toBe(used);
});

// Staked DOT is not in the available amount, but it keeps the account alive.
it('lets a small rest of DOT go when staked DOT stays', () => {
  const dot = {chain_name: 'polkadot', address: '1me', decimal: 10};
  const stops = coin => formOf(coin).applyChainRules({amount: '3.995'});
  expect(stops({...dot, totalAmount: '10', minimumBalance: '6'})).toBe(false);
  expect(stops({...dot, totalAmount: '4'})).toBe(true);
});
