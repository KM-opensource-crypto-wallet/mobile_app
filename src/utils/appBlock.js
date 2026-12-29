import {isNewerVersion} from 'dok-wallet-blockchain-networks/helper';

/**
 * Is this app shown at all? Decided from the last answers of the server and
 * the store, which are saved: a known block counts before they answer again.
 *
 * @returns null, or what is shown instead: `{isUpdate, message}`
 */
export const getAppBlock = ({
  appVersion,
  disableMessage,
  isUpdateRequired,
  statusAppVersion,
  latestVersion,
}) => {
  // The server answered an app version: after an update it is asked again.
  if (disableMessage && statusAppVersion === appVersion) {
    return {isUpdate: !!isUpdateRequired, message: disableMessage};
  }
  return isNewerVersion(latestVersion, appVersion)
    ? {isUpdate: true, message: ''}
    : null;
};
