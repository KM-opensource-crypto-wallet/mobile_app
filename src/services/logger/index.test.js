import * as Sentry from '@sentry/react-native';

jest.mock('utils/wlData', () => ({
  SENTRY_DSN: 'https://public@example.ingest.sentry.io/1',
  wlName: 'dokwallet',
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
    expect(Sentry.setUser).toHaveBeenLastCalledWith({id: 'install-id-1'});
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
