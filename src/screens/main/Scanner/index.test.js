/**
 * The camera reports the same code several times a second, also while the
 * scanner closes. A refused code closes the scanner once: a second "go back"
 * would close the form behind it.
 *
 *   npx jest src/screens/main/Scanner
 */
import TestRenderer, {act} from 'react-test-renderer';
import Scanner from 'screens/main/Scanner';
import {setCurrentCoin} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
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
let mockCoins = [];
jest.mock('react-redux', () => ({
  useSelector: () => mockCoins,
  useDispatch: () => jest.fn(),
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
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('react-native-device-info', () => ({
  isEmulator: async () => false,
  getVersion: () => '1.0',
  getBuildNumber: () => '1',
}));
jest.mock('react-native-paper', () => ({TextInput: () => null}));
jest.mock('react-native-animatable', () => ({View: () => null}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({bottom: 0}),
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

it.each([
  'BTC:bc1qa?amount=1&amount=9',
  'ton://transfer/EQA?jetton=EQT&amount=5000000',
])('closes only itself after the refused code "%s"', async value => {
  showToast.mockClear();
  const navigation = {goBack: jest.fn()};
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <Scanner navigation={navigation} route={{params: {page: 'SendFunds'}}} />,
    );
  });
  const frame = [{value}];
  await act(async () => {
    await mockOnCodeScanned(frame);
    await mockOnCodeScanned(frame);
    await mockOnCodeScanned(frame);
  });
  expect(navigation.goBack).toHaveBeenCalledTimes(1);
  expect(showToast).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it.each([
  ['bitcoin:bc1qa?amount=0.1', 'btc'],
  ['BTC:bc1qa?amount=0.1', 'btc'],
  ['solana:7xK?amount=0.1&spl-token=MINT', 'token'],
  ['1INCH:0xabc?amount=0.1', 'inch'],
])('opens the send form for "%s" from the home screen', async (value, coin) => {
  jest.useFakeTimers();
  mockCoins = [
    {_id: 'btc', symbol: 'BTC', chain_name: 'bitcoin', type: 'coin'},
    {_id: 'inch', symbol: '1INCH', chain_name: 'ethereum', type: 'token'},
    {_id: 'sol', symbol: 'SOL', chain_name: 'solana', type: 'coin'},
    {
      _id: 'token',
      symbol: 'NEW',
      chain_name: 'solana',
      type: 'token',
      contractAddress: 'MINT',
    },
  ];
  const navigation = {navigate: jest.fn()};
  let tree;
  await act(async () => {
    tree = TestRenderer.create(
      <Scanner navigation={navigation} route={{params: {page: 'Home'}}} />,
    );
  });
  await act(async () => {
    mockOnCodeScanned([{value}]);
    await jest.runAllTimersAsync();
  });
  expect(setCurrentCoin).toHaveBeenLastCalledWith(coin);
  expect(navigation.navigate).toHaveBeenCalledTimes(1);
  expect(navigation.navigate.mock.lastCall[0]).toMatchObject({
    name: 'SendFunds',
    params: {qrAmount: '0.1'},
  });
  act(() => tree.unmount());
  jest.useRealTimers();
});
