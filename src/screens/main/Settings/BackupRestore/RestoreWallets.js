import React, {
  useState,
  useCallback,
  useContext,
  useLayoutEffect,
  useEffect,
} from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import {useDispatch, useSelector, useStore} from 'react-redux';
import {ThemeContext} from 'theme/ThemeContext';
import {DokSafeAreaView} from 'components/DokSafeAreaView';

import {selectAllWallets} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {getLocalCurrency} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {getRestoreToast} from 'dok-wallet-blockchain-networks/helper/restoreResult';
import {readBackupWallets} from 'dok-wallet-blockchain-networks/helper/restoreRebuild';
import {currencySymbol} from 'data/currency';
import {createWalletsBatch} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {
  fetchEncryptedBackup,
  decryptBackup,
  deleteWalletBackup,
  googleDrive,
  initGoogleDrive,
  BACKUP_ERROR_CODES,
} from 'utils/googleDriveBackup';
import {showToast} from 'utils/toast';
import Checkbox from 'components/Checkbox';
import BackupRestoreUserMenu from 'components/BackupRestore/BackupRestoreUserMenu';

import WalletSelectionCard from 'components/BackupRestore/WalletSelectionCard';
import DriveGuideModal from 'components/BackupRestore/DriveGuideModal';
import ModalDeleteBackup from 'components/ModalDeleteBackup';
import ModalBackupPassword from 'components/ModalBackupPassword';
import ModalConfirm from 'components/ModalConfirm';
import myStyles from './styles';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

