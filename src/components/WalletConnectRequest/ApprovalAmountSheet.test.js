/**
 * The approval amount sheet: the site's amount or a custom one, the error
 * under the input, Save only without an error, and the note for signatures.
 *
 *   npx jest src/components/WalletConnectRequest
 */
import React from 'react';
import {TextInput, TouchableOpacity} from 'react-native';
import {act} from 'react-test-renderer';
import ApprovalAmountSheet from 'components/WalletConnectRequest/ApprovalAmountSheet';
import {press, render, texts} from 'components/WalletConnectRequest/testUtils';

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
  siteAmount: 'Unlimited',
  symbol: 'USDT',
  balance: '12.5',
  choice: 'site',
  customText: '',
  error: null,
  isSignature: false,
  onChoose: jest.fn(),
  onChangeCustomText: jest.fn(),
  onSave: jest.fn(),
};
const saveButton = sheet =>
  sheet.root
    .findAllByType(TouchableOpacity)
    .find(node => texts({root: node}).includes('Save'));

describe('ApprovalAmountSheet', () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows the site's amount and the two choices", () => {
    const sheet = render(<ApprovalAmountSheet {...base} />);
    expect(texts(sheet)).toEqual(
      expect.arrayContaining([
        'Approval amount',
        'Requested by site',
        'Unlimited',
        'Custom amount',
        'Save',
      ]),
    );
    expect(sheet.root.findAllByType(TextInput)).toHaveLength(0);
    press(sheet, 'Custom amount');
    expect(base.onChoose).toHaveBeenCalledWith('custom');
  });

  it('takes a custom amount in token units, with the balance', () => {
    const sheet = render(
      <ApprovalAmountSheet {...base} choice="custom" customText="5" />,
    );
    const input = sheet.root.findByType(TextInput);
    expect(input.props.value).toBe('5');
    expect(texts(sheet)).toEqual(
      expect.arrayContaining(['USDT', 'Your balance: 12.5 USDT']),
    );
    act(() => input.props.onChangeText('7'));
    expect(base.onChangeCustomText).toHaveBeenCalledWith('7');
    press(sheet, 'Save');
    expect(base.onSave).toHaveBeenCalledTimes(1);
  });

  it('shows the error and keeps Save disabled', () => {
    const sheet = render(
      <ApprovalAmountSheet
        {...base}
        choice="custom"
        error="Enter an amount above 0."
      />,
    );
    expect(texts(sheet)).toContain('Enter an amount above 0.');
    expect(saveButton(sheet).props.disabled).toBe(true);
  });

  it('hides the balance when it is not known', () => {
    const sheet = render(
      <ApprovalAmountSheet {...base} choice="custom" balance={null} />,
    );
    expect(texts(sheet).join(' ')).not.toContain('Your balance');
  });

  it('warns that a site may refuse a changed signature amount', () => {
    const note =
      "The site may not accept a changed amount. If it fails, try again with the site's amount.";
    expect(texts(render(<ApprovalAmountSheet {...base} />))).not.toContain(
      note,
    );
    expect(
      texts(render(<ApprovalAmountSheet {...base} isSignature />)),
    ).toContain(note);
  });
});
