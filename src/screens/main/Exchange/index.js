import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import {TextInput as TextField} from 'react-native-paper';
import structuredClone from '@ungap/structured-clone';
import {shallowEqual, useSelector, useDispatch} from 'react-redux';
import {useIsFocused} from '@react-navigation/native';
import BigNumber from 'bignumber.js';

import {showToast} from 'utils/toast';
import {MainNavigation} from 'utils/navigation';
import {ThemeContext} from 'theme/ThemeContext';
import myStyles from './ExchangeStyles';

import DokDropdown from 'components/DokDropdown';
import ModalAddCoins from 'components/ModalAddCoins';
import {DokSafeAreaView} from 'components/DokSafeAreaView';
import AllowanceInfoSheet from 'components/AllowanceInfoSheet';
import PermitInfoSheet from 'components/PermitInfoSheet';
import SwapCard from './components/SwapCard';
import FlipButton from './components/FlipButton';
import AmountChips from './components/AmountChips';
import CoinSelectorSheet from './components/CoinSelectorSheet';
import ProviderList from './components/ProviderList';
import SlippageEditor from './components/SlippageEditor';

import {
  selectCurrentWalletClientId,
  getCoinsOptions,
  selectVisibleWallets,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {
  getExchange,
  getExchangeApproveLoading,
  getExchangePermitAllowanceLoading,
  getExchangePermitApproveLoading,
  selectProviderRows,
  selectIsQuoteFetching,
  selectQuoteError,
  selectQuoteFetchedAt,
  selectLowestPairMinimum,
} from 'dok-wallet-blockchain-networks/redux/exchange/exchangeSelectors';
import {
  approveExchangePermit2,
  approveSwapAllowance,
  calculateExchange,
  checkSwapOrder,
  estimateExchangeFee,
  fetchExchangeAllowance,
  fetchExchangePermitAllowance,
  fetchExchangeQuotes,
  fetchSwapMaxAmount,
  fetchPairMinimums,
  refreshExchangeFromBalance,
  setExchangeFields,
} from 'dok-wallet-blockchain-networks/redux/exchange/exchangeSlice';
import {
  isEVMChain,
  isMemoSupportChain,
  isSwapApprovalChain,
  multiplyBNWithFixed,
  swapNeedsApproval,
  validateNumber,
  validateNumberInInput,
} from 'dok-wallet-blockchain-networks/helper';
import {
  getAvailableAmount,
  getKeptBackNote,
} from 'dok-wallet-blockchain-networks/helper/availableAmount';
import {
  buildExchangePairKey,
  createDebounced,
  getSmartDefaultAmount,
  getSwapCoinDetails,
} from 'dok-wallet-blockchain-networks/helper/exchangeHelpers';
import {getSlippageProblem} from 'dok-wallet-blockchain-networks/helper/slippage';
import {getLocalCurrency} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {currencySymbol} from 'data/currency';
import {setCurrentTransferSuccess} from 'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice';
import {getExchangeProviders} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors';
import {useKeyboardHeight} from 'hooks/useKeyboardHeight';
import ModalAddressPoisoningWarning from 'components/ModalAddressPoisoningWarning';
import useAddressPoisoningCheck from 'hooks/useAddressPoisoningCheck';

const QUOTE_DEBOUNCE_MS = 700;

const Exchange = ({navigation}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const dispatch = useDispatch();
  const isFocused = useIsFocused();
  const keyboardHeight = useKeyboardHeight();

  const exchangeProvidersText = useSelector(getExchangeProviders);
  const coinOptions = useSelector(getCoinsOptions, shallowEqual);
  const allWallets = useSelector(selectVisibleWallets);
  const currentWalletClientId = useSelector(selectCurrentWalletClientId);
  const {
    selectedCoinToOptions,
    selectedFromAsset,
    selectedCoinFromOptions,
    possibleFromCoin,
    selectedToAsset,
    possibleToCoins,
    amountFrom,
    amountTo,
    customOption,
    customAddress,
    selectedExchangeChain,
    slippage,
    lastQuotedAmount,
    selectedFromWallet,
    openWalletClientId,
    fromBalanceLoading,
  } = useSelector(getExchange);
  const providerRows = useSelector(selectProviderRows);
  const isQuoteFetching = useSelector(selectIsQuoteFetching);
  const quoteError = useSelector(selectQuoteError);
  const quoteFetchedAt = useSelector(selectQuoteFetchedAt);
  const lowestPairMinimum = useSelector(selectLowestPairMinimum);
  const exchangeApproveLoading = useSelector(getExchangeApproveLoading);
  const exchangePermitApproveLoading = useSelector(
    getExchangePermitApproveLoading,
  );
  const exchangePermitAllowanceLoading = useSelector(
    getExchangePermitAllowanceLoading,
  );
  const localCurrency = useSelector(getLocalCurrency);
  const fiatSymbol = currencySymbol[localCurrency] || '$';

  const [isPreparingAllowance, setIsPreparingAllowance] = React.useState(false);
  // Set on submit: from that moment the auto-refresh countdown is removed so
  // a background quote refresh can never rewrite the amounts/provider under
  // the approval sheets or the Transfer screen. Cleared when the user edits
  // the form again or returns to this screen.
  const [isQuoteLocked, setIsQuoteLocked] = React.useState(false);

  const coinSelectorSheetRef = useRef();
  const addMoreCoinsSheet = useRef();
  const exchangeAllowanceSheetRef = useRef();
  const exchangePermitSheetRef = useRef();
  // Carries "this quote needs a permit2 approval too" across the allowance
  // sheet, which resolves asynchronously after handleSubmit has returned.
  const permitRequiredRef = useRef(false);
  // Smart default is applied at most once per pair, and never over typed input.
  const defaultAppliedPairRef = useRef(null);
  const amountFromRef = useRef(amountFrom);
  amountFromRef.current = amountFrom;

  const pairKey = buildExchangePairKey(selectedFromAsset, selectedToAsset);

  const debouncedFetchQuotes = useMemo(
    () =>
      createDebounced(amount => {
        dispatch(fetchExchangeQuotes({amount}));
      }, QUOTE_DEBOUNCE_MS),
    [dispatch],
  );
  useEffect(() => () => debouncedFetchQuotes.cancel(), [debouncedFetchQuotes]);

  const handleAmountChange = useCallback(
    value => {
      const tempValues = validateNumberInInput(
        value,
        selectedFromAsset?.decimal,
      );
      dispatch(setExchangeFields({amountFrom: tempValues}));
      setIsQuoteLocked(false);
      debouncedFetchQuotes(tempValues);
    },
    [dispatch, debouncedFetchQuotes, selectedFromAsset?.decimal],
  );

  const getCoinDetails = useCallback(
    (option, chosen) =>
      getSwapCoinDetails({option, allWallets, currentWalletClientId, chosen}),
    [allWallets, currentWalletClientId],
  );

  // `chosen`: the wallet picked before, when the same coin is taken over (see
  // getSwapCoinDetails).
  const onChangeFromValues = useCallback(
    (item, chosen) => {
      const {possibleCoinDetails, selectedCoinDetails, selectedWalletDetails} =
        getCoinDetails(item, chosen);
      dispatch(
        setExchangeFields({
          selectedCoinFromOptions: item,
          possibleFromCoin: possibleCoinDetails,
          selectedFromAsset: selectedCoinDetails,
          selectedFromWallet: selectedWalletDetails,
          openWalletClientId: currentWalletClientId,
        }),
      );
    },
    [getCoinDetails, dispatch, currentWalletClientId],
  );

  const onChangeToValues = useCallback(
    (item, chosen) => {
      const {possibleCoinDetails, selectedCoinDetails} = getCoinDetails(
        item,
        chosen,
      );
      const customPayload = {
        label: 'Custom',
        value: 'Custom',
        options: {coinDetails: {}, walletDetails: {}},
      };
      dispatch(
        setExchangeFields({
          selectedCoinToOptions: item,
          possibleToCoins: [...possibleCoinDetails, customPayload],
          selectedToAsset: selectedCoinDetails,
          openWalletClientId: currentWalletClientId,
        }),
      );
    },
    [dispatch, getCoinDetails, currentWalletClientId],
  );

  const chosenFrom = {walletClientId: selectedFromWallet?.clientId};
  const chosenTo = {address: selectedToAsset?.address};

  const onSelectCoin = useCallback(
    (item, direction) => {
      if (direction === 'to') {
        onChangeToValues(item);
      } else {
        onChangeFromValues(item);
      }
    },
    [onChangeFromValues, onChangeToValues],
  );

  // Pair change: refresh provider minimums, and re-quote a kept amount.
  useEffect(() => {
    if (pairKey) {
      setIsQuoteLocked(false);
      dispatch(fetchPairMinimums());
      if (validateNumber(amountFromRef.current)) {
        debouncedFetchQuotes(amountFromRef.current);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairKey, dispatch]);

  // Smart default: once per pair, when the amount field is empty, pre-fill
  // roughly $100 of the from-coin (capped at balance) so most providers
  // clear their minimums.
  useEffect(() => {
    if (!pairKey || defaultAppliedPairRef.current === pairKey) {
      return;
    }
    if (validateNumber(amountFromRef.current)) {
      defaultAppliedPairRef.current = pairKey;
      return;
    }
    const defaultAmount = getSmartDefaultAmount({
      fromAsset: selectedFromAsset,
      lowestMinimum: lowestPairMinimum,
    });
    if (defaultAmount) {
      defaultAppliedPairRef.current = pairKey;
      handleAmountChange(defaultAmount);
    }
  }, [pairKey, lowestPairMinimum, selectedFromAsset, handleAmountChange]);

  // Re-derive wallet/balance data when the screen regains focus (coins can
  // be added from the sheet, balances refresh in the background).
  useEffect(() => {
    if (isFocused) {
      setIsQuoteLocked(false);
      const isSameWallet = openWalletClientId === currentWalletClientId;
      if (selectedCoinToOptions) {
        onChangeToValues(selectedCoinToOptions, isSameWallet ? chosenTo : null);
      }
      if (selectedCoinFromOptions) {
        onChangeFromValues(
          selectedCoinFromOptions,
          isSameWallet ? chosenFrom : null,
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  // Fetch a live balance whenever the from coin/address changes or the
  // screen regains focus — selectedFromAsset is a detached snapshot, so it
  // must be re-synced from the chain, not just re-copied from the store.
  // The thunk's re-sync keeps the same _id, so this effect doesn't loop.
  const fromAssetKey = `${selectedFromAsset?._id ?? ''}:${
    selectedFromWallet?.clientId ?? ''
  }`;
  useEffect(() => {
    if (isFocused && selectedFromAsset?._id) {
      dispatch(refreshExchangeFromBalance());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromAssetKey, isFocused]);

  const onSelectFromAsset = useCallback(
    item => {
      dispatch(
        setExchangeFields({
          selectedFromAsset: item.options?.coinDetails,
          selectedFromWallet: item.options?.walletDetails,
        }),
      );
    },
    [dispatch],
  );

  const onSelectToAsset = useCallback(
    item => {
      if (item.value === 'Custom') {
        dispatch(setExchangeFields({customOption: item.value}));
      } else {
        dispatch(
          setExchangeFields({
            selectedToAsset: item.options?.coinDetails,
            customOption: '',
          }),
        );
      }
    },
    [dispatch],
  );

  const onFlip = () => {
    const fromOption = structuredClone(selectedCoinToOptions);
    const toOption = structuredClone(selectedCoinFromOptions);
    const newAmountFrom = validateNumber(amountTo) ? `${amountTo}` : '';
    if (fromOption) {
      onChangeFromValues(fromOption, chosenTo);
    }
    if (toOption) {
      onChangeToValues(toOption, chosenFrom);
    }
    dispatch(
      setExchangeFields({
        amountFrom: newAmountFrom,
        amountTo: '',
        customOption: '',
        customAddress: '',
      }),
    );
    setIsQuoteLocked(false);
    if (newAmountFrom) {
      debouncedFetchQuotes(newAmountFrom);
    }
  };

  // Without the part the network keeps in the account (XRP, Stellar).
  const availableFrom = getAvailableAmount({
    totalAmount: selectedFromAsset?.totalAmount,
    minimumBalance: selectedFromAsset?.minimumBalance,
  });

  // What the open slippage field holds; null while it is closed.
  const [slippageDraft, setSlippageDraft] = React.useState(null);
  // MAX of a network's own coin keeps the fee back, which has to be asked for.
  const [isMaxLoading, setIsMaxLoading] = React.useState(false);
  const onSelectMax = useCallback(async () => {
    setIsMaxLoading(true);
    const amount = await dispatch(fetchSwapMaxAmount())
      .unwrap()
      .catch(() => null);
    setIsMaxLoading(false);
    if (amount !== null) {
      handleAmountChange(amount);
    }
  }, [dispatch, handleAmountChange]);

  const onSelectFraction = useCallback(
    fraction => {
      const balance = new BigNumber(availableFrom);
      if (!balance.isFinite() || balance.lte(0)) {
        return;
      }
      if (fraction === 1 && selectedFromAsset?.type !== 'token') {
        onSelectMax();
        return;
      }
      const decimals = Math.min(Number(selectedFromAsset?.decimal ?? 8), 8);
      const amount = balance
        .multipliedBy(fraction)
        .decimalPlaces(decimals, BigNumber.ROUND_DOWN)
        .toFixed();
      handleAmountChange(amount);
    },
    [
      handleAmountChange,
      onSelectMax,
      availableFrom,
      selectedFromAsset?.decimal,
      selectedFromAsset?.type,
    ],
  );

  const onPressProvider = useCallback(
    row => {
      const quote = row?.quote;
      if (!quote?.toAmount) {
        return;
      }
      dispatch(
        setExchangeFields({
          selectedExchangeChain: quote,
          extraData: quote?.extraData,
          amountTo: quote.toAmount + '',
          isProviderManuallySelected: true,
        }),
      );
    },
    [dispatch],
  );

  const onCommitSlippage = useCallback(
    value => {
      dispatch(setExchangeFields({slippage: value}));
      if (validateNumber(amountFromRef.current)) {
        dispatch(fetchExchangeQuotes({amount: amountFromRef.current}));
      }
    },
    [dispatch],
  );

  const onRefreshQuotes = useCallback(() => {
    if (validateNumber(amountFromRef.current)) {
      dispatch(fetchExchangeQuotes({amount: amountFromRef.current}));
    }
  }, [dispatch]);

  const onPressAddMoreCoin = useCallback(() => {
    addMoreCoinsSheet?.current?.close?.();
    addMoreCoinsSheet?.current?.present?.();
  }, []);

  const onDismissAddCoinsSheet = useCallback(() => {
    addMoreCoinsSheet?.current?.close?.();
  }, []);

  // ---- Validation ----------------------------------------------------
  const minimumValue = selectedExchangeChain?.minAmount || null;
  const backendSlippage = selectedExchangeChain?.extraData?.slippage;
  const amountFromBN = new BigNumber(amountFrom || NaN);
  const isMinimumValueGreater = !!(
    minimumValue &&
    amountFromBN.isFinite() &&
    new BigNumber(minimumValue).gt(amountFromBN)
  );
  const isBalanceLess =
    amountFromBN.isFinite() && new BigNumber(availableFrom).lt(amountFromBN);
  const isCustomAddressRequire = customOption === 'Custom' && !customAddress;

  const balanceDisplay = validateNumber(selectedFromAsset?.totalAmount)
    ? new BigNumber(selectedFromAsset?.totalAmount)
        .decimalPlaces(6, BigNumber.ROUND_DOWN)
        .toFixed()
    : '0';
  const balanceText = selectedFromAsset?.symbol
    ? `Balance: ${balanceDisplay} ${selectedFromAsset?.symbol?.toUpperCase()}`
    : '';

  // Typing sits in a debounce window before the quote request even starts;
  // until the shown quote matches the entered amount, submitting would send
  // a rateId/provider that belongs to the previous amount.
  const isQuoteStaleForAmount = amountFrom !== lastQuotedAmount;

  const slippageProblem =
    slippageDraft === null ? '' : getSlippageProblem(slippageDraft);

  // The amounts and provider of a quote outlive a coin that was switched off.
  const isButtonDisabled =
    !selectedFromAsset?.symbol ||
    !selectedToAsset?.symbol ||
    !validateNumber(amountFrom) ||
    !validateNumber(amountTo) ||
    !selectedExchangeChain ||
    isMinimumValueGreater ||
    isBalanceLess ||
    isCustomAddressRequire ||
    isQuoteFetching ||
    isMaxLoading ||
    isQuoteStaleForAmount ||
    !!slippageProblem ||
    !!quoteError;

  // Permit2 exists only on EVM; the allowance (approve) flow covers both
  // EVM ERC20 and Tron TRC20 sources. Solana never needs approval — the
  // whole route is bundled into the transaction the wallet signs.
  const isERC20FromAsset =
    isEVMChain(selectedFromAsset?.chain_name) &&
    !!selectedFromAsset?.contractAddress;
  const isSwapApprovalAsset =
    isSwapApprovalChain(selectedFromAsset?.chain_name) &&
    !!selectedFromAsset?.contractAddress;
  const showApproveAndSwap = isSwapApprovalAsset && !isButtonDisabled;

  // Why the CTA is disabled, in the order the user should resolve things.
  // `transient` renders neutral (a wait state), everything else as an error.
  let disabledReason = null;
  if (isButtonDisabled && !isPreparingAllowance) {
    const fromSymbolText = selectedFromAsset?.symbol?.toUpperCase() || '';
    if (!selectedFromAsset?.symbol || !selectedToAsset?.symbol) {
      disabledReason = {text: 'Select the coins you want to swap.'};
    } else if (isMaxLoading) {
      disabledReason = {
        text: 'Working out the largest amount…',
        transient: true,
      };
    } else if (!validateNumber(amountFrom)) {
      disabledReason = {text: 'Enter an amount to swap.'};
    } else if (isBalanceLess) {
      disabledReason = {
        text: `You don't have enough ${fromSymbolText}. Your balance is ${balanceDisplay} ${fromSymbolText}. ${getKeptBackNote(
          selectedFromAsset,
        )}`.trim(),
      };
    } else if (isMinimumValueGreater) {
      disabledReason = {
        text: `Minimum for ${
          selectedExchangeChain?.title || 'this provider'
        } is ${minimumValue} ${fromSymbolText}.`,
      };
    } else if (isCustomAddressRequire) {
      disabledReason = {
        text: 'Enter the address that will receive the funds.',
      };
    } else if (slippageProblem) {
      disabledReason = {text: slippageProblem};
    } else if (isQuoteFetching || isQuoteStaleForAmount) {
      disabledReason = {text: 'Fetching the latest quote…', transient: true};
    } else if (quoteError) {
      disabledReason = {
        text: "Quotes couldn't be fetched. Tap Retry in the providers list.",
      };
    } else if (!selectedExchangeChain || !validateNumber(amountTo)) {
      disabledReason = {
        text: "No provider can swap this amount. Check each provider's minimum in the list.",
      };
    }
  }

  // ---- Approval / submit flow --------------------------------------------
  // Every path converges here once approvals are settled: fire the fee
  // estimate WITHOUT awaiting it and navigate immediately. The estimate's
  // first synchronous action puts currentTransfer into loading, so Transfer
  // mounts on its spinner and resolves to the form (or the error view, e.g.
  // when the quote expired while the user idled) when the estimate lands.
  const finishToTransfer = useCallback(() => {
    // The quote can arrive after a logout: the sign-in page stays.
    if (MainNavigation.isSignedOut() || !dispatch(checkSwapOrder())) {
      return;
    }
    dispatch(estimateExchangeFee());
    navigation.navigate('Transfer', {fromScreen: 'Exchange'});
  }, [dispatch, navigation]);

  // After the ERC20-level allowance is confirmed (already approved, or just
  // approved via the AllowanceInfoSheet), a permit2 swap quote still needs a
  // separate router-level (Permit2) allowance before it's safe to swap.
  // needsPermit is read off the quote we just fetched rather than off state, so
  // it can't lag behind the provider the user actually picked.
  const handlePermitCheckAndProceed = useCallback(
    async needsPermit => {
      if (!needsPermit) {
        finishToTransfer();
        return;
      }
      const permitResult = await dispatch(
        fetchExchangePermitAllowance(),
      ).unwrap();
      if (permitResult?.isApproved) {
        finishToTransfer();
      } else {
        exchangePermitSheetRef.current?.present();
      }
    },
    [dispatch, finishToTransfer],
  );

  const {
    poisonWarning,
    checkPoisoningThenProceed,
    cancelPoisonWarning,
    confirmPoisonWarning,
  } = useAddressPoisoningCheck(selectedToAsset?.chain_name);

  const handleSubmit = async () => {
    // An open keyboard would go on typing into the locked form.
    Keyboard.dismiss();
    setIsQuoteLocked(true);
    dispatch(setCurrentTransferSuccess(false));
    setIsPreparingAllowance(true);
    try {
      // Always await the create before navigating: the Transfer screen's fee
      // estimation and send path dispatch on currentTransfer.swapData, so
      // navigating early would race a DEX quote into a plain transfer.
      const quote = await dispatch(calculateExchange()).unwrap();
      if (!quote) {
        // Fulfilled without data (e.g. empty backend response): navigating
        // would show the Transfer screen against stale transfer state.
        showToast({
          type: 'errorToast',
          title: 'Could not start the exchange',
          message: 'Please try again.',
        });
        return;
      }
      // Whether an approval is actually needed depends on the quote: only a
      // DEX aggregator returns swapData with a spender, and only token
      // sources on approval chains (ERC20/TRC20) have an allowance at all.
      // Deposit-address providers and Solana swaps go straight through.
      if (
        !swapNeedsApproval({
          swapData: quote?.swapData,
          asset: selectedFromAsset,
        })
      ) {
        finishToTransfer();
        return;
      }
      const needsPermit = Boolean(quote?.swapData?.permit_abi);
      const result = await dispatch(fetchExchangeAllowance()).unwrap();
      if (result?.isApproved) {
        await handlePermitCheckAndProceed(needsPermit);
      } else {
        permitRequiredRef.current = needsPermit;
        exchangeAllowanceSheetRef.current?.present();
      }
    } catch (error) {
      console.error('Error preparing swap allowance', error);
      // calculateExchange rejects with rejectWithValue, so unwrap() throws
      // the plain string payload rather than an Error object.
      showToast({
        type: 'errorToast',
        title: 'Could not start the exchange',
        message:
          (typeof error === 'string' ? error : error?.message) ||
          'Please try again.',
      });
    } finally {
      setIsPreparingAllowance(false);
    }
  };

  // A custom receiving address gets the same look-alike check as a send.
  const onPressSubmit = () => {
    if (slippageDraft !== null) {
      // The tap closes the field, which can bring new offers: the order is
      // the next tap.
      Keyboard.dismiss();
      return;
    }
    if (customOption === 'Custom' && customAddress) {
      checkPoisoningThenProceed(customAddress, handleSubmit);
      return;
    }
    handleSubmit();
  };

  // Both sheets emit the same {type, gasFee, maxPriorityFeePerGas, nonce,
  // feesType, estimateGas} payload, so it passes straight through to the
  // approve thunk — the handlers differ only in thunk, sheet and next step.
  const onAllowanceContinue = useCallback(
    async approvalPayload => {
      try {
        await dispatch(approveSwapAllowance(approvalPayload)).unwrap();
        exchangeAllowanceSheetRef.current?.close();
        await handlePermitCheckAndProceed(permitRequiredRef.current);
      } catch (error) {
        // approveSwapAllowance toasts its own failures; permit-allowance
        // read errors land here and are visible in the console.
        console.error('Error approving swap allowance', error);
      }
    },
    [dispatch, handlePermitCheckAndProceed],
  );

  const onPermitAllowanceContinue = useCallback(
    async approvalPayload => {
      try {
        await dispatch(approveExchangePermit2(approvalPayload)).unwrap();
        exchangePermitSheetRef.current?.close();
        finishToTransfer();
      } catch (error) {
        console.error('Error approving permit2 allowance', error);
      }
    },
    [dispatch, finishToTransfer],
  );

  // Paused off-focus too: the Exchange drawer screen stays mounted beneath
  // Transfer, and a background refresh there would rewrite amountTo/provider
  // under the confirmation screen the user is reading.
  // Nothing on the form may change while the order, or the approval for it,
  // is under way: the confirm screen would show the change, not the order.
  const isFormLocked =
    isPreparingAllowance ||
    exchangeApproveLoading ||
    exchangePermitAllowanceLoading ||
    exchangePermitApproveLoading;
  const refreshPaused = !isFocused || isFormLocked;

  return (
    <DokSafeAreaView style={styles.container}>
      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.contentContainerStyle}
          keyboardShouldPersistTaps={'always'}>
          <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()}>
            <View
              testID="swap-form"
              pointerEvents={isFormLocked ? 'none' : 'auto'}>
              <SwapCard
                label="You pay"
                coinOption={selectedCoinFromOptions}
                amount={amountFrom}
                fiatValue={
                  validateNumber(amountFrom) && selectedFromAsset?.currencyRate
                    ? `~${fiatSymbol}${multiplyBNWithFixed(
                        amountFrom,
                        selectedFromAsset?.currencyRate,
                        2,
                      )}`
                    : ''
                }
                balanceText={balanceText}
                isBalanceFetching={fromBalanceLoading}
                editable={true}
                onChangeAmount={handleAmountChange}
                onPressCoin={() =>
                  coinSelectorSheetRef.current?.present('from')
                }
                hasError={isBalanceLess}>
                {new BigNumber(availableFrom).gt(0) && (
                  <AmountChips
                    onSelectFraction={onSelectFraction}
                    disabled={fromBalanceLoading || isMaxLoading}
                  />
                )}
              </SwapCard>
              <FlipButton onPress={onFlip} />
              <SwapCard
                label="You receive (estimated)"
                coinOption={selectedCoinToOptions}
                amount={validateNumber(amountTo) ? `${amountTo}` : ''}
                fiatValue={
                  validateNumber(amountTo) && selectedToAsset?.currencyRate
                    ? `~${fiatSymbol}${multiplyBNWithFixed(
                        amountTo,
                        selectedToAsset?.currencyRate,
                        2,
                      )}`
                    : ''
                }
                editable={false}
                onPressCoin={() => coinSelectorSheetRef.current?.present('to')}
                isFetching={isQuoteFetching}
              />
              {isMinimumValueGreater && (
                <Text style={styles.errorText}>
                  {`Minimum for ${
                    selectedExchangeChain?.title || 'this provider'
                  } is ${minimumValue} ${selectedFromAsset?.symbol || ''}`}
                </Text>
              )}
              {isBalanceLess && (
                <Text style={styles.errorText}>
                  {`You don't have ${amountFrom} ${
                    selectedFromAsset?.symbol || ''
                  }`}
                </Text>
              )}
              {possibleFromCoin?.length > 1 && (
                <View style={styles.addressView}>
                  <DokDropdown
                    placeholder={'Pay from address'}
                    title={'Pay from address'}
                    data={possibleFromCoin}
                    onChangeValue={onSelectFromAsset}
                    value={selectedFromAsset?.address}
                    selectedTextProps={{numberOfLines: 1}}
                  />
                </View>
              )}
              {!!possibleToCoins?.length && (
                <View style={styles.addressView}>
                  <DokDropdown
                    placeholder={'Receive to address'}
                    title={'Receive to address'}
                    data={possibleToCoins}
                    onChangeValue={onSelectToAsset}
                    value={customOption || selectedToAsset?.address}
                    selectedTextProps={{numberOfLines: 1}}
                  />
                </View>
              )}
              {customOption === 'Custom' && (
                <TextField
                  style={styles.input}
                  label="To Address"
                  placeholder={'Enter to address'}
                  theme={{
                    colors: {onSurfaceVariant: '#989898', primary: '#989898'},
                  }}
                  outlineColor={'#989898'}
                  autoCapitalize="none"
                  returnKeyType="next"
                  mode="outlined"
                  blurOnSubmit={false}
                  name="To Address"
                  autoFocus={true}
                  onChangeText={text => {
                    dispatch(setExchangeFields({customAddress: text}));
                  }}
                  value={customAddress}
                />
              )}
              <Text style={styles.addCoinText}>
                {'Looking for more coins?'}
                <Text style={styles.addCoinLink} onPress={onPressAddMoreCoin}>
                  {' Add coins to this wallet'}
                </Text>
              </Text>
              {/* A value the user set stays here also when no provider can
              swap with it: else it could not be changed back. */}
              {((backendSlippage !== undefined && backendSlippage !== null) ||
                !!slippage ||
                slippageDraft !== null) && (
                <View style={styles.detailsCard}>
                  <SlippageEditor
                    slippage={slippage}
                    backendSlippage={backendSlippage}
                    onCommit={onCommitSlippage}
                    onDraftChange={setSlippageDraft}
                  />
                </View>
              )}
              <ProviderList
                rows={providerRows}
                isFetching={isQuoteFetching}
                error={quoteError}
                isAsked={
                  !!selectedFromAsset &&
                  !!selectedToAsset &&
                  !!validateNumber(amountFrom)
                }
                onRetry={onRefreshQuotes}
                onPressProvider={onPressProvider}
                fromSymbol={selectedFromAsset?.symbol?.toUpperCase()}
                toSymbol={selectedToAsset?.symbol?.toUpperCase()}
                fiatSymbol={fiatSymbol}
                quoteFetchedAt={isQuoteLocked ? null : quoteFetchedAt}
                refreshPaused={refreshPaused}
                onRefresh={onRefreshQuotes}
              />
              <View style={styles.boxFooter}>
                <Text style={styles.textStyle}>
                  {`Swap services are available through third-party API ${
                    exchangeProvidersText
                      ? `provider (${exchangeProvidersText})`
                      : 'providers'
                  }.`}
                </Text>
                {customOption === 'Custom' && (
                  <Text style={styles.warningText}>
                    {
                      'Please ensure the custom wallet address before exchanging.'
                    }
                  </Text>
                )}
                {customOption === 'Custom' &&
                  isMemoSupportChain(selectedToAsset?.chain_name) && (
                    <Text style={styles.warningText}>
                      {
                        "This swap can't add a memo or tag. If the address needs one, the funds may be lost."
                      }
                    </Text>
                  )}
                {!!disabledReason && (
                  <Text
                    style={
                      disabledReason.transient
                        ? styles.buttonHintInfo
                        : styles.buttonHintError
                    }>
                    {disabledReason.text}
                  </Text>
                )}
                <TouchableOpacity
                  style={[
                    styles.button,
                    (isButtonDisabled || isPreparingAllowance) &&
                      styles.buttonDisabled,
                  ]}
                  onPress={onPressSubmit}
                  disabled={isButtonDisabled || isPreparingAllowance}>
                  {isPreparingAllowance ? (
                    <ActivityIndicator size="small" color={theme.title} />
                  ) : (
                    <Text style={styles.buttonTitle}>
                      {showApproveAndSwap ? 'Approve and swap' : 'Next'}
                    </Text>
                  )}
                </TouchableOpacity>
                <View style={{height: keyboardHeight, width: '100%'}} />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </ScrollView>
        <CoinSelectorSheet
          ref={coinSelectorSheetRef}
          options={coinOptions}
          onSelect={onSelectCoin}
        />
        <ModalAddCoins
          bottomSheetRef={ref => (addMoreCoinsSheet.current = ref)}
          onDismiss={onDismissAddCoinsSheet}
        />
        {isSwapApprovalAsset && (
          <AllowanceInfoSheet
            ref={exchangeAllowanceSheetRef}
            source="exchange"
            tokenSymbol={selectedFromAsset?.symbol}
            requiredAmount={amountFrom}
            availableAmount={selectedFromAsset?.totalAmount}
            chainName={selectedFromAsset?.chain_name}
            chainSymbol={selectedFromAsset?.chain_symbol}
            walletClientId={selectedFromWallet?.clientId}
            approveLoading={exchangeApproveLoading}
            onContinue={onAllowanceContinue}
          />
        )}
        {isERC20FromAsset && (
          <PermitInfoSheet
            ref={exchangePermitSheetRef}
            tokenSymbol={selectedFromAsset?.symbol}
            requiredAmount={amountFrom}
            availableAmount={selectedFromAsset?.totalAmount}
            chainName={selectedFromAsset?.chain_name}
            chainSymbol={selectedFromAsset?.chain_symbol}
            walletClientId={selectedFromWallet?.clientId}
            approveLoading={exchangePermitApproveLoading}
            onContinue={onPermitAllowanceContinue}
          />
        )}
        <ModalAddressPoisoningWarning
          visible={!!poisonWarning}
          suspiciousAddress={poisonWarning?.suspiciousAddress}
          matchedAddress={poisonWarning?.matchedAddress}
          onCancel={cancelPoisonWarning}
          onContinue={confirmPoisonWarning}
        />
      </View>
    </DokSafeAreaView>
  );
};

export default Exchange;
