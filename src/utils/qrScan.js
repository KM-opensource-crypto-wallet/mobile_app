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
  return `This code is for ${ticker}, but you are sending ${sending}. Check the coin before you continue.`;
};
