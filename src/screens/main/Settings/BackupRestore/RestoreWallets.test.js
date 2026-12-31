/**
 * Two wallets of a backup can have one id. The page lists, picks and restores
 * each of them, also when the other one is already in the app.
 *
 *   npx jest src/screens/main/Settings/BackupRestore/RestoreWallets.test.js
 */
import React from 'react';
import {FlatList, Text} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import RestoreWallets from 'screens/main/Settings/BackupRestore/RestoreWallets';
import {createWalletsBatch} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';

const mockFirst = {clientId: 'w1', walletName: 'One', phrase: 'a'};
const mockSecond = {clientId: 'w1', walletName: 'Two', phrase: 'b'};
let mockWallets;
const mockStore = {getState: () => undefined};

jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useStore: () => mockStore,
  useDispatch: () => () => ({unwrap: async () => ({newWallets: [{}]})}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectAllWallets: () => mockWallets}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  createWalletsBatch: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock('utils/googleDriveBackup', () => ({
  fetchEncryptedBackup: async () => ({encryptedData: 'x'}),
  // The empty entry is left out.
  decryptBackup: () => ({wallets: [null, mockFirst, mockSecond]}),
  deleteWalletBackup: jest.fn(),
  initGoogleDrive: jest.fn(),
  googleDrive: {isGoogleSignedIn: async () => ({user: {}})},
  BACKUP_ERROR_CODES: {WRONG_PASSWORD: 'wrong', PASSWORD_REQUIRED: 'needed'},
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({bottom: 0}),
}));
jest.mock('components/DokSafeAreaView', () => ({
  DokSafeAreaView: 'DokSafeAreaView',
}));
jest.mock('components/ModalConfirm', () => 'ModalConfirm');
jest.mock('components/ModalDeleteBackup', () => 'ModalDeleteBackup');
jest.mock('components/ModalBackupPassword', () => 'ModalBackupPassword');
jest.mock('components/Checkbox', () => 'Checkbox');
jest.mock('components/BackupRestore/DriveGuideModal', () => 'DriveGuideModal');
jest.mock(
  'components/BackupRestore/BackupRestoreUserMenu',
  () => 'BackupRestoreUserMenu',
);
jest.mock(
  'components/BackupRestore/WalletSelectionCard',
  () => 'WalletSelectionCard',
);

const navigation = {setOptions: jest.fn(), goBack: jest.fn()};
let screen;
const open = async walletsInApp => {
  mockWallets = walletsInApp;
  await act(async () => {
    screen = TestRenderer.create(<RestoreWallets navigation={navigation} />);
  });
};
const cards = () => {
  const {data, renderItem} = screen.root.findByType(FlatList).props;
  return data.map(item => renderItem({item}).props);
};
const restore = async () => {
  const label = screen.root
    .findAllByType(Text)
    .find(text => text.props.children === 'Restore Selected');
  let button = label;
  while (!button.props.onPress) {
    button = button.parent;
  }
  await act(async () => button.props.onPress());
  return createWalletsBatch.mock.lastCall[0].map(w => w.walletName);
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => screen.unmount()));

it('restores the deleted one while the other is still here', async () => {
  await open([mockFirst]);
  expect(cards().map(card => card.isRestored)).toEqual([true, false]);
  expect(await restore()).toEqual(['Two']);
});

it('picks each of them on its own', async () => {
  await open([]);
  const [, second] = cards();
  act(() => second.toggleSelect(second.item.clientId));
  expect(cards().map(card => card.isSelected)).toEqual([true, false]);
  expect(await restore()).toEqual(['One']);
});