const RestoreWallets = ({navigation}) => {
  const {theme} = useContext(ThemeContext);
  const {bottom} = useSafeAreaInsets();
  const styles = myStyles(theme, bottom);
  const dispatch = useDispatch();
  const store = useStore();
  const [userInfo, setUserInfo] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const existingWallets = useSelector(selectAllWallets);
  const localCurrency = useSelector(getLocalCurrency);
  const symbol = currencySymbol[localCurrency] || '$';

  const [restorableWallets, setRestorableWallets] = useState([]);
  const [selectedWalletIds, setSelectedWalletIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [showDriveGuideModal, setShowDriveGuideModal] = useState(false);
  const [error, setError] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [encryptedBackup, setEncryptedBackup] = useState(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  // An old backup without a backup password, waiting for the user's choice.
  const [legacyBackup, setLegacyBackup] = useState(null);
  const [isLegacyDeclined, setIsLegacyDeclined] = useState(false);

  // `fromLegacyBackup`: the backup has no backup password. Its wallets keep
  // only their phrase or key; addresses and keys are worked out again from
  // that secret when they are restored.
  const processBackupData = useCallback(
    (data, {fromLegacyBackup} = {}) => {
      if (data && data.wallets && Array.isArray(data.wallets)) {
        const wallets = readBackupWallets(
          data.wallets.filter(w => w?.phrase || w?.privateKey),
          selectAllWallets(store.getState()),
        ).map(w => (fromLegacyBackup ? {...w, fromLegacyBackup: true} : w));
        setRestorableWallets(wallets);
        setSelectedWalletIds(wallets.map(w => w.clientId));
      } else {
        setRestorableWallets([]);
        showToast({
          type: 'warningToast',
          title: 'No Data',
          message: 'No valid wallet backup found.',
        });
      }
    },
    [store],
  );

  const fetchBackup = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {encryptedData, needsPassword, isLegacy} =
        await fetchEncryptedBackup();

      if (needsPassword) {
        setEncryptedBackup(encryptedData);
        setPasswordError('');
        setShowPasswordModal(true);
      } else if (isLegacy) {
        // Opens without a password: the user decides first.
        setIsLegacyDeclined(false);
        setLegacyBackup(encryptedData);
      } else {
        processBackupData(decryptBackup(encryptedData));
      }
    } catch (err) {
      setError(err);
      showToast({
        type: 'errorToast',
        title: 'Download Failed',
        message:
          !err?.message || err?.message?.includes('DEVELOPER_ERROR')
            ? 'Failed to download backup.'
            : err?.message,
      });
    } finally {
      setLoading(false);
    }
  }, [processBackupData]);

  useEffect(() => {
    const checkSession = async () => {
      try {
        initGoogleDrive();
        const currentUser = await googleDrive.isGoogleSignedIn();

        if (currentUser?.user) {
          setUserInfo(currentUser.user);
          fetchBackup();
          return;
        }

        const hasPrevious = googleDrive.hasPreviousSignIn();

        if (hasPrevious) {
          const user = await googleDrive.signInSilently();
          const userData = user?.data?.user || user?.user || null;
          setUserInfo(userData);
          if (userData) {
            fetchBackup();
          }
        }
      } catch (err) {
        console.error('RestoreWallets - Session check failed:', err);
      } finally {
        setIsCheckingSession(false);
      }
    };
    checkSession();
  }, [fetchBackup]);

  const handleConnect = () => {
    setShowDriveGuideModal(true);
  };

  const handleDriveGuideContinue = async () => {
    setShowDriveGuideModal(false);
    setLoading(true);
    setError(null);
    try {
      const user = await googleDrive.googleSignIn();
      const userData = user?.data?.user || user?.user || null;
      setUserInfo(userData);
      if (userData) {
        await fetchBackup();
      }
    } catch (err) {
      setLoading(false);
      console.error('Sign-in failed:', err);
    }
  };

  const handleLogout = useCallback(async notShowToast => {
    try {
      await googleDrive.googleSignOut();
      setUserInfo(null);
      setRestorableWallets([]);
      setError(null);
      setEncryptedBackup(null);
      setShowPasswordModal(false);
      setPasswordError('');
      if (!notShowToast) {
        showToast({type: 'successToast', title: 'Logged out successfully'});
      }
    } catch (err) {
      console.error('Logout failed:', err);
    }
  }, []);

  const handleDeleteBackup = useCallback(async () => {
    try {
      await deleteWalletBackup();
      setRestorableWallets([]);
      setSelectedWalletIds([]);
      setEncryptedBackup(null);
      setShowPasswordModal(false);
      setPasswordError('');
      showToast({
        type: 'successToast',
        title: 'Backup Deleted',
        message: 'All wallet backups have been deleted from Google Drive.',
      });
    } catch (err) {
      console.error('Delete Backup Failed:', err);
      showToast({
        type: 'errorToast',
        title: 'Delete Failed',
        message:
          err?.message === 'No backup file found to delete.'
            ? 'No backup found to delete.'
            : err?.message || 'Failed to delete backup from Google Drive.',
      });
    }
  }, []);

  useLayoutEffect(() => {
    const headerRight = () => (
      <BackupRestoreUserMenu
        userInfo={userInfo}
        onDeleteBackup={() => setShowDeleteModal(true)}
        onLogout={handleLogout}
        styles={styles}
      />
    );
    navigation.setOptions({headerRight});
  }, [navigation, userInfo, styles, handleLogout]);

  const handleRetry = async () => {
    if (
      error?.code === BACKUP_ERROR_CODES.PASSWORD_REQUIRED &&
      encryptedBackup
    ) {
      setError(null);
      setPasswordError('');
      setShowPasswordModal(true);
      return;
    }
    await handleLogout(true);
    handleConnect();
  };

  const handleRestorePasswordSuccess = password => {
    try {
      const data = decryptBackup(encryptedBackup, password);
      setShowPasswordModal(false);
      setPasswordError('');
      processBackupData(data);
    } catch (err) {
      if (err?.code === BACKUP_ERROR_CODES.WRONG_PASSWORD) {
        setPasswordError('Incorrect backup password. Please try again.');
        return;
      }
      setShowPasswordModal(false);
      setError(err);
      showToast({
        type: 'errorToast',
        title: 'Restore Failed',
        message: err?.message || 'Failed to decrypt backup.',
      });
    }
  };

  const handleLegacyContinue = () => {
    const encrypted = legacyBackup;
    setLegacyBackup(null);
    try {
      processBackupData(decryptBackup(encrypted), {fromLegacyBackup: true});
    } catch (err) {
      setError(err);
      showToast({
        type: 'errorToast',
        title: 'Restore Failed',
        message: err?.message || 'Failed to read the backup.',
      });
    }
  };

  const handleLegacyCancel = () => {
    setLegacyBackup(null);
    setIsLegacyDeclined(true);
    setRestorableWallets([]);
  };

  const handlePasswordCancel = () => {
    setShowPasswordModal(false);
    setPasswordError('');
    setError({
      code: BACKUP_ERROR_CODES.PASSWORD_REQUIRED,
      message: 'A password is required to unlock this backup.',
    });
  };

  const isAllSelected =
    restorableWallets.length > 0 &&
    selectedWalletIds.length === restorableWallets.length;

  const toggleSelectAll = useCallback(() => {
    if (isAllSelected) {
      setSelectedWalletIds([]);
    } else {
      setSelectedWalletIds(restorableWallets.map(w => w.clientId));
    }
  }, [isAllSelected, restorableWallets]);

  const toggleSelect = useCallback(clientId => {
    setSelectedWalletIds(prev => {
      if (prev.includes(clientId)) {
        return prev.filter(id => id !== clientId);
      } else {
        return [...prev, clientId];
      }
    });
  }, []);

  const handleRestorePress = async () => {
    if (selectedWalletIds.length === 0) return;

    setRestoring(true);
    let duplicateCount = 0;

    const walletsToRestore = [];
    const selectedWallets = restorableWallets.filter(w =>
      selectedWalletIds.includes(w.clientId),
    );

    for (const wallet of selectedWallets) {
      const isDuplicate = existingWallets.some(existing => {
        return existing.clientId === wallet.clientId;
      });

      if (isDuplicate) {
        duplicateCount++;
      } else {
        walletsToRestore.push({
          ...wallet, // Pass everything from backup
          isFromBackup: true,
        });
      }
    }

    if (walletsToRestore.length > 0) {
      try {
        const result = await dispatch(
          createWalletsBatch(walletsToRestore),
        ).unwrap();
        const restored = result?.newWallets?.length || 0;
        showToast(
          getRestoreToast({
            restored,
            failed: result?.failedWallets?.length,
            skippedCoins: result?.skippedCoins,
            hasMissingAddresses: result?.hasMissingAddresses,
            fromLegacyBackup: walletsToRestore.some(w => w.fromLegacyBackup),
          }),
        );
        if (restored) {
          navigation.goBack();
        }
      } catch (err) {
        showToast({
          type: 'errorToast',
          title: 'Restore Failed',
          message: err.message || 'Batch restore process failed.',
        });
      }
    } else if (duplicateCount > 0) {
      showToast({
        type: 'warningToast',
        title: 'No New Wallets',
        message: 'All selected wallets already exist on this device.',
      });
    }

    setRestoring(false);
  };

  const renderItem = ({item}) => {
    const isRestored = existingWallets.some(
      existing => existing.clientId === item.clientId,
    );
    return (
      <WalletSelectionCard
        item={item}
        isSelected={selectedWalletIds.includes(item.clientId)}
        toggleSelect={toggleSelect}
        isRestored={isRestored}
        currencySymbol={symbol}
      />
    );
  };

  if (isCheckingSession || loading) {
    return (
      <DokSafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={theme.font} />
        <Text style={[styles.text, styles.marginTop20]}>
          {userInfo ? 'Searching for backups...' : 'Checking session...'}
        </Text>
      </DokSafeAreaView>
    );
  }

  // Not Logged In
  if (!isCheckingSession && !userInfo) {
    return (
      <DokSafeAreaView style={[styles.container, styles.center]}>
        <View style={styles.emptyStateContainer}>
          <Text style={[styles.text, styles.emptyStateDescription]}>
            Connect your Google Drive to restore wallet backups.
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={handleConnect}
            activeOpacity={0.8}>
            <Text style={styles.buttonText}>Connect Google Drive</Text>
          </TouchableOpacity>
        </View>
        <DriveGuideModal
          visible={showDriveGuideModal}
          onContinue={handleDriveGuideContinue}
        />

        <ModalDeleteBackup
          visible={showDeleteModal}
          hideModal={() => setShowDeleteModal(false)}
          onConfirm={handleDeleteBackup}
        />
      </DokSafeAreaView>
    );
  }

  // Logged In but Fetch Error (Retry State)
  if (error) {
    const isPasswordRequired =
      error?.code === BACKUP_ERROR_CODES.PASSWORD_REQUIRED;
    return (
      <DokSafeAreaView style={[styles.container, styles.center]}>
        <View style={styles.emptyStateContainer}>
          <Text
            style={[styles.text, styles.emptyStateTitle, {color: theme.red}]}>
            {isPasswordRequired
              ? 'Backup is password protected.'
              : 'Failed to fetch backups.'}
          </Text>
          <Text style={[styles.subTitle, styles.emptyStateDescription]}>
            {error.message ||
              'Please check your internet connection and permissions.'}
          </Text>
          <TouchableOpacity
            style={styles.button}
            onPress={handleRetry}
            activeOpacity={0.8}>
            <Text style={styles.buttonText}>
              {isPasswordRequired ? 'Enter Password' : 'Retry'}
            </Text>
          </TouchableOpacity>
        </View>

        <ModalBackupPassword
          visible={showPasswordModal}
          mode="enter"
          errorText={passwordError}
          hideModal={handlePasswordCancel}
          onSuccess={handleRestorePasswordSuccess}
        />

        <ModalDeleteBackup
          visible={showDeleteModal}
          hideModal={() => setShowDeleteModal(false)}
          onConfirm={handleDeleteBackup}
        />
      </DokSafeAreaView>
    );
  }

  // Logged In, Success
  return (
    <DokSafeAreaView style={styles.container}>
      <View style={styles.headerContainer}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.screenTitle}>Restore Wallets</Text>
          <Text style={styles.subTitle}>
            recover your wallets from Google Drive.
          </Text>
        </View>
      </View>
      {restorableWallets.length > 0 && (
        <View style={styles.selectAllRow}>
          <Pressable onPress={toggleSelectAll} style={styles.selectAllLeft}>
            <Checkbox checked={isAllSelected} onChange={toggleSelectAll} />
            <Text style={styles.selectAllText}>
              {isAllSelected ? 'Deselect All' : 'Select All'}
            </Text>
          </Pressable>
          <Text style={styles.selectionCount}>
            {selectedWalletIds.length}/{restorableWallets.length} Selected
          </Text>
        </View>
      )}

      {restorableWallets.length === 0 ? (
        <View style={[styles.container, styles.center]}>
          <Text style={styles.text}>
            {isLegacyDeclined
              ? 'The older backup was not opened.'
              : 'No backups found in your Drive.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={restorableWallets}
          renderItem={renderItem}
          keyExtractor={item => item.clientId || item.walletName}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.button,
            (restoring ||
              selectedWalletIds.length === 0 ||
              restorableWallets.length === 0) &&
              styles.buttonDisabled,
          ]}
          onPress={handleRestorePress}
          disabled={
            restoring ||
            selectedWalletIds.length === 0 ||
            restorableWallets.length === 0
          }
          activeOpacity={0.8}>
          <Text style={styles.buttonText}>
            {restoring ? 'Restoring...' : 'Restore Selected'}
          </Text>
        </TouchableOpacity>
      </View>

      <ModalBackupPassword
        visible={showPasswordModal}
        mode="enter"
        errorText={passwordError}
        hideModal={handlePasswordCancel}
        onSuccess={handleRestorePasswordSuccess}
      />

      <ModalDeleteBackup
        visible={showDeleteModal}
        hideModal={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteBackup}
      />

      <ModalConfirm
        visible={!!legacyBackup}
        title="Older backup without a password"
        description="This backup was made by an older version of the app and has no backup password, so anyone who could change your Google Drive files could have changed it. Restore it only if you made it yourself. The wallets' addresses will be worked out again from their recovery phrases or keys. Back up again afterwards to protect your backup with a password."
        yesButtonTitle="Restore"
        noButtonTitle="Cancel"
        onPressYes={handleLegacyContinue}
        onPressNo={handleLegacyCancel}
      />
    </DokSafeAreaView>
  );
};

export default RestoreWallets;
