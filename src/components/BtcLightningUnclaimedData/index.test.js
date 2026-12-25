/**
 * A deposit that its fee would use up cannot be approved.
 *
 *   npx jest src/components/BtcLightningUnclaimedData
 */
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {BtcLightningUnclaimedData} from 'components/BtcLightningUnclaimedData';

let mockDeposits = [];
let mockIsWindowOpen = false;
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
jest.mock('components/ModalConfirmTransaction', () => ({visible}) => {
  mockIsWindowOpen = mockIsWindowOpen || visible;
  return null;
});
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

let tree;
afterEach(() => act(() => tree.unmount()));

const render = deposits => {
  mockDeposits = deposits;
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

describe('while the password for one deposit is asked', () => {
  const first = {
    txid: 'a',
    vout: 0,
    amount: '0.00005',
    fees: '0',
    receivedAmount: '0.00004',
  };
  const second = {...first, txid: 'b'};
  const show = deposits => {
    mockDeposits = deposits;
    mockIsWindowOpen = false;
    act(() => tree.update(<BtcLightningUnclaimedData />));
  };
  const askForFirst = () => {
    mockDeposits = [first, second];
    act(() => {
      tree = TestRenderer.create(<BtcLightningUnclaimedData />);
    });
    const [approveFirst] = tree.root
      .findAllByType(TouchableOpacity)
      .filter(button =>
        button
          .findAllByType(Text)
          .some(text => text.props.children === 'Approve'),
      );
    act(() => approveFirst.props.onPress());
    expect(mockIsWindowOpen).toBe(true);
  };

  it.each([
    ['was gone', [second]],
    ['was too small', [{...first, receivedAmount: '0'}, second]],
  ])('does not open again by itself for a deposit that %s', (_, meanwhile) => {
    askForFirst();
    show(meanwhile);
    show([first, second]);
    expect(mockIsWindowOpen).toBe(false);
  });

  it.each([
    ['stays open for the same deposit', [second, first], true],
    ['closes when the deposit is gone', [second], false],
    [
      'closes when the fee now uses the deposit up',
      [{...first, receivedAmount: '0'}, second],
      false,
    ],
  ])('%s', (_, depositsNow, isOpen) => {
    askForFirst();
    show(depositsNow);
    expect(mockIsWindowOpen).toBe(isOpen);
  });
});
