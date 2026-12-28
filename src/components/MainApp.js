import React, {useCallback, useEffect, useState} from 'react';
import {Provider} from 'react-redux';
import {PersistGate} from 'redux-persist/integration/react';
import {persistor, store} from 'redux/store';
import {Provider as PaperProvider} from 'react-native-paper';
import Main from 'components/main';
import {ThemeProvider} from 'theme/ThemeContext';
import Toasts from 'components/Toasts';
import BootSplash from 'react-native-bootsplash';
import ErrorBoundary from 'react-native-error-boundary';
import ErrorComponent from 'components/ErrorComponent';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {DokApi} from 'dok-wallet-blockchain-networks/config/dokApi';
import {
  initializeDokApiIntegrity,
  setupDokApiIntegrity,
} from 'utils/apiIntegrity';
import {LocalNotificationProvider} from 'providers/LocalNotificationProvider';
import {attachDokApiLogging, captureError} from 'services/logger';

// Register interceptors at module load time so they are guaranteed to be
// present before any component renders or dispatches an API call.
// (React fires children's useEffect before parents', so doing this inside
// a useEffect would leave a window where Main's effects fire unprotected.)
setupDokApiIntegrity(DokApi);
attachDokApiLogging(DokApi);

// A phone without internet cannot register: the wallet opens all the same, and
// every request still waits for the registration (setupDokApiIntegrity).
const INTEGRITY_WAIT_MS = 5 * 1000;

export default function MainApp() {
  const [integrityReady, setIntegrityReady] = useState(false);

  // Render errors that reach the root boundary take the whole app down, so
  // report them as fatal with the component stack for grouping.
  const onError = useCallback((error, stackTrace) => {
    captureError(error, {
      level: 'fatal',
      tags: {boundary: 'app'},
      extra: {componentStack: stackTrace},
    });
    // Main hides it, but not when it crashed before it was ready: the splash
    // would stay over the error page.
    BootSplash.hide({fade: true}).catch(e =>
      captureError(e, {tags: {area: 'bootsplash'}}),
    );
  }, []);

  useEffect(() => {
    // Pre-warm the platform token provider (Android) / pre-register the device
    // (iOS) before allowing child components to mount and fire API calls.
    // .finally() ensures the gate opens even if initialization fails gracefully.
    const open = () => setIntegrityReady(true);
    const timer = setTimeout(open, INTEGRITY_WAIT_MS);
    initializeDokApiIntegrity().finally(() => {
      clearTimeout(timer);
      open();
    });
    return () => clearTimeout(timer);
  }, []);

  return (
    <LocalNotificationProvider>
      {/* Around the boundary: the error page needs the store ("Delete all
          data") and would crash too without it. */}
      <Provider store={store}>
        <ErrorBoundary onError={onError} FallbackComponent={ErrorComponent}>
          {/* Nothing renders until every persisted slice has rehydrated, so
              routing never sees a pre-rehydration `hasAccount`. */}
          <PersistGate loading={null} persistor={persistor}>
            <PaperProvider>
              <ThemeProvider>
                <SafeAreaProvider>
                  {integrityReady && <Main />}
                  <Toasts />
                </SafeAreaProvider>
              </ThemeProvider>
            </PaperProvider>
          </PersistGate>
        </ErrorBoundary>
      </Provider>
    </LocalNotificationProvider>
  );
}
