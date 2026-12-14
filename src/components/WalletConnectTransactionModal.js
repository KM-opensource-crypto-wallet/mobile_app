import React, {
  useCallback,
  useContext,
  useMemo,
  useEffect,
  useState,
} from 'react';
import {
  View,
  StyleSheet,
  Text,
  ScrollView,
  TouchableOpacity,
  BackHandler,
} from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import ModalConfirmTransaction from 'components/ModalConfirmTransaction';
import {shallowEqual, useDispatch, useSelector} from 'react-redux';
import Clipboard from '@react-native-clipboard/clipboard';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {rejectSessionRequest} from 'dok-wallet-blockchain-networks/service/walletconnect';

import {ThemeContext} from 'theme/ThemeContext';
import {selectWalletConnectTransactionData} from 'dok-wallet-blockchain-networks/redux/walletConnect/walletConnectSelectors';
import {SCREEN_WIDTH} from 'utils/dimensions';
import {
  isBatchDelegationExposed,
  selectLivePrivateKey,
  selectWalletConnectData,
  selectWalletConnectSignerName,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import WalletConnect from 'assets/images/WalletConnect.png';
import {
  convertHexToUtf8IfPossible,
  decodeSolMessage,
  getCustomizePublicAddress,
  parseBalance,
  safelyJsonParse,
  safelyJsonStringify,
} from 'dok-wallet-blockchain-networks/helper';
import {currencySymbol} from 'data/currency';
import BigNumber from 'bignumber.js';
import {getLocalCurrency} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {
  clearWalletConnectTransactionData,
  setWalletConnectTransactionModal,
} from 'dok-wallet-blockchain-networks/redux/walletConnect/walletConnectSlice';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {DokSafeAreaView} from 'components/DokSafeAreaView';
import {showToast} from 'utils/toast';
import {
  EVM_SIGN_REQUEST_HANDLERS,
  isNonEVMChain,
  NON_EVM_METHOD_HANDLERS,
} from 'dok-wallet-blockchain-networks/config/config';
import {walletConnect} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {getSolanaFeePayer} from 'dok-wallet-blockchain-networks/helper/solanaTransaction';
import {describeHederaRequest} from 'dok-wallet-blockchain-networks/helper/hederaWalletConnect';
import {
  decodeEvmCalldata,
  UNDECODABLE_CALLDATA_WARNING,
} from 'dok-wallet-blockchain-networks/helper/evmCalldata';
import {
  FEE_SET_WHEN_SIGNING,
  getEvmTxMaxFeeWei,
  isEvmFeeSetBySite,
  reviewEvmWalletConnectTx,
  reviewWalletSendCalls,
  withEvmFeeEstimate,
} from 'dok-wallet-blockchain-networks/helper/evmTxReview';
import {fetchEvmWalletConnectFeeEstimate} from 'dok-wallet-blockchain-networks/service/walletConnectFee';
import {fetchWalletConnectDecodedRequest} from 'dok-wallet-blockchain-networks/service/walletConnectDecode';
import WalletConnectVerifyBadge from 'components/WalletConnectVerifyBadge';
import {
  EVM_MESSAGE_SIGN_METHODS,
  reviewEvmSignMessage,
} from 'dok-wallet-blockchain-networks/helper/evmSignReview';
import {reviewNonEvmSignMessage} from 'dok-wallet-blockchain-networks/helper/signMessageReview';
import {reviewWalletConnectRequest} from 'dok-wallet-blockchain-networks/helper/walletConnectRequestReview';
import {
  getWalletConnectVerifyStatus,
  isRiskyVerifyStatus,
} from 'dok-wallet-blockchain-networks/helper/walletConnectVerify';

// Danger accent for calls that need an explicit acknowledgement — brand-neutral
// so it reads the same in both dokwallet and kimlwallet themes.
const DANGER = '#E5484D';

export const ETH_SEND_TRANSACTION = 'eth_sendTransaction';
export const ETH_SIGN_TRANSACTION = 'eth_signTransaction';
const WALLET_SEND_CALLS = 'wallet_sendCalls';
const transactionType = [ETH_SEND_TRANSACTION, ETH_SIGN_TRANSACTION];
const isWalletConnectTransaction = method => transactionType.includes(method);
function parseSolanaSignTransaction(txData) {
  // Default values for summary properties
  let sender = 'N/A';
  let data = 'N/A';

  try {
    if (!txData || typeof txData !== 'object') {
      throw new Error('Invalid transaction data provided');
    }
    // The fee payer is always read from the transaction itself, never from a
    // feePayer / pubkey field the dApp supplies.
    const firstTx = txData.transaction ?? txData.transactions?.[0];
    sender = getSolanaFeePayer(firstTx) || sender;
    data = txData?.transaction
      ? txData?.transaction
      : Array.isArray(txData?.transactions)
      ? `${txData.transactions.length} transaction(s): ${JSON.stringify(
          txData.transactions,
        )}`
      : data;
  } catch (error) {
    console.error('Error parsing transaction:', error);
  }
  return {
    sender,
    data,
  };
}
const getMessageData = (method, message) => {
  switch (method) {
    case 'personal_sign':
    case 'eth_sign':
      return {type: 'text', value: convertHexToUtf8IfPossible(message)};
    case 'solana_signMessage':
      return {type: 'text', value: decodeSolMessage(message)};
    case 'solana_signTransaction':
    case 'solana_signAndSendTransaction':
    case 'solana_signAllTransactions':
      return {type: 'json', value: parseSolanaSignTransaction(message)};
    case 'xrpl_signMessage':
      return {type: 'text', value: convertHexToUtf8IfPossible(message)};
    case 'polkadot_signMessage':
      return {
        type: 'text',
        value: convertHexToUtf8IfPossible(message?.message ?? message),
      };
    case 'stellar_signMessage':
      return {type: 'text', value: message};
    case 'hedera_signMessage':
      return {type: 'text', value: message?.message ?? ''};
    case 'hedera_signTransaction':
    case 'hedera_signAndExecuteTransaction':
    case 'hedera_executeTransaction':
    case 'hedera_signAndExecuteQuery':
      // Base64 protobuf is opaque; show the decoded transaction instead.
      return {type: 'json', value: describeHederaRequest(method, message)};
    default:
      return {
        type: 'json',
        value: typeof message === 'string' ? safelyJsonParse(message) : message,
      };
  }
};

const formatKeyLabel = key => {
  if (typeof key !== 'string') {
    return String(key);
  }
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ');
  return spaced.replace(/\b\w/g, char => char.toUpperCase());
};

const stringifyPrimitive = value => {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  return String(value);
};

const MessageValueRow = ({label, value, styles, theme}) => {
  const stringValue = stringifyPrimitive(value);
  const isCopyable = typeof value === 'string' && value.length > 0;
  const isLong = stringValue.length > 18;

  const onCopy = () => {
    if (!isCopyable) {
      return;
    }
    Clipboard.setString(stringValue);
    showToast({type: 'successToast', title: 'Copied to clipboard'});
  };

  return (
    <TouchableOpacity
      style={styles.msgRow}
      activeOpacity={isCopyable ? 0.6 : 1}
      disabled={!isCopyable}
      onPress={onCopy}>
      {!!label && (
        <Text style={styles.msgRowLabel} numberOfLines={1}>
          {label}
        </Text>
      )}
      <View style={styles.msgRowValueWrap}>
        <Text
          style={styles.msgRowValue}
          numberOfLines={isLong ? 1 : undefined}
          ellipsizeMode="middle">
          {stringValue}
        </Text>
        {isCopyable && (
          <IoniconIcon
            name="copy-outline"
            size={14}
            color={theme.gray}
            style={styles.msgCopyIcon}
          />
        )}
      </View>
    </TouchableOpacity>
  );
};

const MessageNode = ({label, value, styles, theme, depth = 0}) => {
  const [expanded, setExpanded] = useState(true);
  const isArray = Array.isArray(value);
  const isObject = !isArray && value !== null && typeof value === 'object';

  if (!isArray && !isObject) {
    return (
      <MessageValueRow
        label={label}
        value={value}
        styles={styles}
        theme={theme}
      />
    );
  }

  const entries = isArray
    ? value.map((item, index) => [`#${index + 1}`, item])
    : Object.entries(value);
  const count = entries.length;
  const countLabel = isArray
    ? `${count} item${count === 1 ? '' : 's'}`
    : `${count} field${count === 1 ? '' : 's'}`;
  const isRoot = label == null;

  const children = (
    <View style={isRoot ? null : styles.msgNestedContainer}>
      {entries.map(([key, val], index) => (
        <React.Fragment key={key}>
          {index > 0 && <View style={styles.msgDivider} />}
          <MessageNode
            label={isArray ? key : formatKeyLabel(key)}
            value={val}
            styles={styles}
            theme={theme}
            depth={depth + 1}
          />
        </React.Fragment>
      ))}
      {count === 0 && <Text style={styles.msgEmptyText}>{'Empty'}</Text>}
    </View>
  );

  if (isRoot) {
    return children;
  }

  return (
    <View style={styles.msgSection}>
      <TouchableOpacity
        style={styles.msgSectionHeader}
        activeOpacity={0.6}
        onPress={() => setExpanded(prev => !prev)}>
        <Text style={styles.msgRowLabel} numberOfLines={1}>
          {label}
        </Text>
        <View style={styles.msgRowValueWrap}>
          <Text style={styles.msgSectionCount}>{countLabel}</Text>
          <IoniconIcon
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={theme.gray}
          />
        </View>
      </TouchableOpacity>
      {expanded && children}
    </View>
  );
};

const BatchCallDataView = ({call, styles, theme}) => {
  const decoded = decodeEvmCalldata(call?.data);
  if (decoded.kind === 'empty') {
    return null;
  }
  if (decoded.kind === 'decoded') {
    return (
      <>
        <View style={styles.transferItemView}>
          <Text style={styles.transferTitle}>{'Method'}</Text>
          <Text style={styles.boxBalance} numberOfLines={1}>
            {`${decoded.method} (${decoded.standard})`}
          </Text>
        </View>
        <MessageNode
          label={'Arguments'}
          value={decoded.args}
          styles={styles}
          theme={theme}
          depth={1}
        />
      </>
    );
  }
  return (
    <>
      <View style={styles.calldataWarning}>
        <IoniconIcon name="warning-outline" size={16} color={theme.warning} />
        <Text style={styles.calldataWarningText}>
          {UNDECODABLE_CALLDATA_WARNING}
        </Text>
      </View>
      {!!decoded.selector && (
        <MessageValueRow
          label={'Selector'}
          value={decoded.selector}
          styles={styles}
          theme={theme}
        />
      )}
      <MessageValueRow
        label={'Calldata'}
        value={decoded.data}
        styles={styles}
        theme={theme}
      />
    </>
  );
};

// Review section for a single eth_sendTransaction / eth_signTransaction: the
// risk banner, the decoded approval summary rows, the decoded method +
// arguments (or selector + calldata when unknown) and the raw calldata, so the
// user always sees exactly what the signer will sign (KIML-002).
const TxCalldataView = ({review, styles, theme}) => {
  if (!review) {
    return null;
  }
  const {tx, risk} = review;
  const hasData = !!tx?.data && tx.data !== '0x';
  return (
    <>
      {risk.level === 'danger' && (
        <View style={styles.dangerBanner}>
          <MaterialCommunityIcons
            name="shield-alert-outline"
            size={18}
            color={DANGER}
          />
          <Text style={styles.dangerBannerText}>{risk.reasons.join(' ')}</Text>
        </View>
      )}
      {risk.level === 'warn' && (
        <View style={styles.calldataWarning}>
          <IoniconIcon name="warning-outline" size={16} color={theme.warning} />
          <Text style={styles.calldataWarningText}>
            {risk.reasons.join(' ')}
          </Text>
        </View>
      )}
      {risk.rows.map(row => (
        <MessageValueRow
          key={row.label}
          label={row.label}
          value={row.value}
          styles={styles}
          theme={theme}
        />
      ))}
      {review.decoded?.kind === 'decoded' && (
        <BatchCallDataView call={tx} styles={styles} theme={theme} />
      )}
      {hasData && (
        <MessageValueRow
          label={review.decoded?.kind === 'decoded' ? 'Raw data' : 'Calldata'}
          value={tx.data}
          styles={styles}
          theme={theme}
        />
      )}
    </>
  );
};

const AcknowledgeRow = ({checked, onToggle, styles, theme}) => (
  <TouchableOpacity
    style={styles.checkboxRow}
    onPress={onToggle}
    accessibilityRole="checkbox"
    accessibilityState={{checked: !!checked}}
    activeOpacity={0.7}>
    <MaterialCommunityIcons
      name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
      size={24}
      color={checked ? theme.background : theme.gray}
    />
    <Text style={styles.checkboxText}>
      {'I understand the risk and want to continue'}
    </Text>
  </TouchableOpacity>
);

// What the fee row says when no fee can be shown: the wallet sets it, or the
// site set a price and the check is still running or got no answer.
const feeUnknownLabel = ({feeSetBySite, feeCheckPending}) => {
  if (!feeSetBySite) {
    return FEE_SET_WHEN_SIGNING;
  }
  return feeCheckPending ? 'Checking…' : 'Could not be worked out';
};

const WalletConnectTransactionModal = props => {
  // Approving signs with the wallet key: the same password / biometric gate as
  // every other send applies (D2). approveRequest runs once the confirm modal
  // succeeds.
  const [confirmVisible, setConfirmVisible] = useState(false);
  // Snapshot of the request this screen was opened for. The screen is pushed
  // per request and popped on close, so what the user reviews and approves is
  // frozen here; the WalletConnect service also refuses new requests while
  // this screen is open, and the thunk re-checks the id and digest.
  const liveTransactionData = useSelector(selectWalletConnectTransactionData);
  const [transactionData] = useState(() => liveTransactionData);
  const [acknowledged, setAcknowledged] = useState(false);
  const dispatch = useDispatch();
  const image = transactionData?.peerMeta?.icons?.[0] || null;
  const title = transactionData?.peerMeta?.name || '';
  const url = transactionData?.peerMeta?.url || '';
  const id = transactionData?.id || '';
  const sessionId = transactionData?.sessionId || '';
  const method = transactionData?.method;
  const topic = transactionData?.topic;
  const chainId = transactionData?.chainId;
  const localCurrency = useSelector(getLocalCurrency);
  const isFocused = useIsFocused();
  const navigation = useNavigation();

  const walletConnectData = useSelector(selectWalletConnectData, shallowEqual);
  // The wallet this session belongs to: its key signs, whichever wallet is
  // open on screen.
  const signerName = useSelector(selectWalletConnectSignerName(sessionId));

  const walletData = useMemo(() => {
    const chains = walletConnectData[sessionId];
    const finalChains = Array.isArray(chains) ? chains : [];
    return finalChains.find(item => item.key === chainId);
  }, [chainId, sessionId, walletConnectData]);
  // Per-session walletData is persisted without its private key; sign with
  // the live coin that owns the session's address.
  const selectSessionPrivateKey = useCallback(
    state =>
      selectLivePrivateKey(state, {
        chain_name: walletData?.chain_name,
        address: walletData?.address,
      }),
    [walletData?.chain_name, walletData?.address],
  );
  const livePrivateKey = useSelector(selectSessionPrivateKey);

  useEffect(() => {
    if (!isFocused) {
      dispatch(setWalletConnectTransactionModal(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  useEffect(() => {
    const backAction = () => {
      return true;
    };
    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction,
    );

    return () => backHandler.remove();
  }, []);

  // Canonical allow-listed tx + decoded calldata + risk for EVM transactions.
  const evmReview = useMemo(
    () =>
      isWalletConnectTransaction(method) && !isNonEVMChain(chainId)
        ? reviewEvmWalletConnectTx(transactionData?.params?.[0], {chainId})
        : null,
    [method, chainId, transactionData],
  );
  // When the site sets the gas price, the fee is checked against the
  // network's current price (read-only, time-limited) and Approve waits for
  // that check. `feeEstimate`: undefined while asking, null when no answer.
  const feeSetBySite = isEvmFeeSetBySite(evmReview?.tx);
  const [feeEstimate, setFeeEstimate] = useState(undefined);
  const chainName = walletData?.chain_name;
  useEffect(() => {
    if (!feeSetBySite) {
      return undefined;
    }
    let active = true;
    fetchEvmWalletConnectFeeEstimate({
      chain_name: chainName,
      tx: evmReview.tx,
    }).then(estimate => {
      if (active) {
        setFeeEstimate(estimate);
      }
    });
    return () => {
      active = false;
    };
  }, [feeSetBySite, evmReview, chainName]);
  const feeCheckPending = feeSetBySite && feeEstimate === undefined;
  // The review with the fee check folded into its risk; same tx and digest.
  const checkedEvmReview = useMemo(
    () =>
      feeSetBySite && !feeCheckPending
        ? withEvmFeeEstimate(evmReview, feeEstimate)
        : evmReview,
    [evmReview, feeSetBySite, feeCheckPending, feeEstimate],
  );
  // wallet_sendCalls: the canonical batch, each call reviewed like a single tx.
  const batchReview = useMemo(
    () =>
      method === WALLET_SEND_CALLS && !isNonEVMChain(chainId)
        ? reviewWalletSendCalls(transactionData?.params?.[0], {
            chainId,
            account: walletData?.address,
          })
        : null,
    [method, chainId, transactionData, walletData?.address],
  );

  const getTransactionRequestData = useMemo(() => {
    if (isNonEVMChain(transactionData?.chainId)) {
      // Unmapped methods fall through with raw params so the request renders
      // and the thunk rejects it as unsupported instead of crashing here.
      const handler =
        NON_EVM_METHOD_HANDLERS[transactionData?.method] ||
        (params => ({finaltransactionData: params, signTypeData: params}));
      const {finaltransactionData, signTypeData, expectedSignerAddress} =
        handler(transactionData?.params);
      return {finaltransactionData, signTypeData, expectedSignerAddress};
    } else {
      if (batchReview) {
        return {
          finaltransactionData: batchReview.batch || {},
          expectedSignerAddress: batchReview.batch?.from,
        };
      }
      if (evmReview) {
        // eth_sendTransaction / eth_signTransaction: everything shown comes
        // from the canonical tx the signer will receive. A malformed request
        // renders with no tx and cannot be approved.
        const tx = evmReview.tx;
        if (!tx) {
          return {finaltransactionData: {}, expectedSignerAddress: undefined};
        }
        const etherAmount = parseBalance(tx.value, 18);
        // The site's own limit x price, else the node's gas estimate x the
        // site's price (when the site set a price without a gas limit).
        const maxFeeWei =
          getEvmTxMaxFeeWei(tx) ?? checkedEvmReview?.fee?.maxFeeWei ?? null;
        const transactionFees =
          maxFeeWei == null ? '0' : parseBalance(maxFeeWei, 18);
        const fiatTransactionFees = BigNumber(transactionFees)
          .multipliedBy(BigNumber(walletData?.currencyRate || '0'))
          .toString();
        return {
          finaltransactionData: tx,
          etherAmount,
          expectedSignerAddress: tx.from,
          transactionFees,
          fiatTransactionFees,
          // No gas price or gas limit from the site: the signer fills them in.
          feeUnknown: maxFeeWei == null,
          feeEstimated: !!checkedEvmReview?.fee?.estimated,
          toAddress: tx.to,
        };
      }
      const finaltransactionData = transactionData?.params?.[0] || {};
      const {signTypeData, expectedSignerAddress} = EVM_SIGN_REQUEST_HANDLERS[
        transactionData?.method
      ]?.(transactionData?.params) || {
        signTypeData: transactionData?.params?.[1],
        expectedSignerAddress: undefined,
      };
      return {
        finaltransactionData,
        signTypeData,
        expectedSignerAddress,
      };
    }
  }, [transactionData, walletData, evmReview, checkedEvmReview, batchReview]);

  // personal_sign / eth_sign and the Solana, Polkadot, Tezos and Aptos
  // sign-message methods: any unreadable message (blind signing) needs an
  // acknowledgement; a 32-byte EVM one from a listed account that still has
  // batch sending set up is not offered at all (the walletConnect thunk
  // refuses too).
  const signReview = useMemo(() => {
    const signTypeData = getTransactionRequestData?.signTypeData;
    if (isNonEVMChain(chainId)) {
      return reviewNonEvmSignMessage(method, signTypeData);
    }
    return EVM_MESSAGE_SIGN_METHODS.includes(method)
      ? reviewEvmSignMessage(signTypeData)
      : null;
  }, [method, chainId, getTransactionRequestData]);
  const signerAddress =
    getTransactionRequestData?.expectedSignerAddress || walletData?.address;
  const selectIsSignerExposed = useCallback(
    state => isBatchDelegationExposed(state, signerAddress),
    [signerAddress],
  );
  const isSignerExposed = useSelector(selectIsSignerExposed);
  const isSignBlocked = !!signReview?.digestSized && isSignerExposed;
  const isOpaqueSign = !!signReview && !signReview.readable && !isSignBlocked;
  // Typed data (permits, orders, chain), PSBTs and non-EVM transactions:
  // decoded rows, a risk level, and `blocked` for account takeovers.
  // What can only be read over the network (a Polkadot call needs the
  // chain's metadata): read-only and time-limited. Until it answers, the
  // review shows the request as unreadable, which is the stricter state.
  const requestSignTypeData = getTransactionRequestData?.signTypeData;
  const [decodedRequest, setDecodedRequest] = useState(undefined);
  useEffect(() => {
    let active = true;
    fetchWalletConnectDecodedRequest({
      method,
      signTypeData: requestSignTypeData,
    }).then(decoded => {
      if (active) {
        setDecodedRequest(decoded);
      }
    });
    return () => {
      active = false;
    };
  }, [method, requestSignTypeData]);
  const requestReview = useMemo(
    () =>
      reviewWalletConnectRequest({
        method,
        chainId,
        signTypeData: requestSignTypeData,
        walletAddress: walletData?.address,
        // The site a signature is bound to (ton_signData).
        verifyContext: transactionData?.verifyContext,
        peerUrl: url,
        decoded: decodedRequest,
      }),
    [
      method,
      chainId,
      requestSignTypeData,
      walletData?.address,
      transactionData,
      url,
      decodedRequest,
    ],
  );

  const onPressReject = useCallback(() => {
    navigation.pop();
    // Fire and forget: it settles even when the request has already expired
    // (the web app's unawaited reply here was DOKWALLET-WALLET-WEB-1T).
    rejectSessionRequest({id, topic});
    dispatch(clearWalletConnectTransactionData({id}));
  }, [dispatch, id, navigation, topic]);

  const approveRequest = async () => {
    // walletData is persisted without secrets; the live key is gone after an
    // idle lock or when the paired coin was removed. Never hand the thunk an
    // undefined key: it would show a progress toast and fail inside the signer.
    const privateKey = walletData?.privateKey ?? livePrivateKey;
    if (!privateKey) {
      showToast({
        type: 'errorToast',
        title: 'Wallet key unavailable',
        message:
          'Unlock your wallet and ask the dApp to send the request again.',
      });
      onPressReject();
      return;
    }
    try {
      navigation.pop();
      dispatch(
        walletConnect({
          transactionData: getTransactionRequestData?.finaltransactionData,
          // Binds this approval to the reviewed request: the thunk rebuilds
          // the tx from the store and refuses if id or digest differ.
          reviewedTxDigest: evmReview?.digest ?? batchReview?.digest,
          reviewedRequestId: id,
          chain_name: walletData?.chain_name?.toLowerCase(),
          // CAIP-2 id of the request; picks the executor for chains that
          // serve more than one namespace (Hedera native vs eip155).
          chainId,
          privateKey,
          walletAddress: walletData?.address,
          expectedSignerAddress:
            getTransactionRequestData?.expectedSignerAddress,
          id,
          topic,
          method,
          signTypeData: getTransactionRequestData?.signTypeData,
          domain: transactionData?.peerMeta?.url,
        }),
      );
    } catch (e) {
      console.error('Error in approve request', e);
    }
  };

  const {theme} = useContext(ThemeContext);

  const styles = myStyles(theme);

  const BatchCallsView = () => {
    const calls = batchReview?.calls || [];
    return (
      <View style={{flex: 1, width: '100%', paddingHorizontal: '5%'}}>
        <Text style={[styles.chainTitle, {marginLeft: 0}]}>
          {`Batch Calls (${calls.length})`}
        </Text>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.contentContainerStyle}>
          {calls.map((call, index) => (
            <View
              key={index}
              style={[styles.box, {width: '100%', marginTop: 12}]}>
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>{'Call'}</Text>
                <Text style={styles.boxBalance}>{`#${index + 1}`}</Text>
              </View>
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>{'To'}</Text>
                <Text style={styles.boxBalance}>
                  {getCustomizePublicAddress(call.tx.to)}
                </Text>
              </View>
              {BigInt(call.tx.value) > 0n && (
                <View style={styles.transferItemView}>
                  <Text style={styles.transferTitle}>{'Value'}</Text>
                  <Text style={styles.boxBalance}>
                    {parseBalance(call.tx.value, 18)} {walletData?.symbol}
                  </Text>
                </View>
              )}
              <TxCalldataView review={call} styles={styles} theme={theme} />
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const MessageView = () => {
    const signTypeData = getTransactionRequestData?.signTypeData;
    const messageData = getMessageData(method, signTypeData);
    const isStructured =
      messageData.type === 'json' &&
      messageData.value !== null &&
      typeof messageData.value === 'object';

    const onCopyAll = () => {
      const text = isStructured
        ? safelyJsonStringify(messageData.value)
        : stringifyPrimitive(messageData.value);
      Clipboard.setString(text || '');
      showToast({type: 'successToast', title: 'Copied to clipboard'});
    };

    return (
      <View style={{flex: 1, width: '100%', paddingHorizontal: '5%'}}>
        {(isSignBlocked || isOpaqueSign) && (
          <View style={styles.dangerBanner}>
            <MaterialCommunityIcons
              name="shield-alert-outline"
              size={18}
              color={DANGER}
            />
            <Text style={styles.dangerBannerText}>
              {isSignBlocked
                ? 'This account needs a quick update before it can sign this kind of request. Switch off batch sending from the Home screen, then try again.'
                : 'This request asks you to sign an unreadable code, not a message. It could approve something you cannot see here. Only continue if you trust this site and know why it needs this.'}
            </Text>
          </View>
        )}
        {requestReview?.level === 'danger' && (
          <View style={styles.dangerBanner}>
            <MaterialCommunityIcons
              name="shield-alert-outline"
              size={18}
              color={DANGER}
            />
            <Text style={styles.dangerBannerText}>
              {requestReview.reasons.join(' ')}
            </Text>
          </View>
        )}
        {requestReview?.level === 'warn' && (
          <View style={styles.calldataWarning}>
            <IoniconIcon
              name="warning-outline"
              size={16}
              color={theme.warning}
            />
            <Text style={styles.calldataWarningText}>
              {requestReview.reasons.join(' ')}
            </Text>
          </View>
        )}
        {/* Own scroll area: a PSBT or a batch of transactions can have
            dozens of rows, which must not push the message off screen. */}
        {!!requestReview?.rows?.length && (
          <ScrollView style={styles.reviewRows} nestedScrollEnabled>
            {requestReview.rows.map((row, index) => (
              <MessageValueRow
                key={`${row.label}-${index}`}
                label={row.label}
                value={row.value}
                styles={styles}
                theme={theme}
              />
            ))}
          </ScrollView>
        )}
        <View style={styles.msgHeaderRow}>
          <Text style={[styles.chainTitle, {marginLeft: 0, marginTop: 0}]}>
            {'Message'}
          </Text>
          <TouchableOpacity style={styles.msgCopyAllBtn} onPress={onCopyAll}>
            <IoniconIcon name="copy-outline" size={14} color={theme.gray} />
            <Text style={styles.msgCopyAllText}>{'Copy'}</Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.contentContainerStyle,
            {alignItems: 'stretch', padding: 12},
          ]}>
          {isStructured ? (
            <MessageNode
              value={messageData.value}
              styles={styles}
              theme={theme}
              depth={0}
            />
          ) : (
            <Text style={styles.messageStyle}>
              {messageData.type === 'text'
                ? messageData.value
                : stringifyPrimitive(messageData.value)}
            </Text>
          )}
        </ScrollView>
      </View>
    );
  };

  const currencyRate = walletData?.currencyRate || '0';
  const amount = getTransactionRequestData?.etherAmount || '0';
  const currentRateBN = new BigNumber(currencyRate);
  const amountBN = new BigNumber(amount);
  const priceValue = currentRateBN.multipliedBy(amountBN);
  const fiatEstimateFee = getTransactionRequestData?.fiatTransactionFees || '0';
  const fiatEstimateFeeBN = new BigNumber(fiatEstimateFee);
  const totalValue = priceValue.plus(fiatEstimateFeeBN).toFixed(2);
  const transactionFee = getTransactionRequestData?.transactionFees;
  const transactionFeeNumber = Number(
    getTransactionRequestData?.transactionFees,
  );
  const finalTransactionFee =
    isNaN(transactionFeeNumber) || BigNumber(transactionFeeNumber).lte(0)
      ? 0
      : transactionFee;
  // Danger-level calls (unlimited approvals, operator grants, opaque or
  // malformed calldata, contract creation) need an explicit acknowledgement;
  // a malformed request can never be approved.
  // Each request carries its own Verify result; a flagged or mismatched
  // domain needs the same acknowledgement as a dangerous call.
  const isVerifyRisky = isRiskyVerifyStatus(
    getWalletConnectVerifyStatus(transactionData?.verifyContext).status,
  );
  const needsAcknowledgement =
    checkedEvmReview?.risk?.level === 'danger' ||
    batchReview?.level === 'danger' ||
    isVerifyRisky ||
    isOpaqueSign ||
    (requestReview?.level === 'danger' && !requestReview.blocked);
  const approveDisabled =
    !!evmReview?.error ||
    feeCheckPending ||
    !!batchReview?.error ||
    isSignBlocked ||
    !!requestReview?.blocked ||
    (needsAcknowledgement && !acknowledged);

  return (
    <DokSafeAreaView style={styles.modalStyle}>
      <View style={styles.mainView}>
        <FastImage source={WalletConnect} style={styles.mainImageStyle} />
        <View style={styles.borderView} />
        {image && <FastImage source={{uri: image}} style={styles.imageStyle} />}
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.url}>{url}</Text>
        <WalletConnectVerifyBadge
          verifyContext={transactionData?.verifyContext}
          appUrl={url}
        />
        <View style={[styles.borderView, {marginTop: 12}]} />
        {!!walletData?.address && (
          <Text style={styles.signingAccount}>
            {`Signing with: ${
              signerName ? `${signerName} · ` : ''
            }${getCustomizePublicAddress(walletData.address)}`}
          </Text>
        )}
        {batchReview ? (
          BatchCallsView()
        ) : isWalletConnectTransaction(method) ? (
          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.formInputContent}>
            <Text style={styles.amountTitle}>{`-${amount || 0} ${
              walletData?.symbol || ''
            }`}</Text>
            <Text style={styles.boxBalance}>
              {currencySymbol[localCurrency] || ''}
              {priceValue?.toFixed(2) || '0'}
            </Text>
            <View style={styles.box}>
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>{'Chain'}</Text>
                <Text
                  style={
                    styles.boxBalance
                  }>{`${walletData?.chain_display_name}`}</Text>
              </View>
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>{'Asset'}</Text>
                <Text
                  style={
                    styles.boxBalance
                  }>{`${walletData?.name} (${walletData?.symbol})`}</Text>
              </View>
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>{'From'}</Text>
                <Text style={styles.boxBalance}>{`${getCustomizePublicAddress(
                  walletData?.address,
                )}`}</Text>
              </View>
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>{'To'}</Text>
                <Text style={styles.boxBalance}>
                  {getTransactionRequestData?.toAddress
                    ? getCustomizePublicAddress(
                        getTransactionRequestData?.toAddress,
                      )
                    : evmReview?.tx
                    ? 'Contract creation'
                    : '—'}
                </Text>
              </View>
            </View>
            <View style={styles.box}>
              <TxCalldataView
                review={checkedEvmReview}
                styles={styles}
                theme={theme}
              />
            </View>
            <View style={styles.box}>
              {getTransactionRequestData?.feeUnknown ? (
                <View style={styles.transferItemView}>
                  <Text style={styles.transferTitle}>{'Network Fee'}</Text>
                  <Text style={styles.boxBalance}>
                    {feeUnknownLabel({feeSetBySite, feeCheckPending})}
                  </Text>
                </View>
              ) : (
                !!finalTransactionFee && (
                  <View style={styles.transferItemView}>
                    <Text style={styles.transferTitle}>
                      {getTransactionRequestData?.feeEstimated
                        ? 'Network Fee (estimated max)'
                        : 'Network Fee'}
                    </Text>
                    <Text
                      style={
                        styles.boxBalance
                      }>{`${finalTransactionFee} ${walletData?.chain_symbol}`}</Text>
                  </View>
                )
              )}
              <View style={styles.transferItemView}>
                <Text style={styles.transferTitle}>
                  {getTransactionRequestData?.feeUnknown
                    ? 'Total (before network fee)'
                    : 'Max Total'}
                </Text>
                <Text style={styles.boxBalance}>{`${
                  currencySymbol[localCurrency]
                }${totalValue || 0}`}</Text>
              </View>
            </View>
            {needsAcknowledgement && (
              <AcknowledgeRow
                checked={acknowledged}
                onToggle={() => setAcknowledged(prev => !prev)}
                styles={styles}
                theme={theme}
              />
            )}
          </ScrollView>
        ) : (
          MessageView()
        )}
        {needsAcknowledgement && !isWalletConnectTransaction(method) && (
          <View style={styles.verifyAcknowledgeRow}>
            <AcknowledgeRow
              checked={acknowledged}
              onToggle={() => setAcknowledged(prev => !prev)}
              styles={styles}
              theme={theme}
            />
          </View>
        )}
        <View style={styles.bottomView}>
          <View style={styles.rowView}>
            <TouchableOpacity style={[styles.button]} onPress={onPressReject}>
              <Text style={styles.buttonTitle}>{'Reject'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={approveDisabled}
              style={[
                styles.button,
                approveDisabled && {backgroundColor: theme.gray},
              ]}
              onPress={() => setConfirmVisible(true)}>
              <Text style={styles.buttonTitle}>{'Approve'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      <ModalConfirmTransaction
        visible={confirmVisible}
        hideModal={() => setConfirmVisible(false)}
        onSuccess={() => {
          setConfirmVisible(false);
          approveRequest();
        }}
      />
    </DokSafeAreaView>
  );
};

const myStyles = theme =>
  StyleSheet.create({
    modalStyle: {
      flex: 1,
      backgroundColor: theme.backgroundColor,
    },
    mainContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 40,
    },
    contentContainerStyle: {
      alignItems: 'center',
      flexGrow: 1,
      padding: 16,
    },
    imageStyle: {
      height: 40,
      width: 40,
      marginBottom: 20,
      borderRadius: 8,
      marginTop: 20,
    },
    mainImageStyle: {
      width: SCREEN_WIDTH * 0.8,
      height: 80,
      resizeMode: 'contain',
    },
    mainView: {
      backgroundColor: theme.backgroundColor,
      borderRadius: 24,
      paddingBottom: 20,
      paddingTop: 10,
      width: '100%',
      // flex: 1 alone fills the safe-area wrapper; a height of 100% also
      // counted the wrapper's bottom inset and pushed the button row off-screen.
      alignItems: 'center',
      flex: 1,
    },

    title: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.primary,
      marginBottom: 12,
    },
    chainTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.font,
      textAlign: 'left',
      marginTop: 12,
      alignSelf: 'flex-start',
      marginLeft: '5%',
    },
    url: {
      fontSize: 14,
      fontWeight: '500',
      color: theme.primary,
      fontFamily: 'Roboto-Regular',
    },
    signingAccount: {
      fontSize: 13,
      color: theme.gray,
      fontFamily: 'Roboto-Regular',
      textAlign: 'center',
      marginTop: 8,
      paddingHorizontal: '5%',
    },
    bottomView: {
      justifyContent: 'flex-end',
      paddingHorizontal: '5%',
      paddingTop: 12,
      width: '100%',
    },
    rowView: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    chainView: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      marginVertical: 12,
      paddingHorizontal: '5%',
    },
    approveBtn: {
      backgroundColor: theme.font,
      width: SCREEN_WIDTH - 80,
    },
    rejectBtn: {
      backgroundColor: theme.font,
      width: SCREEN_WIDTH - 80,
      marginTop: 16,
    },
    rejectButtonText: {
      color: 'white',
    },
    coinImageSize: {
      width: 20,
      height: 20,
      resizeMode: 'contain',
    },
    dropdownImageSize: {
      width: 16,
      height: 16,
      resizeMode: 'contain',
    },
    itemTitle: {
      fontFamily: 'Roboto-Regular',
      fontWeight: 'bold',
      fontSize: 14,
      color: theme.primary,
    },
    dropDownContainerStyle: {
      borderRadius: 8,
    },
    dropDownRowStyle: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      alignItems: 'center',
    },
    rowImageStyle: {
      height: 30,
      width: 30,
      resizeMode: 'contain',
      marginRight: 8,
    },
    itemView: {
      borderWidth: 1,
      marginTop: 20,
      borderRadius: 8,
      borderColor: theme.gray,
      width: '90%',
      paddingHorizontal: 12,
      flexDirection: 'row',
      paddingVertical: 8,
      height: 60,
      alignItems: 'center',
    },
    borderView: {
      height: 1.5,
      backgroundColor: theme.gray,
      width: '100%',
      // marginTop: 12,
    },
    centerItemView: {
      justifyContent: 'space-between',
      flex: 1,
      height: '100%',
    },
    button: {
      backgroundColor: theme.background,
      height: 60,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      width: '48%',
    },
    buttonTitle: {
      color: theme.title,
      fontSize: 16,
      fontFamily: 'Roboto-Regular',
      fontWeight: 'bold',
    },
    errorText: {
      marginTop: 2,
      marginBottom: 10,
      color: 'red',
      fontSize: 12,
      fontFamily: 'Roboto-Regular',
      fontWeight: '500',
      textAlign: 'center',
    },
    reviewRows: {
      flexGrow: 0,
      maxHeight: '40%',
    },
    scrollView: {
      flex: 1,
      backgroundColor: theme.whiteOutline,
      marginTop: 12,
      borderRadius: 12,
    },
    formInput: {
      width: '100%',
      paddingHorizontal: '5%',
    },
    formScroll: {
      flex: 1,
      width: '100%',
      paddingHorizontal: '5%',
    },
    formInputContent: {
      paddingBottom: 12,
    },
    verifyAcknowledgeRow: {
      alignSelf: 'stretch',
      paddingHorizontal: '5%',
    },
    dangerBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginVertical: 10,
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: DANGER,
    },
    dangerBannerText: {
      flex: 1,
      fontSize: 13,
      color: DANGER,
      fontFamily: 'Roboto-Regular',
      fontWeight: '600',
    },
    checkboxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 16,
      paddingVertical: 4,
    },
    checkboxText: {
      flex: 1,
      fontSize: 14,
      color: theme.font,
      fontFamily: 'Roboto-Regular',
    },
    amountTitle: {
      color: theme.font,
      fontSize: 32,
      textAlign: 'left',
      fontFamily: 'Roboto-bold',
      alignSelf: 'center',
    },
    boxBalance: {
      color: theme.gray,
      fontSize: 16,
      textAlign: 'left',
      fontFamily: 'Roboto-Regular',
      alignSelf: 'center',
    },
    transferItemView: {
      flexDirection: 'row',
      height: 40,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    box: {
      backgroundColor: theme.whiteOutline,
      paddingHorizontal: 16,
      borderRadius: 8,
      overflow: 'hidden',
      marginTop: 24,
    },
    transferTitle: {
      color: theme.font,
      fontSize: 16,
      textAlign: 'left',
      fontFamily: 'Roboto-Regular',
    },
    messageStyle: {
      color: theme.font,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'left',
      fontFamily: 'Roboto-Regular',
    },
    msgHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      marginTop: 12,
    },
    msgCopyAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 4,
      paddingHorizontal: 8,
    },
    msgCopyAllText: {
      fontSize: 13,
      color: theme.gray,
      fontFamily: 'Roboto-Regular',
    },
    msgSection: {
      width: '100%',
    },
    msgSectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 16,
      gap: 12,
    },
    msgSectionCount: {
      fontSize: 12,
      color: theme.gray,
      fontFamily: 'Roboto-Regular',
    },
    msgNestedContainer: {
      width: '100%',
      marginTop: 4,
      marginBottom: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: theme.backgroundColor,
    },
    calldataWarning: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 8,
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.warning,
    },
    calldataWarningText: {
      flex: 1,
      fontSize: 12,
      color: theme.warning,
      fontFamily: 'Roboto-Regular',
      fontWeight: '500',
    },
    msgRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 16,
      gap: 12,
    },
    msgRowLabel: {
      fontSize: 14,
      color: theme.gray,
      fontFamily: 'Roboto-Regular',
      flexShrink: 0,
      maxWidth: '40%',
    },
    msgRowValueWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 1,
    },
    msgRowValue: {
      fontSize: 14,
      color: theme.font,
      fontFamily: 'Roboto-Regular',
      textAlign: 'right',
      flexShrink: 1,
    },
    msgCopyIcon: {
      flexShrink: 0,
    },
    msgDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.backgroundColor,
    },
    msgEmptyText: {
      fontSize: 13,
      color: theme.gray,
      fontFamily: 'Roboto-Regular',
      fontStyle: 'italic',
      paddingVertical: 8,
    },
  });

export default WalletConnectTransactionModal;
