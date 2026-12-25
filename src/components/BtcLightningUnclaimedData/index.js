import {useCallback, useContext, useMemo, useState} from 'react';
import {FlatList, Text, TouchableOpacity, View} from 'react-native';
import myStyles from './BtcLightningUnclaimedDataStyles';
import {ThemeContext} from 'theme/ThemeContext';
import {selectCurrentCoin} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {useDispatch, useSelector} from 'react-redux';
import {ActivityIndicator, TextInput} from 'react-native-paper';
import * as bitcoin from 'bitcoinjs-lib';
import {config} from 'dok-wallet-blockchain-networks/config/config';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import ModalConfirmTransaction from 'components/ModalConfirmTransaction';
import {handleUnclaimedData} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {showToast} from 'utils/toast';
import {getCustomizePublicAddress} from 'dok-wallet-blockchain-networks/helper';
import {
  getDepositKey,
  isClaimableDeposit,
} from 'dok-wallet-blockchain-networks/helper/lightningDeposits';

export const BtcLightningUnclaimedData = ({onDismiss}) => {
  const [activeRejectIndex, setActiveRejectIndex] = useState(null);
  const [destinationAddress, setDestinationAddress] = useState('');
  const [addressValidationError, setAddressValidationError] = useState(false);
  const [loadingIndex, setLoadingIndex] = useState(null);
  // The deposit whose password window is open. Not its place in the list,
  // which can change while the password is asked.
  const [confirmingKey, setConfirmingKey] = useState(null);
  const currentCoin = useSelector(selectCurrentCoin);
  const unClaimedData = useMemo(() => {
    return currentCoin?.listOfUnClaimedDeposits || [];
  }, [currentCoin]);
  // A deposit that is gone or became too small closes its password window for
  // good: when it comes back, Approve has to be tapped again.
  if (
    confirmingKey &&
    !unClaimedData.some(
      item => getDepositKey(item) === confirmingKey && isClaimableDeposit(item),
    )
  ) {
    setConfirmingKey(null);
  }

  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const dispatch = useDispatch();

  const handleApprove = useCallback(
    async (item, index) => {
      try {
        setConfirmingKey(null);
        setLoadingIndex(index);
        const unClaimedDataLength = unClaimedData?.length;
        await dispatch(
          handleUnclaimedData({
            action: 'approve',
            currentCoin,
            txData: {
              txid: item.txid,
              vout: item.vout,
              fees: item.fees,
            },
          }),
        ).unwrap();
        setLoadingIndex(null);
        if (unClaimedDataLength === 1) {
          onDismiss();
        }
      } catch (error) {
        setLoadingIndex(null);
        showToast({
          type: 'errorToast',
          title: 'Something went wrong',
          message: error?.message || error,
        });
      }
    },
    [currentCoin, dispatch, onDismiss, unClaimedData?.length],
  );

  const handleReject = useCallback(index => {
    setActiveRejectIndex(index);
  }, []);

  const handleCancel = useCallback(() => {
    setActiveRejectIndex(null);
    setDestinationAddress('');
    setAddressValidationError(false);
  }, []);

  const isValidBTCAddress = (address, network) => {
    try {
      bitcoin.address.toOutputScript(address, network);
      return true;
    } catch {
      return false;
    }
  };

  const handleRefund = useCallback(
    async (item, index) => {
      try {
        setLoadingIndex(index);
        if (
          !isValidBTCAddress(destinationAddress, config.BITCOIN_NETWORK_STRING)
        ) {
          setAddressValidationError(true);
          setLoadingIndex(null);
          return;
        }
        const unClaimedDataLength = unClaimedData?.length;
        setAddressValidationError(false);
        await dispatch(
          handleUnclaimedData({
            action: 'reject',
            currentCoin,
            txData: {
              txid: item.txid,
              vout: item.vout,
              fees: item.fees,
              destinationAddress,
            },
          }),
        ).unwrap();
        setLoadingIndex(null);
        if (unClaimedDataLength === 1) {
          onDismiss();
        }
      } catch (error) {
        console.error('error in reject', error);
        setLoadingIndex(null);
      }
    },
    [
      currentCoin,
      destinationAddress,
      dispatch,
      onDismiss,
      unClaimedData?.length,
    ],
  );

  const renderItem = ({item, index}) => {
    const showInput = activeRejectIndex === index;
    const isClaimable = isClaimableDeposit(item);
    return (
      <View style={styles.card}>
        {loadingIndex === index ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator
              size={'large'}
              animating={true}
              color={theme.background}
            />
            <Text style={styles.loadingText}>Processing transaction...</Text>
          </View>
        ) : (
          <>
            {/* Amount Section - Primary Focus */}
            <View style={styles.amountSection}>
              <View style={styles.amountIconContainer}>
                <IoniconIcon
                  name="logo-bitcoin"
                  size={32}
                  color={theme.background}
                />
              </View>
              <View style={styles.amountDetails}>
                <Text style={styles.amountLabel}>Amount to Claim</Text>
                <Text style={styles.amountValue}>{item.amount} BTC</Text>
              </View>
            </View>

            {/* Transaction Info */}
            <View style={styles.infoSection}>
              <View style={styles.infoItem}>
                <View style={styles.infoLabelRow}>
                  <IoniconIcon
                    name="document-text-outline"
                    size={16}
                    color={theme.gray}
                  />
                  <Text style={styles.infoLabel}>Transaction ID</Text>
                </View>
                <Text style={styles.infoValue}>
                  {getCustomizePublicAddress(item.txid)}
                </Text>
              </View>

              <View style={styles.infoItem}>
                <View style={styles.infoLabelRow}>
                  <IoniconIcon
                    name="layers-outline"
                    size={16}
                    color={theme.gray}
                  />
                  <Text style={styles.infoLabel}>Fees</Text>
                </View>
                <Text style={styles.infoValue}>
                  {Number(item.fees || 0).toFixed(8)} BTC
                </Text>
              </View>

              <View style={styles.infoItem}>
                <View style={styles.infoLabelRow}>
                  <IoniconIcon
                    name="arrow-down-circle-outline"
                    size={16}
                    color={theme.gray}
                  />
                  <Text style={styles.infoLabel}>Receive Amount</Text>
                </View>
                <Text style={styles.infoValue}>
                  {Number(item.receivedAmount || 0).toFixed(8)} BTC
                </Text>
              </View>
            </View>

            {/* Divider */}
            <View style={styles.divider} />

            {!isClaimable && (
              <Text style={styles.tooSmallText}>
                Too small to claim now: the fee is as high as the deposit or
                higher. The fee can fall later.
              </Text>
            )}

            {/* Address Input Section */}
            {showInput ? (
              <View style={styles.refundSection}>
                <View style={styles.refundHeader}>
                  <IoniconIcon
                    name="wallet-outline"
                    size={20}
                    color={theme.font}
                  />
                  <Text style={styles.refundTitle}>Refund Destination</Text>
                </View>
                <Text style={styles.refundDescription}>
                  Enter the Bitcoin address where you want to receive the refund
                </Text>

                <TextInput
                  style={styles.textInputStyle}
                  placeholder="Bitcoin address"
                  placeholderTextColor={theme.gray}
                  value={destinationAddress}
                  onChangeText={setDestinationAddress}
                  mode="outlined"
                  outlineColor={theme.whiteOutline}
                  activeOutlineColor={theme.background}
                  textColor={theme.font}
                />

                {addressValidationError && (
                  <View style={styles.errorContainer}>
                    <IoniconIcon
                      name="alert-circle"
                      size={16}
                      color="#e60000"
                    />
                    <Text style={styles.errorText}>
                      Invalid Bitcoin address
                    </Text>
                  </View>
                )}

                {/* <View style={styles.actionButtons}>
                  <TouchableOpacity
                    style={[styles.buttonSecondary, styles.shadow]}
                    onPress={() => handleCancel(item, index)}>
                    <IoniconIcon
                      name="close-outline"
                      size={20}
                      color={theme.font}
                    />
                    <Text style={styles.buttonSecondaryText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.buttonPrimary, styles.shadow]}
                    onPress={() => handleRefund(item, index)}>
                    <IoniconIcon
                      name="return-up-back-outline"
                      size={20}
                      color={theme.title}
                    />
                    <Text style={styles.buttonPrimaryText}>Refund</Text>
                  </TouchableOpacity>
                </View> */}
              </View>
            ) : (
              <View style={styles.actionButtons}>
                {/* <TouchableOpacity
                  style={[styles.buttonSecondary, styles.shadow]}
                  onPress={() => handleReject(index)}>
                  <IoniconIcon
                    name="close-circle-outline"
                    size={20}
                    color={theme.font}
                  />
                  <Text style={styles.buttonSecondaryText}>Reject</Text>
                </TouchableOpacity> */}

                <TouchableOpacity
                  style={[
                    styles.buttonPrimary,
                    styles.shadow,
                    !isClaimable && styles.buttonDisabled,
                  ]}
                  disabled={!isClaimable}
                  onPress={() => setConfirmingKey(getDepositKey(item))}>
                  <IoniconIcon
                    name="checkmark-circle-outline"
                    size={20}
                    color={theme.title}
                  />
                  <Text style={styles.buttonPrimaryText}>Approve</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
        <ModalConfirmTransaction
          hideModal={() => {
            setConfirmingKey(null);
          }}
          visible={isClaimable && confirmingKey === getDepositKey(item)}
          onSuccess={() => handleApprove(item, index)}
        />
      </View>
    );
  };
  const ListHeaderComponent = () => (
    <View style={styles.headerContainer}>
      <View style={styles.headerIconWrapper}>
        <IoniconIcon name="flash-outline" size={28} color={theme.background} />
      </View>
      <Text style={styles.headerTitle}>Lightning Claims</Text>
      <Text style={styles.headerSubtitle}>
        Review and manage your pending Bitcoin Lightning claims
      </Text>
      {unClaimedData?.length > 0 && (
        <View style={styles.claimsCountBadge}>
          <Text style={styles.claimsCountText}>
            {unClaimedData.length}{' '}
            {unClaimedData.length === 1 ? 'Claim' : 'Claims'} Pending
          </Text>
        </View>
      )}
    </View>
  );

  const ListEmptyComponent = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <IoniconIcon
          name="checkmark-done-circle-outline"
          size={64}
          color={theme.gray}
        />
      </View>
      <Text style={styles.emptyTitle}>No Pending Claims</Text>
      <Text style={styles.emptyDescription}>
        You don't have any unclaimed Lightning transactions at the moment.
      </Text>
    </View>
  );

  return (
    <>
      <FlatList
        data={unClaimedData}
        renderItem={renderItem}
        keyExtractor={(item, index) => `${item.txid}-${index}`}
        ListHeaderComponent={ListHeaderComponent}
        ListEmptyComponent={ListEmptyComponent}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </>
  );
};
