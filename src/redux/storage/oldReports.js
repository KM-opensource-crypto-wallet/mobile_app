// Earlier versions had an error reporting service: Sentry, and Bugfender before
// it. Their files stay on the phone after an update, and nothing else would ever
// remove them: reports that were not sent yet, the last steps before a crash,
// an id of the installation, and the user's answer whether reports may be sent.
import {deleteMMKV, existsMMKV} from 'react-native-mmkv';
import {deleteItem} from 'react-native-sensitive-info';
import {
  CachesDirectoryPath,
  DocumentDirectoryPath,
  exists,
  unlink,
} from 'react-native-fs';
import {IS_IOS} from 'utils/dimensions';

// Android: the app's folder is one above its "files".
const APP_DIR = DocumentDirectoryPath.replace(/\/[^/]*$/, '');

export const OLD_REPORT_PATHS = Object.freeze([
  // Android
  `${CachesDirectoryPath}/sentry`,
  `${DocumentDirectoryPath}/INSTALLATION`,
  `${APP_DIR}/app_bugfender`,
  `${APP_DIR}/shared_prefs/bugfender.preferences.xml`,
  // iPhone
  `${CachesDirectoryPath}/io.sentry`,
  `${CachesDirectoryPath}/SentryCrash`,
  `${CachesDirectoryPath}/INSTALLATION`,
  `${CachesDirectoryPath}/com.bugfender.BugfenderSDK`,
  `${CachesDirectoryPath}/KSCrash`,
]);
export const OLD_ANSWER_MMKV_ID = 'dok.errorReporting';
// Bugfender's id of this iPhone. The Keychain keeps it even when the app is
// removed.
export const OLD_DEVICE_ID = Object.freeze({
  key: 'com.bugfender.BugfenderSDK.BFLoggerAccount',
  service: 'com.bugfender.BugfenderSDK.BFDeviceIdentifier',
});

/** Tries everything, then throws the first error. */
export const removeOldReports = async () => {
  const results = await Promise.allSettled([
    ...OLD_REPORT_PATHS.map(async path => {
      if (await exists(path)) {
        await unlink(path);
      }
    }),
    (async () => {
      if (existsMMKV(OLD_ANSWER_MMKV_ID) && !deleteMMKV(OLD_ANSWER_MMKV_ID)) {
        throw new Error(`${OLD_ANSWER_MMKV_ID} was not deleted`);
      }
    })(),
    IS_IOS && deleteItem(OLD_DEVICE_ID.key, {service: OLD_DEVICE_ID.service}),
  ]);
  const failed = results.find(({status}) => status === 'rejected');
  if (failed) {
    throw failed.reason;
  }
};
