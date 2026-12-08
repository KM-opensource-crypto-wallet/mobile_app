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

beforeEach(() => {
  jest.clearAllMocks();
});

describe('setSentryEnabled', () => {
  it('closes a running client when reports are turned off', async () => {
    const logger = loadLogger();
    logger.initSentry();
    await logger.setSentryEnabled(false);
    expect(Sentry.close).toHaveBeenCalledTimes(1);
  });

  it('starts Sentry again with the support id when reports are turned back on', async () => {
    const logger = loadLogger();
    logger.initSentry();
    logger.setUserContext('install-id-1');
    await logger.setSentryEnabled(false);
    await logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(2);
    expect(Sentry.setUser).toHaveBeenLastCalledWith({id: 'install-id-1'});
  });

  it('keeps a running client when reports stay on', async () => {
    const logger = loadLogger();
    logger.initSentry();
    await logger.setSentryEnabled(true);
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    expect(Sentry.close).not.toHaveBeenCalled();
  });
});
