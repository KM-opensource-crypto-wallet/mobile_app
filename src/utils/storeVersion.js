import axios from 'axios';
import {getBundleId, getSystemVersion} from 'react-native-device-info';
import {isNewerVersion} from 'dok-wallet-blockchain-networks/helper';
import {IS_IOS} from 'utils/dimensions';

// The version of a debug build says nothing.
export const IS_STORE_CHECKED = !__DEV__;

const TIMEOUT_MS = 15 * 1000;

const fetchAppStoreVersion = async () => {
  const resp = await axios.get(
    `https://itunes.apple.com/lookup?bundleId=${getBundleId()}`,
    {timeout: TIMEOUT_MS},
  );
  const results = resp?.data?.results;
  if (!Array.isArray(results)) {
    throw new Error('The App Store sent no version');
  }
  const {version, minimumOsVersion} = results[0] ?? {};
  // Nobody is locked out by a version this phone cannot install.
  return version && !isNewerVersion(minimumOsVersion, getSystemVersion())
    ? version
    : '';
};

const fetchPlayStoreVersion = async () => {
  const resp = await axios.get(
    `https://play.google.com/store/apps/details?id=${getBundleId()}&hl=en`,
    {timeout: TIMEOUT_MS},
  );
  const page = String(resp?.data);
  const found =
    page.match(/Current Version.+?>(\d+(?:\.\d+)+)<\/span>/) ||
    page.match(/\[\[\["(\d+(?:\.\d+)+)"]]/);
  // The page has no fixed form. Asking again would load the same one.
  return found?.[1] ?? '';
};

/**
 * The newest version of the store that this phone can install, '' when there is
 * none or the page does not say. Rejects without an answer of the store.
 */
export const fetchStoreVersion = IS_IOS
  ? fetchAppStoreVersion
  : fetchPlayStoreVersion;
