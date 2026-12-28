/**
 * The Speed up / Cancel screen: each button waits for the quote whose gas
 * limit and fee caps get signed.
 *
 *   npx jest src/screens/main/Home/UpdateTransaction
 */
import React from 'react';
import {
  findText,
  render,
  texts,
} from 'components/WalletConnectRequest/testUtils';
import {act} from 'react-test-renderer';
import {fetchTransactionData} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import UpdateTransaction from 'screens/main/Home/UpdateTransaction';

let mockData;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentCoin: () => ({
      chain_name: 'ethereum',
      chain_symbol: 'ETH',
      symbol: 'ETH',
      name: 'Ethereum',
    }),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector',
  () => ({getUpdateTransactionData: () => mockData}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({
    fetchTransactionData: jest.fn(),
    resetUpdateTransactionData: jest.fn(),
  }),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  sendPendingTransactions: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  getCustomizePublicAddress: value => value,
  isCustomAddressNotSupportedChain: () => true,
}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('@react-navigation/native', () => ({useNavigation: () => ({})}));
jest.mock('assets/images/icons/exclamationcircle.svg', () => 'Svg');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'TextInput',
);
jest.mock('components/Loading', () => 'Loading');
jest.mock('components/Spinner', () => 'Spinner');
jest.mock('components/ModalConfirmTransaction', () => 'ConfirmModal');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'View'}));

const QUOTED = {gasLimit: '21000', maxFeePerGas: '5'};
const fetched = change => ({
  isLoading: false,
  success: true,
  // A payment the app signed itself: no receiver check is asked.
  transactionData: {
    amount: '1',
    from: '0x2222',
    to: '0x1111',
    extraPendingTransactionData: {isLocallyVerified: true},
  },
  cancelFee: '0.001',
  speedUpFee: '0.002',
  cancelQuoted: QUOTED,
  speedUpQuoted: QUOTED,
  ...change,
});

const button = (renderer, title) => {
  let node = findText(renderer, title);
  while (node && typeof node.props.onPress !== 'function') {
    node = node.parent;
  }
  return node;
};
const disabled = change => {
  mockData = fetched(change);
  const renderer = render(<UpdateTransaction />);
  return {
    cancel: !!button(renderer, 'Cancel transaction').props.disabled,
    speedUp: !!button(renderer, 'Speed up transaction').props.disabled,
  };
};

describe('UpdateTransaction buttons', () => {
  it('are enabled once both quotes and their caps are in', () => {
    expect(disabled()).toEqual({cancel: false, speedUp: false});
  });

  it('keep Cancel disabled without the caps of its quote', () => {
    expect(disabled({cancelQuoted: null}).cancel).toBe(true);
  });

  it('keep Speed up disabled without the caps of its quote', () => {
    expect(disabled({speedUpQuoted: null}).speedUp).toBe(true);
  });

  it('are not offered when the quote failed', () => {
    mockData = fetched({
      success: false,
      error: 'nodes down',
      cancelFee: null,
      speedUpFee: null,
      cancelQuoted: null,
      speedUpQuoted: null,
    });
    const renderer = render(<UpdateTransaction />);
    expect(findText(renderer, 'Cancel transaction')).toBeUndefined();
    expect(findText(renderer, 'Speed up transaction')).toBeUndefined();
  });
});

describe('the hash typed by hand', () => {
  const HASH = '0x' + 'ab'.repeat(32);
  const type = async text => {
    mockData = {};
    const renderer = render(<UpdateTransaction />);
    const field = () => renderer.root.findByType('TextInput').props;
    await act(async () => field().onChangeText(text));
    await act(async () => field().onBlur({target: {name: 'tx'}}));
    return renderer;
  };

  it('says what is wrong with it', async () => {
    const renderer = await type('0x123');
    expect(texts(renderer).join()).toContain('This is not a transaction hash');
  });

  it('shows no problem with a right one', async () => {
    const renderer = await type(HASH);
    expect(texts(renderer).join()).not.toContain('not a transaction hash');
    expect(fetchTransactionData).not.toHaveBeenCalled();
  });
});
