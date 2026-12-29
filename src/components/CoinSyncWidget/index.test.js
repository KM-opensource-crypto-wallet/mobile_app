/**
 * The banner and the floating button of a running coin scan. The page of a
 * wallet that is not scanned removes the coins the scan has found.
 *
 *   npx jest src/components/CoinSyncWidget
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {TouchableOpacity} from 'react-native';
import {render} from 'components/WalletConnectRequest/testUtils';
import CoinSyncBanner from 'components/CoinSyncBanner';
import CoinSyncWidget from 'components/CoinSyncWidget';

const mockNavigate = jest.fn();
const mockState = {
  wallets: {
    allWallets: [
      {clientId: 'open', walletName: 'Open', coins: []},
      {clientId: 'scanned', walletName: 'Scanned', coins: []},
    ],
    currentWalletClientId: 'open',
  },
  coinSync: {
    status: 'syncing',
    syncingWalletClientId: 'scanned',
    totalCoins: 200,
    scannedCoins: 20,
  },
};
jest.mock('react-redux', () => ({
  useDispatch: () => jest.fn(),
  useSelector: selector => selector(mockState),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: mockNavigate}),
}));
jest.mock('utils/navigation', () => ({
  MainNavigation: {
    getCurrentRouteName: () => 'Home',
    navigate: (...args) => mockNavigate(...args),
  },
}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  dismissCoinSyncBanner: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/coinSync/coinSyncSlice',
  () => ({}),
);
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('react-native-circular-progress', () => ({
  AnimatedCircularProgress: () => null,
}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');

it.each([
  ['banner', CoinSyncBanner],
  ['floating button', CoinSyncWidget],
])('the %s never opens the page of another wallet', (_, Component) => {
  mockNavigate.mockClear();
  const {root, unmount} = render(<Component />);
  act(() => root.findAllByType(TouchableOpacity)[0].props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('CoinSyncScreen', {
    walletClientId: 'scanned',
  });
  act(() => unmount());
});
