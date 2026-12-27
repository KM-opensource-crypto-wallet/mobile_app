import {
  getCoinSlug,
  getLinkContractQuery,
} from 'dok-wallet-blockchain-networks/helper/paymentLinkFields';
import {
  getQueryParams,
  handleTransferRedirect,
  parsePaymentUrl,
} from './common';
import {openRedirectLink} from 'utils/redirectLink';
import {showToast} from 'utils/toast';

jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/redirectLink', () => ({
  ...jest.requireActual('utils/redirectLink'),
  openRedirectLink: jest.fn(async () => true),
}));

const ADDR = '0xF8eC8f7f7D5Ece27130227Bd7846ef24e86E8091';
const QS = `address=${ADDR}&amount=0.01`;

describe('parsePaymentUrl: coin-slug links', () => {
  it.each([
    [
      'wallet-agnostic',
      `https://app.dokwallet.com/wallet/home/send/ethereum-eth/send-funds?${QS}`,
    ],
    [
      'trailing slash',
      `https://app.dokwallet.com/wallet/home/send/ethereum-eth/send-funds/?${QS}`,
    ],
    [
      'wallet-scoped',
      `https://app.dokwallet.com/wallet/w1/home/send/ethereum-eth/send-funds?${QS}`,
    ],
    ['flat', `https://dokwallet.app/home/send/ethereum-eth/send-funds?${QS}`],
    ['custom scheme', `dokwallet://home/send/ethereum-eth/send-funds?${QS}`],
  ])('reads the coin out of the path (%s)', (_label, url) => {
    expect(parsePaymentUrl(url)).toEqual({
      address: ADDR,
      amount: '0.01',
      currency: 'ethereum:eth',
    });
  });

  it('splits a chain name containing an underscore at the last hyphen', () => {
    expect(
      parsePaymentUrl(
        `https://dokwallet.app/wallet/home/send/bitcoin_cash-bch/send-funds?${QS}`,
      ),
    ).toMatchObject({currency: 'bitcoin_cash:bch'});
  });

  it('keeps a lower-cased mixed-case symbol intact for the case-insensitive lookup', () => {
    expect(
      parsePaymentUrl(
        `https://dokwallet.app/wallet/home/send/ethereum-steth/send-funds?${QS}`,
      ),
    ).toMatchObject({currency: 'ethereum:steth'});
  });
});

describe('parsePaymentUrl: legacy currency= links', () => {
  it('still reads the coin out of the query', () => {
    expect(
      parsePaymentUrl(
        `https://app.dokwallet.com/home/send/send-funds?${QS}&currency=ethereum:ETH`,
      ),
    ).toEqual({address: ADDR, amount: '0.01', currency: 'ethereum:ETH'});
  });

  it('works with a trailing slash and over the custom scheme', () => {
    expect(
      parsePaymentUrl(
        `dokwallet://home/send/send-funds/?${QS}&currency=ethereum:ETH`,
      ),
    ).toMatchObject({currency: 'ethereum:ETH'});
  });

  it('carries memo, meta, redirect_url and fieldDisable through', () => {
    const url =
      `https://dokwallet.app/home/send/send-funds?${QS}&currency=ethereum:ETH` +
      '&memo=hello&fieldDisable=true';
    expect(parsePaymentUrl(url)).toMatchObject({
      memo: 'hello',
      fieldDisable: 'true',
    });
  });
});

describe('parsePaymentUrl: rejections', () => {
  it.each([
    ['no url', undefined],
    ['empty', ''],
    [
      'no address',
      'https://dokwallet.app/wallet/home/send/ethereum-eth/send-funds?amount=1',
    ],
    [
      'legacy without currency',
      `https://dokwallet.app/home/send/send-funds?${QS}`,
    ],
    [
      'slug with no hyphen',
      `https://dokwallet.app/wallet/home/send/ethereum/send-funds?${QS}`,
    ],
    [
      'another page under the coin',
      `https://dokwallet.app/wallet/home/send/ethereum-eth/transactions?${QS}`,
    ],
    [
      'send-funds/transfer',
      `https://dokwallet.app/wallet/home/send/ethereum-eth/send-funds/transfer?${QS}`,
    ],
    ['unrelated path', `https://dokwallet.app/home?${QS}`],
  ])('returns null for %s', (_label, url) => {
    expect(parsePaymentUrl(url)).toBeNull();
  });

  it('is not fooled by send-funds appearing only in the query', () => {
    expect(
      parsePaymentUrl(
        `https://dokwallet.app/home?redirect=/home/send/send-funds&${QS}&currency=ethereum:ETH`,
      ),
    ).toBeNull();
  });
});

