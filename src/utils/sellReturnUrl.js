/*
 * The page a Sell Crypto provider goes back to when its form is done. Its
 * query holds the address and amount to send, so only our own page counts:
 * https and exactly one of these hosts (a longer host that starts the same
 * way is another site).
 */
const RETURN_HOSTS = ['dokwallet.app', 'www.dokwallet.app'];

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
