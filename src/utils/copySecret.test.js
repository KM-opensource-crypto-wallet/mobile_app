/**
 * A copied private key is removed from the clipboard after a short time,
 * and only when the clipboard still holds it.
 *
 *   npx jest src/utils/copySecret.test.js
 */
// Shared with the mocks below (jest only lets a mock factory reach variables
// whose name starts with "mock").
const mockState = {clipboard: '', appState: 'active', listener: undefined};

jest.mock('@react-native-clipboard/clipboard', () => ({
  __esModule: true,
  default: {
    setString: jest.fn(value => {
      mockState.clipboard = value;
    }),
    getString: jest.fn(async () => mockState.clipboard),
  },
}));
jest.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return mockState.appState;
    },
    addEventListener: jest.fn((event, listener) => {
      mockState.listener = listener;
      return {remove: jest.fn()};
    }),
  },
}));

const KEY = '0x' + '11'.repeat(32);
const load = () => {
  jest.resetModules();
  return {
    ...require('utils/copySecret'),
    Clipboard: require('@react-native-clipboard/clipboard').default,
  };
};
const flush = async () => {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
};

describe('copySecret', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockState.clipboard = '';
    mockState.appState = 'active';
    mockState.listener = undefined;
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('copies the key and removes it after 60 seconds', async () => {
    const {copySecret} = load();
    expect(copySecret(KEY)).toBe(true);
    expect(mockState.clipboard).toBe(KEY);

    jest.advanceTimersByTime(59000);
    await flush();
    expect(mockState.clipboard).toBe(KEY);

    jest.advanceTimersByTime(1000);
    await flush();
    expect(mockState.clipboard).toBe('');
  });

  it('leaves alone whatever the user copied afterwards', async () => {
    const {copySecret} = load();
    copySecret(KEY);
    mockState.clipboard = 'an address copied later';
    jest.advanceTimersByTime(60000);
    await flush();
    expect(mockState.clipboard).toBe('an address copied later');
  });

  it('removes a key that expired in the background when the app comes back', async () => {
    const {copySecret, Clipboard} = load();
    copySecret(KEY);
    mockState.appState = 'background';
    jest.advanceTimersByTime(60000);
    await flush();
    // Not readable in the background: nothing was read or cleared yet.
    expect(Clipboard.getString).not.toHaveBeenCalled();
    expect(mockState.clipboard).toBe(KEY);

    mockState.appState = 'active';
    mockState.listener('active');
    await flush();
    expect(mockState.clipboard).toBe('');
  });

  it('does nothing on return before the time is up', async () => {
    const {copySecret, Clipboard} = load();
    copySecret(KEY);
    jest.advanceTimersByTime(10000);
    mockState.listener('active');
    await flush();
    expect(Clipboard.getString).not.toHaveBeenCalled();
    expect(mockState.clipboard).toBe(KEY);
  });

  it('restarts the time when another key is copied', async () => {
    const {copySecret} = load();
    const second = '0x' + '22'.repeat(32);
    copySecret(KEY);
    jest.advanceTimersByTime(40000);
    copySecret(second);
    jest.advanceTimersByTime(40000);
    await flush();
    expect(mockState.clipboard).toBe(second);
    jest.advanceTimersByTime(20000);
    await flush();
    expect(mockState.clipboard).toBe('');
  });

  it('copies nothing when there is no key', () => {
    const {copySecret, Clipboard} = load();
    expect(copySecret(undefined)).toBe(false);
    expect(copySecret('')).toBe(false);
    expect(Clipboard.setString).not.toHaveBeenCalled();
  });

  it('survives a clipboard that cannot be read', async () => {
    const {copySecret, Clipboard} = load();
    copySecret(KEY);
    Clipboard.getString.mockRejectedValueOnce(new Error('denied'));
    jest.advanceTimersByTime(60000);
    await flush();
    expect(mockState.clipboard).toBe(KEY);
  });
});