describe('parsePaymentUrl: only the known fields', () => {
  const LINK =
    'https://dokwallet.app/wallet/home/send/ethereum-eth/send-funds?';

  it('drops everything else the link carries', () => {
    expect(
      parsePaymentUrl(
        `${LINK}${QS}&redirect_url=https://x.io&meta=e30=&showModal=true&data=abc&qrAddress=other&qrScheme=eth&newDateToString=1`,
      ),
    ).toEqual({
      address: ADDR,
      amount: '0.01',
      currency: 'ethereum:eth',
      redirect_url: 'https://x.io',
      meta: 'e30=',
    });
  });

  it.each([
    ['address', `${LINK}${QS}&address=0xother`],
    ['amount', `${LINK}${QS}&amount=9`],
    ['memo', `${LINK}${QS}&memo=1&memo=2`],
    [
      'currency',
      `https://dokwallet.app/home/send/send-funds?${QS}&currency=ethereum:ETH&currency=tron:TRX`,
    ],
  ])('does not use a link with two values for %s', (_field, url) => {
    showToast.mockClear();
    expect(parsePaymentUrl(url)).toBeNull();
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({title: 'Payment link not used'}),
    );
  });

  it('uses a link that repeats the same value', () => {
    showToast.mockClear();
    expect(parsePaymentUrl(`${LINK}${QS}&amount=0.01`)).toMatchObject({
      amount: '0.01',
    });
    expect(showToast).not.toHaveBeenCalled();
  });

  // An exchange does not credit a payment without its tag.
  it.each(['dt', 'tag', 'destination_tag', 'destinationTag'])(
    'reads the memo from "%s"',
    name => {
      expect(parsePaymentUrl(`${LINK}${QS}&${name}=12`).memo).toBe('12');
    },
  );

  it('says nothing about a repeated field on another page', () => {
    showToast.mockClear();
    expect(
      parsePaymentUrl('https://dokwallet.app/home?address=a&address=b'),
    ).toBeNull();
    expect(showToast).not.toHaveBeenCalled();
  });
});

// A chat shows links of anybody.
describe('parsePaymentUrl: only links of this wallet', () => {
  const PATH = `home/send/ethereum-eth/send-funds?${QS}`;

  it.each([
    'https://dokwallet.app/',
    'https://www.app.dokwallet.com/wallet/',
    'https://app.kimlwallet.com/wallet/w1/',
    'https://www.kimlview.xyz/',
    'dokwallet://',
    'kimlwallet://',
  ])('takes %s', start => {
    expect(parsePaymentUrl(`${start}${PATH}`)).toMatchObject({address: ADDR});
  });

  it.each([
    'https://evil.example/',
    'https://app.dokwallet.com.evil.example/',
    'https://evil.example/app.dokwallet.com/',
    'https://app.dokwallet.com@evil.example/',
    'http://app.dokwallet.com/',
    'myshop://',
  ])('does not take %s', start => {
    expect(parsePaymentUrl(`${start}${PATH}`)).toBeNull();
  });
});

describe('getQueryParams', () => {
  it('keeps every "=" after the first one in a value', () => {
    const params = getQueryParams(
      'https://dokwallet.app/home/send/send-funds?meta=eyJhIjoxfQ==&redirect_url=https://x.io/done?id=7',
    );
    expect(params.meta).toBe('eyJhIjoxfQ==');
    expect(params.redirect_url).toBe('https://x.io/done?id=7');
  });
});

describe('parsePaymentUrl: which coin', () => {
  const LINK =
    'https://dokwallet.app/wallet/home/send/ethereum-usdt/send-funds?';

  it('passes the contract on', () => {
    expect(parsePaymentUrl(`${LINK}${QS}&contract=0xabc`)).toMatchObject({
      currency: 'ethereum:usdt',
      contract: '0xabc',
    });
  });

  it('refuses another coin in the fields than in the path', () => {
    showToast.mockClear();
    expect(parsePaymentUrl(`${LINK}${QS}&currency=tron:USDT`)).toBeNull();
    expect(showToast).toHaveBeenCalledWith(
      expect.objectContaining({title: 'Payment link not used'}),
    );
    expect(
      parsePaymentUrl(`${LINK}${QS}&currency=ethereum:USDT`),
    ).toMatchObject({currency: 'ethereum:usdt'});
  });
});

