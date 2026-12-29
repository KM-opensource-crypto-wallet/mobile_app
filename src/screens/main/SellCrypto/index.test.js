/**
 * Back from the provider, the sale's deposit details are checked (MoonPay's
 * can take a while). Until that and the transfer set-up finish, the form is
 * blocked: an edit would fetch a new quote, which clears the sale's details.
 *
 *   npx jest src/screens/main/SellCrypto/index.test.js
 */
import React from 'react';
import {Text, TouchableOpacity} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import ProgressDialog from 'react-native-progress-dialog';
import Toast from 'react-native-toast-message';
import {useDispatch} from 'react-redux';
import SellCrypto from 'screens/main/SellCrypto';
import {WebViewModal} from 'screens/main/SellCrypto/WebViewModal';
import {Formik} from 'formik';
import {
  endDetailsLookup,
  fetchSellCryptoQuote,
  fetchSellCryptoUrl,
  setRequestDetails,
} from 'dok-wallet-blockchain-networks/redux/sellCrypto/sellCryptoSlice';
import {getSellCryptoProviders} from 'dok-wallet-blockchain-networks/redux/sellCrypto/sellCryptoSelectors';
import {
  selectCurrentWalletClientId,
  selectVisibleWallets,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';

let mockNote = '';
function mockPassThrough(name) {
  const {createElement} = require('react');
  const {View} = require('react-native');
  const PassThrough = ({children}) => createElement(View, null, children);
  PassThrough.displayName = name;
  return PassThrough;
}

jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('screens/main/SellCrypto/SellCryptoStyles', () => () => ({}));
jest.mock('screens/main/SellCrypto/WebViewModal', () => ({
  WebViewModal: jest.fn(() => null),
}));
jest.mock('react-native-progress-dialog', () => jest.fn(() => null));
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('react-native-paper', () => ({
  Portal: mockPassThrough('Portal'),
  Provider: mockPassThrough('Provider'),
  TextInput: () => null,
}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: mockPassThrough('KeyboardAwareScrollView'),
}));
const mockPresent = jest.fn();
jest.mock('components/ModalAddCoins', () => ({bottomSheetRef}) => {
  bottomSheetRef({present: mockPresent, close: () => {}});
  return null;
});
jest.mock('components/DokDropdown', () => () => null);
jest.mock('components/CryptoCurrencyOptionItem', () => () => null);
jest.mock('components/FiatCurrencyOptionItem', () => () => null);
jest.mock('components/Loading', () => () => null);
jest.mock('@d11/react-native-fast-image', () => () => null);
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('assets/images/icons/copy.svg', () => () => null);
jest.mock('utils/hapticFeedback', () => ({
  triggerHapticFeedbackLight: jest.fn(),
}));
jest.mock('utils/validationSchema', () => ({sellCryptoValidation: undefined}));
jest.mock('utils/dimensions', () => ({IS_ANDROID: false}));
jest.mock('utils/sellReturnUrl', () => ({SELL_RETURN_HOST: 'host'}));
jest.mock('data/currency', () => ({currencySymbol: {}}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  validateNumber: jest.fn(v => v),
  validateNumberInInput: jest.fn(v => v),
}));
jest.mock('react-redux', () => ({
  shallowEqual: jest.fn(),
  useDispatch: jest.fn(),
  useSelector: jest.fn(selector => selector()),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    getUserCoinsOptions: jest.fn(),
    selectVisibleWallets: jest.fn(),
    selectCurrentWalletClientId: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/sellCrypto/sellCryptoSelectors',
  () => ({
    getSellCryptoProviders: jest.fn(),
    getSellCryptoLoading: jest.fn(),
    getSellCryptoOffersNote: jest.fn(() => mockNote),
    getSellCryptoRequestDetails: jest.fn(),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors',
  () => ({getSelectedCountry: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/sellCrypto/sellCryptoSlice',
  () => ({
    clearSellCryptoOffers: jest.fn(() => ({type: 'clear'})),
    endDetailsLookup: jest.fn(),
    debounceFetchSellCryptoQuote: jest.fn(),
    fetchSellCryptoQuote: jest.fn(),
    setRequestDetails: jest.fn(),
    fetchSellCryptoUrl: jest.fn(),
    fetchSellCryptoPaymentDetails: jest.fn(link => ({type: 'details', link})),
    initiateSellCryptoTransfer: jest.fn(() => ({type: 'initiate'})),
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/currentTransfer/currentTransferSlice',
  () => ({setCurrentTransferSuccess: jest.fn(() => ({type: 'success'}))}),
);

const progressVisible = () => ProgressDialog.mock.calls.at(-1)[0].visible;
const formBlocked = renderer =>
  renderer.root
    .findAll(node => node.props.testID === 'sellCryptoForm')
    .some(node => node.props.pointerEvents === 'none');

// Polygon has two tokens that call themselves USDC.
it('a sale names and pays with the picked token, not one with its symbol', async () => {
  const usdc = (contractAddress, isInWallet) => ({
    symbol: 'USDC',
    chain_name: 'polygon',
    address: '0xme',
    contractAddress,
    isInWallet,
  });
  const wallet = {
    clientId: 'w1',
    coins: [usdc('0xold', false), usdc('0xnew', true)],
  };
  selectVisibleWallets.mockReturnValue([wallet]);
  selectCurrentWalletClientId.mockReturnValue('w1');
  getSellCryptoProviders.mockReturnValue([
    {provider_name: 'paybis', title: 'Paybis', toAmount: 95},
  ]);
  fetchSellCryptoUrl.mockReturnValue({type: 'url'});
  useDispatch.mockReturnValue(
    jest.fn(async () => ({payload: 'https://sell.test/?requestId=r1'})),
  );
  const navigation = {addListener: () => () => {}};
  let renderer;
  act(() => {
    renderer = TestRenderer.create(<SellCrypto navigation={navigation} />);
  });
  const {innerRef, onSubmit} = renderer.root.findByType(Formik).props;
  const {contractAddress, symbol, chain_name} = usdc('0xnew');
  const selectedCoin = {options: {contractAddress, symbol, chain_name}};
  await act(async () => {
    await innerRef.current.setValues({amount: '100', selectedCoin});
    await onSubmit({amount: '100', selectedCoin}, null, true);
  });
  expect(fetchSellCryptoQuote.mock.calls[0][0]).toMatchObject({
    contractAddress: '0xnew',
  });

  const offer = renderer.root
    .findAllByType(TouchableOpacity)
    .find(button =>
      button
        .findAllByType(Text)
        .some(({props: {children}}) => children === 'Paybis'),
    );
  await act(async () => offer.props.onPress());
  expect(fetchSellCryptoUrl.mock.calls[0][0]).toMatchObject({
    selectedCoin: {contractAddress: '0xnew'},
  });
  expect(setRequestDetails).toHaveBeenCalledWith(
    expect.objectContaining({
      requestId: 'r1',
      selectedFromAsset: wallet.coins[1],
      selectedFromWallet: wallet,
    }),
  );
  [
    selectVisibleWallets,
    selectCurrentWalletClientId,
    getSellCryptoProviders,
  ].forEach(selector => selector.mockReset());
});

describe('SellCrypto return from the provider', () => {
  let answerDetails;
  let dispatch;
  let navigation;
  let renderer;

  beforeEach(() => {
    jest.clearAllMocks();
    dispatch = jest.fn(action =>
      action?.type === 'details'
        ? new Promise(resolve => {
            answerDetails = resolve;
          })
        : Promise.resolve({}),
    );
    useDispatch.mockReturnValue(dispatch);
    navigation = {
      navigate: jest.fn(),
      isFocused: jest.fn(() => true),
      addListener: jest.fn(() => () => {}),
    };
    act(() => {
      renderer = TestRenderer.create(<SellCrypto navigation={navigation} />);
    });
  });

  const returnFromProvider = async () => {
    const {onClose} = WebViewModal.mock.calls.at(-1)[0];
    let closing;
    await act(async () => {
      closing = onClose(true, {transactionId: 'sale'});
    });
    // Wrapped: an async function returning the promise would wait for it.
    return {closing};
  };

  it('blocks the form until the sale is checked and set up', async () => {
    expect(progressVisible()).toBe(false);
    expect(formBlocked(renderer)).toBe(false);
    const {closing} = await returnFromProvider();
    expect(progressVisible()).toBe(true);
    expect(formBlocked(renderer)).toBe(true);
    await act(async () => {
      answerDetails({payload: {ok: true}});
      await closing;
    });
    const types = dispatch.mock.calls.map(([action]) => action?.type);
    // The offers of the last visit go first.
    expect(types).toEqual(['clear', 'details', 'success', 'initiate']);
    expect(navigation.navigate).toHaveBeenCalledWith('Transfer', {
      fromScreen: 'SellCrypto',
    });
    expect(progressVisible()).toBe(false);
    expect(formBlocked(renderer)).toBe(false);
  });

  it('ends the check of the sale when the user leaves the page', async () => {
    const [event, listener] = navigation.addListener.mock.calls[0];
    expect(event).toBe('blur');
    listener();
    expect(endDetailsLookup).toHaveBeenCalled();
    const {closing} = await returnFromProvider();
    navigation.isFocused.mockReturnValue(false);
    await act(async () => {
      answerDetails({payload: {ok: true}});
      await closing;
    });
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('says nothing when a newer sale took its place', async () => {
    const {closing} = await returnFromProvider();
    await act(async () => {
      answerDetails({payload: {ok: false, superseded: true}});
      await closing;
    });
    expect(Toast.show).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(formBlocked(renderer)).toBe(false);
  });

  it('opens the list for more coins', () => {
    const link = renderer.root
      .findAllByType(Text)
      .find(node =>
        String(node.props.children).includes('Click here for add coins'),
      );
    act(() => link.props.onPress());
    expect(mockPresent).toHaveBeenCalledTimes(1);
  });

  it('says why there are no offers', () => {
    mockNote = 'There are no offers.';
    act(() => renderer.update(<SellCrypto navigation={navigation} />));
    expect(
      renderer.root
        .findAllByType(Text)
        .some(node => node.props.children === mockNote),
    ).toBe(true);
    mockNote = '';
  });

  it('unblocks the form when the sale is stopped', async () => {
    const {closing} = await returnFromProvider();
    await act(async () => {
      answerDetails({payload: {ok: false, error: 'Details differ'}});
      await closing;
    });
    expect(Toast.show).toHaveBeenCalledWith(
      expect.objectContaining({text1: 'Sale stopped'}),
    );
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(progressVisible()).toBe(false);
    expect(formBlocked(renderer)).toBe(false);
  });
});
