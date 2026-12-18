/**
 * Logging out hides revealed hidden wallets again (not those the user set to
 * hide only by hand, as on a relaunch) and closes the Lightning connections
 * before the sign-in screen is shown.
 *
 *   npx jest src/security/logOut.test.js
 */
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  RELOCK_OPTIONS: {MANUAL: 'MANUAL'},
  setWalletRevealed: payload => ({
    type: 'wallets/setWalletRevealed',
    payload,
  }),
}));
jest.mock('dok-wallet-blockchain-networks/redux/auth/authSlice', () => ({
  fingerprintAuthOut: () => ({type: 'auth/fingerprintAuthOut'}),
}));
const mockOrder = [];
jest.mock('myWallet/lightningSessions', () => ({
  disconnectAllLightning: jest.fn(async () => {
    mockOrder.push('disconnectLightning');
  }),
}));

import {disconnectAllLightning} from 'myWallet/lightningSessions';
import {
  logOut,
  logOutAndShowLogin,
  revealedHiddenWalletIds,
} from 'security/logOut';

const WALLETS = [
  {clientId: 'plain'},
  {
    clientId: 'revealed',
    hideSettings: {isHidden: false, relockOption: 'RELAUNCH'},
  },
  {clientId: 'manual', hideSettings: {isHidden: false, relockOption: 'MANUAL'}},
  {clientId: 'hidden', hideSettings: {isHidden: true}},
  {
    clientId: 'placeholder',
    isHiddenPlaceholder: true,
    hideSettings: {isHidden: true},
  },
];

const run = async allWallets => {
  const dispatched = [];
  const dispatch = action => {
    dispatched.push(action);
    mockOrder.push(action.type);
    return action;
  };
  await logOut()(dispatch, () => ({wallets: {allWallets}}));
  return dispatched;
};

describe('revealedHiddenWalletIds', () => {
  it('lists the open hidden wallets, except those set to hide only by hand', () => {
    expect(revealedHiddenWalletIds(WALLETS)).toEqual(['revealed']);
  });

  it('copes with no wallet list', () => {
    expect(revealedHiddenWalletIds(undefined)).toEqual([]);
  });
});

describe('logOut', () => {
  beforeEach(() => {
    mockOrder.length = 0;
    jest.clearAllMocks();
  });

  it('hides each revealed wallet again with the relock action', async () => {
    const dispatched = await run(WALLETS);
    expect(dispatched).toEqual(
      expect.arrayContaining([
        {
          type: 'wallets/setWalletRevealed',
          payload: {clientId: 'revealed', isHidden: true},
        },
      ]),
    );
    const relocked = dispatched
      .filter(action => action.type === 'wallets/setWalletRevealed')
      .map(action => action.payload.clientId);
    expect(relocked).toEqual(['revealed']);
  });

  it('signs out of the fingerprint and closes Lightning after hiding', async () => {
    await run(WALLETS);
    expect(disconnectAllLightning).toHaveBeenCalledTimes(1);
    expect(mockOrder).toEqual([
      'wallets/setWalletRevealed',
      'auth/fingerprintAuthOut',
      'disconnectLightning',
    ]);
  });

  it('with nothing revealed only signs out', async () => {
    const dispatched = await run([{clientId: 'plain'}]);
    expect(dispatched).toEqual([{type: 'auth/fingerprintAuthOut'}]);
    expect(disconnectAllLightning).toHaveBeenCalledTimes(1);
  });
});

describe('logOutAndShowLogin', () => {
  beforeEach(() => {
    mockOrder.length = 0;
    jest.clearAllMocks();
  });

  it('logs out first, then shows only the sign-in screen', async () => {
    const navigation = {
      reset: jest.fn(() => mockOrder.push('reset')),
    };
    const dispatch = action => {
      if (typeof action === 'function') {
        return action(dispatch, () => ({wallets: {allWallets: WALLETS}}));
      }
      mockOrder.push(action.type);
      return action;
    };
    await logOutAndShowLogin(navigation)(dispatch);
    expect(navigation.reset).toHaveBeenCalledWith({
      index: 0,
      routes: [{name: 'Login'}],
    });
    expect(mockOrder).toEqual([
      'wallets/setWalletRevealed',
      'auth/fingerprintAuthOut',
      'disconnectLightning',
      'reset',
    ]);
  });
});
