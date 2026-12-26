import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  cleanApprovalAmountText,
  describeApprovalAmount,
  findEditableApproval,
  formatApprovalAmount,
  parseApprovalAmount,
  withApprovalAmount,
} from 'dok-wallet-blockchain-networks/helper/walletConnectApprovalEdit';
import {rebuildTronTransaction} from 'dok-wallet-blockchain-networks/helper/tronTxRebuild';
import {checkWalletConnectApprovalToken} from 'dok-wallet-blockchain-networks/service/walletConnectApprovalToken';

const SIGNATURE_KINDS = ['permit', 'permit2'];

// A Tron transaction is offered only when its JSON rebuilds to its own hex:
// otherwise the edit could not be given a matching txID.
const rebuildsFaithfully = (editable, request) => {
  if (editable?.kind !== 'tronApprove') {
    return true;
  }
  try {
    rebuildTronTransaction(request.tronTx, request.tronTx.raw_data);
    return true;
  } catch (e) {
    return false;
  }
};

/**
 * The approval amount on the WalletConnect request screen.
 * `request` ({method, tx, signTypeData, tronTx}) is the dApp's request as the
 * screen holds it: `tx` the eth_sendTransaction params, `signTypeData` the
 * typed data, `tronTx` the Tron transaction. An edit is offered for an
 * editable approval (helper/walletConnectApprovalEdit) of a fungible token
 * (service/walletConnectApprovalToken). What is typed counts only once saved.
 *
 * Returns the sheet's ref and props, `open()`, `viewInput` for the view model
 * (null when nothing is offered), `edited` (the request as it will be signed,
 * null while the site's amount stands) and `approvalAmount` for the thunk.
 */
const useWalletConnectApprovalEdit = ({
  requestId,
  request,
  chainName,
  coins,
  customRpcUrl,
}) => {
  const sheetRef = useRef(null);
  const editable = useMemo(() => findEditableApproval(request), [request]);
  // undefined while checking, null when no edit is offered.
  const [token, setToken] = useState(undefined);
  const coinsRef = useRef(coins);
  coinsRef.current = coins;
  useEffect(() => {
    if (!editable || !rebuildsFaithfully(editable, request)) {
      setToken(null);
      return undefined;
    }
    let active = true;
    checkWalletConnectApprovalToken({
      editable,
      chainName,
      coins: coinsRef.current,
      customRpcUrl,
    }).then(result => {
      if (active) {
        setToken(result?.fungible ? result : null);
      }
    });
    return () => {
      active = false;
    };
    // The request is a snapshot: only a new request asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, editable, chainName]);

  const offered = !!editable && !!token;
  const [choice, setChoice] = useState('site');
  const [customText, setCustomText] = useState('');
  const [saved, setSaved] = useState(null);

  const error = useMemo(() => {
    if (!offered || choice !== 'custom') {
      return null;
    }
    try {
      parseApprovalAmount(customText, token.decimals, editable.max);
      return null;
    } catch (e) {
      return e.message;
    }
  }, [offered, choice, customText, token, editable]);

  const open = useCallback(() => {
    if (!offered) {
      return;
    }
    setChoice(saved == null ? 'site' : 'custom');
    setCustomText(
      saved == null ? '' : formatApprovalAmount(saved, token.decimals),
    );
    sheetRef.current?.present();
  }, [offered, saved, token]);

  const onSave = useCallback(() => {
    if (choice !== 'custom') {
      setSaved(null);
      return;
    }
    try {
      const amount = parseApprovalAmount(
        customText,
        token.decimals,
        editable.max,
      );
      setSaved(amount === editable.amount ? null : amount);
    } catch (e) {
      // Save is disabled while there is an error.
    }
  }, [choice, customText, token, editable]);

  const edited = useMemo(() => {
    if (!offered || saved == null) {
      return null;
    }
    try {
      const changed = withApprovalAmount(request, saved);
      return editable.kind === 'tronApprove'
        ? rebuildTronTransaction(request.tronTx, changed.raw_data)
        : changed;
    } catch (e) {
      return null;
    }
  }, [offered, saved, request, editable]);

  const sheetProps = offered
    ? {
        siteAmount: describeApprovalAmount(editable.amount, token),
        symbol: token.symbol,
        balance: token.balance,
        choice,
        customText,
        error,
        isSignature: SIGNATURE_KINDS.includes(editable.kind),
        onChoose: setChoice,
        onChangeCustomText: text =>
          setCustomText(cleanApprovalAmountText(text)),
        onSave,
      }
    : null;

  return {
    sheetRef,
    offered,
    open,
    sheetProps,
    viewInput: offered
      ? {
          offered: true,
          edited: !!edited,
          token: {
            contract: editable.token,
            symbol: token.symbol,
            decimals: token.decimals,
          },
        }
      : null,
    edited,
    approvalAmount: edited ? saved.toString() : undefined,
  };
};

export default useWalletConnectApprovalEdit;
