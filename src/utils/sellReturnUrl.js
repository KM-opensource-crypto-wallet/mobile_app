/*
 * The page a Sell Crypto provider goes back to when its form is done. Its
 * query holds the address and amount to send, so only our own page counts:
 * https and exactly one of these hosts (a longer host that starts the same
 * way is another site).
 */
// The host the SellCrypto screen asks the backend for (return_host).
export const SELL_RETURN_HOST = 'app.dokwallet.com';

const RETURN_HOSTS = [
  SELL_RETURN_HOST,
  'www.app.dokwallet.com',
  // What the backend answers without return_host (older backends too).
  'dokwallet.app',
  'www.dokwallet.app',
];

/** The query of the return page as an object, or null for any other URL. */
export const readSellReturnUrl = urlString => {
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'https:' || !RETURN_HOSTS.includes(url.host)) {
      return null;
    }
    return Object.fromEntries(url.searchParams.entries());
  } catch (e) {
    return null;
  }
};

/**
 * The values of a return link the app may use as they are: only a MoonPay
 * return, which names its transaction. Every other provider's deposit address
 * and amount come from our backend (undefined here makes the screen fetch
 * them), as on web.
 */
export const sellReturnLinkData = query =>
  query?.transactionId ? query : undefined;
