/**
 * Money sent to the wrong kind of address is lost, so the kind that is chosen,
 * the note, the address and the code always belong together, also in what is
 * shared.
 *
 *   npx jest src/screens/main/Home/RecieveFunds
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import Share from 'react-native-share';
import {showToast} from 'utils/toast';
import RecieveFunds from '.';

let mockAnswers;
const mockAsk = kind => () =>
  new Promise((resolve, reject) => {
    mockAnswers[kind] = {resolve, reject};
  });
const mockCoin = {
  _id: 'ln',
  symbol: 'BTC',
  chain_name: 'bitcoin_lightning',
  address: 'spark1me',
};
jest.mock('react-redux', () => ({useSelector: selector => selector()}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentCoin: () => mockCoin,
    getCurrentWalletPhrase: () => 'phrase',
    selectCurrentWallet: () => null,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors',
  () => ({getCustomRPCWithData: () => null, selectAllCustomRpc: () => null}),
);
jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({
  getChain: () => ({
    generateSparkAddress: mockAsk('lightning_address'),
    generateInvoiceViaBitcoinAddress: mockAsk('btc_mainnet'),
    generateInvoiceViaBolt11: mockAsk('invoice'),
  }),
}));
jest.mock('react-native-qrcode-svg', () => {
  const {useEffect} = require('react');
  // Hands out its picture as the real one does.
  const Code = ({getRef}) => {
    useEffect(() => {
      getRef({toDataURL: callback => callback('PNG')});
      return () => getRef(null);
    });
    return null;
  };
  return Code;
});
jest.mock('react-native-share', () => ({open: jest.fn(async () => {})}));
jest.mock('@react-navigation/native', () => ({
  CommonActions: {setParams: params => params},
}));
jest.mock('hooks/useKeyboardHeight', () => ({useKeyboardHeight: () => 0}));
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('assets/images/icons/copy.svg', () => 'Icon');
jest.mock('components/LightningDropDown', () => 'LightningDropDown');
jest.mock('components/InscriptionsNotice', () => 'InscriptionsNotice');
jest.mock('components/Loading', () => 'Loading');
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/expectedBackground', () => ({
  markExpectedBackground: jest.fn(),
  consumeExpectedBackground: jest.fn(),
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const QRCode = require('react-native-qrcode-svg');
const navigation = {dispatch: jest.fn()};
let screen;
const open = () =>
  act(async () => {
    screen = TestRenderer.create(<RecieveFunds navigation={navigation} />);
  });
const texts = () =>
  screen.root
    .findAllByType('Text')
    .flatMap(node => node.children)
    .filter(child => typeof child === 'string');
const shown = () => ({
  kind: screen.root.findByType('LightningDropDown').props.value,
  code: screen.root.findAllByType(QRCode)[0]?.props.value,
  address: texts().find(text => /^(spark1|bc1|lnbc)/.test(text)),
  hasNote: texts().some(text => text.includes('4 confirmations')),
});
const START = {
  kind: 'lightning_address',
  code: 'BTC:spark1me',
  address: 'spark1me',
  hasNote: false,
};
const choose = kind =>
  act(async () => {
    screen.root
      .findByType('LightningDropDown')
      .props.handleLightningDropDownChange(kind);
  });
const answer = (kind, value) =>
  act(async () => mockAnswers[kind].resolve(value));

beforeEach(() => {
  mockAnswers = {};
  showToast.mockClear();
});
afterEach(() => act(() => screen.unmount()));

it('changes note, address and code together, also for sharing', async () => {
  await open();
  expect(shown()).toEqual(START);
  await choose('btc_mainnet');
  expect(shown()).toEqual({kind: 'btc_mainnet', hasNote: false});
  await answer('btc_mainnet', {address: 'bc1me'});
  expect(shown()).toEqual({
    kind: 'btc_mainnet',
    code: 'BTC:bc1me',
    address: 'bc1me',
    hasNote: true,
  });
  await act(async () => navigation.dispatch.mock.lastCall[0].shareQR());
  expect(Share.open.mock.lastCall[0]).toMatchObject({
    message: 'bc1me',
    subject: 'bc1me',
  });
});

it('shares nothing while an address is loaded', async () => {
  await open();
  await choose('invoice');
  Share.open.mockClear();
  await act(async () => navigation.dispatch.mock.lastCall[0].shareQR());
  expect(Share.open).not.toHaveBeenCalled();
});

it('goes back to the kind before without an answer', async () => {
  await open();
  await choose('btc_mainnet');
  await answer('btc_mainnet', undefined);
  expect(shown()).toEqual(START);
  expect(showToast.mock.lastCall[0].title).toBe('Address not loaded');
});

it('drops the answer for a kind that is no longer chosen', async () => {
  await open();
  await choose('btc_mainnet');
  await choose('invoice');
  await answer('invoice', {address: 'lnbc1'});
  await answer('btc_mainnet', {address: 'bc1me'});
  expect(shown()).toMatchObject({kind: 'invoice', address: 'lnbc1'});
});

it('goes back to the known address without a connection', async () => {
  await open();
  await choose('btc_mainnet');
  await choose('lightning_address');
  expect(shown()).toEqual(START);
  expect(mockAnswers.lightning_address).toBeUndefined();
  await answer('btc_mainnet', {address: 'bc1me'});
  expect(shown()).toEqual(START);
});

it('stops waiting for a connection that never answers', async () => {
  jest.useFakeTimers();
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await open();
  await choose('btc_mainnet');
  await act(async () => jest.advanceTimersByTimeAsync(29000));
  expect(shown().code).toBeUndefined();
  await act(async () => jest.advanceTimersByTimeAsync(2000));
  expect(shown()).toEqual(START);
  expect(showToast.mock.lastCall[0].title).toBe('Address not loaded');
  log.mockRestore();
  jest.useRealTimers();
});
