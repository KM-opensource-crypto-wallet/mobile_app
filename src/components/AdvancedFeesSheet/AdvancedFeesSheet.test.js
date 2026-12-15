/**
 * The Advanced sheet's optional WalletConnect parts (gas limit, nonce
 * placeholder, Save with onDone, the error above it). Without them the
 * sheet stays as the Transfer screen uses it.
 *
 *   npx jest src/components/AdvancedFeesSheet
 */
import React from 'react';
import {TextInput, TouchableOpacity} from 'react-native';
import {act} from 'react-test-renderer';
import AdvancedFeesSheet from 'components/AdvancedFeesSheet';
import {render, texts} from 'components/WalletConnectRequest/testUtils';

jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const {ScrollView, TextInput: Input} = require('react-native');
  return {BottomSheetScrollView: ScrollView, BottomSheetTextInput: Input};
});
jest.mock(
  'components/BottomSheet',
  () =>
    ({children}) =>
      children,
);

const base = {
  feesOptions: [{title: 'Recommended', gasPrice: '3'}],
  selectedFeesType: 'recommended',
  customFees: '',
  customNonce: '',
  gasCurrency: 'Gwei',
  onSelectFeesType: jest.fn(),
  onChangeCustomFees: jest.fn(),
  onChangeCustomNonce: jest.fn(),
  chainName: 'ethereum',
};
const inputs = card => card.root.findAllByType(TextInput);
const button = (card, label) =>
  card.root
    .findAllByType(TouchableOpacity)
    .find(node => texts({root: node}).includes(label));

describe('AdvancedFeesSheet', () => {
  it('is unchanged without the WalletConnect props', () => {
    const card = render(<AdvancedFeesSheet {...base} />);
    expect(texts(card)).toContain('Done');
    expect(texts(card)).not.toContain('Gas Limit');
    expect(inputs(card).map(node => node.props.placeholder)).toEqual([
      'Enter nonce value',
    ]);
  });

  it('adds the gas limit, the nonce placeholder and Save', () => {
    const onChangeCustomGasLimit = jest.fn();
    const onDone = jest.fn();
    const card = render(
      <AdvancedFeesSheet
        {...base}
        showGasLimit
        customGasLimit=""
        onChangeCustomGasLimit={onChangeCustomGasLimit}
        gasLimitPlaceholder="21000"
        noncePlaceholder="4"
        doneLabel="Save"
        onDone={onDone}
      />,
    );
    expect(texts(card)).toEqual(expect.arrayContaining(['Gas Limit', 'Save']));
    const placeholders = inputs(card).map(node => node.props.placeholder);
    expect(placeholders).toEqual(expect.arrayContaining(['21000', '4']));
    act(() => {
      inputs(card)
        .find(node => node.props.placeholder === '21000')
        .props.onChangeText('60000');
    });
    expect(onChangeCustomGasLimit).toHaveBeenCalledWith('60000');
    act(() => {
      button(card, 'Save').props.onPress();
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows the error above Save and keeps Save disabled', () => {
    const card = render(
      <AdvancedFeesSheet
        {...base}
        showGasLimit
        customGasLimit="20000"
        onChangeCustomGasLimit={jest.fn()}
        doneLabel="Save"
        onDone={jest.fn()}
        customFeesError="Gas limit must be between 21,000 and 30,000,000"
      />,
    );
    expect(texts(card)).toContain(
      'Gas limit must be between 21,000 and 30,000,000',
    );
    expect(button(card, 'Save').props.disabled).toBe(true);
  });
});
