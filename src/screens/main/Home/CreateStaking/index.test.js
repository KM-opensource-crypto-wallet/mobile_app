/**
 * Staking a token: whether the pool may take it is asked first.
 *
 *   npx jest src/screens/main/Home/CreateStaking
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {Formik} from 'formik';
import {render} from 'components/WalletConnectRequest/testUtils';
import {showToast} from 'utils/toast';
import {MainNavigation} from 'utils/navigation';
import CreateStaking from 'screens/main/Home/CreateStaking';

const mockCoin = {
  chain_name: 'ethereum',
  symbol: 'USDC',
  contractAddress: '0xa0b8',
  decimal: 6,
  totalAmount: '10',
  currencyRate: '1',
};
let mockAllowance;
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => action => ({
    unwrap: async () => action === 'allowance' && mockAllowance(),
  }),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: () => mockCoin}),
);
jest.mock('dok-wallet-blockchain-networks/redux/staking/stakingSlice', () => ({
  fetchStakingAllowance: () => 'allowance',
  fetchValidatorByChain: jest.fn(),
  setStakingLoading: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/staking/stakingSelectors',
  () => ({
    getStakingLoading: () => false,
    getStakingAllowanceLoading: () => false,
    getStakingValidatorsByChain: () => [],
  }),
);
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
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/validationSchema', () => ({
  getValidationSchemaForCreateStaking: () => undefined,
}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: 'ScrollView',
}));
jest.mock('components/DokDropdown', () => 'Dropdown');
jest.mock('components/ValidatorOptionItem', () => 'Option');
jest.mock('components/Loading', () => 'Loading');
jest.mock('components/AllowanceInfoSheet', () => 'AllowanceInfoSheet');

it('does not stay silent when the approval could not be checked', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockAllowance = async () => {
    throw new Error('offline');
  };
  const navigation = {navigate: jest.fn()};
  const {root} = render(<CreateStaking navigation={navigation} />);
  await act(() => root.findByType(Formik).props.onSubmit({amount: '1'}));
  expect(showToast).toHaveBeenCalledWith(
    expect.objectContaining({title: 'Could not check the approval'}),
  );
  expect(navigation.navigate).not.toHaveBeenCalled();
});

it.each([
  ['Login', 0],
  ['CreateStaking', 1],
])('opens the payment from its page only: %s', async (route, opened) => {
  mockAllowance = async () => {
    MainNavigation.setNavigationObject({
      getCurrentRoute: () => ({name: route}),
    });
    return {isApproved: true};
  };
  const navigation = {navigate: jest.fn()};
  const {root} = render(<CreateStaking navigation={navigation} />);
  await act(() => root.findByType(Formik).props.onSubmit({amount: '1'}));
  expect(navigation.navigate).toHaveBeenCalledTimes(opened);
});
