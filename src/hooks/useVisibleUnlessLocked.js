import {useRef, useSyncExternalStore} from 'react';

/*
 * Whether the lock (components/LoginModal) is open. A native Modal opened after
 * it lies above it, on both platforms, and could be used without the password.
 */
let isLocked = false;
const listeners = new Set();

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const setAppLocked = locked => {
  if (locked !== isLocked) {
    isLocked = locked;
    listeners.forEach(listener => listener());
  }
};

/**
 * `visible` of a native Modal that can open without a tap (an answer, a link):
 * while the app is locked it waits for the unlock. One that was open before
 * stays; the lock lies over it.
 */
export const useVisibleUnlessLocked = visible => {
  const locked = useSyncExternalStore(subscribe, () => isLocked);
  const isShown = useRef(false);
  isShown.current = !!visible && (isShown.current || !locked);
  return isShown.current;
};
