/**
 * Only our own page ends a Sell Crypto form: its query holds the address and
 * amount to send.
 *
 *   npx jest src/utils/sellReturnUrl.test.js
 */
import {
  SELL_RETURN_HOST,
  readSellReturnUrl,
  sellReturnLinkData,
} from 'utils/sellReturnUrl';

const QUERY = '?depositWalletAddress=abc&baseCurrencyAmount=1.5';

describe('readSellReturnUrl', () => {
  it.each([
    'https://dokwallet.app/home/send/send-funds',
    'https://www.dokwallet.app/home/send/send-funds',
    'https://dokwallet.app',
    'HTTPS://DOKWALLET.APP/done',
    'https://app.dokwallet.com/home/send/send-funds',
    'https://www.app.dokwallet.com/home/send/send-funds',
    'HTTPS://APP.DOKWALLET.COM/done',
  ])('reads the query of our page: %s', url => {
    expect(readSellReturnUrl(`${url}${QUERY}`)).toEqual({
      depositWalletAddress: 'abc',
      baseCurrencyAmount: '1.5',
    });
  });

  it('catches the host the app asks the backend for', () => {
    expect(SELL_RETURN_HOST).toBe('app.dokwallet.com');
    expect(
      readSellReturnUrl(
        `https://${SELL_RETURN_HOST}/home/send/send-funds${QUERY}`,
      ),
    ).not.toBeNull();
  });

  it.each([
    'https://dokwallet.app.example.com/done',
    'https://dokwallet.apple.example/done',
    'https://www.dokwallet.app-sell.example/done',
    'https://dokwallet.app@example.com/done',
    'https://dokwallet.app:8443/done',
    'http://dokwallet.app/done',
    'https://example.com/?next=https://dokwallet.app',
    'https://app.dokwallet.com.example.com/done',
    'https://app.dokwallet.com@example.com/done',
    'https://app.dokwallet.com:8443/done',
    'http://app.dokwallet.com/done',
    'https://evilapp.dokwallet.com/done',
    'https://dokwallet.com/done',
    'about:blank',
    '',
    undefined,
  ])('ignores any other page: %s', url => {
    expect(readSellReturnUrl(url && `${url}${QUERY}`)).toBeNull();
  });
});

describe('sellReturnLinkData', () => {
  it('uses the link values for a MoonPay return (it names the transaction)', () => {
    const query = {
      transactionId: 'tx-1',
      depositWalletAddress: 'abc',
      baseCurrencyAmount: '1.5',
    };
    expect(sellReturnLinkData(query)).toBe(query);
  });

  it.each([{}, {depositWalletAddress: 'abc', baseCurrencyAmount: '1.5'}])(
    'leaves other providers to the backend lookup: %p',
    query => {
      expect(sellReturnLinkData(query)).toBeUndefined();
    },
  );
});
