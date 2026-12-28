/**
 * Picking the coin for a scanned payment code.
 *
 *   npx jest src/utils/qrScan.test.js
 */
import {
  getQrCoinCandidates,
  getQrCoinLabel,
  getQrCoinMismatchMessage,
  getQrPrefill,
} from 'utils/qrScan';
import {parseCryptoQrCodeString} from 'dok-wallet-blockchain-networks/helper/paymentLinkFields';

const coins = [
  {
    _id: '1',
    symbol: 'ETH',
    chain_name: 'ethereum',
    chain_display_name: 'Ethereum',
  },
  {
    _id: '2',
    symbol: 'USDT',
    chain_name: 'ethereum',
    chain_display_name: 'Ethereum',
  },
  {_id: '3', symbol: 'USDT', chain_name: 'tron', chain_display_name: 'Tron'},
  {_id: '4', symbol: 'usdt', chain_name: 'binance_smart_chain'},
  {
    _id: '5',
    symbol: 'BTC',
    chain_name: 'bitcoin',
    chain_display_name: 'Bitcoin',
  },
];

describe('getQrCoinCandidates', () => {
  it('returns every coin of the wallet with that ticker', () => {
    expect(getQrCoinCandidates(coins, 'USDT').map(c => c._id)).toEqual([
      '2',
      '3',
      '4',
    ]);
    expect(getQrCoinCandidates(coins, 'btc').map(c => c._id)).toEqual(['5']);
  });

  it('returns nothing for an unknown ticker or no ticker', () => {
    expect(getQrCoinCandidates(coins, 'DOGE')).toEqual([]);
    expect(getQrCoinCandidates(coins, undefined)).toEqual([]);
    expect(getQrCoinCandidates(coins, '')).toEqual([]);
    expect(getQrCoinCandidates(undefined, 'USDT')).toEqual([]);
  });
});

// "bitcoin:bc1…" names the network, not the ticker.
describe('getQrCoinCandidates for the name of a network', () => {
  const legacy = {_id: '6', symbol: 'BTC', chain_name: 'bitcoin_legacy'};
  const tokenOf = (_id, chain_name, contractAddress) => ({
    _id,
    symbol: `T${_id}`,
    type: 'token',
    chain_name,
    contractAddress,
  });
  const SOLANA = {_id: 's1', symbol: 'SOL', type: 'coin', chain_name: 'solana'};
  const wallet = [
    ...coins.filter(({_id}) => _id === '1' || _id === '5'),
    legacy,
    tokenOf('7', 'ethereum', '0x7'),
    SOLANA,
    tokenOf('8', 'solana', 'MINT'),
  ];

  it.each([
    ['bitcoin', undefined, ['5', '6'], undefined],
    ['ethereum', undefined, ['1'], undefined],
    ['solana', undefined, ['s1'], undefined],
    ['solana', 'MINT', ['8'], undefined],
    // A token the wallet does not have: never the coin in its place.
    ['solana', 'OTHER', [], undefined],
    ['tron', undefined, [], undefined],
    // Its ticker is the name of a network: the user is asked which one.
    ['BITCOIN', undefined, ['5', '6', '9'], 'BITCOIN'],
  ])('%s with token %s', (scheme, splToken, ids, symbol) => {
    const held = symbol
      ? [...wallet, {...tokenOf('9', 'ethereum', '0x9'), symbol}]
      : wallet;
    expect(
      getQrCoinCandidates(held, scheme, splToken).map(({_id}) => _id),
    ).toEqual(ids);
  });
});

describe('getQrCoinLabel', () => {
  it('names the coin and its network', () => {
    expect(getQrCoinLabel(coins[2])).toBe('USDT on Tron');
    expect(getQrCoinLabel(coins[3])).toBe('usdt on binance_smart_chain');
  });
});

const POL = {symbol: 'POL', type: 'coin', chain_name: 'polygon'};
const BNB = {
  symbol: 'BNB',
  type: 'coin',
  chain_name: 'binance_smart_chain',
  chain_display_name: 'BNB Smart Chain',
};
const token = coin => ({...coin, type: 'token'});

