/**
 * A tapped push opens a plain web link as a web page and nothing else.
 *
 *   npx jest src/utils/pushLink.test.js
 */
jest.mock('utils/inAppBrowser', () => ({
  isInAppBrowserAvailable: jest.fn(async () => true),
  openInAppBrowser: jest.fn(async () => {}),
}));
jest.mock('utils/common', () => ({inAppBrowserOptions: {mock: true}}));

import {getPushWebLink, openPushLink} from 'utils/pushLink';
import {isInAppBrowserAvailable, openInAppBrowser} from 'utils/inAppBrowser';

describe('getPushWebLink', () => {
  it('accepts an https link', () => {
    expect(getPushWebLink('https://dokwallet.com/news')).toBe(
      'https://dokwallet.com/news',
    );
    expect(getPushWebLink('  HTTPS://example.org/a?b=1 ')).toBe(
      'HTTPS://example.org/a?b=1',
    );
  });

  it.each([
    'dokwallet://send?address=0xabc&amount=1',
    'kimlwallet://home',
    'wc:abc@2?relay-protocol=irn',
    'http://example.org',
    'javascript:alert(1)',
    'intent://example#Intent;scheme=dokwallet;end',
    'file:///etc/hosts',
    'https://',
    '',
    null,
    undefined,
    42,
  ])('refuses %p', url => {
    expect(getPushWebLink(url)).toBeNull();
  });
});

describe('openPushLink', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    console.warn.mockRestore();
  });

  it('opens a web link in the in-app browser', async () => {
    await expect(openPushLink('https://dokwallet.com/news')).resolves.toBe(
      true,
    );
    expect(openInAppBrowser).toHaveBeenCalledWith(
      'https://dokwallet.com/news',
      {mock: true},
    );
  });

  it('opens nothing for an app link or no link', async () => {
    await expect(openPushLink('dokwallet://send?amount=1')).resolves.toBe(
      false,
    );
    await expect(openPushLink(undefined)).resolves.toBe(false);
    expect(isInAppBrowserAvailable).not.toHaveBeenCalled();
    expect(openInAppBrowser).not.toHaveBeenCalled();
  });

  it('opens nothing when the in-app browser is missing or fails', async () => {
    isInAppBrowserAvailable.mockResolvedValueOnce(false);
    await expect(openPushLink('https://dokwallet.com')).resolves.toBe(false);
    expect(openInAppBrowser).not.toHaveBeenCalled();

    openInAppBrowser.mockRejectedValueOnce(new Error('closed'));
    await expect(openPushLink('https://dokwallet.com')).resolves.toBe(false);
  });
});
