import {Alert, Linking} from 'react-native';
import {isPrintable} from 'dok-wallet-blockchain-networks/helper/evmSignReview';

/*
 * The "return link" of a payment request: a link the requesting site or app
 * put into the payment link, opened after the payment (or when the user
 * closes the request). It comes from outside the wallet, so it is checked
 * before it is opened:
 *  - an https link opens directly;
 *  - the link of a known partner app opens directly;
 *  - when the payment link came in a chat, both open only after the user
 *    agrees: there the user was on no page to go back to;
 *  - a link into any other app opens only after the user agrees;
 *  - a page of our own web wallet, which can open this app again with a new
 *    payment, and a link that opens a page in a certain browser, count as a
 *    link into another app;
 *  - link types that do something else than open a page or an app, the
 *    wallet's own links, and web addresses that hide their site, are not
 *    opened at all.
 * Leaving the wallet this way counts as leaving it: the usual re-lock runs.
 */

// Not a page and not another app: scripts, local files, dialers, stores,
// and the wallet's own link types (a return link must not start a new
// wallet action).
const REFUSED_SCHEMES = new Set([
  'javascript',
  'vbscript',
  'data',
  'blob',
  'about',
  'file',
  'content',
  'intent',
  'tel',
  'sms',
  'smsto',
  'mailto',
  'market',
  'itms',
  'itms-apps',
  'itms-services',
  'ftp',
  'ws',
  'wss',
  'dokwallet',
  'kimlwallet',
  'wc',
]);

// Partner apps that send payment requests to the wallet.
const TRUSTED_APP_SCHEMES = new Set(['kimlcards']);

export const REDIRECT_LINK_KINDS = {
  OPEN: 'open',
  CONFIRM: 'confirm',
  REFUSED: 'refused',
};

// The links this app is opened with: its own ones, or a page of our web wallet
// (the hosts of AndroidManifest.xml and the entitlements, for both apps). A
// longer host that starts the same way is another site.
export const OWN_LINK_PATTERN =
  /^(?:(?:dokwallet|kimlwallet):\/\/|https:\/\/(?:www\.)?(?:dokwallet\.app|app\.dokwallet\.com|kimlview\.xyz|app\.kimlwallet\.com)\/)/i;

// The sites of our own web wallets. Android opens this app for them with any
// port too, and a browser reads some letters as others ("ª" as "a").
const OWN_SITES = new Set([
  'dokwallet.app',
  'app.dokwallet.com',
  'kimlview.xyz',
  'app.kimlwallet.com',
]);

// A web address shows its site: no name before it ("bank.com@other.com"), no
// "\" (browsers read it as "/"), nothing encoded, a port of 5 digits at most.
const WEB_SITE =
  /^https?:\/\/((?:[^/?#@%\\:[\]]+|\[[\da-f:.]+\])(?::\d{0,5})?)(?=[/?#]|$)/i;
// Signs that look like "/", "." or ":" or that the system turns into them
// ("https://other.com／.bank.com" opens other.com). No name of a site has them.
const LOOKALIKE_SIGNS =
  /[\u2000-\u2bff\u2e00-\u2e7f\u3000-\u3004\u3008-\u3020\ufe00-\ufe6f\uff00-\uffff]/;
// Characters nobody can see, some of them turn the text around. The joiners are
// fine in a text (isPrintable), not in a link.
const isHidden = link => /[\u200c\u200d]/.test(link) || !isPrintable(link);

// The page of a link that opens one in a certain browser
// ("x-safari-https://…", "googlechromes://…"); any other link as it is.
const toWebLink = link =>
  link
    .replace(/^[a-z0-9+.-]+-(https?:\/\/)/i, '$1')
    .replace(/^googlechromes?:\/\//i, 'https://');

const siteOf = link => {
  const site = WEB_SITE.exec(toWebLink(link))?.[1];
  return site && !LOOKALIKE_SIGNS.test(site) ? site : null;
};

const isOwnSite = link => {
  const name = siteOf(link)
    ?.replace(/:\d*$/, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');
  return OWN_SITES.has(name);
};

/** {kind, scheme} for a return link. Pure, never throws. */
export const classifyRedirectLink = url => {
  const refused = {kind: REDIRECT_LINK_KINDS.REFUSED};
  if (typeof url !== 'string') {
    return refused;
  }
  const link = url.trim();
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(link);
  // Control characters and spaces have no place in a link.
  // eslint-disable-next-line no-control-regex
  if (!match || /[\u0000- \u007f]/.test(link) || isHidden(link)) {
    return refused;
  }
  const scheme = match[1].toLowerCase();
  if (/^https?:/i.test(toWebLink(link)) && !siteOf(link)) {
    return refused;
  }
  if (scheme === 'https' && !isOwnSite(link)) {
    return {kind: REDIRECT_LINK_KINDS.OPEN, scheme};
  }
  if (REFUSED_SCHEMES.has(scheme)) {
    return refused;
  }
  if (TRUSTED_APP_SCHEMES.has(scheme)) {
    return {kind: REDIRECT_LINK_KINDS.OPEN, scheme};
  }
  return {kind: REDIRECT_LINK_KINDS.CONFIRM, scheme};
};

const askToOpen = link =>
  new Promise(resolve => {
    const shown = link.length > 80 ? `${link.slice(0, 80)}…` : link;
    // The end of a site's name says whose it is, so a long one is cut in front.
    const site = siteOf(link);
    const shownSite = site?.length > 60 ? `…${site.slice(-60)}` : site;
    Alert.alert(
      site ? 'Open this page?' : 'Open another app?',
      `This payment request asks to go back to:\n\n${
        site ? `Site: ${shownSite}\n\n` : ''
      }${shown}`,
      [
        {text: 'Cancel', style: 'cancel', onPress: () => resolve(false)},
        {text: 'Open', onPress: () => resolve(true)},
      ],
      {cancelable: true, onDismiss: () => resolve(false)},
    );
  });

/**
 * Opens a return link when it may be opened. Resolves true when it was
 * opened, false when it was refused or the user said no.
 */
export const openRedirectLink = async (url, {isFromChat} = {}) => {
  const {kind} = classifyRedirectLink(url);
  if (kind === REDIRECT_LINK_KINDS.REFUSED) {
    console.warn('return link not opened: link type not allowed');
    return false;
  }
  const link = url.trim();
  if (
    (isFromChat || kind === REDIRECT_LINK_KINDS.CONFIRM) &&
    !(await askToOpen(link))
  ) {
    return false;
  }
  await Linking.openURL(link);
  return true;
};