describe('getQrCoinMismatchMessage', () => {
  it.each([
    ['a token of the wallet', 'USDT', coins[0], undefined, 'USDT', 'ETH'],
    ['a coin of the wallet', 'btc', token(coins[1]), undefined, 'BTC', 'USDT'],
    ['a coin the wallet does not hold', 'POL', coins[0], '2', 'POL', 'ETH'],
    ['the same, without an amount', 'BNB', coins[0], undefined, 'BNB', 'ETH'],
    ['another network', 'tron', coins[0], undefined, 'TRON', 'ETH'],
    [
      'another EVM network with an amount',
      'ethereum',
      POL,
      '2',
      'ETHEREUM',
      'POL',
    ],
    [
      "the network's own coin, for a token",
      'ethereum',
      token(coins[1]),
      '2',
      'ETHEREUM',
      'USDT',
    ],
    ['the same on Tron', 'tron', token(coins[2]), '5', 'TRON', 'USDT'],
    [
      'Bitcoin Cash, for Bitcoin',
      'bitcoincash',
      coins[4],
      '1',
      'BITCOINCASH',
      'BTC',
    ],
  ])('warns for %s', (_, scheme, coin, amount, asked, sending) => {
    expect(getQrCoinMismatchMessage(scheme, coin, amount)).toContain(
      `This code is for ${asked}, but you are sending ${sending}`,
    );
  });

  it.each([
    ['the same ticker', 'usdt', token(coins[2]), '5'],
    ['the network of the coin', 'bitcoin', coins[4], '1'],
    [
      'another address type of Bitcoin',
      'bitcoin',
      {symbol: 'BTC', chain_name: 'bitcoin_taproot'},
      '1',
    ],
    [
      'a Lightning invoice',
      'lightning',
      {symbol: 'BTC', chain_name: 'bitcoin_lightning'},
      undefined,
    ],
    [
      'a name with a space',
      'bitcoincash',
      {symbol: 'BCH', chain_name: 'bitcoin_cash'},
      '1',
    ],
    [
      'a web link name',
      'web+cardano',
      {symbol: 'ADA', chain_name: 'cardano'},
      '1',
    ],
    ['the short name of a network', 'bsc', BNB, '1'],
    ['the old name of POL', 'matic', POL, '1'],
    [
      'only an address, for a token of that network',
      'ethereum',
      token(coins[1]),
      undefined,
    ],
    ['only an address, on another EVM network', 'ethereum', BNB, undefined],
    ['no name', undefined, coins[0], '1'],
    ['no coin', 'USDT', undefined, '1'],
  ])('does not warn for %s', (_, scheme, coin, amount) => {
    expect(getQrCoinMismatchMessage(scheme, coin, amount)).toBeNull();
  });
});

describe('parseCryptoQrCodeString', () => {
  it('reads the ticker, address and amount as before', () => {
    expect(parseCryptoQrCodeString('USDT:TXYZabc?amount=12.5')).toMatchObject({
      scheme: 'USDT',
      address: 'TXYZabc',
      parameters: {amount: '12.5'},
    });
    expect(parseCryptoQrCodeString('0xabc')).toEqual({address: '0xabc'});
  });

  it('keeps the memo or destination tag of the code', () => {
    expect(parseCryptoQrCodeString('XRP:rAddr?dt=12345').memo).toBe('12345');
    expect(parseCryptoQrCodeString('XLM:GADDR?memo=hello%20there').memo).toBe(
      'hello there',
    );
    expect(parseCryptoQrCodeString('XRP:rAddr?amount=1&TAG=77').memo).toBe(
      '77',
    );
  });

  it('has no memo when the code gives none', () => {
    expect(parseCryptoQrCodeString('BTC:bc1q?amount=1').memo).toBeUndefined();
    expect(parseCryptoQrCodeString('XRP:rAddr?dt=').memo).toBeUndefined();
    expect(parseCryptoQrCodeString('XRP:rAddr').memo).toBeUndefined();
  });

  it('leaves a badly encoded value as it is', () => {
    expect(
      parseCryptoQrCodeString('XRP:rAddr?memo=%E0%A4%A').parameters.memo,
    ).toBe('%E0%A4%A');
  });
});

const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const OTHER_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const solanaCoins = [
  {
    _id: 's1',
    symbol: 'SOL',
    type: 'coin',
    chain_name: 'solana',
    chain_display_name: 'Solana',
  },
  {
    _id: 's2',
    symbol: 'USDC',
    type: 'token',
    chain_name: 'solana',
    contractAddress: USDC_MINT,
  },
  ...coins,
];
const [SOL, USDC_SOLANA] = solanaCoins;
const ETH = coins[0];

// What a scanned code fills in on the send screen of `coin`.
const prefill = (data, coin) => {
  const code = parseCryptoQrCodeString(data);
  return getQrPrefill({
    coins: solanaCoins,
    coin,
    scheme: code.scheme,
    splToken: code.parameters?.['spl-token'],
    amount: code.parameters?.amount,
  });
};

