/**
 * Picking the coin for a scanned payment code.
 *
 *   npx jest src/utils/qrScan.test.js
 */
import {
  getQrCoinCandidates,
  getQrCoinLabel,
  getQrCoinMismatchMessage,
} from 'utils/qrScan';
import {parseCryptoQrCodeString} from 'dok-wallet-blockchain-networks/helper';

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

describe('getQrCoinLabel', () => {
  it('names the coin and its network', () => {
    expect(getQrCoinLabel(coins[2])).toBe('USDT on Tron');
    expect(getQrCoinLabel(coins[3])).toBe('usdt on binance_smart_chain');
  });
});

describe('getQrCoinMismatchMessage', () => {
  it('warns when the code names another coin of the wallet', () => {
    expect(getQrCoinMismatchMessage(coins, 'USDT', coins[0])).toContain(
      'This code is for USDT, but you are sending ETH',
    );
    expect(getQrCoinMismatchMessage(coins, 'btc', coins[1])).toContain(
      'for BTC',
    );
  });

  it('does not warn for the same ticker, an unknown one, or no ticker', () => {
    expect(getQrCoinMismatchMessage(coins, 'usdt', coins[2])).toBeNull();
    expect(getQrCoinMismatchMessage(coins, 'BITCOIN', coins[4])).toBeNull();
    expect(getQrCoinMismatchMessage(coins, 'ETHEREUM', coins[1])).toBeNull();
    expect(getQrCoinMismatchMessage(coins, undefined, coins[0])).toBeNull();
    expect(getQrCoinMismatchMessage(coins, 'USDT', undefined)).toBeNull();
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
