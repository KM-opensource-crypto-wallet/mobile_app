import React, {useCallback, useContext, useMemo} from 'react';
import {TouchableOpacity, View, Text} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThemeContext} from 'theme/ThemeContext';
import {MainNavigation} from 'utils/navigation';
import myStyles from './RpcErrorToastStyles';
import {useDispatch, useSelector} from 'react-redux';
import {deleteCustomRpc} from 'dok-wallet-blockchain-networks/redux/customRpc/customRpcSlice';
import {
  selectCoinsForCurrentWallet,
  selectVisibleWallets,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {
  getWalletsOfCustomRpc,
  selectAllCustomRpc,
} from 'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors';

const RpcErrorToast = ({
  visible,
  chain_name,
  chainDisplayName,
  hasCustomRpc,
  customRpcUrl,
  onDismiss,
}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const dispatch = useDispatch();
  const walletCoins = useSelector(selectCoinsForCurrentWallet);
  const visibleWallets = useSelector(selectVisibleWallets);
  const customRpcList = useSelector(selectAllCustomRpc);
  // The server can belong to another wallet than the open one.
  const walletIds = useMemo(
    () =>
      getWalletsOfCustomRpc(customRpcList, visibleWallets, {
        chain_name,
        customRpcUrl,
      }),
    [customRpcList, visibleWallets, chain_name, customRpcUrl],
  );

  const nativeCoin = walletCoins.find(
    c => c?.chain_name === chain_name && c?.type === 'coin',
  );
  const displayName =
    chainDisplayName ||
    nativeCoin?.chain_display_name ||
    nativeCoin?.name ||
    chain_name;

  const onPressChangeRpc = useCallback(() => {
    onDismiss?.();
    MainNavigation.navigate({
      name: 'AddCustomRPC',
      params: {
        chain_name,
        chain_display_name: displayName,
        ...(walletIds.length ? {customRpcUrl, wallets: walletIds} : {}),
      },
    });
  }, [onDismiss, chain_name, displayName, customRpcUrl, walletIds]);

  const onPressUseDefault = useCallback(() => {
    walletIds.forEach(walletClientId =>
      dispatch(deleteCustomRpc({chain_name, walletClientId})),
    );
    onDismiss?.();
  }, [chain_name, walletIds, dispatch, onDismiss]);

  if (!visible) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.iconPanel}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name="server-network-off"
              size={22}
              color="#FF4444"
            />
          </View>
        </View>

        <View style={styles.contentArea}>
          <View style={styles.titleRow}>
            <View style={styles.titleBadge}>
              <Text style={styles.titleBadgeText}>RPC Error</Text>
            </View>
            <Text style={styles.chainName} numberOfLines={1}>
              {displayName}
            </Text>
          </View>

          <Text style={styles.message} numberOfLines={3}>
            {hasCustomRpc
              ? `Custom RPC is not responding. Revert to the default endpoint?\n${customRpcUrl}`
              : 'Default RPC is not responding. Set a custom RPC endpoint.'}
          </Text>

          <View style={styles.actionsRow}>
            {hasCustomRpc ? (
              <>
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={onPressUseDefault}
                  activeOpacity={0.8}>
                  <Text style={styles.primaryButtonText}>Use Default</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={onPressChangeRpc}
                  activeOpacity={0.8}>
                  <Text style={styles.secondaryButtonText}>Change RPC</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={onPressChangeRpc}
                activeOpacity={0.8}>
                <Text style={styles.primaryButtonText}>Set Custom RPC</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <TouchableOpacity
          style={styles.closeButton}
          onPress={onDismiss}
          hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
          <MaterialCommunityIcons name="close" size={18} color="#999" />
        </TouchableOpacity>
      </View>

      <View style={styles.bottomBorder} />
    </View>
  );
};

export default RpcErrorToast;
