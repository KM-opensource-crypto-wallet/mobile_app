/**
 * Details card of the WalletConnect request screen: the first rows, the rest
 * behind Show more, danger amounts in the error colour, copy on tap.
 *
 *   npx jest src/components/WalletConnectRequest
 */
import React from 'react';
import Clipboard from '@react-native-clipboard/clipboard';
import DetailsCard from 'components/WalletConnectRequest/DetailsCard';
import {
  findText,
  flatStyle,
  press,
  render,
  texts,
  theme,
} from 'components/WalletConnectRequest/testUtils';

// ThemeContext reads the app variant from .env.
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('@d11/react-native-fast-image', () => 'FastImage');
jest.mock('react-native-vector-icons/Ionicons', () => 'Ionicons');
jest.mock(
  'react-native-vector-icons/MaterialCommunityIcons',
  () => 'MaterialCommunityIcons',
);
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));

const SPENDER = '0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af';
const details = {
  first: [
    {
      key: 'site',
      label: 'Site',
      kind: 'site',
      value: 'Uniswap',
      copy: 'https://app.uniswap.org',
    },
    {
      key: 'spender',
      label: 'Spender',
      kind: 'address',
      value: '0x66a9…A8Af',
      copy: SPENDER,
    },
    {
      key: 'amount',
      label: 'Amount',
      kind: 'amount',
      value: 'Unlimited',
      danger: true,
    },
  ],
  more: [
    {
      key: 'method',
      label: 'Method',
      kind: 'text',
      value: 'approve(address,uint256)',
    },
  ],
};

describe('DetailsCard', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the first rows, and the rest after Show more', () => {
    const card = render(<DetailsCard details={details} />);
    expect(texts(card)).toEqual(
      expect.arrayContaining(['Spender', 'Amount', 'Unlimited', 'Show more']),
    );
    expect(texts(card)).not.toContain('Method');
    press(card, 'Show more');
    expect(texts(card)).toEqual(
      expect.arrayContaining([
        'Method',
        'approve(address,uint256)',
        'Show less',
      ]),
    );
    press(card, 'Show less');
    expect(texts(card)).not.toContain('Method');
  });

  it('has no Show more when there is nothing more', () => {
    const card = render(<DetailsCard details={{...details, more: []}} />);
    expect(texts(card)).not.toContain('Show more');
  });

  it('shows a danger amount in the error colour', () => {
    const card = render(<DetailsCard details={details} />);
    expect(flatStyle(findText(card, 'Unlimited').props.style).color).toBe(
      theme.error,
    );
  });

  it('shows an address in full and copies it on tap', () => {
    const card = render(<DetailsCard details={details} />);
    expect(texts(card)).not.toContain('0x66a9…A8Af');
    press(card, SPENDER);
    expect(Clipboard.setString).toHaveBeenCalledWith(SPENDER);
  });

  it('shows the host the view model read, never the URL the site gave', () => {
    const site = {
      key: 'site',
      label: 'Site',
      kind: 'site',
      value: 'Uniswap',
      copy: 'https://app.uniswap.org@evil.example/x',
      host: 'evil.example',
      status: 'unknown',
    };
    const card = render(<DetailsCard details={{first: [site], more: []}} />);
    expect(texts(card)).toContain('evil.example');
    expect(texts(card).join(' ')).not.toContain('app.uniswap.org');
  });

  it('says Not verified for a site WalletConnect Verify did not confirm', () => {
    const site = status => ({
      key: 'site',
      label: 'Site',
      kind: 'site',
      value: 'Uniswap',
      copy: 'https://app.uniswap.org',
      host: 'app.uniswap.org',
      status,
    });
    const shown = status =>
      texts(
        render(<DetailsCard details={{first: [site(status)], more: []}} />),
      );
    expect(shown('unknown')).toContain('Not verified');
    expect(shown('mismatch')).toContain('Not verified');
    expect(shown('scam')).toContain('Not verified');
    expect(shown('verified')).not.toContain('Not verified');
  });

  it('names the card', () => {
    expect(texts(render(<DetailsCard details={details} />))).toContain(
      'Details',
    );
    expect(
      texts(render(<DetailsCard details={details} title="Call 2" />)),
    ).toContain('Call 2');
  });
});

// The approval amount the user may change: Edit opens the editor; a saved
// amount is tagged Edited.
describe('DetailsCard approval amount', () => {
  const amount = extra => ({
    key: 'amount',
    label: 'Amount',
    kind: 'amount',
    value: 'Unlimited',
    danger: true,
    edit: 'approval',
    ...extra,
  });
  const card = (row, props) =>
    render(<DetailsCard details={{first: [row], more: []}} {...props} />);

  it('shows Edit on an amount the user may change and opens the editor', () => {
    const onEditApproval = jest.fn();
    const shown = card(amount(), {onEditApproval});
    expect(texts(shown)).toContain('Edit');
    press(shown, 'Edit');
    expect(onEditApproval).toHaveBeenCalledTimes(1);
  });

  it('tags an amount the user changed', () => {
    const shown = card(amount({value: '5 USDT', danger: false, edited: true}), {
      onEditApproval: jest.fn(),
    });
    expect(texts(shown)).toEqual(
      expect.arrayContaining(['5 USDT', 'Edited', 'Edit']),
    );
  });

  it('offers no Edit without a handler or on other rows', () => {
    expect(texts(card(amount()))).not.toContain('Edit');
    expect(
      texts(card(amount({edit: undefined}), {onEditApproval: jest.fn()})),
    ).not.toContain('Edit');
  });
});
