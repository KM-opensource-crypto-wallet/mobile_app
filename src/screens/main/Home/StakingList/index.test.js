/**
 * Frozen TRX on the phone: it can be unfrozen without a vote, and the form
 * offers the amount frozen for the chosen kind.
 *
 *   npx jest src/screens/main/Home/StakingList
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {press, render, texts} from 'components/WalletConnectRequest/testUtils';
import DokDropdown from 'components/DokDropdown';
import {calculateEstimateFee} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import StakingList from 'screens/main/Home/StakingList';
import WithdrawStaking from 'screens/main/Home/WithdrawStaking';

const mockCoin = {
  chain_name: 'tron',
  symbol: 'TRX',
  address: 'Tme',
  decimal: 6,
  totalAmount: '3',
  energyBalance: '500',
  bandwidthBalance: '20',
  currencyRate: '0.1',
  staking: [],
  stakingInfo: [],
};
const mockUsdc = {
  chain_name: 'ethereum',
  symbol: 'USDC',
  type: 'token',
  address: '0xme',
  decimal: 6,
  currencyRate: '1',
  staking: ['Maple', 'Aave'].map(name => ({
    stakedAmount: '5',
    validatorInfo: {name},
  })),
};
let mockOpenCoin = mockCoin;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => () => ({unwrap: async () => {}}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: () => mockOpenCoin}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  refreshCurrentCoin: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/redux/staking/stakingSlice', () => ({
  setSelectedVotes: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({
    calculateEstimateFee: jest.fn(),
    updateCurrentTransferData: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/exchange/exchangeSlice',
  () => ({setExchangeSuccess: jest.fn()}),
);
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: 'ScrollView',
}));
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'SafeArea'}));
jest.mock('components/StakingItem', () => 'StakingItem');
jest.mock('components/DokDropdown', () => 'Dropdown');
jest.mock('components/Loading', () => 'Loading');

const navigation = {navigate: jest.fn(), setOptions: jest.fn()};
const openUnstaking = async () => {
  const list = render(<StakingList navigation={navigation} />);
  await act(async () => {});
  press(list, 'Unstaking');
  const [screen, params] = navigation.navigate.mock.lastCall;
  expect(screen).toBe('WithdrawStaking');
  return render(<WithdrawStaking navigation={navigation} route={{params}} />);
};
const type = (form, amount) =>
  act(() =>
    form.root
      .findAllByType('TextInput')
      .find(({props}) => props.name === 'amount')
      .props.onChangeText(amount),
  );

it('unfreezes TRX that was frozen without a vote', async () => {
  const form = await openUnstaking();
  type(form, '400');
  press(form, 'Next');
  expect(calculateEstimateFee).toHaveBeenCalledWith(
    expect.objectContaining({
      amount: '400',
      isDeactivateStaking: true,
      resourceType: 'ENERGY',
    }),
  );
});

it('never takes more than is frozen for the chosen kind', async () => {
  const form = await openUnstaking();
  const tooMuch = 'Amount is greater than available amount';
  expect(texts(form)).toContain('500');
  type(form, '400');
  expect(texts(form)).not.toContain(tooMuch);

  const {data, onChangeValue} = form.root.findByType(DokDropdown).props;
  act(() => onChangeValue(data.find(({value}) => value === 'BANDWIDTH')));
  expect(texts(form)).toContain('20');
  type(form, '400');
  expect(texts(form)).toContain(tooMuch);
});

it.each([
  ['Maple', true],
  ['Aave', false],
])('says when %s pays out an unstaking later', (name, isLater) => {
  mockOpenCoin = mockUsdc;
  const selectedStake = mockUsdc.staking.find(
    ({validatorInfo}) => validatorInfo.name === name,
  );
  const form = render(
    <WithdrawStaking
      navigation={navigation}
      route={{params: {isDeactivateStaking: true, selectedStake}}}
    />,
  );
  mockOpenCoin = mockCoin;
  expect(texts(form).some(text => text.includes('pays this out later'))).toBe(
    isLater,
  );
});
