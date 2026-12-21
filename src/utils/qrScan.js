/*
 * Picking the coin for a scanned payment code (pure).
 *
 * A code names a coin only by its ticker ("USDT:<address>"), and one ticker
 * can exist on several networks in the same wallet. The scanner therefore
 * never picks a network on its own when more than one coin matches.
 */

const upper = value => (typeof value === 'string' ? value.toUpperCase() : '');

/** The wallet's coins whose ticker is the one the code names. */
export const getQrCoinCandidates = (coins, scheme) => {
  const ticker = upper(scheme);
  if (!ticker || !Array.isArray(coins)) {
    return [];
  }
  return coins.filter(coin => upper(coin?.symbol) === ticker);
};

/** "USDT on Tron" */
export const getQrCoinLabel = coin =>
  `${coin?.symbol} on ${coin?.chain_display_name || coin?.chain_name}`;

const mismatchMessage = (asked, sending) =>
  `This code is for ${asked}, but you are sending ${sending}. Its amount was not filled in. Check the coin before you continue.`;

/**
 * A warning when the code names another coin of this wallet than the one
 * being sent, otherwise null. Codes without a ticker the wallet knows
 * (plain addresses, payment links such as "bitcoin:") never warn.
 */
export const getQrCoinMismatchMessage = (coins, scheme, currentCoin) => {
  const ticker = upper(scheme);
  const sending = upper(currentCoin?.symbol);
  if (!ticker || !sending || ticker === sending) {
    return null;
  }
  if (!getQrCoinCandidates(coins, scheme).length) {
    return null;
  }
  return mismatchMessage(ticker, sending);
};

const SOLANA_PAY_SCHEME = 'SOLANA';

/**
 * Solana Pay ("solana:<recipient>?amount=..&spl-token=<mint>") names the
 * coin by its mint: with spl-token it asks for that token, without it for
 * SOL. A warning when that is not the coin being sent, otherwise null.
 */
const getSolanaPayMismatchMessage = (coins, scheme, splToken, currentCoin) => {
  const sending = upper(currentCoin?.symbol);
  if (upper(scheme) !== SOLANA_PAY_SCHEME || !sending) {
    return null;
  }
  if (currentCoin?.chain_name !== 'solana') {
    return mismatchMessage('Solana', sending);
  }
  const mint = typeof splToken === 'string' ? splToken.trim() : '';
  const isToken = currentCoin?.type === 'token';
  if (!mint) {
    return isToken ? mismatchMessage('SOL', sending) : null;
  }
  // Mints are base58: compared exactly.
  if (isToken && currentCoin?.contractAddress === mint) {
    return null;
  }
  const asked = (Array.isArray(coins) ? coins : []).find(
    coin => coin?.chain_name === 'solana' && coin?.contractAddress === mint,
  );
  return mismatchMessage(
    upper(asked?.symbol) || 'another Solana token',
    sending,
  );
};

/**
 * What a scanned code fills in on the send form of `coin`: its amount, or no
 * amount and a warning when the code asks for another coin (an amount of one
 * coin means nothing in another). The screen shows the warning.
 */
export const getQrPrefill = ({coins, coin, scheme, splToken, amount}) => {
  // A Solana Pay code names its coin by the mint, never by a ticker.
  const warning =
    upper(scheme) === SOLANA_PAY_SCHEME
      ? getSolanaPayMismatchMessage(coins, scheme, splToken, coin)
      : getQrCoinMismatchMessage(coins, scheme, coin);
  return {amount: warning ? '' : amount || '', warning};
};
