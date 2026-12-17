/**
 * Only our own page ends a Sell Crypto form: its query holds the address and
 * amount to send.
 *
 *   npx jest src/utils/sellReturnUrl.test.js
 */
import {readSellReturnUrl} from 'utils/sellReturnUrl';

const QUERY = '?depositWalletAddress=abc&baseCurrencyAmount=1.5';

describe('readSellReturnUrl', () => {
  it.each([
    'https://dokwallet.app/home/send/send-funds',
    'https://www.dokwallet.app/home/send/send-funds',
    'https://dokwallet.app',
    'HTTPS://DOKWALLET.APP/done',
  ])('reads the query of our page: %s', url => {
    expect(readSellReturnUrl(`${url}${QUERY}`)).toEqual({
      depositWalletAddress: 'abc',
      baseCurrencyAmount: '1.5',
    });
  });

  it.each([
    'https://dokwallet.app.example.com/done',
    'https://dokwallet.apple.example/done',
    'https://www.dokwallet.app-sell.example/done',
    'https://dokwallet.app@example.com/done',
    'https://dokwallet.app:8443/done',
    'http://dokwallet.app/done',
    'https://example.com/?next=https://dokwallet.app',
    'about:blank',
    '',
    undefined,
  ])('ignores any other page: %s', url => {
    expect(readSellReturnUrl(url && `${url}${QUERY}`)).toBeNull();
  });
});
