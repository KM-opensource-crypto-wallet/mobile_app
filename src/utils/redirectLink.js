import {Alert, Linking} from 'react-native';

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
 *  - link types that do something else than open a page or an app, and the
 *    wallet's own links, are not opened at all.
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
  if (!match || /[\u0000- \u007f]/.test(link)) {
    return refused;
  }
  const scheme = match[1].toLowerCase();
  if (scheme === 'https') {
    return /^https:\/\/[^/?#]+/i.test(link)
      ? {kind: REDIRECT_LINK_KINDS.OPEN, scheme}
      : refused;
  }
  if (REFUSED_SCHEMES.has(scheme)) {
    return refused;
  }
  if (TRUSTED_APP_SCHEMES.has(scheme)) {
    return {kind: REDIRECT_LINK_KINDS.OPEN, scheme};
  }
  return {kind: REDIRECT_LINK_KINDS.CONFIRM, scheme};
};

const askToOpen = (link, scheme) =>
  new Promise(resolve => {
    const shown = link.length > 80 ? `${link.slice(0, 80)}…` : link;
    Alert.alert(
      scheme.startsWith('http') ? 'Open this page?' : 'Open another app?',
      `This payment request asks to go back to:\n\n${shown}`,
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
  const {kind, scheme} = classifyRedirectLink(url);
  if (kind === REDIRECT_LINK_KINDS.REFUSED) {
    console.warn('return link not opened: link type not allowed');
    return false;
  }
  const link = url.trim();
  if (
    (isFromChat || kind === REDIRECT_LINK_KINDS.CONFIRM) &&
    !(await askToOpen(link, scheme))
  ) {
    return false;
  }
  await Linking.openURL(link);
  return true;
};
