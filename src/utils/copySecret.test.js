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
  NativeModules: {NativeKeygen: {}},
  Platform: {OS: 'ios'},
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
    native: require('react-native').NativeModules.NativeKeygen,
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
    const isCopied = copySecret(KEY);
    expect(mockState.clipboard).toBe(KEY);
    expect(await isCopied).toBe(true);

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

  describe('with the method of the app itself', () => {
    const loadNative = setSecretClipboard => {
      const loaded = load();
      loaded.native.setSecretClipboard = setSecretClipboard;
      return loaded;
    };

    it('the key goes through it, both ways', async () => {
      const setSecretClipboard = jest.fn(async text => {
        mockState.clipboard = text;
      });
      const {copySecret, Clipboard} = loadNative(setSecretClipboard);
      expect(await copySecret(KEY)).toBe(true);
      expect(setSecretClipboard).toHaveBeenLastCalledWith(KEY, 60);
      jest.advanceTimersByTime(60000);
      await flush();
      expect(setSecretClipboard).toHaveBeenLastCalledWith('', 60);
      expect(mockState.clipboard).toBe('');
      expect(Clipboard.setString).not.toHaveBeenCalled();
    });

    it('a key it cannot copy is copied the usual way', async () => {
      const {copySecret} = loadNative(async () => {
        throw new Error('refused');
      });
      expect(await copySecret(KEY)).toBe(true);
      await flush();
      expect(mockState.clipboard).toBe(KEY);
      jest.advanceTimersByTime(60000);
      await flush();
      expect(mockState.clipboard).toBe('');
    });

    it('an answer that comes late changes nothing any more', async () => {
      const second = '0x' + '22'.repeat(32);
      const refusals = [];
      const {copySecret} = loadNative(
        () =>
          new Promise((resolve, reject) => {
            refusals.push(() => reject(new Error('refused')));
          }),
      );
      // A second key was copied meanwhile, and that one is reported.
      const first = copySecret(KEY);
      const next = copySecret(second);
      refusals[1]();
      expect(await next).toBe(true);
      expect(mockState.clipboard).toBe(second);
      refusals[0]();
      expect(await first).toBeUndefined();
      expect(mockState.clipboard).toBe(second);
      // An address was copied meanwhile.
      const late = copySecret(KEY);
      jest.advanceTimersByTime(3000);
      mockState.clipboard = 'an address copied later';
      refusals[2]();
      expect(await late).toBe(false);
      expect(mockState.clipboard).toBe('an address copied later');
    });
  });

  // The phone refused the second key after a while: the first one is still in
  // the clipboard, and its time goes on.
  it('still removes the first key when a second one could not be copied', async () => {
    const loaded = load();
    const {copySecret} = loaded;
    let refuse;
    loaded.native.setSecretClipboard = jest.fn(async text => {
      mockState.clipboard = text;
    });
    await copySecret(KEY);
    jest.advanceTimersByTime(40000);
    loaded.native.setSecretClipboard.mockImplementationOnce(
      () => new Promise((_, reject) => (refuse = reject)),
    );
    const second = copySecret('0x' + '22'.repeat(32));
    jest.advanceTimersByTime(3000);
    refuse(new Error('refused'));
    expect(await second).toBe(false);
    expect(mockState.clipboard).toBe(KEY);

    jest.advanceTimersByTime(16999);
    await flush();
    expect(mockState.clipboard).toBe(KEY);
    jest.advanceTimersByTime(1);
    await flush();
    expect(mockState.clipboard).toBe('');
  });

  it('says on Android that the app must stay open until then', () => {
    const {getSecretCopiedNote} = load();
    const note = 'It is removed from the clipboard after 60 seconds.';
    expect(getSecretCopiedNote()).toBe(note);
    require('react-native').Platform.OS = 'android';
    expect(getSecretCopiedNote()).toBe(
      `${note} Do not close the app before then.`,
    );
  });

  it('copies nothing when there is no key', async () => {
    const {copySecret, Clipboard} = load();
    expect(await copySecret(undefined)).toBe(false);
    expect(await copySecret('')).toBe(false);
    expect(Clipboard.setString).not.toHaveBeenCalled();
  });

  describe('tries again when the app comes back to the front', () => {
    const expire = async () => {
      jest.advanceTimersByTime(60000);
      await flush();
      expect(mockState.clipboard).toBe(KEY);
    };
    const comeBack = async () => {
      mockState.listener('active');
      await flush();
    };

    it('after a clipboard that could not be read', async () => {
      const {copySecret, Clipboard} = load();
      copySecret(KEY);
      Clipboard.getString.mockRejectedValueOnce(new Error('denied'));
      await expire();
      await comeBack();
      expect(mockState.clipboard).toBe('');
    });

    // The same key is copied again while the clipboard is read for the first one.
    it.each(['before', 'after'])(
      'but a key copied again %s the failure keeps its own 60 seconds',
      async order => {
        const loaded = load();
        const {copySecret, Clipboard} = loaded;
        let failRead;
        let copied;
        await copySecret(KEY);
        Clipboard.getString.mockImplementationOnce(
          () => new Promise((_, reject) => (failRead = reject)),
        );
        await expire();
        loaded.native.setSecretClipboard = jest.fn(
          () => new Promise(resolve => (copied = resolve)),
        );
        const again = copySecret(KEY);
        const steps = [() => copied(), () => failRead(new Error('denied'))];
        for (const step of order === 'before' ? steps : steps.reverse()) {
          step();
          await flush();
        }
        expect(await again).toBe(true);
        delete loaded.native.setSecretClipboard;
        await comeBack();
        expect(mockState.clipboard).toBe(KEY);
        await jest.advanceTimersByTimeAsync(60000);
        expect(mockState.clipboard).toBe('');
      },
    );

    it('after a removal that failed late, but not over a newer copy', async () => {
      const loaded = load();
      const {copySecret} = loaded;
      let refuse;
      loaded.native.setSecretClipboard = jest.fn(async text => {
        mockState.clipboard = text;
      });
      const failOnce = () =>
        loaded.native.setSecretClipboard.mockImplementationOnce(
          () => new Promise((_, reject) => (refuse = reject)),
        );
      const failLate = async () => {
        jest.advanceTimersByTime(3000);
        refuse(new Error('refused'));
        await flush();
      };
      await copySecret(KEY);
      failOnce();
      await expire();
      await failLate();
      expect(mockState.clipboard).toBe(KEY);
      failOnce();
      await comeBack();
      // Copied while the removal is on its way.
      const second = '0x' + '22'.repeat(32);
      await copySecret(second);
      await failLate();
      await comeBack();
      expect(mockState.clipboard).toBe(second);
    });
  });
});
