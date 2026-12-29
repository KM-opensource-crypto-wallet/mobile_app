/**
 *   npx jest src/utils/storeVersion.test.js
 */
import axios from 'axios';

jest.mock('axios', () =>
  Object.assign(jest.requireActual('axios'), {get: jest.fn()}),
);
jest.mock('react-native-device-info', () => ({
  getBuildNumber: () => '7',
  getBundleId: () => 'com.dok.wallet',
  getSystemVersion: () => '16.7.2',
  getVersion: () => '2.34',
}));

const load = isIOS => {
  let fetchStoreVersion;
  jest.isolateModules(() => {
    jest.doMock('utils/dimensions', () => ({IS_IOS: isIOS}));
    ({fetchStoreVersion} = require('utils/storeVersion'));
  });
  return fetchStoreVersion;
};
const answer = data => axios.get.mockResolvedValue({data});

beforeEach(() => axios.get.mockReset());

describe('App Store', () => {
  const ask = load(true);

  it('gives the version, and does not wait for ever', async () => {
    answer({resultCount: 1, results: [{version: '0.0.46'}]});
    await expect(ask()).resolves.toBe('0.0.46');
    expect(axios.get.mock.calls[0][0]).toMatch(
      /^https:\/\/itunes\.apple\.com\/lookup\?bundleId=/,
    );
    expect(axios.get.mock.calls[0][1].timeout).toBeGreaterThan(0);
  });

  it('an app that is not in the store has no newer version', async () => {
    answer({resultCount: 0, results: []});
    await expect(ask()).resolves.toBe('');
  });

  it.each([
    ['16.7.3', ''],
    ['17.0', ''],
    ['16.7.2', '2.35'],
    ['9.0', '2.35'],
    [undefined, '2.35'],
  ])(
    'needs iOS %s, the phone has 16.7.2: "%s"',
    async (minimumOsVersion, is) => {
      answer({results: [{version: '2.35', minimumOsVersion}]});
      await expect(ask()).resolves.toBe(is);
    },
  );

  it('rejects when the answer is something else', async () => {
    answer('<html>Sign in to this Wi-Fi</html>');
    await expect(ask()).rejects.toThrow('The App Store sent no version');
    axios.get.mockRejectedValue(new Error('Network Error'));
    await expect(ask()).rejects.toThrow('Network Error');
  });
});

describe('Play Store', () => {
  const ask = load(false);

  it('finds the version in both forms of the page', async () => {
    answer('x [[["1.2.3"]],[[[33]]] y');
    await expect(ask()).resolves.toBe('1.2.3');
    answer('Current Version</div><span class="a">1.2.4</span>');
    await expect(ask()).resolves.toBe('1.2.4');
  });

  it('a page without a version is no failure, but no version either', async () => {
    answer('<html>Varies with device</html>');
    await expect(ask()).resolves.toBe('');
    // A number that is no version, like a count.
    answer('x [[["3"]],[[["."]] y');
    await expect(ask()).resolves.toBe('');
  });
});
