import {isEVMChain} from 'dok-wallet-blockchain-networks/helper';

/*
 * Picking the coin for a scanned payment code (pure).
 *
 * A code names a coin only by its ticker ("USDT:<address>"), and one ticker
 * can exist on several networks in the same wallet. The scanner therefore
 * never picks a network on its own when more than one coin matches.
 */

const upper = value => (typeof value === 'string' ? value.toUpperCase() : '');

/** "USDT on Tron" */
export const getQrCoinLabel = coin =>
  `${coin?.symbol} on ${coin?.chain_display_name || coin?.chain_name}`;

const mismatchMessage = (asked, sending) =>
  `This code is for ${asked}, but you are sending ${sending}. Its amount was not filled in. Check the coin before you continue.`;

// "Binance Smart Chain", "binance_smart_chain" and "web+cardano" as one key.
const nameKey = value =>
  upper(value)
    .replace(/^WEB\+/, '')
    .replace(/[^A-Z0-9]/g, '');

// Names other wallets write for a network, besides its own name.
const NETWORK_ALIASES = {
  BSC: 'binance_smart_chain',
  BINANCE: 'binance_smart_chain',
  SMARTCHAIN: 'binance_smart_chain',
  MATIC: 'polygon',
  XRPL: 'ripple',
  LIGHTNING: 'bitcoin_lightning',
};

const isBitcoinAddressType = chainName =>
  /^bitcoin(_legacy|_segwit|_taproot|_lightning)?$/.test(chainName || '');

const isNetworkOf = (asked, coin) =>
  !!asked &&
  (asked === nameKey(coin?.chain_name) ||
    asked === nameKey(coin?.chain_display_name) ||
    NETWORK_ALIASES[asked] === coin?.chain_name ||
    (asked === 'BITCOIN' && isBitcoinAddressType(coin?.chain_name)));

const SOLANA_PAY_SCHEME = 'SOLANA';

/**
 * The wallet's coins a code can ask for: those with its ticker and the coin of
 * the network it names ("bitcoin:", for every kind of Bitcoin address; a token
 * can have the name of a network as its ticker). A Solana Pay code names a
 * token by its mint.
 */
export const getQrCoinCandidates = (coins, scheme, splToken) => {
  const ticker = upper(scheme);
  if (!ticker || !Array.isArray(coins)) {
    return [];
  }
  if (ticker === SOLANA_PAY_SCHEME && splToken) {
    return coins.filter(
      coin =>
        coin?.chain_name === 'solana' && coin.contractAddress === splToken,
    );
  }
  return coins.filter(
    coin =>
      upper(coin?.symbol) === ticker ||
      (coin?.type !== 'token' && isNetworkOf(nameKey(scheme), coin)),
  );
};

/**
 * A warning when the code names another coin or network than the one being
 * sent, otherwise null. The wallet need not hold the coin of the code.
 *
 * The name of a network ("ethereum:") asks for its own coin, so an amount
 * there means nothing for a token. Without an amount it only names where the
 * address is: that is fine for every coin of the network, and "ethereum:" for
 * every EVM network, because the address is the same there.
 */
export const getQrCoinMismatchMessage = (scheme, coin, amount) => {
  // A symbol counts as it is: "币安人生" has no letter of ours, and USD0 is
  // not USD₮0.
  const asked = nameKey(scheme);
  const sending = upper(coin?.symbol);
  if (!scheme || !sending || upper(scheme) === sending) {
    return null;
  }
  const isAddressOnly = !amount;
  if (isNetworkOf(asked, coin) && (isAddressOnly || coin?.type !== 'token')) {
    return null;
  }
  if (asked === 'ETHEREUM' && isAddressOnly && isEVMChain(coin?.chain_name)) {
    return null;
  }
  return mismatchMessage(upper(scheme), sending);
};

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
      : getQrCoinMismatchMessage(scheme, coin, amount);
  return {amount: warning ? '' : amount || '', warning};
};
