/**
 * Editing a scheduled payment: the scanner comes back with route params of its
 * own, without the payment. The form still edits that payment, in its coin.
 *
 *   npx jest src/screens/main/Home/SchedulePayment
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {submitScheduledPayment} from 'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice';
import SchedulePayment from './index';

const XRP = {_id: 'xrp', chain_name: 'ripple', symbol: 'XRP', decimal: 6};
const mockWallet = {coins: [XRP]};
const mockOpenCoin = {_id: 'eth', chain_name: 'ethereum', symbol: 'ETH'};
let mockForm;

jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => action => action,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentCoin: () => mockOpenCoin,
    selectCurrentWallet: () => mockWallet,
    selectUserCoins: () => mockWallet.coins,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSelectors',
  () => ({selectIsSubmittingSchedulePayment: () => false}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice',
  () => ({
    submitScheduledPayment: jest.fn(() => ({
      unwrap: async () => ({occurrences: [1]}),
    })),
  }),
);
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  multiplyBNWithFixed: () => '0',
}));
jest.mock('utils/scheduledPaymentCoin', () => ({
  findCoinForScheduledPayment: (wallet, payment) =>
    wallet.coins.find(item => item.symbol === payment.asset.symbol),
}));
jest.mock('hooks/useSendFundsForm', () => () => ({
  availableAmount: '100',
  applyChainRules: () => false,
  resolveRecipient: async address => ({resolvedAddress: address}),
  checkPoisoningThenProceed: (_, proceed) => proceed(),
}));
jest.mock('hooks/useSendFormPrefill', () => jest.fn());
jest.mock('utils/validationSchema', () => ({
  validationSchemaSchedulePayment: () => undefined,
}));
jest.mock('utils/qrScan', () => ({getQrPrefill: () => ({})}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/openNotificationSettings', () => ({}));
jest.mock('utils/dimensions', () => ({IS_ANDROID: false}));
jest.mock('components/SendFundsForm', () => props => {
  mockForm = props;
  return null;
});
jest.mock('components/SendFundsForm/SendFundsFormStyles', () => () => ({}));
jest.mock('./SchedulePaymentStyles', () => () => ({}));
jest.mock('components/DatePicker', () => () => null);
jest.mock('components/ModalAddressPoisoningWarning', () => () => null);
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: ({children}) => children,
}));
jest.mock('react-native-paper', () => ({TextInput: () => null}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const PAYMENT = {
  id: 'payment-1',
  chain: 'ripple',
  asset: {symbol: 'XRP'},
  recipientAddress: 'rSaved',
  amount: 5,
  scheduledAt: Date.now() + 86400000,
};
const SCANNED = {qrAddress: 'rScanned', newDateToString: 'now'};

const open = async (...paramsList) => {
  const navigation = {setOptions: jest.fn(), popTo: jest.fn()};
  const page = params => (
    <SchedulePayment navigation={navigation} route={{params}} />
  );
  const [first, ...later] = paramsList;
  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(page(first));
  });
  for (const params of later) {
    await act(async () => renderer.update(page(params)));
  }
  return navigation.setOptions.mock.lastCall[0].title;
};
const submit = async () => {
  await act(async () => mockForm.formik.setFieldValue('toAddress', 'rTyped'));
  await act(async () => mockForm.formik.submitForm());
  return submitScheduledPayment.mock.lastCall[0].editingPayment;
};

it('still edits the same payment after a code was scanned', async () => {
  const title = await open({scheduledPayment: PAYMENT}, SCANNED);
  expect(title).toBe('Edit Scheduled Payment');
  expect(mockForm.coin).toBe(XRP);
  expect(await submit()).toBe(PAYMENT);
});

it('makes a new payment when it was opened for one', async () => {
  const title = await open(undefined, SCANNED);
  expect(title).toBe('Schedule Payment');
  expect(mockForm.coin).toBe(mockOpenCoin);
  expect(await submit()).toBeUndefined();
});

it('never edits a payment in another coin than its own', async () => {
  submitScheduledPayment.mockClear();
  await open({scheduledPayment: {...PAYMENT, asset: {symbol: 'USDT'}}});
  // The coin was switched off: not the open coin, whose amount would be saved
  // as USDT.
  expect(mockForm.coin).toBeUndefined();
  await act(async () => mockForm.formik.submitForm());
  expect(submitScheduledPayment).not.toHaveBeenCalled();
});
