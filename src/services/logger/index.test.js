import {supportIdOf} from 'dok-wallet-blockchain-networks/helper/supportId';
import * as Sentry from '@sentry/react-native';

jest.mock('utils/wlData', () => ({
  SENTRY_DSN: 'https://public@example.ingest.sentry.io/1',
  wlName: 'dokwallet',
}));

// A launch is a fresh module registry (loadLogger isolates it), but MMKV files
// outlive it, so the stored error-report choice lives out here.
const mockMmkvFiles = new Map();
jest.mock('react-native-mmkv', () => ({
  createMMKV: ({id}) => {
    if (!mockMmkvFiles.has(id)) {
      mockMmkvFiles.set(id, new Map());
    }
    const data = mockMmkvFiles.get(id);
    return {
      getBoolean: key =>
        typeof data.get(key) === 'boolean' ? data.get(key) : undefined,
      set: (key, value) => {
        data.set(key, value);
      },
      remove: key => data.delete(key),
    };
  },
}));

const loadLogger = () => {
  let logger;
  jest.isolateModules(() => {
    logger = require('./index');
  });
  return logger;
};

// A close() whose flush is still running, as when reports go off mid-session.
const holdClose = () => {
  let finishClose;
  Sentry.close.mockReturnValueOnce(
    new Promise(resolve => {
      finishClose = resolve;
    }),
  );
  return () => finishClose(true);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockMmkvFiles.clear();
});

describe('setSentryEnabled', () => {
  it('does not start Sentry before the user agrees', async () => {
    const logger = loadLogger();
    await logger.setSentryEnabled(false);
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(Sentry.close).not.toHaveBeenCalled();
  });

  it('starts Sentry with the support id once the user agrees', async () => {
    const logger = loadLogger();
    logger.setUserContext('install-id-1');
    await logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    // The one-way Support ID, never the install id itself.
    expect(Sentry.setUser).toHaveBeenLastCalledWith({
      id: supportIdOf('install-id-1'),
    });
    expect(logger.getSupportId()).toBe(supportIdOf('install-id-1'));
  });

  it('closes a running client when reports are turned off', async () => {
    const logger = loadLogger();
    await logger.setSentryEnabled(true);
    await logger.setSentryEnabled(false);
    expect(Sentry.close).toHaveBeenCalledTimes(1);
  });

  it('starts Sentry again when reports are turned back on', async () => {
    const logger = loadLogger();
    await logger.setSentryEnabled(true);
    await logger.setSentryEnabled(false);
    await logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(2);
  });

  it('waits for a pending close before starting again', async () => {
    const logger = loadLogger();
    await logger.setSentryEnabled(true);
    const finishClose = holdClose();
    const closing = logger.setSentryEnabled(false);
    const opening = logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    finishClose();
    await Promise.all([closing, opening]);
    expect(Sentry.init).toHaveBeenCalledTimes(2);
  });

  it('stays off when reports are turned off again before closing ends', async () => {
    const logger = loadLogger();
    await logger.setSentryEnabled(true);
    const finishClose = holdClose();
    const closing = logger.setSentryEnabled(false);
    const opening = logger.setSentryEnabled(true);
    const closingAgain = logger.setSentryEnabled(false);
    finishClose();
    await Promise.all([closing, opening, closingAgain]);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
  });

  it('keeps a running client when reports stay on', async () => {
    const logger = loadLogger();
    await logger.setSentryEnabled(true);
    await logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    expect(Sentry.close).not.toHaveBeenCalled();
  });
});

