/**
 * The return link of a payment request is checked before it is opened.
 *
 *   npx jest src/utils/redirectLink.test.js
 */
jest.mock('react-native', () => ({
  Alert: {alert: jest.fn()},
  Linking: {openURL: jest.fn(async () => {})},
}));

import {Alert as mockAlert, Linking as mockLinking} from 'react-native';
import {classifyRedirectLink, openRedirectLink} from 'utils/redirectLink';

// Presses the button with this label on the dialog that was shown.
const press = label => {
  const buttons = mockAlert.alert.mock.calls.at(-1)[2];
  buttons.find(button => button.text === label).onPress();
};
const flush = async () => {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
};

describe('classifyRedirectLink', () => {
  it('opens an https link directly', () => {
    expect(classifyRedirectLink('https://shop.example.com/done?o=1')).toEqual({
      kind: 'open',
      scheme: 'https',
    });
    expect(classifyRedirectLink('  HTTPS://shop.example.com ').kind).toBe(
      'open',
    );
  });

  it('takes a site for ours only by its whole name', () => {
    expect(
      classifyRedirectLink('https://app.dokwallet.com.other.example/done').kind,
    ).toBe('open');
    expect(classifyRedirectLink('https://myapp.dokwallet.example/').kind).toBe(
      'open',
    );
  });

  it('opens the link of a known partner app directly', () => {
    expect(classifyRedirectLink('kimlcards://payment/done')).toEqual({
      kind: 'open',
      scheme: 'kimlcards',
    });
  });

  it.each([
    'myshop://paid?order=7',
    'http://shop.example.com/done',
    'tg://resolve?domain=x',
    'http://[::1]:3000/done',
    // Opens a page in a certain browser.
    'x-safari-https://shop.example.com/done',
    'googlechromes://shop.example.com/done',
    // Our web wallet: such a page can open this app again.
    'https://app.kimlwallet.com/wallet/home/send/ethereum-eth/send-funds?address=0x1',
    // The same page, written in ways a browser reads as ours.
    'https://app.dokwallet.com:443/home/send/ethereum-eth/send-funds?address=0x1',
    'https://www.app.kimlwallet.com:8443/home/send/ethereum-eth/send-funds',
    'https://APP.dokwallet.com?address=0x1',
    'https://app.dokwallet.com',
    'https://app.dokwallet.com./home',
    'https://\u1d43pp.dokwallet.com/home',
  ])('asks before opening %s', url => {
    expect(classifyRedirectLink(url).kind).toBe('confirm');
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>1</script>',
    'file:///data/data/app/files/x',
    'content://com.android.contacts/1',
    'intent://x#Intent;scheme=dokwallet;end',
    'tel:+100000000',
    'sms:+100000000?body=hi',
    'mailto:a@b.c',
    'market://details?id=x',
    'itms-apps://apps.apple.com/app/id1',
    'dokwallet://send?address=0xabc&amount=5',
    'kimlwallet://send?address=0xabc',
    'wc:abc@2?relay-protocol=irn',
    'https://',
    'https:///nohost',
    'https://shop.example.com/a b',
    // The site would be other.example, whatever stands before it.
    'https://bank.example.com@other.example/pay',
    'https://bank.example.com%2f@other.example',
    'https://other.example\\@bank.example.com',
    'https://other.example\\.bank.example.com',
    'https://bank.example.com:443@other.example',
    `https://other.example:${'0'.repeat(90)}443`,
    'http://bank.example.com@other.example',
    'http:other.example',
    'https://bank.example.com/\u202egnp.exe',
    'https://bank\u200b.example.com',
    // Signs nobody can see, also in the part after the site.
    'https://bank.example.com/a\u034fb',
    'https://bank.example.com/a\u115fb',
    'https://bank.example.com/a\u180bb',
    'https://bank.example.com/a\u{e0100}b',
    // The system reads these signs as "/", or they look like it.
    'https://other.example\uff0faaa.bank.example.com/pay',
    'https://bank.example.com\u2044pay.other.example/',
    'https://bank.example.com\u2215pay.other.example/',
    'https://bank.example.com\uff20other.example/',
    'x-safari-https://bank.example.com@other.example/',
    'googlechromes://bank.example.com@other.example/',
    'myshop://a\nb',
    'no-scheme.example.com/path',
    '//shop.example.com',
    '',
    null,
    undefined,
    {href: 'https://shop.example.com'},
  ])('refuses %p', url => {
    expect(classifyRedirectLink(url)).toEqual({kind: 'refused'});
  });
});

