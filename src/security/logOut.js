// Logout (Sidebar). The app keeps wallet keys in memory behind the sign-in
// screen (spec §6.3), so logging out closes what must not stay open for the
// next person to sign in: revealed hidden wallets are hidden again, as on a
// relaunch (not those set to hide only by hand, which web also keeps open),
// with the same action the unlock flow uses to relock one (the vaultSync
// hiding listener then seals its keys and clears them from memory), and the
// Lightning connections end. The idle lock does neither, on purpose.
import {
  RELOCK_OPTIONS,
  setWalletRevealed,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {fingerprintAuthOut} from 'dok-wallet-blockchain-networks/redux/auth/authSlice';
import {disconnectAllLightning} from 'myWallet/lightningSessions';

/** Hidden wallets that are open now, except those set to hide by hand. */
export const revealedHiddenWalletIds = allWallets =>
  (Array.isArray(allWallets) ? allWallets : [])
    .filter(
      wallet =>
        wallet?.clientId &&
        wallet?.hideSettings &&
        !wallet.hideSettings.isHidden &&
        wallet.hideSettings.relockOption !== RELOCK_OPTIONS.MANUAL,
    )
    .map(wallet => wallet.clientId);

export const logOut = () => async (dispatch, getState) => {
  for (const clientId of revealedHiddenWalletIds(
    getState().wallets?.allWallets,
  )) {
    dispatch(setWalletRevealed({clientId, isHidden: true}));
  }
  dispatch(fingerprintAuthOut());
  await disconnectAllLightning();
};

/** The menu's Logout: no confirmation, since nothing is deleted. */
export const logOutAndShowLogin = navigation => async dispatch => {
  await dispatch(logOut());
  navigation.reset({index: 0, routes: [{name: 'Login'}]});
};
