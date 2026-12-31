import React, {
  useState,
  useEffect,
  useCallback,
  useContext,
  useRef,
  useLayoutEffect,
  useMemo,
} from 'react';
import myStyles from './TransferStyles';
import {getChain} from 'dok-wallet-blockchain-networks/cryptoChain';
import {
  TouchableOpacity,
  View,
  Text,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import ChevronIcon from 'assets/images/icons/keyboard-arrow-right.svg';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AdvancedFeesSheet from 'components/AdvancedFeesSheet';

import {useDispatch, useSelector, useStore} from 'react-redux';
import {getLocalCurrency} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {IS_ANDROID, SCREEN_WIDTH, useFloatingHeight} from 'utils/dimensions';
import {sendFunds} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {
  completeScheduledPayment,
  reopenScheduledPayment,
} from 'dok-wallet-blockchain-networks/redux/schedulePayment/schedulePaymentSlice';
import {ThemeContext} from 'theme/ThemeContext';
import {
  getTransferData,
  getTransferDataCustomError,
  getTransferDataFeeSuccess,
  getTransferDataLoading,
  getTransferDataSubmitting,
} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSelector';
import {
  isBalanceNotAvailable,
  delay,
  getCustomizePublicAddress,
  isCustomAddressNotSupportedChain,
  isEVMChain,
  isFeesOptionChain,
} from 'dok-wallet-blockchain-networks/helper';
import useAdvancedFees from 'hooks/useAdvancedFees';
import ModalConfirmTransaction from 'components/ModalConfirmTransaction';
import Spinner from 'components/Spinner';
import {currencySymbol} from 'data/currency';
import {
  getBalanceForNativeCoin,
  getCurrentWalletPhrase,
  getFailedTransaction,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import Loading from 'components/Loading';
import BigNumber from 'bignumber.js';
import {
  calculateEstimateFee,
  fetchTokenTransferFee,
} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import ScurvedIcon from 'assets/images/icons/S-curved.svg';
import {
  getExchange,
  selectExchangeAmountFrom,
  selectExchangeAmountTo,
  selectExchangeFromAsset,
  selectExchangeFromWallet,
  selectExchangeLoading,
  selectExchangeToAddress,
  selectExchangeToAsset,
  selectExchangeToName,
  selectSelectedExchangeChain,
} from 'dok-wallet-blockchain-networks/redux/exchange/exchangeSelectors';
import ValidatorItem from 'components/ValidatorItem';
import {KeyboardAwareScrollView} from 'react-native-keyboard-aware-scroll-view';
import {getSellCryptoRequestDetails} from 'dok-wallet-blockchain-networks/redux/sellCrypto/sellCryptoSelectors';
import {DokSafeAreaView} from 'components/DokSafeAreaView';
import {handleTransferRedirect} from 'utils/common';
import BatchTransactionItem from 'components/BatchTransactionItem';
import {BATCH_PERMISSION_NOTE} from 'dok-wallet-blockchain-networks/helper/evmTxReview';
import DuplicateTransactionModal from 'components/DuplicateTransactionModal';
import dayjs from 'dayjs';
import {showToast} from 'utils/toast';
import {
  getShownTransfer,
  hasTransferChanged,
  TRANSFER_CHANGED_MESSAGE,
  TRANSFER_CHANGED_TITLE,
} from 'dok-wallet-blockchain-networks/helper/transferConfirm';
import {
  getChangedOrderProblem,
  getOrderFundsProblem,
} from 'dok-wallet-blockchain-networks/helper/orderFunds';
import {getSmallestPaymentProblem} from 'dok-wallet-blockchain-networks/helper/smallestPayment';
import {NO_SWAP_MINIMUM_NOTE} from 'dok-wallet-blockchain-networks/helper/swapMemo';

// Single source of truth for the per-mode values that the estimate-fee poll,
// sendFunds submit, duplicate-transaction check and fiat display all read.
// Divergent fields are paired (…ForEstimate / …ForSend) because the two
// payloads intentionally differ per mode; each pair notes the inline site it
// reproduces.
const buildTransferContext = ({
  transferData,
  flags,
  selectedFromAsset,
  selectedFromWallet,
  amountFrom,
}) => {
  const {
    isSendFundScreen,
    isExchangeScreen,
    isStakingScreen,
    isVoteStakingScreen,
    isSellCryptoScreen,
    isBatchTransaction,
  } = flags;
  return {
    // fromAddress of the estimate-fee poll payload
    fromForEstimate:
      isSendFundScreen ||
      isStakingScreen ||
      isSellCryptoScreen ||
      isBatchTransaction
        ? transferData?.currentCoin?.address
        : isExchangeScreen
        ? selectedFromAsset?.address
        : undefined,
    // `from` of the sendFunds payload (mode set differs from fromForEstimate)
    fromForSend:
      isStakingScreen ||
      isVoteStakingScreen ||
      isSellCryptoScreen ||
      isBatchTransaction
        ? transferData?.currentCoin?.address
        : null,
    // `amount` of the estimate-fee poll payload
    amountForEstimate:
      isSendFundScreen || isStakingScreen || isSellCryptoScreen
        ? transferData?.amount
        : isExchangeScreen
        ? amountFrom
        : null,
    // `amount` of the sendFunds payload (same ternary, but falls back to '0')
    amountForSend:
      isSendFundScreen || isStakingScreen || isSellCryptoScreen
        ? transferData?.amount
        : isExchangeScreen
        ? amountFrom
        : '0',
    // `contractAddress` of the estimate-fee poll payload
    contractAddressForEstimate: transferData?.currentCoin?.contractAddress,
    // poll `selectedWallet` == sendFunds `currentWallet`
    walletForTx: isExchangeScreen ? selectedFromWallet : null,
    // `selectedCoin` of the estimate-fee poll payload
    coinForEstimate: isExchangeScreen ? selectedFromAsset : null,
    // currencyRate of the fiat total block
    currencyRateForFiat:
      (isSendFundScreen || isStakingScreen || isSellCryptoScreen
        ? transferData?.currentCoin?.currencyRate
        : isExchangeScreen
        ? selectedFromAsset?.currencyRate
        : '0') || '0',
    // Shared plain fields both payloads read verbatim.
    nonce: transferData?.nonce,
    estimateGas: transferData?.estimateGas,
    toAddress: transferData?.toAddress,
    memo: transferData?.memo,
    balance: transferData?.currentCoin?.totalAmount,
    currentCoin: transferData?.currentCoin,
    validatorPubKey: transferData?.validatorPubKey,
    stakingBalance: transferData?.stakingBalance,
    resourceType: transferData?.resourceType,
    stakingAddress: transferData?.stakingAddress,
    stakingProviderName: transferData?.stakingProviderName,
    tokenDecimals: transferData?.currentCoin?.decimal,
    isMaxCheckbox: transferData?.isMaxCheckbox,
    selectedVotes: transferData?.selectedVotes,
    calls: transferData?.calls,
    transactionsData: transferData?.transactionsData,
    numberOfStakeAccount: transferData?.currentCoin?.staking?.length || 0,
    validatorName: transferData?.validatorName,
    displayValidators: transferData?.displayValidators,
    chainName: transferData?.currentCoin?.chain_name,
    symbol: transferData?.currentCoin?.symbol,
  };
};

// Payload of the 10s calculateEstimateFee poll. Nonce/estimateGas come from
// the context (carried fresh through transferContextRef) instead of a stale
// transferData closure.
const buildEstimateFeePayload = (ctx, flags, {feesType}) => ({
  isFetchNonce: false,
  existingNonce: ctx.nonce,
  fromAddress: ctx.fromForEstimate,
  toAddress: ctx.toAddress,
  memo: ctx.memo,
  amount: ctx.amountForEstimate,
  contractAddress: ctx.contractAddressForEstimate,
  balance: ctx.balance,
  selectedWallet: ctx.walletForTx,
  selectedCoin: ctx.coinForEstimate,
  validatorPubKey: flags.isStakingScreen ? ctx.validatorPubKey : null,
  stakingBalance: flags.isStakingScreen ? ctx.stakingBalance : null,
  resourceType: flags.isStakingScreen ? ctx.resourceType : null,
  stakingAddress: flags.isStakingScreen ? ctx.stakingAddress : null,
  selectedVotes: flags.isVoteStakingScreen ? ctx.selectedVotes : null,
  isBatchTransaction: flags.isBatchTransaction,
  isExchange: flags.isExchangeScreen,
  currentCoin: flags.isBatchTransaction ? ctx.currentCoin : null,
  calls: flags.isBatchTransaction ? ctx.calls : null,
  isCreateStaking: flags.isCreateStaking,
  isWithdrawStaking: !!flags.isWithdrawStaking,
  isStakingRewards: !!flags.isStakingRewards,
  isDeactivateStaking: !!flags.isDeactivateStaking,
  stakingProviderName:
    flags.isCreateStaking || flags.isDeactivateStaking || flags.isStakingRewards
      ? ctx.stakingProviderName
      : null,
  tokenDecimals: flags.isStakingScreen ? ctx.tokenDecimals : null,
  isMaxCheckbox: flags.isDeactivateStaking ? ctx.isMaxCheckbox : null,
  feesType,
  estimateGas: ctx.estimateGas,
  // No toasts: the reason of a failed try is on the screen.
  isRefresh: true,
});

// Payload of the sendFunds submit.
const buildSendFundsPayload = (ctx, flags, {nonce, navigation}) => ({
  to: ctx.toAddress,
  memo: ctx.memo,
  nonce,
  amount: ctx.amountForSend,
  currentCoin: ctx.currentCoin,
  currentWallet: ctx.walletForTx,
  balance: ctx.balance,
  isExchange: flags.isExchangeScreen,
  isBatchTransaction: flags.isBatchTransaction,
  calls: flags.isBatchTransaction ? ctx.calls : null,
  transactionsData: flags.isBatchTransaction ? ctx.transactionsData : null,
  from: ctx.fromForSend,
  validatorPubKey: flags.isStakingScreen ? ctx.validatorPubKey : null,
  isWithdrawStaking: !!flags.isWithdrawStaking,
  isStakingRewards: !!flags.isStakingRewards,
  isCreateStaking: flags.isCreateStaking,
  stakingBalance: flags.isStakingScreen ? ctx.stakingBalance : null,
  resourceType: flags.isStakingScreen ? ctx.resourceType : null,
  selectedVotes: flags.isVoteStakingScreen ? ctx.selectedVotes : null,
  isCreateVote: !!flags.isCreateVote,
  isDeactivateStaking: !!flags.isDeactivateStaking,
  stakingProviderName:
    flags.isCreateStaking || flags.isDeactivateStaking || flags.isStakingRewards
      ? ctx.stakingProviderName
      : null,
  stakingAddress: flags.isStakingScreen ? ctx.stakingAddress : null,
  numberOfStakeAccount: flags.isStakingScreen ? ctx.numberOfStakeAccount : null,
  validatorName: flags.isStakingScreen ? ctx.validatorName : null,
  displayValidators: flags.isVoteStakingScreen ? ctx.displayValidators : null,
  navigation,
});

const InfoRow = ({styles, label, value, valueStyle, numberOfLines}) => (
  <View style={styles.itemView}>
    <Text style={styles.title} numberOfLines={numberOfLines}>
      {label}
    </Text>
    <Text style={valueStyle || styles.boxBalance} numberOfLines={numberOfLines}>
      {value}
    </Text>
  </View>
);

// On EIP-1559 chains `fee` is the reserved maximum (gasLimit * maxFeePerGas);
// what the sender actually pays is `estimatedFee` (gasLimit * (baseFee + tip)).
// Non-1559 chains pay `fee` in full, so only that single row is shown. The
// per-gas parameters (max fee, priority fee) are edited in AdvancedFeesSheet.
const FeeSummaryBox = ({
  styles,
  isRefreshing,
  fee,
  feeSymbol,
  maxTotalDisplay,
  isEip1559,
  estimatedFee,
  maxNetworkFee,
  tokenTransferFee,
  tokenSymbol,
  children,
}) => {
  const formatFee = value =>
    isRefreshing ? 'Refreshing' : `${value || '0'} ${feeSymbol}`;
  return (
    <View style={styles.box}>
      {children}
      {isEip1559 ? (
        <>
          <InfoRow
            styles={styles}
            label={'Estimated Fee'}
            value={formatFee(estimatedFee ?? fee)}
          />
          <InfoRow styles={styles} label={'Max Fee'} value={formatFee(fee)} />
        </>
      ) : (
        <>
          <InfoRow
            styles={styles}
            label={'Network Fee'}
            value={formatFee(fee)}
          />
          {/* The most the network may charge, when the chain reports a cap
              above the estimate (Tron token sends). */}
          {maxNetworkFee != null && (
            <InfoRow
              styles={styles}
              label={'Max Fee'}
              value={formatFee(maxNetworkFee)}
            />
          )}
        </>
      )}
      {/* What the token itself takes, in the token; the fees above are paid in
          the network's coin. Only for a token that takes a fee. */}
      {!!tokenTransferFee && (
        <>
          <InfoRow
            styles={styles}
            label={'Token Fee'}
            value={`${tokenTransferFee.tokenFee} ${tokenSymbol}`}
          />
          <InfoRow
            styles={styles}
            label={'Receiver Gets'}
            value={`${tokenTransferFee.receiverGets} ${tokenSymbol}`}
          />
        </>
      )}
      {maxTotalDisplay != null && (
        <InfoRow styles={styles} label={'Max Total'} value={maxTotalDisplay} />
      )}
    </View>
  );
};

const TransferDetailsBox = ({styles, transferData, chainName, children}) => (
  <View style={styles.box}>
    <InfoRow
      styles={styles}
      label={'Chain'}
      value={transferData?.currentCoin?.chain_display_name}
    />
    <InfoRow
      styles={styles}
      label={'Asset'}
      value={`${transferData?.currentCoin?.name} (${transferData?.currentCoin?.symbol})`}
    />
    <InfoRow
      styles={styles}
      label={'From'}
      value={`${
        isCustomAddressNotSupportedChain(chainName)
          ? transferData?.currentCoin?.address
          : getCustomizePublicAddress(transferData?.currentCoin?.address)
      }`}
    />
    <InfoRow
      styles={styles}
      label={'To'}
      value={`${
        isCustomAddressNotSupportedChain(chainName)
          ? transferData?.toAddress
          : getCustomizePublicAddress(transferData?.toAddress)
      }`}
    />
    {!!transferData?.validName && (
      <InfoRow styles={styles} label={'DNS'} value={transferData?.validName} />
    )}
    {!!transferData?.memo && (
      <InfoRow styles={styles} label={'Memo'} value={transferData?.memo} />
    )}
    {children}
  </View>
);

const Transfer = ({navigation, route}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const localCurrency = useSelector(getLocalCurrency);
  const transferData = useSelector(getTransferData);
  const isSubmitting = useSelector(getTransferDataSubmitting);
  const isLoading = useSelector(getTransferDataLoading);
  const feeSuccess = useSelector(getTransferDataFeeSuccess);
  const customError = useSelector(getTransferDataCustomError);
  const balance = useSelector(getBalanceForNativeCoin);
  const phrase = useSelector(getCurrentWalletPhrase);
  // Hedera: the recipient's ledger account id; null means the transfer will
  // auto-create it (sender pays), undefined means still resolving.
  const [hederaRecipient, setHederaRecipient] = useState(undefined);
  const hederaToAddress =
    transferData?.currentCoin?.chain_name === 'hedera'
      ? transferData?.toAddress
      : null;
  useEffect(() => {
    if (!hederaToAddress) {
      setHederaRecipient(undefined);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const result = await getChain(
          'hedera',
          phrase,
        ).lookupAddressIdentifiers({address: hederaToAddress});
        if (!cancelled) {
          setHederaRecipient(result);
        }
      } catch (e) {
        if (!cancelled) {
          setHederaRecipient(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hederaToAddress, phrase]);
  const failedTransaction = useSelector(getFailedTransaction);
  const sellCryptoRequestDetails = useSelector(getSellCryptoRequestDetails);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isFetchingFeesAgain, setIsFetchingFeesAgain] = useState(false);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const isFetchingRef = useRef(false);
  const isPauseCalculateFees = useRef(false);
  // The amount and fee on screen when the user tapped Confirm.
  const confirmedTransferRef = useRef(null);
  const [estimateStatus, setEstimateStatus] = useState('pending'); // 'pending' | 'success' | 'failed'
  const floatingHeight = useFloatingHeight();
  const dispatch = useDispatch();
  const store = useStore();
  const fromScreen = route?.params?.fromScreen;
  const redirect_url = route?.params?.redirect_url;
  const meta = route?.params?.meta;
  const isFromChat = route?.params?.isFromChat;
  // Set when a scheduled payment opened this screen ("Send now" or its
  // reminder): the occurrence this send pays.
  const scheduledPaymentId = route?.params?.scheduledPaymentId;
  const scheduledOccurrenceAt = route?.params?.scheduledOccurrenceAt;
  const selectedFromAsset = useSelector(selectExchangeFromAsset);
  const selectedFromWallet = useSelector(selectExchangeFromWallet);
  const selectedToAsset = useSelector(selectExchangeToAsset);
  const amountFrom = useSelector(selectExchangeAmountFrom);
  const amountTo = useSelector(selectExchangeAmountTo);
  const isExchangeLoading = useSelector(selectExchangeLoading);
  const exchangeToName = useSelector(selectExchangeToName);
  const exchangeToAddress = useSelector(selectExchangeToAddress);
  const selectedExchangeChain = useSelector(selectSelectedExchangeChain);

  const isExchangeScreen = fromScreen === 'Exchange';
  // A link, "Send now" or a swap can open another payment over this page.
  const selectChangedOrder = state =>
    getChangedOrderProblem(
      getTransferData(state),
      getExchange(state),
      isExchangeScreen,
    );
  const changedOrder = useSelector(selectChangedOrder);
  const isSendFundScreen = fromScreen === 'SendFunds';
  const isStakingScreen = fromScreen === 'Staking';
  const isVoteStakingScreen = fromScreen === 'VoteStaking';
  const isSellCryptoScreen = fromScreen === 'SellCrypto';
  const isBatchTransaction = fromScreen === 'BatchTransaction';

  const isDeactivateStaking = route?.params?.isDeactivateStaking;
  const isWithdrawStaking = route?.params?.isWithdrawStaking;
  const isStakingRewards = route?.params?.isStakingRewards;
  const isCreateStaking = route?.params?.isCreateStaking;
  const isCreateVote = route?.params?.isCreateVote;

  const flags = useMemo(
    () => ({
      isSendFundScreen,
      isExchangeScreen,
      isStakingScreen,
      isVoteStakingScreen,
      isSellCryptoScreen,
      isBatchTransaction,
      isCreateStaking,
      isWithdrawStaking,
      isDeactivateStaking,
      isStakingRewards,
      isCreateVote,
    }),
    [
      isSendFundScreen,
      isExchangeScreen,
      isStakingScreen,
      isVoteStakingScreen,
      isSellCryptoScreen,
      isBatchTransaction,
      isCreateStaking,
      isWithdrawStaking,
      isDeactivateStaking,
      isStakingRewards,
      isCreateVote,
    ],
  );

  const transferContext = useMemo(
    () =>
      buildTransferContext({
        transferData,
        flags,
        selectedFromAsset,
        selectedFromWallet,
        amountFrom,
      }),
    [transferData, flags, selectedFromAsset, selectedFromWallet, amountFrom],
  );
  // Fresh context for long-lived closures (the 10s poll interval).
  const transferContextRef = useRef();
  transferContextRef.current = transferContext;

  const quoteExpiresAt = useMemo(() => {
    // Quote TTLs only exist for exchange flows. Gating on the screen flag
    // keeps a leftover quote window from a flow that skipped the entry
    // reset from ever blocking a plain send with "Quote expired".
    if (!flags.isExchangeScreen) {
      return null;
    }
    const created = transferData?.quoteCreatedAt;
    const ttl = transferData?.quoteTtlSeconds;
    return created && ttl ? created + ttl * 1000 : null;
  }, [
    flags.isExchangeScreen,
    transferData?.quoteCreatedAt,
    transferData?.quoteTtlSeconds,
  ]);
  const [isQuoteExpired, setIsQuoteExpired] = useState(false);
  const isQuoteExpiredRef = useRef(false);

  useEffect(() => {
    if (!quoteExpiresAt) {
      isQuoteExpiredRef.current = false;
      setIsQuoteExpired(false);
      return;
    }
    const remaining = quoteExpiresAt - Date.now();
    if (remaining <= 0) {
      isQuoteExpiredRef.current = true;
      setIsQuoteExpired(true);
      return;
    }
    isQuoteExpiredRef.current = false;
    setIsQuoteExpired(false);
    const timer = setTimeout(() => {
      isQuoteExpiredRef.current = true;
      setIsQuoteExpired(true);
    }, remaining);
    return () => {
      clearTimeout(timer);
    };
  }, [quoteExpiresAt]);

  const chainName = isExchangeScreen
    ? selectedFromAsset?.chain_name
    : transferData?.currentCoin?.chain_name;

  const convertedChainName = isEVMChain(chainName) ? 'ethereum' : chainName;

  const {
    sheetProps: advancedFeesSheetProps,
    feesOptions,
    isEip1559,
    selectedFeesTypeRef,
    selectedFeesLabel,
    customNonce,
    finalNonce,
    isCustomFeesValid,
  } = useAdvancedFees({chainName, convertedChainName, isPauseCalculateFees});
  const advancedOptionsSheetRef = useRef(null);

  const nativeBalanceForBatchTransactions = useMemo(() => {
    if (isBatchTransaction && transferData?.transactionsData?.length) {
      const totalBN = transferData?.transactionsData?.reduce((sum, item) => {
        if (item?.coinInfo?.type === 'coin') {
          return sum.plus(new BigNumber(item.transferData?.amount || '0'));
        }
        return sum;
      }, new BigNumber(0));
      return totalBN.toString();
    }
    return null;
  }, [isBatchTransaction, transferData?.transactionsData]);

  const openAdvancedOptionsSheet = useCallback(() => {
    advancedOptionsSheetRef.current?.present();
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: isSendFundScreen
        ? 'Transfer'
        : isExchangeScreen
        ? 'Swap Confirm'
        : isSellCryptoScreen
        ? 'Sell Crypto Confirm'
        : isCreateStaking
        ? 'Confirm Staking'
        : isCreateVote
        ? 'Confirm Validators'
        : isWithdrawStaking
        ? 'Confirm Withdraw Staking'
        : isDeactivateStaking
        ? 'Confirm Deactivate Staking'
        : isStakingRewards
        ? 'Confirm Staking Rewards'
        : isBatchTransaction
        ? 'Confirm Batch Transaction'
        : '',
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWithdrawStaking, isDeactivateStaking, isStakingRewards]);

  // How the newest estimate ended, the first one and every poll alike. A
  // failed one starts the poll too, so the screen recovers on a later tick.
  // Without a coin there is nothing to ask for: the payment was refused
  // before this screen.
  const hasTransferCoin = !!transferData?.currentCoin;
  useEffect(() => {
    if (feeSuccess) {
      setEstimateStatus('success');
    } else if (hasTransferCoin && !isLoading && !isExchangeLoading) {
      setEstimateStatus('failed');
    }
  }, [feeSuccess, hasTransferCoin, isLoading, isExchangeLoading]);

  // Once per payment, beside the network fee and never holding it up: what
  // the token itself takes from the amount.
  const tokenFeeCoinId = transferData?.currentCoin?._id;
  const tokenFeeTo = transferData?.toAddress;
  const tokenFeeAmount = transferData?.amount;
  useEffect(() => {
    if (isSendFundScreen || isSellCryptoScreen) {
      dispatch(fetchTokenTransferFee());
    }
  }, [
    dispatch,
    isSendFundScreen,
    isSellCryptoScreen,
    tokenFeeCoinId,
    tokenFeeTo,
    tokenFeeAmount,
  ]);

  useEffect(() => {
    // VoteStaking was never part of the polling mode set — keep it out so
    // its one-shot estimate isn't re-run every 10s.
    if (estimateStatus !== 'pending' && !isVoteStakingScreen) {
      let interval = setInterval(() => {
        if (
          !isFetchingRef.current &&
          !isPauseCalculateFees.current &&
          !isQuoteExpiredRef.current
        ) {
          setIsFetchingFeesAgain(true);

          isFetchingRef.current = true;

          dispatch(
            calculateEstimateFee(
              buildEstimateFeePayload(transferContextRef.current, flags, {
                feesType: selectedFeesTypeRef.current,
              }),
            ),
          )
            .unwrap()
            // calculateEstimateFee rethrows expired-quote errors; the slice
            // already set customError, which the screen shows.
            .catch(() => {})
            .finally(() => {
              // Without this the polling would stop for good.
              setIsFetchingFeesAgain(false);
              isFetchingRef.current = false;
            });
        }
      }, 10000);
      return () => {
        clearInterval(interval);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estimateStatus]);

  useEffect(() => {
    const validateDuplicateTransaction = () => {
      const failedTimestamp = failedTransaction?.timestamp;
      if (
        failedTimestamp &&
        dayjs().diff(dayjs(failedTimestamp), 'minutes') < 5
      ) {
        const currentFrom = transferContext.fromForEstimate;
        const currentTo = transferContext.toAddress;
        const currentAmount = transferContext.amountForSend;
        const currentContractAddress =
          transferContext.contractAddressForEstimate;

        const currentChainName = transferContext.chainName;
        const currentSymbol = transferContext.symbol;
        const currentCalls = transferContext.calls;
        if (
          currentFrom === failedTransaction?.fromAddress &&
          currentTo === failedTransaction?.toAddress &&
          currentAmount === failedTransaction?.amount &&
          currentContractAddress === failedTransaction?.contractAddress &&
          currentChainName === failedTransaction?.chain_name &&
          currentSymbol === failedTransaction?.symbol &&
          currentCalls?.toString() === failedTransaction?.calls?.toString()
        ) {
          setShowDuplicateModal(true);
        }
      }
    };
    validateDuplicateTransaction();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const readShownTransfer = useCallback(
    () =>
      getShownTransfer(store.getState(), {
        sendsTransferAmount:
          isSendFundScreen || isStakingScreen || isSellCryptoScreen,
        isExchange: isExchangeScreen,
      }),
    [
      store,
      isSendFundScreen,
      isStakingScreen,
      isSellCryptoScreen,
      isExchangeScreen,
    ],
  );

  const submitTransferData = useCallback(
    async onSent => {
      return await dispatch(
        sendFunds({
          ...buildSendFundsPayload(transferContext, flags, {
            nonce: finalNonce,
            navigation,
          }),
          // The site gets the id of this payment (handleTransferRedirect).
          isForSite: !!redirect_url,
          onSent,
        }),
      ).unwrap();
    },
    [dispatch, transferContext, flags, finalNonce, navigation, redirect_url],
  );

  // A scheduled payment ends, or moves on to its next occurrence, as soon as
  // its send has a transaction hash or may have been sent (sendFunds'
  // onSent), before the confirmation wait; a send that then turns out
  // dropped or failed (status 1) reopens it.
  const trackScheduledPayment = useCallback(() => {
    let completing = null;
    const onSent = sent => {
      if (!completing) {
        completing = dispatch(
          completeScheduledPayment({
            id: scheduledPaymentId,
            occurrenceAt: scheduledOccurrenceAt,
            sendResult: sent,
          }),
        );
      }
    };
    const finish = async data => {
      if (completing && data?.status === 1) {
        const {payload} = await completing;
        dispatch(reopenScheduledPayment({completed: payload}));
      }
    };
    return {onSent: scheduledPaymentId ? onSent : undefined, finish};
  }, [dispatch, scheduledPaymentId, scheduledOccurrenceAt]);

  // A custom fee stays as it was typed: no new estimate while it is chosen.
  const resumeFeePolling = useCallback(() => {
    isPauseCalculateFees.current = selectedFeesTypeRef.current === 'custom';
  }, [selectedFeesTypeRef]);

  const onSuccess = useCallback(async () => {
    setShowConfirmModal(false);
    await delay(300);
    try {
      // Recompute expiry rather than trusting the timer: the app may have
      // been backgrounded past the deadline while the modal was open.
      if (quoteExpiresAt && Date.now() >= quoteExpiresAt) {
        isQuoteExpiredRef.current = true;
        setIsQuoteExpired(true);
        return;
      }
      // A fee estimate already on its way can change the amount or the fee
      // while the password is asked: send only what was confirmed.
      if (
        hasTransferChanged(confirmedTransferRef.current, readShownTransfer())
      ) {
        showToast({
          type: 'errorToast',
          title: TRANSFER_CHANGED_TITLE,
          message: TRANSFER_CHANGED_MESSAGE,
        });
        return;
      }
      const scheduledPayment = trackScheduledPayment();
      const data = await submitTransferData(scheduledPayment.onSent);
      scheduledPayment.finish(data);
      if (redirect_url && data?.tx_hash) {
        try {
          await handleTransferRedirect(
            redirect_url,
            data?.tx_hash,
            data?.status,
            meta,
            {isFromChat},
          );
        } catch (error) {
          console.error('Failed to open redirect URL:', error);
        }
      }
    } finally {
      // Resume fee polling after a failed/expired send; a successful send
      // navigates away and unmounts anyway.
      resumeFeePolling();
    }
  }, [
    isFromChat,
    meta,
    redirect_url,
    submitTransferData,
    quoteExpiresAt,
    readShownTransfer,
    resumeFeePolling,
    trackScheduledPayment,
  ]);

  const handleSubmitForm = () => {
    // The sheet can be swipe-dismissed with an invalid tip, so re-check here.
    if (!isCustomFeesValid) {
      return;
    }
    if (quoteExpiresAt && Date.now() >= quoteExpiresAt) {
      isQuoteExpiredRef.current = true;
      setIsQuoteExpired(true);
      return;
    }
    confirmedTransferRef.current = readShownTransfer();
    setShowConfirmModal(true);
    isPauseCalculateFees.current = true;
  };
  // A swap or a sale is paid with its amount or not at all, and a fee the user
  // sets can leave less than the network takes.
  const amountProblem =
    changedOrder ||
    getOrderFundsProblem(transferData, transferContext.amountForSend) ||
    getSmallestPaymentProblem(transferData);
  // A wallet of the swap hid itself meanwhile: the form is empty.
  const isSwapClosed = isExchangeScreen && !selectedFromAsset;
  const isDisabled =
    isSwapClosed ||
    !!amountProblem ||
    isBalanceNotAvailable(
      transferData?.selectedUTXOsValue || balance,
      transferData?.transactionFee,
      isExchangeScreen && selectedFromAsset?.type === 'coin'
        ? amountFrom
        : isSellCryptoScreen && transferData?.currentCoin?.type === 'coin'
        ? transferData?.amount
        : isBatchTransaction
        ? nativeBalanceForBatchTransactions
        : null,
    );

  const feeSummaryProps = {
    styles,
    isRefreshing: isFetchingFeesAgain,
    fee: transferData?.transactionFee,
    feeSymbol: transferData?.currentCoin?.chain_symbol,
    isEip1559,
    estimatedFee: transferData?.estimatedFee,
    maxNetworkFee: transferData?.maxNetworkFee,
    tokenTransferFee:
      isSendFundScreen || isSellCryptoScreen
        ? transferData?.tokenTransferFee
        : null,
    tokenSymbol: transferData?.currentCoin?.symbol,
  };

  const currencyRate = transferContext.currencyRateForFiat;
  const amount = transferContext.amountForSend || '0';
  const currentRateBN = new BigNumber(currencyRate);
  const amountBN = new BigNumber(amount);
  const priceValue = currentRateBN.multipliedBy(amountBN);
  const fiatEstimateFee = transferData?.fiatEstimateFee || '0';
  const fiatEstimateFeeBN = new BigNumber(fiatEstimateFee);
  // Rewards and stakes come in: only the fee is paid.
  const isComingBack =
    isStakingRewards || isWithdrawStaking || isDeactivateStaking;
  const totalValue = (
    isComingBack ? fiatEstimateFeeBN : priceValue.plus(fiatEstimateFeeBN)
  ).toFixed(2);

  const renderSendFundUI = () => {
    return (
      <View style={styles.formInput}>
        <Text style={styles.amountTitle}>{`-${transferData?.amount || 0} ${
          transferData?.currentCoin?.symbol || ''
        }`}</Text>
        <Text style={styles.boxBalance}>
          {currencySymbol[localCurrency] || ''}
          {priceValue?.toFixed(2) || '0'}
        </Text>
        <TransferDetailsBox
          styles={styles}
          transferData={transferData}
          chainName={chainName}>
          {chainName === 'hedera' && (
            <>
              {!!transferData?.currentCoin?.accountId && (
                <InfoRow
                  styles={styles}
                  label={'Account ID'}
                  value={transferData.currentCoin.accountId}
                />
              )}
              <InfoRow
                styles={styles}
                label={'To account ID'}
                value={
                  hederaRecipient === undefined
                    ? 'Resolving…'
                    : hederaRecipient?.accountId || 'New account'
                }
              />
            </>
          )}
        </TransferDetailsBox>
        <FeeSummaryBox
          {...feeSummaryProps}
          maxTotalDisplay={`${currencySymbol[localCurrency]}${totalValue || 0}`}
        />
      </View>
    );
  };

  const renderSellCryptoUI = () => {
    return (
      <View style={styles.formInput}>
        <Text style={styles.amountTitle}>{`-${transferData?.amount || 0} ${
          transferData?.currentCoin?.symbol || ''
        }`}</Text>
        <TransferDetailsBox
          styles={styles}
          transferData={transferData}
          chainName={chainName}>
          <InfoRow
            styles={styles}
            label={'Provider'}
            value={sellCryptoRequestDetails?.providerDisplayName}
          />
        </TransferDetailsBox>
        <FeeSummaryBox
          {...feeSummaryProps}
          maxTotalDisplay={`${currencySymbol[localCurrency]}${totalValue || 0}`}
        />
      </View>
    );
  };

  const renderExchangeUI = () => {
    if (isSwapClosed) {
      return (
        <Text style={styles.errorText}>
          {
            'The swap was closed, because one of its wallets is hidden now. Go back and start it again.'
          }
        </Text>
      );
    }
    return (
      <View style={styles.formInput}>
        <View style={styles.box}>
          <InfoRow
            styles={styles}
            label={'Asset'}
            value={`${selectedFromAsset?.name} (${selectedFromAsset?.symbol})`}
          />
          <InfoRow
            styles={styles}
            label={'From'}
            value={`${getCustomizePublicAddress(selectedFromAsset?.address)}`}
          />
          <InfoRow
            styles={styles}
            label={'Chain'}
            value={`${selectedFromAsset?.chain_display_name}`}
          />
          <InfoRow
            styles={styles}
            label={'Pay Amount'}
            value={`${amountFrom} ${selectedFromAsset?.symbol}`}
          />
        </View>
        <View style={styles.iconView}>
          <ScurvedIcon width={25} height={20} stroke={theme.background} />
        </View>
        <View style={[styles.box, {marginTop: 0}]}>
          <InfoRow
            styles={styles}
            label={'Asset'}
            value={`${selectedToAsset?.name} (${selectedToAsset?.symbol})`}
          />
          <InfoRow
            styles={styles}
            label={'To'}
            value={`${getCustomizePublicAddress(exchangeToAddress)}`}
          />
          {!!exchangeToName && (
            <InfoRow styles={styles} label={'DNS'} value={exchangeToName} />
          )}
          <InfoRow
            styles={styles}
            label={'Chain'}
            value={`${selectedToAsset?.chain_display_name}`}
          />
          <InfoRow
            styles={styles}
            label={'Receive Amount'}
            value={`${amountTo} ${selectedToAsset?.symbol}`}
          />
        </View>
        <FeeSummaryBox
          {...feeSummaryProps}
          feeSymbol={selectedFromAsset?.chain_symbol}
          maxTotalDisplay={`${currencySymbol[localCurrency]}${
            totalValue || 0
          }`}>
          {!!selectedExchangeChain?.providerName && (
            <InfoRow
              styles={styles}
              label={'Exchange Provider'}
              value={selectedExchangeChain?.providerName}
              valueStyle={[styles.boxBalance, {textTransform: 'capitalize'}]}
            />
          )}
        </FeeSummaryBox>
      </View>
    );
  };

  const renderStakingUI = () => {
    return (
      <View style={styles.formInput}>
        <Text style={styles.amountTitle}>{`${isComingBack ? '+' : '-'}${
          transferData?.amount || 0
        } ${
          transferData?.rewardSymbol || transferData?.currentCoin?.symbol || ''
        }`}</Text>
        {!transferData?.rewardSymbol && (
          <Text style={styles.boxBalance}>
            {currencySymbol[localCurrency] || ''}
            {priceValue?.toFixed(2) || '0'}
          </Text>
        )}
        <View style={styles.box}>
          <InfoRow
            styles={styles}
            label={'Chain'}
            value={transferData?.currentCoin?.chain_display_name}
          />
          <InfoRow
            styles={styles}
            label={'Asset'}
            value={
              transferData?.rewardSymbol ||
              `${transferData?.currentCoin?.name} (${transferData?.currentCoin?.symbol})`
            }
          />
          <InfoRow
            styles={styles}
            label={'From'}
            value={`${getCustomizePublicAddress(
              transferData?.currentCoin?.address,
            )}`}
          />
          {!!transferData?.validatorPubKey && (
            <InfoRow
              styles={styles}
              label={'Validator Address'}
              value={`${getCustomizePublicAddress(
                transferData?.validatorPubKey,
              )}`}
            />
          )}
          {!!transferData?.validatorName && (
            <InfoRow
              styles={styles}
              label={'Validator Name'}
              value={transferData?.validatorName}
              numberOfLines={1}
            />
          )}
          {!!transferData?.resourceType && (
            <InfoRow
              styles={styles}
              label={'Resource Type'}
              value={transferData?.resourceType}
            />
          )}
        </View>
        <FeeSummaryBox
          {...feeSummaryProps}
          maxTotalDisplay={`${currencySymbol[localCurrency]}${totalValue || 0}`}
        />
      </View>
    );
  };

  const renderVotingUI = () => {
    const displayValidators = Array.isArray(transferData?.displayValidators)
      ? transferData?.displayValidators
      : [];

    return (
      <View style={styles.formInput}>
        {displayValidators?.map(item => (
          <ValidatorItem
            item={item}
            hideInput={true}
            key={item.validatorAddress}
            containerStyle={{marginHorizontal: 0, width: SCREEN_WIDTH - 40}}
          />
        ))}
        <FeeSummaryBox {...feeSummaryProps} />
      </View>
    );
  };

  const renderBatchTransactionUI = () => {
    const batchTransactions = Array.isArray(transferData?.transactionsData)
      ? transferData?.transactionsData
      : [];

    return (
      <View style={styles.formInput}>
        {batchTransactions?.map((item, index) => (
          <BatchTransactionItem
            key={`batch_transaction_${index}`}
            item={item}
            isSelected={false}
            isSelectionMode={false}
            localCurrency={localCurrency}
          />
        ))}
        <Text style={styles.title}>{BATCH_PERMISSION_NOTE}</Text>
        <FeeSummaryBox {...feeSummaryProps} />
      </View>
    );
  };

  return (
    <DokSafeAreaView style={styles.mainView}>
      {!!isSubmitting && <Spinner />}
      {(isLoading || isExchangeLoading) && !isFetchingFeesAgain ? (
        <Loading />
      ) : feeSuccess || estimateStatus === 'success' ? (
        <KeyboardAwareScrollView
          enableOnAndroid={true}
          enableAutomaticScroll={true}
          bounces={false}
          keyboardShouldPersistTaps={'always'}
          {...(IS_ANDROID ? {extraScrollHeight: 30} : {})}
          // enableResetScrollToCoords={false}
          keyboardOpeningTime={Number.MAX_SAFE_INTEGER}
          contentContainerStyle={styles.contentContainerStyle}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View
              style={{
                ...styles.container,
                paddingVertical: floatingHeight > 400 ? 40 : 10,
              }}>
              {isSendFundScreen
                ? renderSendFundUI()
                : isExchangeScreen
                ? renderExchangeUI()
                : isSellCryptoScreen
                ? renderSellCryptoUI()
                : isStakingScreen
                ? renderStakingUI()
                : isBatchTransaction
                ? renderBatchTransactionUI()
                : renderVotingUI()}
              {/* Advanced Options Card */}
              {isFeesOptionChain(convertedChainName) &&
                !!feesOptions?.length && (
                  <TouchableOpacity
                    style={styles.advancedOptionsCard}
                    onPress={openAdvancedOptionsSheet}
                    activeOpacity={0.7}>
                    <View style={styles.advancedOptionsCardLeft}>
                      <MaterialCommunityIcons
                        name="tune-vertical"
                        size={22}
                        color={theme.background}
                      />
                      <View style={styles.advancedOptionsCardContent}>
                        <Text style={styles.advancedOptionsCardTitle}>
                          Advanced Options
                        </Text>
                        <View style={styles.advancedOptionsCardDetails}>
                          {!!feesOptions?.length && (
                            <View style={styles.advancedOptionsCardRow}>
                              <MaterialCommunityIcons
                                name="gas-station"
                                size={14}
                                color={theme.gray}
                              />
                              <Text style={styles.advancedOptionsCardValue}>
                                {selectedFeesLabel}
                              </Text>
                            </View>
                          )}
                          {isEVMChain(convertedChainName) && (
                            <View style={styles.advancedOptionsCardRow}>
                              <MaterialCommunityIcons
                                name="counter"
                                size={14}
                                color={theme.gray}
                              />
                              <Text style={styles.advancedOptionsCardValue}>
                                Nonce:{' '}
                                {customNonce || transferData?.nonce || '0'}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                    <ChevronIcon width={20} height={20} fill={theme.gray} />
                  </TouchableOpacity>
                )}
              {isExchangeScreen && transferData?.hasNoSwapMinimum && (
                <Text style={styles.swapNote}>{NO_SWAP_MINIMUM_NOTE}</Text>
              )}
              {isDisabled && !isSwapClosed && (
                <Text style={styles.errorText}>
                  {amountProblem ||
                    `You don't have enough balance for make transaction you require ${transferData?.transactionFee} ${transferData?.currentCoin?.chain_symbol} to complete the transaction `}
                </Text>
              )}
              {isQuoteExpired && (
                <Text style={styles.errorText}>
                  {'Quote expired — go back and refresh the quote.'}
                </Text>
              )}
              {!isCustomFeesValid && (
                <Text style={styles.errorText}>
                  {
                    'Priority fee cannot be higher than max fee — fix it in Advanced Options.'
                  }
                </Text>
              )}
              <TouchableOpacity
                disabled={
                  isDisabled ||
                  isFetchingFeesAgain ||
                  isQuoteExpired ||
                  !isCustomFeesValid
                }
                style={{
                  ...styles.button,
                  backgroundColor:
                    isDisabled ||
                    isFetchingFeesAgain ||
                    isQuoteExpired ||
                    !isCustomFeesValid
                      ? '#708090'
                      : theme.background,
                }}
                onPress={handleSubmitForm}>
                <Text style={styles.buttonTitle}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAwareScrollView>
      ) : (
        <View style={styles.emptyView}>
          <Text style={styles.title}>
            {customError
              ? customError?.toString()
              : 'Something went wrong in generating transaction fees'}
          </Text>
        </View>
      )}
      <ModalConfirmTransaction
        hideModal={() => {
          setShowConfirmModal(false);
          resumeFeePolling();
        }}
        visible={showConfirmModal}
        onSuccess={onSuccess}
      />
      <DuplicateTransactionModal
        visible={showDuplicateModal}
        onClose={() => setShowDuplicateModal(false)}
      />

      {/* Advanced Options Bottom Sheet. Not over the error of a failed
          estimate: a fee picked there would bring the old one back. */}
      {estimateStatus !== 'failed' && (
        <AdvancedFeesSheet
          ref={advancedOptionsSheetRef}
          {...advancedFeesSheetProps}
        />
      )}
    </DokSafeAreaView>
  );
};

export default Transfer;