describe('openRedirectLink', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    console.warn.mockRestore();
  });

  it('opens an https link without asking', async () => {
    await expect(
      openRedirectLink('https://shop.example.com/done?tx_hash=0x1'),
    ).resolves.toBe(true);
    expect(mockAlert.alert).not.toHaveBeenCalled();
    expect(mockLinking.openURL).toHaveBeenCalledWith(
      'https://shop.example.com/done?tx_hash=0x1',
    );
  });

  it.each(['https://shop.example.com/done', 'kimlcards://done'])(
    'asks before it opens %s from a chat',
    async url => {
      const opened = openRedirectLink(url, {isFromChat: true});
      await flush();
      expect(mockLinking.openURL).not.toHaveBeenCalled();
      expect(mockAlert.alert.mock.calls[0][1]).toContain(url);
      press('Cancel');
      await expect(opened).resolves.toBe(false);
      expect(mockLinking.openURL).not.toHaveBeenCalled();
    },
  );

  it('names the site of a link that opens a certain browser', async () => {
    const link = `x-safari-https://bank.example.com.${'a'.repeat(
      60,
    )}.other.example/`;
    const opened = openRedirectLink(link);
    await flush();
    expect(mockAlert.alert.mock.calls[0][1]).toMatch(
      /Site: \S*a\.other\.example\n/,
    );
    press('Cancel');
    await expect(opened).resolves.toBe(false);
  });

  it('opens an address in numbers, as before', async () => {
    for (const url of [
      'https://[2001:db8::1]/x',
      'https://shop.example.com:/x',
    ]) {
      await expect(openRedirectLink(url)).resolves.toBe(true);
    }
    expect(mockAlert.alert).not.toHaveBeenCalled();
  });

  it('names the whole site, however long the address is', async () => {
    const long = `https://bank.example.com.${'a'.repeat(
      50,
    )}.other.example/${'b'.repeat(200)}`;
    const opened = openRedirectLink(long, {isFromChat: true});
    await flush();
    const [title, text] = mockAlert.alert.mock.calls[0];
    expect(title).toBe('Open this page?');
    expect(text).toMatch(/Site: \S*a\.other\.example\n/);
    expect(text.length).toBeLessThan(250);
    press('Cancel');
    await expect(opened).resolves.toBe(false);
  });

  it('opens a site with a port or a name in another script', async () => {
    for (const url of ['https://localhost:3000/x', 'https://münchen.example']) {
      await expect(openRedirectLink(url)).resolves.toBe(true);
    }
  });

  it('opens another app only after the user agrees', async () => {
    const opened = openRedirectLink('myshop://paid?order=7');
    await flush();
    expect(mockLinking.openURL).not.toHaveBeenCalled();
    expect(mockAlert.alert.mock.calls[0][1]).toContain('myshop://paid?order=7');
    press('Open');
    await expect(opened).resolves.toBe(true);
    expect(mockLinking.openURL).toHaveBeenCalledWith('myshop://paid?order=7');
  });

  it('opens nothing when the user says no or dismisses the question', async () => {
    const cancelled = openRedirectLink('myshop://paid');
    await flush();
    press('Cancel');
    await expect(cancelled).resolves.toBe(false);

    const dismissed = openRedirectLink('myshop://paid');
    await flush();
    mockAlert.alert.mock.calls.at(-1)[3].onDismiss();
    await expect(dismissed).resolves.toBe(false);
    expect(mockLinking.openURL).not.toHaveBeenCalled();
  });

  it('never opens a refused link', async () => {
    for (const url of [
      'javascript:alert(1)',
      'dokwallet://send?amount=1',
      undefined,
    ]) {
      await expect(openRedirectLink(url)).resolves.toBe(false);
    }
    expect(mockAlert.alert).not.toHaveBeenCalled();
    expect(mockLinking.openURL).not.toHaveBeenCalled();
  });
});
