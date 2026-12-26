/**
 * The camera reports the same code several times a second, also while the
 * scanner closes. A refused code closes the scanner once: a second "go back"
 * would close the form behind it.
 *
 *   npx jest src/screens/main/Scanner
 */
import TestRenderer, {act} from 'react-test-renderer';
import Scanner from 'screens/main/Scanner';
import {connectToSite} from 'utils/connectToSite';
import {showToast} from 'utils/toast';

let mockOnCodeScanned;
jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  useCameraDevice: () => ({}),
  useCameraFormat: () => ({}),
  useCameraPermission: () => ({hasPermission: true}),
  useCodeScanner: ({onCodeScanned}) => {
    mockOnCodeScanned = onCodeScanned;
  },
}));
jest.mock('react-redux', () => ({
  useSelector: () => [],
  useDispatch: () => jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  parseCryptoQrCodeString: () => ({hasConflict: true}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectUserCoins: () => []}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  setCurrentCoin: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({
  createWalletConnection: jest.fn(),
}));
jest.mock('utils/connectToSite', () => ({connectToSite: jest.fn()}));
jest.mock('utils/qrScan', () => ({}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('react-native-device-info', () => ({
  isEmulator: async () => false,
}));
jest.mock('react-native-paper', () => ({TextInput: () => null}));
jest.mock('react-native-animatable', () => ({View: () => null}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({bottom: 0}),
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

it('closes only itself after a refused code', async () => {
  const navigation = {goBack: jest.fn()};
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <Scanner navigation={navigation} route={{params: {page: 'SendFunds'}}} />,
    );
  });
  const frame = [{value: 'BTC:bc1qa?amount=1&amount=9'}];
  await act(async () => {
    await mockOnCodeScanned(frame);
    await mockOnCodeScanned(frame);
    await mockOnCodeScanned(frame);
  });
  expect(navigation.goBack).toHaveBeenCalledTimes(1);
  expect(showToast).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
