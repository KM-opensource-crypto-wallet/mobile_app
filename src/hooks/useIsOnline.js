import {useEffect, useState} from 'react';
import {AppState} from 'react-native';
import NetInfo from '@react-native-community/netinfo';

// NetInfo would ask a server of Google every minute whether the internet can
// be reached. Nobody here reads that answer.
NetInfo.configure({reachabilityShouldRun: () => false});

/**
 * False only when the phone says that it has no connection. Not known yet, and
 * a network of a kind NetInfo does not know (USB, satellite: `isConnected` is
 * false there), count as online.
 */
export const useIsOnline = () => {
  const [isOnline, setIsOnline] = useState(true);
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state =>
      setIsOnline(state?.isConnected !== false || state.type === 'unknown'),
    );
    // A change while the app was in the background can come without an event.
    const subscription = AppState.addEventListener('change', appState => {
      if (appState === 'active') {
        NetInfo.refresh().catch(() => {});
      }
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, []);
  return isOnline;
};