describe('startSentryIfChosen', () => {
  // What index.js does on the next launch, before storage has bootstrapped.
  const nextLaunch = () => {
    jest.clearAllMocks();
    const logger = loadLogger();
    logger.startSentryIfChosen();
    return logger;
  };

  it('does not start Sentry before the user has chosen', () => {
    nextLaunch();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('starts Sentry at launch once the user has agreed', async () => {
    await loadLogger().setSentryEnabled(true);
    const logger = nextLaunch();
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    // Main then applies the rehydrated setting: no second client.
    await logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
  });

  it('stays off at launch once the user has said no', async () => {
    const earlier = loadLogger();
    await earlier.setSentryEnabled(true);
    await earlier.setSentryEnabled(false);
    nextLaunch();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('stops again when the rehydrated setting says off', async () => {
    await loadLogger().setSentryEnabled(true);
    const logger = nextLaunch();
    await logger.setSentryEnabled(false);
    expect(Sentry.close).toHaveBeenCalledTimes(1);
    nextLaunch();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('asks again after "Delete all data" clears the choice', async () => {
    const earlier = loadLogger();
    await earlier.setSentryEnabled(true);
    earlier.clearErrorReportingChoice();
    nextLaunch();
    expect(Sentry.init).not.toHaveBeenCalled();
  });
});

// The native part of Sentry adds its entries after beforeBreadcrumb.
describe('breadcrumbs of an error report', () => {
  const ADDRESS = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
  const options = async () => {
    await loadLogger().setSentryEnabled(true);
    return Sentry.init.mock.calls[0][0];
  };

  it('has no entry of a request, and the others are filtered', async () => {
    const {beforeSend, enableNetworkBreadcrumbs} = await options();
    const {breadcrumbs} = beforeSend({
      breadcrumbs: [
        {
          type: 'http',
          category: 'http',
          level: 'info',
          data: {url: `https://node.example/${ADDRESS}`, 'http.query': 'k=1'},
        },
        {category: 'console', level: 'log', message: 'noise'},
        {category: 'app.lifecycle', message: `state ${ADDRESS}`},
        {category: 'send', data: {tx_hash: '0xabc', chain: 'bitcoin'}},
      ],
    });
    expect(breadcrumbs).toEqual([
      {category: 'app.lifecycle', message: 'state [REDACTED_ADDRESS]'},
      {category: 'send', data: {tx_hash: '0xabc', chain: 'bitcoin'}},
    ]);
    // The report of a native crash never passes beforeSend.
    expect(enableNetworkBreadcrumbs).toBe(false);
  });

  it('notes of a touch only the names of elements', async () => {
    const {beforeSend, beforeBreadcrumb} = await options();
    const touch = category => ({
      category,
      type: 'user',
      message: 'Touch event within element: My savings',
      data: {
        clickCount: 3,
        node: {name: 'Row', label: 'My savings'},
        path: [
          {label: 'My savings'},
          {name: 'Row', label: 'My savings', element: 'View', file: 'Row.js'},
          {name: 'List', label: 'savings'},
        ],
      },
    });
    for (const category of ['touch', 'ui.click', 'ui.multiClick']) {
      const noted = {
        category,
        type: 'user',
        message: 'Touch event within element: Row',
        data: {
          path: [
            {name: 'Row', element: 'View', file: 'Row.js'},
            {name: 'List'},
          ],
        },
      };
      expect(beforeBreadcrumb(touch(category))).toEqual(noted);
      // The native part adds its own later.
      expect(beforeSend({breadcrumbs: [touch(category)]}).breadcrumbs).toEqual([
        noted,
      ]);
      expect(beforeBreadcrumb({category, message: 'My savings'})).toEqual({
        category,
        message: 'Touch event within element: unknown',
        data: {path: []},
      });
    }
  });

  it('a report still goes out when an entry cannot be filtered', async () => {
    const {beforeSend} = await options();
    const broken = {
      category: 'x',
      get message() {
        throw new Error('unreadable');
      },
    };
    const event = beforeSend({
      message: 'It failed',
      breadcrumbs: [broken, null, {category: 'y', message: 'fine'}],
    });
    expect(event.message).toBe('It failed');
    expect(event.breadcrumbs).toEqual([{category: 'y', message: 'fine'}]);
    expect(beforeSend({message: 'none'})).toEqual({message: 'none'});
  });
});

describe('attachDokApiLogging', () => {
  const failWith = async error => {
    const handlers = {};
    const axios = {
      interceptors: {
        response: {
          use: jest.fn((onOk, onError) => {
            handlers.onError = onError;
          }),
        },
      },
    };
    loadLogger().attachDokApiLogging(axios);
    await expect(handlers.onError(error)).rejects.toBe(error);
    return Sentry.logger.warn.mock.calls[0];
  };

  it('logs the path with ids replaced and without query or body', async () => {
    const [message, attributes] = await failWith({
      config: {
        method: 'get',
        url: '/notification-subscriptions/3f2b8c1e-7a4d-4e9b-9c2f-1d5e6a7b8c9d?x=1',
        data: {walletAddress: 'bc1qexample'},
      },
      response: {status: 500, data: {userId: 'u-1'}},
      code: 'ERR_BAD_RESPONSE',
    });
    expect(message).toBe('dokapi.failed');
    expect(attributes).toEqual({
      method: 'GET',
      path: '/notification-subscriptions/:id',
      status: 500,
      code: 'ERR_BAD_RESPONSE',
    });
  });

  it('replaces a 24-hex record id in the path', async () => {
    const [, attributes] = await failWith({
      config: {
        method: 'delete',
        url: '/notification-subscriptions/65a1f0c2b3d4e5f6a7b8c9d0',
      },
      response: {status: 404},
    });
    expect(attributes.path).toBe('/notification-subscriptions/:id');
  });
});
