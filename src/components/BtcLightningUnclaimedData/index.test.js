/**
 * A deposit that its fee would use up cannot be approved.
 *
 *   npx jest src/components/BtcLightningUnclaimedData
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {BtcLightningUnclaimedData} from 'components/BtcLightningUnclaimedData';

let mockDeposits = [];
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: () => ({listOfUnClaimedDeposits: mockDeposits})}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  handleUnclaimedData: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/config/config', () => ({config: {}}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  getCustomizePublicAddress: value => value,
}));
jest.mock('components/ModalConfirmTransaction', () => () => null);
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const render = deposits => {
  mockDeposits = deposits;
  let tree;
  act(() => {
    tree = TestRenderer.create(<BtcLightningUnclaimedData />);
  });
  const texts = tree.root
    .findAllByType(Text)
    .map(node => [node.props.children].flat().join(''));
  return {
    isTooSmallShown: texts.some(text => text.includes('Too small to claim')),
    isApproveDisabled: !!tree.root.findByType(TouchableOpacity).props.disabled,
  };
};

it.each([
  ['0.00004700', false],
  ['0', true],
  ['-0.00000120', true],
])('receives %s: blocked %s', (receivedAmount, isBlocked) => {
  expect(
    render([
      {txid: 'a', vout: 0, amount: '0.00005', fees: '0', receivedAmount},
    ]),
  ).toEqual({isTooSmallShown: isBlocked, isApproveDisabled: isBlocked});
});
