/**
 * "Delete all data" and the app check: the app restarts right after the wipe,
 * and the next account must not show our server an id from before.
 *
 *   npx jest src/utils/apiIntegrity.wipe.test.js
 */
const mockItems = new Map();
let mockBrand;
// Runs before an entry is saved, so a test can hold a save back.
let mockBeforeSave;
jest.mock('react-native-sensitive-info', () => ({
  getItem: async key =>
    mockItems.has(key) ? {value: mockItems.get(key)} : null,
  setItem: async (key, value) => {
    await mockBeforeSave();
    mockItems.set(key, value);
  },
  deleteItem: async key => mockItems.delete(key),
}));
jest.mock('@pagopa/io-react-native-integrity', () => {
  let keys = 0;
  return {
    isAttestationServiceAvailable: async () => true,
    generateHardwareKey: async () => `key-${Date.now()}-${(keys += 1)}`,
    getAttestation: async () => 'attestation',
    generateHardwareSignatureWithAssertion: async () => 'assertion',
  };
});
jest.mock('utils/wlData', () => ({wlName: mockBrand}));
jest.mock('dok-wallet-blockchain-networks/config/config', () => ({
  config: {ATTEST_WORKER_BASE_URL: 'https://attest.test'},
}));

const CHALLENGE = '/attest/challenge';
const REGISTER = '/attest/register';

const settle = () => new Promise(resolve => setImmediate(resolve));

// A wait that ends when the test says so.
const hold = () => {
  let release;
  const wait = new Promise(resolve => (release = resolve));
  return {wait, release};
};

describe.each([
  ['iPhone', 'ios', 'dokwallet'],
  ['Android', 'android', 'kimlwallet'],
])('the wipe and the app check on %s', (_, os, brand) => {
  let integrity;
  let sendRequest;
  let serverIds;
  let beforeAnswer;

  // What is in the secure storage stays from the start before.
  const startApp = () => {
    jest.resetModules();
    mockBrand = brand;
    const {NativeModules, Platform} = require('react-native');
    Platform.OS = os;
    NativeModules.AttestationModule = {
      register: async () => ({keyId: 'local', apkHash: 'hash'}),
      sign: async () => 'signature',
    };
    integrity = require('./apiIntegrity');
    integrity.setupDokApiIntegrity({
      interceptors: {
        request: {
          use: handler => {
            sendRequest = async () =>
              (await handler({method: 'post', url: '/list-crypto', data: {}}))
                .headers;
          },
        },
        response: {use: () => {}},
      },
    });
  };
  const sentId = async () => (await sendRequest())['x-integrity-key-id'];

  beforeEach(() => {
    mockItems.clear();
    mockBeforeSave = async () => {};
    beforeAnswer = async () => {};
    serverIds = 0;
    global.fetch = jest.fn(async url => {
      await beforeAnswer(url);
      const body = url.endsWith(REGISTER)
        ? {keyId: `server-${(serverIds += 1)}`}
        : {challengeId: 'c1', challenge: 'Y2hhbGxlbmdl'};
      return {ok: true, status: 200, json: async () => body};
    });
    startApp();
  });

  it('keeps its id from one start to the next without a wipe', async () => {
    const id = await sentId();
    expect(id).toBeTruthy();
    expect(mockItems.size).toBe(2);
    startApp();
    expect(await sentId()).toBe(id);
  });

  it('a connection lost on the way: waits a little, then registers', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const now = jest.spyOn(Date, 'now');
    const start = Date.now();
    const asked = () => global.fetch.mock.calls.length;
    const lose = path => {
      beforeAnswer = async url => {
        if (url.endsWith(path)) {
          throw new TypeError('Network request failed');
        }
      };
    };
    // Before anything was made: every request may try again.
    lose(CHALLENGE);
    await sendRequest();
    await sendRequest();
    expect(asked()).toBe(2);
    // Later: not a new registration for each request.
    lose(REGISTER);
    await sendRequest();
    await sendRequest();
    await sendRequest();
    expect(asked()).toBe(4);

    beforeAnswer = async () => {};
    now.mockReturnValue(start + 60 * 1000);
    expect(await sentId()).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('shows a new id after a wipe', async () => {
    const id = await sentId();
    await integrity.clearIntegrityRegistration();
    expect(mockItems.size).toBe(0);
    startApp();
    const newId = await sentId();
    expect(newId).toBeTruthy();
    expect(newId).not.toBe(id);
    expect(mockItems.size).toBe(2);
  });

  it.each([CHALLENGE, REGISTER])(
    'saves nothing when %s answers after the wipe',
    async path => {
      const {wait, release} = hold();
      beforeAnswer = url => (url.endsWith(path) ? wait : undefined);
      const request = sendRequest();
      await settle();
      await integrity.clearIntegrityRegistration();
      release();
      // The request itself still gets its proof.
      expect((await request)['x-integrity-proof']).toBeTruthy();
      expect([...mockItems.keys()]).toEqual([]);
    },
  );

  it('removes an id that was being saved when the wipe came', async () => {
    const {wait, release} = hold();
    mockBeforeSave = () => wait;
    const request = sendRequest();
    await settle();
    const wipe = integrity.clearIntegrityRegistration();
    await settle();
    release();
    await Promise.all([request, wipe]);
    expect([...mockItems.keys()]).toEqual([]);
  });

  it('a save that fails does not stop the wipe', async () => {
    const {wait, release} = hold();
    mockBeforeSave = async () => {
      await wait;
      throw new Error('keystore busy');
    };
    mockItems.set('integrity_android_registered', 'true');
    const request = sendRequest().catch(() => {});
    await settle();
    const wipe = integrity.clearIntegrityRegistration();
    release();
    await expect(wipe).resolves.toBeUndefined();
    await request;
    expect([...mockItems.keys()]).toEqual([]);
  });
});
