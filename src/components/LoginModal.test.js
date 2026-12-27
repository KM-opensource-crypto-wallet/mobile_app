/**
 * The lock covers everything, also an open window.
 *
 *   npx jest src/components/LoginModal.test.js
 */
import React from 'react';
import {Keyboard, Modal} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import LoginModal from 'components/LoginModal';
import {usePreventScreenshotWhile} from 'hooks/usePreventScreenshot';
import {useVisibleUnlessLocked} from 'hooks/useVisibleUnlessLocked';

let mockIsAndroid = false;
jest.mock('utils/dimensions', () => ({
  get IS_ANDROID() {
    return mockIsAndroid;
  },
}));
jest.mock('react-native-screens', () => ({
  FullWindowOverlay: 'FullWindowOverlay',
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: 'SafeAreaProvider',
  SafeAreaInsetsContext: require('react').createContext(null),
}));
jest.mock('components/LoginComponent', () => 'LoginComponent');
jest.mock('components/Toasts', () => 'Toasts');
jest.mock('hooks/usePreventScreenshot', () => ({
  usePreventScreenshotWhile: jest.fn(),
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({
    theme: {backgroundColor: '#fff'},
  }),
}));

const render = visible => {
  let screen;
  act(() => {
    screen = TestRenderer.create(<LoginModal visible={visible} />);
  });
  return {
    root: screen.root,
    set: next => act(() => screen.update(<LoginModal visible={next} />)),
  };
};
const has = (root, type) => root.findAllByType(type).length > 0;
const isWindowOpen = root => root.findByType(Modal).props.visible;
const isCovered = root =>
  root.findAllByProps({testID: 'lock-cover'}).length > 0;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('iPhone', () => {
  beforeEach(() => {
    mockIsAndroid = false;
  });

  it('is a view over the app, not a Modal: iOS drops a second Modal', () => {
    const {root, set} = render(true);
    expect(has(root, 'FullWindowOverlay')).toBe(true);
    expect(has(root, 'LoginComponent')).toBe(true);
    expect(has(root, Modal)).toBe(false);
    expect(Keyboard.dismiss).toHaveBeenCalled();
    set(false);
    expect(has(root, 'FullWindowOverlay')).toBe(false);
  });
});

describe('a window that opens by itself', () => {
  const Window = ({visible}) =>
    useVisibleUnlessLocked(visible) ? 'open' : null;
  const start = (locked, visible) => {
    let screen;
    const app = (isLocked, isAsked) => (
      <>
        <Window visible={isAsked} />
        <LoginModal visible={isLocked} />
      </>
    );
    act(() => {
      screen = TestRenderer.create(app(locked, visible));
    });
    return {
      isOpen: () => JSON.stringify(screen.toJSON()).includes('"open"'),
      set: (...next) => act(() => screen.update(app(...next))),
      close: () => act(() => screen.unmount()),
    };
  };

  it('waits while the app is locked: it would lie over the lock', () => {
    const {isOpen, set, close} = start(true, false);
    set(true, true);
    expect(isOpen()).toBe(false);
    set(false, true);
    expect(isOpen()).toBe(true);
    close();
  });

  it('stays when it was open before, and can be closed', () => {
    const {isOpen, set, close} = start(false, true);
    expect(isOpen()).toBe(true);
    set(true, true);
    expect(isOpen()).toBe(true);
    set(true, false);
    expect(isOpen()).toBe(false);
    set(true, true);
    expect(isOpen()).toBe(false);
    close();
  });
});

describe('Android', () => {
  beforeEach(() => {
    mockIsAndroid = true;
  });

  it('opens the window after the screenshot block, and covers the app until then', () => {
    const {root, set} = render(false);
    expect(isCovered(root)).toBe(false);
    expect(isWindowOpen(root)).toBe(false);
    set(true);
    expect(usePreventScreenshotWhile).toHaveBeenLastCalledWith(true);
    expect(isCovered(root)).toBe(true);
    expect(isWindowOpen(root)).toBe(false);
    act(() => jest.advanceTimersByTime(100));
    expect(isWindowOpen(root)).toBe(true);
    expect(isCovered(root)).toBe(false);
    // The next lock waits again.
    set(false);
    expect(isWindowOpen(root)).toBe(false);
    set(true);
    expect(isWindowOpen(root)).toBe(false);
    expect(isCovered(root)).toBe(true);
  });

  it('a lock that ends within that time opens no window', () => {
    const {root, set} = render(true);
    set(false);
    act(() => jest.advanceTimersByTime(1000));
    expect(isWindowOpen(root)).toBe(false);
    expect(isCovered(root)).toBe(false);
  });
});
