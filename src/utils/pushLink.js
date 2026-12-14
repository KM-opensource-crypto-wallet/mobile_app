import {isInAppBrowserAvailable, openInAppBrowser} from 'utils/inAppBrowser';
import {inAppBrowserOptions} from 'utils/common';

/*
 * The link of a tapped push notification.
 *
 * The push SDK is told not to open links itself (Info.plist
 * OneSignal_suppress_launch_urls, AndroidManifest
 * com.onesignal.suppressLaunchURLs), so a push cannot start one of the app's
 * own link actions. Only a plain https link is opened, and as a web page in
 * the in-app browser, which never hands it back to the app's link handler.
 */
export const getPushWebLink = url =>
  typeof url === 'string' && /^https:\/\/[^\s/?#]+/i.test(url.trim())
    ? url.trim()
    : null;

export const openPushLink = async url => {
  const link = getPushWebLink(url);
  if (!link) {
    return false;
  }
  try {
    if (!(await isInAppBrowserAvailable())) {
      return false;
    }
    await openInAppBrowser(link, inAppBrowserOptions);
    return true;
  } catch (e) {
    console.warn('push link could not be opened');
    return false;
  }
};
