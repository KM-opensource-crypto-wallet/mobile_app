import {isPreAuthRoute} from 'utils/appLock';

export const MainNavigation = {
  navigationRef: null,
  setNavigationObject: tempNav => {
    if (tempNav) {
      MainNavigation.navigationRef = tempNav;
    }
  },
  // A message with a button can still be there after the logout.
  navigate: navigateData => {
    if (!MainNavigation.isSignedOut()) {
      MainNavigation.navigationRef?.navigate(navigateData);
    }
  },
  reset: navigateData => {
    MainNavigation.navigationRef?.reset(navigateData);
  },
  getCurrentRouteName: () => {
    return MainNavigation.navigationRef?.getCurrentRoute?.()?.name;
  },
  isSignedOut: () => isPreAuthRoute(MainNavigation.getCurrentRouteName()),
};