describe('getCoinSlug', () => {
  it.each([
    [{chain_name: 'ethereum', symbol: 'ETH'}, 'ethereum-eth'],
    [{chain_name: 'ethereum', symbol: 'USDT'}, 'ethereum-usdt'],
    // Mixed case is flattened; searchAndAddCoins matches case-insensitively.
    [{chain_name: 'ethereum', symbol: 'stETH'}, 'ethereum-steth'],
    // The chain's own '_' survives - currencyFromSlug splits on the first '-'.
    [{chain_name: 'bitcoin_cash', symbol: 'BCH'}, 'bitcoin_cash-bch'],
  ])('builds %o into a url slug', (coin, expected) => {
    expect(getCoinSlug(coin)).toBe(expected);
  });

  it.each([[null], [undefined]])('returns null for %s', coin => {
    expect(getCoinSlug(coin)).toBeNull();
  });
});

describe('the Request Crypto link round-trips', () => {
  // Exactly how src/screens/main/ReceivePaymentUrl builds the link.
  const buildLink = (coin, address, amount) =>
    `https://app.dokwallet.com/wallet/home/send/${getCoinSlug(
      coin,
    )}/send-funds?address=${encodeURIComponent(
      address,
    )}&amount=${encodeURIComponent(amount)}${getLinkContractQuery(coin)}`;

  it('produces the exact string the web app produces', () => {
    expect(
      buildLink({chain_name: 'ethereum', symbol: 'ETH'}, ADDR, '0.01'),
    ).toBe(
      `https://app.dokwallet.com/wallet/home/send/ethereum-eth/send-funds?address=${ADDR}&amount=0.01`,
    );
  });

  it.each([
    [{chain_name: 'ethereum', symbol: 'ETH'}],
    [{chain_name: 'ethereum', symbol: 'USDT'}],
    [{chain_name: 'ethereum', symbol: 'stETH'}],
    [{chain_name: 'bitcoin_cash', symbol: 'BCH'}],
    [{chain_name: 'binance_smart_chain', symbol: 'BNB'}],
    [{chain_name: 'avalanche', symbol: 'BTC-B'}],
    [{chain_name: 'solana', symbol: '$A/B #1'}],
    [
      {
        chain_name: 'aptos',
        symbol: 'USDT',
        type: 'token',
        contractAddress: '0x1::usdt::USDT',
      },
    ],
  ])('parses back to the same coin: %o', coin => {
    const parsed = parsePaymentUrl(buildLink(coin, ADDR, '0.01'));
    expect(parsed).toMatchObject({address: ADDR, amount: '0.01'});
    // searchAndAddCoins splits on ':' and compares case-insensitively.
    const [chain, symbol] = parsed.currency.split(':');
    expect(chain).toBe(coin.chain_name.toLowerCase());
    expect(symbol).toBe(coin.symbol.toLowerCase());
    expect(parsed.contract).toBe(coin.contractAddress);
  });
});

describe('handleTransferRedirect', () => {
  // As the payment link brings it: decoded once.
  const openedFor = async link => {
    await handleTransferRedirect(link, '0x1', 'success');
    return openRedirectLink.mock.calls.at(-1)[0];
  };

  it('keeps an address inside the link whole', async () => {
    const back = encodeURIComponent('https://shop.example/a?x=1&y=2');
    const opened = new URL(await openedFor(`https://shop.example/?to=${back}`));
    expect(opened.searchParams.get('to')).toBe(
      'https://shop.example/a?x=1&y=2',
    );
    expect(opened.searchParams.get('tx_hash')).toBe('0x1');
  });

  it('reads a link that was encoded twice, and one with a "%"', async () => {
    expect(
      await openedFor(encodeURIComponent('https://shop.example/done?o=1')),
    ).toBe('https://shop.example/done?o=1&tx_hash=0x1&status=success');
    expect(await openedFor('https://shop.example/100%?o=1')).toContain('o=1');
  });
});