describe('getQrPrefill', () => {
  it('fills the amount when the code is for the coin being sent', () => {
    expect(prefill('solana:Recipient?amount=10', SOL)).toEqual({
      amount: '10',
      warning: null,
    });
    expect(
      prefill(`solana:Recipient?amount=10&spl-token=${USDC_MINT}`, USDC_SOLANA),
    ).toEqual({amount: '10', warning: null});
    expect(prefill('ETH:0xabc?amount=2', ETH)).toEqual({
      amount: '2',
      warning: null,
    });
    // Plain addresses and payment links without a known ticker.
    expect(prefill('0xabc', ETH)).toEqual({amount: '', warning: null});
    expect(prefill('bitcoin:bc1q?amount=1', coins[4])).toEqual({
      amount: '1',
      warning: null,
    });
  });

  it('leaves the amount out when a Solana Pay code asks for a token on the SOL screen', () => {
    const result = prefill(
      `solana:Recipient?amount=100&spl-token=${USDC_MINT}`,
      SOL,
    );
    expect(result.amount).toBe('');
    expect(result.warning).toContain(
      'This code is for USDC, but you are sending SOL',
    );
  });

  it('names a token the wallet does not hold as another Solana token', () => {
    const result = prefill(
      `solana:Recipient?amount=5&spl-token=${OTHER_MINT}`,
      USDC_SOLANA,
    );
    expect(result.amount).toBe('');
    expect(result.warning).toContain(
      'This code is for another Solana token, but you are sending USDC',
    );
  });

  it('leaves the amount out when a plain Solana Pay code is scanned on a token screen', () => {
    const result = prefill('solana:Recipient?amount=10', USDC_SOLANA);
    expect(result.amount).toBe('');
    expect(result.warning).toContain(
      'This code is for SOL, but you are sending USDC',
    );
  });

  it('leaves the amount out when a Solana Pay code is scanned for another chain', () => {
    const result = prefill('solana:Recipient?amount=10', ETH);
    expect(result.amount).toBe('');
    expect(result.warning).toContain(
      'This code is for Solana, but you are sending ETH',
    );
  });

  // "币安人生" has no letter of ours; USD0 is not USD₮0.
  it.each([
    ['币安人生', 'BNB'],
    ['USD0', 'USD₮0'],
    ['BNB', '币安人生'],
  ])('leaves the amount of %s out of a payment of %s', (named, symbol) => {
    const {scheme, parameters} = parseCryptoQrCodeString(
      `${named}:0x52908400098527886E0F7030069857D2E4169EE7?amount=100`,
    );
    const coin = {symbol, type: 'token', chain_name: 'binance_smart_chain'};
    const shown = getQrPrefill({
      coins: [coin],
      coin,
      scheme,
      amount: parameters.amount,
    });
    expect(shown.amount).toBe('');
    expect(shown.warning).toContain(`This code is for ${named}`);
  });

  it('takes the code of a token whose symbol has no letter of ours', () => {
    const coin = {symbol: '币安人生', type: 'token', chain_name: 'tron'};
    expect(
      getQrPrefill({coins: [coin], coin, scheme: '币安人生', amount: '5'}),
    ).toMatchObject({amount: '5', warning: null});
  });

  it('leaves the amount out when the code names another coin of the wallet', () => {
    const result = prefill('USDT:0xabc?amount=500', ETH);
    expect(result.amount).toBe('');
    expect(result.warning).toContain(
      'This code is for USDT, but you are sending ETH',
    );
    expect(result.warning).toContain('amount was not filled in');
  });

  // A Solana Pay code names its coin by the mint, never by a ticker.
  it('reads a Solana Pay code by its mint even when a coin is named SOLANA', () => {
    const namedSolana = {
      _id: 's3',
      symbol: 'SOLANA',
      type: 'token',
      chain_name: 'ethereum',
      contractAddress: '0x1111111111111111111111111111111111111111',
    };
    const code = parseCryptoQrCodeString('solana:Recipient?amount=10');
    expect(
      getQrPrefill({
        coins: [...solanaCoins, namedSolana],
        coin: SOL,
        scheme: code.scheme,
        amount: code.parameters?.amount,
      }),
    ).toEqual({amount: '10', warning: null});
  });

  it('has nothing to fill in without a code', () => {
    expect(getQrPrefill({coins: solanaCoins, coin: SOL})).toEqual({
      amount: '',
      warning: null,
    });
  });
});
