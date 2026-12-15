/**
 * Assets card of the WalletConnect request screen: balance changes from the
 * preview, or what the request sends while the preview loads, is not
 * available or failed, with Try again after a failure.
 *
 *   npx jest src/components/WalletConnectRequest
 */
import React from 'react';
import AssetsCard from 'components/WalletConnectRequest/AssetsCard';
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

const usdtOut = {
  direction: 'out',
  amount: '2',
  symbol: 'USDT',
  name: 'Tether USD',
  icon: 'usdt.png',
  fiat: '$2.00',
  verified: true,
  isNft: false,
};
const bnbIn = {
  direction: 'in',
  amount: '0.004646',
  symbol: 'BNB',
  name: 'BNB',
  icon: 'bnb.png',
  fiat: '$2.79',
  verified: true,
  isNft: false,
};
const assets = extra => ({
  state: 'ready',
  items: [],
  totalFiat: null,
  note: null,
  simulated: true,
  canRetry: false,
  ...extra,
});

describe('AssetsCard', () => {
  it.each([
    ['loading', 'Checking what this transaction does…'],
    ['unavailable', 'Preview not available on this network.'],
    ['failed', 'Preview not available right now.'],
  ])('shows the note while the preview is %s', (state, note) => {
    const card = render(
      <AssetsCard
        assets={assets({state, note, simulated: false})}
        onRetry={jest.fn()}
      />,
    );
    expect(texts(card)).toContain(note);
  });

  it('shows coins out with a minus and coins in with a plus', () => {
    const card = render(
      <AssetsCard
        assets={assets({items: [usdtOut, bnbIn], totalFiat: '+$0.79'})}
        onRetry={jest.fn()}
      />,
    );
    expect(texts(card)).toEqual(
      expect.arrayContaining([
        'Assets',
        '−2 USDT',
        'Tether USD',
        '+0.004646 BNB',
        '−$2.00',
        '+$2.79',
        'Balance change',
        '+$0.79',
      ]),
    );
    expect(flatStyle(findText(card, '+$2.79').props.style).color).toBe(
      theme.success,
    );
    expect(flatStyle(findText(card, '−$2.00').props.style).color).toBe(
      theme.error,
    );
  });

  it('has no Balance change total when an item has no price', () => {
    const card = render(
      <AssetsCard assets={assets({items: [usdtOut]})} onRetry={jest.fn()} />,
    );
    expect(texts(card)).not.toContain('Balance change');
  });

  it('shows what the request sends, greyed, under the note', () => {
    const note =
      'Preview not available on this network. From the request, not simulated. Other tokens may also move.';
    const card = render(
      <AssetsCard
        assets={assets({
          state: 'unavailable',
          items: [usdtOut],
          note,
          simulated: false,
        })}
        onRetry={jest.fn()}
      />,
    );
    const all = texts(card);
    expect(all).toEqual(expect.arrayContaining([note, '−2 USDT']));
    expect(all.indexOf(note)).toBeLessThan(all.indexOf('−2 USDT'));
    expect(flatStyle(findText(card, '−2 USDT').props.style).color).toBe(
      theme.gray,
    );
  });

  it('offers Try again after a failure', () => {
    const onRetry = jest.fn();
    expect(
      texts(render(<AssetsCard assets={assets()} onRetry={onRetry} />)),
    ).not.toContain('Try again');
    const card = render(
      <AssetsCard
        assets={assets({
          state: 'failed',
          note: 'Preview not available right now.',
          simulated: false,
          canRetry: true,
        })}
        onRetry={onRetry}
      />,
    );
    press(card, 'Try again');
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('marks a token the wallet does not know', () => {
    const card = render(
      <AssetsCard
        assets={assets({items: [{...bnbIn, symbol: 'USDT', verified: false}]})}
        onRetry={jest.fn()}
      />,
    );
    expect(texts(card)).toContain('Unverified');
  });

  it('says a token from our coin list is not in this wallet', () => {
    const card = render(
      <AssetsCard
        assets={assets({
          items: [{...usdtOut, fiat: null, verified: false, listed: true}],
        })}
        onRetry={jest.fn()}
      />,
    );
    expect(texts(card)).toContain('Not in this wallet');
    expect(texts(card)).not.toContain('Unverified');
  });

  it('draws nothing for a request with no assets', () => {
    const card = render(
      <AssetsCard assets={assets({state: 'none'})} onRetry={jest.fn()} />,
    );
    expect(card.toJSON()).toBeNull();
  });
});
