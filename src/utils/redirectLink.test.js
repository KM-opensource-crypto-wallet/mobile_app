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
