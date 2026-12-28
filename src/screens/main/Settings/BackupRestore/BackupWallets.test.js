/**
 * A wallet that is hidden again while the user signs in to Google is not left
 * out of the backup in silence.
 *
 *   npx jest src/screens/main/Settings/BackupRestore/BackupWallets.test.js
 */
import React from 'react';
import {FlatList} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import BackupWallets from 'screens/main/Settings/BackupRestore/BackupWallets';
import {backupWalletsToDrive} from 'utils/googleDriveBackup';
import {showToast} from 'utils/toast';

const mockOne = {clientId: 'w1', walletName: 'One', phrase: 'a'};
const mockTwo = {clientId: 'w2', walletName: 'Two', phrase: 'b'};
let mockWallets;

jest.mock('react-redux', () => ({useSelector: selector => selector()}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectVisibleWallets: () => mockWallets,
    getMasterClientId: () => 'm1',
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock('utils/googleDriveBackup', () => ({
  backupWalletsToDrive: jest.fn(async () => {}),
  deleteWalletBackup: jest.fn(),
  initGoogleDrive: jest.fn(),
  googleDrive: {isGoogleSignedIn: async () => ({user: {}})},
  BACKUP_ERROR_CODES: {WRONG_PASSWORD: 'wrong', LEGACY_BACKUP_EXISTS: 'old'},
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
jest.mock(
  'components/ModalConfirmTransaction',
  () => 'ModalConfirmTransaction',
);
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

const navigation = {setOptions: jest.fn()};
let screen;
const backUp = async listAfterSignIn => {
  mockWallets = [mockOne, mockTwo];
  await act(async () => {
    screen = TestRenderer.create(<BackupWallets navigation={navigation} />);
  });
  mockWallets = listAfterSignIn;
  await act(async () => {
    screen.update(<BackupWallets navigation={navigation} />);
  });
  const start = () =>
    act(() =>
      screen.root.findByType('ModalBackupPassword').props.onSuccess('pw'),
    );
  await start();
  return {start, root: screen.root};
};

beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => screen.unmount()));

it('saves nothing when a chosen wallet left the list, and the rest the next time', async () => {
  const {start} = await backUp([mockOne]);
  expect(backupWalletsToDrive).not.toHaveBeenCalled();
  expect(showToast.mock.lastCall[0]).toMatchObject({
    type: 'errorToast',
    title: 'Backup Failed',
    message: expect.stringContaining('nothing was saved'),
  });
  await start();
  expect(
    backupWalletsToDrive.mock.lastCall[0].wallets.map(w => w.clientId),
  ).toEqual(['w1']);
});

it('saves every chosen wallet', async () => {
  const {root} = await backUp([mockOne, mockTwo]);
  expect(root.findByType(FlatList)).toBeTruthy();
  expect(
    backupWalletsToDrive.mock.lastCall[0].wallets.map(w => w.clientId),
  ).toEqual(['w1', 'w2']);
  expect(showToast.mock.lastCall[0].type).toBe('successToast');
});
