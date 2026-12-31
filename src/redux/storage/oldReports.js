// Earlier versions had an error reporting service (Sentry). Its files stay on
// the phone after an update, and nothing else would ever remove them: reports
// that were not sent yet, the last steps before a crash, an id of the
// installation, and the user's answer whether reports may be sent.
import {deleteMMKV, existsMMKV} from 'react-native-mmkv';
import {
  CachesDirectoryPath,
  DocumentDirectoryPath,
  exists,
  unlink,
} from 'react-native-fs';

export const OLD_REPORT_PATHS = Object.freeze([
  // Android
  `${CachesDirectoryPath}/sentry`,
  `${DocumentDirectoryPath}/INSTALLATION`,
  // iPhone
  `${CachesDirectoryPath}/io.sentry`,
  `${CachesDirectoryPath}/SentryCrash`,
  `${CachesDirectoryPath}/INSTALLATION`,
]);
export const OLD_ANSWER_MMKV_ID = 'dok.errorReporting';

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
  ]);
  const failed = results.find(({status}) => status === 'rejected');
  if (failed) {
    throw failed.reason;
  }
};
