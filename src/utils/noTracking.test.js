/**
 * The wallet has no error reporting, no analytics and no usage statistics: what
 * a user does with a wallet stays on the phone. This fails when such a service
 * comes back, also as a part of another package.
 *
 * WalletConnect's statistics: see service/walletconnect.noStatistics.test.js in
 * the shared code.
 *
 *   npx jest src/utils/noTracking.test.js
 */
import fs from 'fs';
import path from 'path';

const read = file => fs.readFileSync(file, 'utf8');

const PACKAGES = [
  '@amplitude/',
  '@bugfender/',
  '@bugsnag/',
  '@datadog/',
  '@firebase/analytics',
  '@google-analytics/',
  '@microsoft/applicationinsights',
  '@microsoft/clarity',
  '@mixpanel/',
  '@newrelic/',
  '@next/third-parties',
  '@openreplay/',
  '@react-native-firebase/analytics',
  '@react-native-firebase/crashlytics',
  '@react-native-firebase/perf',
  '@segment/',
  '@sentry/',
  '@vercel/analytics',
  '@vercel/speed-insights',
  'amplitude-js',
  'expo-analytics',
  'logrocket',
  'mixpanel',
  'newrelic',
  'posthog',
  'react-ga',
  'react-native-adjust',
  'react-native-appsflyer',
  'react-native-branch',
  'react-native-bugfender',
  'react-native-clarity',
  'react-native-device-activity-analytics',
  'react-native-fbsdk',
  'react-native-flurry',
  'react-native-ux-cam',
  'react-native-uxcam',
  'rollbar',
];
const HOSTS =
  /sentry\.io|google-analytics\.com|googletagmanager\.com|bugfender|bugsnag\.com|amplitude\.com|mixpanel\.com|segment\.(?:io|com)|posthog\.com|datadoghq|crashlytics|pulse\.walletconnect/i;

// Names them only to delete what older versions left.
const CLEANER = path.join('src', 'redux', 'storage', 'oldReports.js');

const SOURCES = ['src', 'ios', 'android', 'dok-wallet-blockchain-networks'];
const SKIP = /^(?:Pods|build|node_modules|docs|libsodium-stable|vendor|\..*)$/;
const CODE = /\.(?:jsx?|tsx?|swift|kt|java|mm?|h|gradle|xml|plist|ya?ml)$/;
const files = dir =>
  fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return SKIP.test(entry.name) ? [] : files(file);
    }
    return CODE.test(entry.name) && !/\.test\.jsx?$/.test(entry.name)
      ? [file]
      : [];
  });

it('no package of such a service is installed, not even through another', () => {
  // `"@sentry/core@^8", "@sentry/core@^8.1":` or `lodash@^4:`
  const installed = [...read('yarn.lock').matchAll(/^"?(@?[^@\s"]+)@/gm)].map(
    ([, name]) => name,
  );
  expect(installed.length).toBeGreaterThan(500);
  expect(
    installed.filter(name => PACKAGES.some(start => name.startsWith(start))),
  ).toEqual([]);
});

it('no code names a server of such a service', () => {
  const all = SOURCES.flatMap(files);
  expect(all.length).toBeGreaterThan(500);
  expect(all.filter(file => HOSTS.test(read(file)))).toEqual([CLEANER]);
  expect(read(CLEANER)).not.toContain('http');
});

// OneSignal and Firebase carry the transaction notifications. Both collect
// data as soon as they run, so they run only for who has one.
it('nothing starts them at the start of the app', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  expect(manifest).toMatch(
    /"firebase_messaging_auto_init_enabled"\s+android:value="false"/,
  );
  // The usage data of Google's QR reader.
  expect(manifest).toMatch(/TransportBackendDiscovery"\s+tools:node="remove"/);
  // These start OneSignal after an update, a restart and in the background.
  for (const starter of [
    'com.onesignal.notifications.receivers.BootUpReceiver',
    'com.onesignal.notifications.receivers.UpgradeReceiver',
    'com.onesignal.core.services.SyncJobService',
  ]) {
    expect(manifest.replace(/\s+/g, ' ')).toContain(
      `android:name="${starter}" android:enabled="false"`,
    );
  }
  const android = read(
    'android/app/src/main/java/com/coinswallet/MainApplication.kt',
  );
  expect(android).toContain('OneSignal.consentRequired = true');
  const iphone = read('ios/AppDelegate.swift');
  expect(iphone).toContain('forKey: "oneSignalInUse"');
  // ... but not the push that was tapped right after the update.
  expect(iphone).toContain('LaunchOptionsKey.remoteNotification');
  // AppDelegate drops the library's own start: the one without an app id.
  const library = read(
    'node_modules/react-native-onesignal/ios/RCTOneSignal/RCTOneSignal.mm',
  );
  expect(library).toContain('[OneSignal initialize:nil withLaunchOptions:');
});

// Everybody with a cable, and some apps of the phone's maker, can read it.
it('our own Android code writes into the log of the phone only in developer builds', () => {
  const LOG =
    /\bLog\.[a-z]+\(|\bSystem\.(?:out|err)\b|printStackTrace|\bprintln\(/;
  const unguarded = files('android/app/src/main/java').flatMap(file =>
    read(file)
      .split('\n')
      .filter(line => !/^\s*\/\//.test(line) && LOG.test(line))
      .filter(line => !/^\s*if \(BuildConfig\.DEBUG\) /.test(line))
      .map(line => `${file}: ${line.trim()}`),
  );
  expect(unguarded).toEqual([]);
});

// Loading it gives WalletConnect's library the name and version of the app and
// the system, and the library puts them into the address it connects to.
it('nobody loads the package of WalletConnect for phones', () => {
  const IMPORT =
    /(?:from|import|require\()\s*['"]@walletconnect\/react-native-compat/;
  expect(
    SOURCES.flatMap(files).filter(file => IMPORT.test(read(file))),
  ).toEqual([]);
});
