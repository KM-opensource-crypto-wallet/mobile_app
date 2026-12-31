/**
 * The confirm screen keeps asking for the fee: also when the first answer
 * failed, never while the user types a fee of their own or the password.
 *
 *   npx jest src/screens/main/Home/Transfer
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {BATCH_PERMISSION_NOTE} from 'dok-wallet-blockchain-networks/helper/evmTxReview';
import {calculateEstimateFee} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import {getOrderForm} from 'dok-wallet-blockchain-networks/helper/orderFunds';
import {sendFunds} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import Transfer from './index';

const mockState = {};
const mockFeesType = {current: 'recommended'};
let mockConfirm;

jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => action => action,
  useStore: () => ({getState: () => mockState}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector',
  () => ({
    getTransferData: () => mockState.transferData,
    getTransferDataCustomError: () => mockState.customError,
    getTransferDataFeeSuccess: () => mockState.success,
    getTransferDataLoading: () => mockState.isLoading,
    getTransferDataSubmitting: () => false,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({
    calculateEstimateFee: jest.fn(() => ({unwrap: async () => null})),
    fetchTokenTransferFee: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    getBalanceForNativeCoin: () => '5',
    getCurrentWalletPhrase: () => 'phrase',
    getFailedTransaction: () => null,
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  sendFunds: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice',
  () => ({}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/sellCrypto/sellCryptoSelectors',
  () => ({getSellCryptoRequestDetails: () => null}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/exchange/exchangeSelectors',
  () => ({
    getExchange: () => mockState.exchange ?? null,
    selectExchangeAmountFrom: () => null,
    selectExchangeAmountTo: () => null,
    selectExchangeFromAsset: () => mockState.fromAsset ?? null,
    selectExchangeFromWallet: () => null,
    selectExchangeLoading: () => false,
    selectExchangeToAddress: () => null,
    selectExchangeToAsset: () => null,
    selectExchangeToName: () => null,
    selectSelectedExchangeChain: () => null,
  }),
);
jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({}));
jest.mock('hooks/useAdvancedFees', () => () => ({
  sheetProps: {},
  feesOptions: [],
  selectedFeesTypeRef: mockFeesType,
  isCustomFeesValid: true,
}));
jest.mock('components/ModalConfirmTransaction', () => props => {
  mockConfirm = props;
  return null;
});
jest.mock('components/AdvancedFeesSheet', () => () => 'the fee sheet');
jest.mock('components/Spinner', () => () => null);
jest.mock('components/Loading', () => () => null);
jest.mock('components/ValidatorItem', () => () => null);
jest.mock('components/BatchTransactionItem', () => () => null);
jest.mock('components/DuplicateTransactionModal', () => () => null);
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: ({children}) => children,
}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: ({children}) => children,
}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('assets/images/icons/keyboard-arrow-right.svg', () => () => null);
jest.mock('assets/images/icons/S-curved.svg', () => () => null);
jest.mock('utils/common', () => ({handleTransferRedirect: jest.fn()}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/dimensions', () => ({
  IS_ANDROID: false,
  SCREEN_WIDTH: 400,
  useFloatingHeight: () => 800,
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const TICK = 10000;
let screen;
const page = fromScreen => (
  <Transfer
    navigation={{setOptions: jest.fn(), navigate: jest.fn()}}
    route={{
      params: {
        fromScreen,
        redirect_url: mockState.redirect_url,
        isStakingRewards: mockState.isStakingRewards,
        isDeactivateStaking: mockState.isDeactivateStaking,
      },
    }}
  />
);
const open = async (state, fromScreen = 'SendFunds') => {
  Object.assign(
    mockState,
    {
      transferData: {
        currentCoin: {
          symbol: 'ETH',
          chain_name: 'ethereum',
          address: '0xme',
          currencyRate: '2000',
        },
        amount: '2',
        transactionFee: '0.1',
        toAddress: '0xto',
        ...(fromScreen === 'Exchange' && {
          orderForm: getOrderForm(state.exchange),
        }),
      },
      exchange: null,
      success: false,
      isLoading: false,
      customError: null,
      isStakingRewards: false,
      isDeactivateStaking: false,
      redirect_url: undefined,
    },
    state,
  );
  await act(async () => {
    screen = TestRenderer.create(page(fromScreen));
  });
};
const change = async (state, fromScreen = 'SendFunds') => {
  Object.assign(mockState, state);
  await act(async () => screen.update(page(fromScreen)));
};
const confirm = () =>
  screen.root
    .findAllByType(TouchableOpacity)
    .find(({props}) => 'disabled' in props);
const wait = ms => act(async () => jest.advanceTimersByTime(ms));
const texts = () =>
  screen.root.findAllByType(Text).map(node => [node.props.children].join(''));

beforeEach(() => {
  jest.useFakeTimers();
  mockFeesType.current = 'recommended';
  calculateEstimateFee.mockClear();
});
afterEach(() => {
  act(() => screen.unmount());
  jest.useRealTimers();
});

it('asks for the fee again and again, without a toast for each failure', async () => {
  await open({success: true});
  await wait(TICK);
  expect(calculateEstimateFee).toHaveBeenCalledTimes(1);
  expect(calculateEstimateFee.mock.lastCall[0]).toMatchObject({
    amount: '2',
    isRefresh: true,
  });
  await wait(TICK);
  expect(calculateEstimateFee).toHaveBeenCalledTimes(2);
});

it('asks again when the first answer failed, and opens when one comes', async () => {
  await open({isLoading: true});
  await wait(TICK);
  expect(calculateEstimateFee).not.toHaveBeenCalled();
  await change({isLoading: false, customError: 'No answer from the network'});
  await wait(TICK);
  expect(calculateEstimateFee).toHaveBeenCalledTimes(1);
  await change({success: true, customError: null});
  expect(texts()).toContain('-2 ETH');
});

// A fee picked over the error would bring Confirm back with the old fee.
it('closes the fee sheet when the estimate failed', async () => {
  const isSheetThere = () =>
    JSON.stringify(screen.toJSON()).includes('the fee sheet');
  await open({success: true});
  expect(isSheetThere()).toBe(true);
  await change({success: false, customError: 'Insufficient balance'});
  expect(isSheetThere()).toBe(false);
  await change({success: true, customError: null});
  expect(isSheetThere()).toBe(true);
});

it('stays open when an answer is dropped because a newer one was asked', async () => {
  await open({success: true});
  // The mocked thunk answers null, as a dropped one does.
  await wait(TICK);
  expect(texts()).toContain('-2 ETH');
});

// COMP for staked USDC: it comes in, and the rate of USDC says nothing about it.
it('shows a reward as an income in its own coin', async () => {
  await open({success: true, isStakingRewards: true}, 'Staking');
  await change(
    {
      transferData: {
        ...mockState.transferData,
        fiatEstimateFee: '1',
        rewardSymbol: 'COMP',
      },
    },
    'Staking',
  );
  expect(texts()).toEqual(expect.arrayContaining(['+2 COMP', 'COMP']));
  expect(texts().filter(text => /\d\.00$/.test(text))).toEqual(['$1.00']);
});

it('does not count the coins that come back as a cost', async () => {
  await open({success: true, isDeactivateStaking: true}, 'Staking');
  await change(
    {transferData: {...mockState.transferData, fiatEstimateFee: '1'}},
    'Staking',
  );
  expect(texts()).toContain('+2 ETH');
  expect(texts().filter(text => /\d\.00$/.test(text))).toEqual([
    '$,4000.00',
    '$1.00',
  ]);
});

it('says what a batch switches on, and only a batch', async () => {
  await open({success: true}, 'BatchTransaction');
  expect(texts()).toContain(BATCH_PERMISSION_NOTE);
  act(() => screen.unmount());
  await open({success: true});
  expect(texts()).not.toContain(BATCH_PERMISSION_NOTE);
});

it('does not ask for a payment that was refused before this screen', async () => {
  await open({transferData: {}, customError: 'The wallet is gone'});
  await wait(3 * TICK);
  expect(calculateEstimateFee).not.toHaveBeenCalled();
});

it('asks once for a vote', async () => {
  await open({success: false}, 'VoteStaking');
  await wait(3 * TICK);
  expect(calculateEstimateFee).not.toHaveBeenCalled();
});

it.each([
  ['goes on after the password window closes', 'recommended', 1],
  ['stays quiet with a fee of the user', 'custom', 0],
])('%s', async (_, feesType, asked) => {
  await open({success: true});
  mockFeesType.current = feesType;
  await act(async () => mockConfirm.hideModal());
  await wait(TICK);
  expect(calculateEstimateFee).toHaveBeenCalledTimes(asked);
});

it('stays quiet with a fee of the user after a send that did not go out', async () => {
  await open({success: true});
  mockFeesType.current = 'custom';
  // Nothing was confirmed on this screen, so the send stops before it starts.
  await act(async () => {
    const done = mockConfirm.onSuccess();
    jest.advanceTimersByTime(300);
    await done;
  });
  await wait(TICK);
  expect(calculateEstimateFee).not.toHaveBeenCalled();
});

it.each([
  ['a site waits for', 'https://shop.test/paid', true],
  ['nobody waits for', undefined, false],
])('marks a payment that %s', async (_, redirect_url, isForSite) => {
  sendFunds.mockReturnValue({unwrap: async () => undefined});
  await open({success: true, redirect_url});
  await act(async () => confirm().props.onPress());
  await act(async () => {
    const done = mockConfirm.onSuccess();
    jest.advanceTimersByTime(300);
    await done;
  });
  expect(sendFunds).toHaveBeenLastCalledWith(
    expect.objectContaining({to: '0xto', isForSite}),
  );
});

it('counts the coins of a sale in the total, not only the fee', async () => {
  await open({success: true}, 'SellCrypto');
  mockState.transferData = {
    ...mockState.transferData,
    fiatEstimateFee: '1',
  };
  await change({}, 'SellCrypto');
  expect(texts().join('\n')).toContain('4001.00');
});

it('offers no payment when a wallet of the swap was hidden meanwhile', async () => {
  const closed = 'The swap was closed';
  const fromAsset = {symbol: 'ETH', chain_display_name: 'Ethereum'};
  await open({success: true, fromAsset}, 'Exchange');
  expect(texts().join('\n')).not.toContain(closed);
  expect(confirm().props.disabled).toBe(false);
  await change({fromAsset: null}, 'Exchange');
  expect(texts().join('\n')).toContain(closed);
  expect(texts().join('\n')).not.toContain('undefined');
  expect(confirm().props.disabled).toBe(true);
});

// A payment link, opened over this page and left again.
it('offers no payment for a swap once another payment was opened over it', async () => {
  const problem = 'The swap was changed after this order was made.';
  await open({success: true, fromAsset: {symbol: 'ETH'}}, 'Exchange');
  expect(texts().join('\n')).not.toContain(problem);
  expect(confirm().props.disabled).toBe(false);
  const {orderForm, ...payment} = mockState.transferData;
  await change({transferData: {...payment, toAddress: '0xother'}}, 'Exchange');
  expect(texts().join('\n')).toContain(problem);
  expect(confirm().props.disabled).toBe(true);
  // The page of that payment itself, until a swap takes its place.
  await change({}, 'SendFunds');
  expect(confirm().props.disabled).toBe(false);
  await change({transferData: {...payment, orderForm}}, 'SendFunds');
  expect(confirm().props.disabled).toBe(true);
});

it('keeps the form when a swap does not fit, so that the fee can be lowered', async () => {
  const problem = 'You can send up to 1.9 ETH.';
  const orderFunds = {balance: '2', symbol: 'ETH'};
  await open({success: true}, 'SellCrypto');
  mockState.transferData = {...mockState.transferData, orderFunds};
  await change({}, 'SellCrypto');
  expect(texts().join('\n')).toContain(problem);
  expect(confirm().props.disabled).toBe(true);
  mockState.transferData = {...mockState.transferData, amount: '1.9'};
  await change({}, 'SellCrypto');
  expect(texts().join('\n')).not.toContain(problem);
  expect(confirm().props.disabled).toBe(false);
});

it('says when a swap has no minimum, and only for a swap', async () => {
  const note = 'The provider sets no minimum for this swap.';
  await open({success: true}, 'Exchange');
  expect(texts().join('\n')).not.toContain(note);
  const {transferData} = mockState;
  await change(
    {transferData: {...transferData, hasNoSwapMinimum: true}},
    'Exchange',
  );
  expect(texts().join('\n')).toContain(note);
  await change({}, 'SendFunds');
  expect(texts().join('\n')).not.toContain(note);
});

it('offers no payment below the smallest one, also when the fee took the rest', async () => {
  const problem = 'The smallest payment this wallet sends is 0.00000546 BTC.';
  await open({success: true});
  const bitcoin = {
    ...mockState.transferData,
    currentCoin: {
      ...mockState.transferData.currentCoin,
      chain_name: 'bitcoin',
      symbol: 'BTC',
      decimal: 8,
    },
  };
  for (const amount of ['0', '0.000001']) {
    await change({transferData: {...bitcoin, amount}}, 'SendFunds');
    expect(texts().join('\n')).toContain(problem);
    expect(confirm().props.disabled).toBe(true);
  }
  await change({transferData: {...bitcoin, amount: '0.0001'}}, 'SendFunds');
  expect(texts().join('\n')).not.toContain(problem);
  expect(confirm().props.disabled).toBe(false);
});
