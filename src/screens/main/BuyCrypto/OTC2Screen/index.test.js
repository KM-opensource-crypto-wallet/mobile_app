/**
 * An OTC request for "Other" (a coin the wallet does not have) goes out
 * complete, and a request that was not taken says so.
 *
 *   npx jest src/screens/main/BuyCrypto/OTC2Screen
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Alert, Text, TouchableOpacity} from 'react-native';
import {addOTC} from 'dok-wallet-blockchain-networks/service/dokApi';
import {openInAppBrowser} from 'utils/inAppBrowser';
import {MainNavigation} from 'utils/navigation';
import {OTC2Screen} from './index';

jest.mock('react-redux', () => ({useSelector: selector => selector()}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/settings/settingsSelectors',
  () => ({getLocalCurrency: () => 'USD'}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({getUserCoinsOptions: () => []}),
);
jest.mock('dok-wallet-blockchain-networks/service/dokApi', () => ({
  addOTC: jest.fn(),
}));
jest.mock('data/currency', () => ({}));
jest.mock('components/DokDropdown', () => 'Dropdown');
jest.mock('components/CryptoCurrencyOptionItem', () => () => null);
jest.mock('components/CurrencyOptionItem', () => () => null);
jest.mock('components/CryptoRadioButton', () => 'Radio');
jest.mock('components/CryptoCheckbox', () => 'Checkbox');
jest.mock('utils/common', () => ({inAppBrowserOptions: {}}));
jest.mock('utils/inAppBrowser', () => ({
  openInAppBrowser: jest.fn(async () => {}),
}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: ({children}) => children,
}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const onRoute = name =>
  MainNavigation.setNavigationObject({getCurrentRoute: () => ({name})});
const popTo = jest.fn();
let screen;
const submitButton = () => screen.root.findAllByType(TouchableOpacity).at(-1);
const press = () => act(async () => submitButton().props.onPress());

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await act(async () => {
    screen = TestRenderer.create(
      <OTC2Screen
        navigation={{popTo}}
        route={{params: {data: {fullname: 'A', email: 'a@b.c'}}}}
      />,
    );
  });
});
afterEach(() => act(() => screen.unmount()));

const chooseOther = async () => {
  const [coins] = screen.root
    .findAllByType('Dropdown')
    .filter(({props}) => props.data?.some(({value}) => value === 'Other'));
  await act(async () => coins.props.onChangeValue(coins.props.data.at(-1)));
};

it('sends a request for another coin with every field filled', async () => {
  addOTC.mockResolvedValue({status: 200});
  await chooseOther();
  await press();
  expect(addOTC.mock.lastCall[0]).toMatchObject({
    chain: 'Other',
    asset: 'Other',
    walletAddress: 'Not given',
  });
  expect(popTo).toHaveBeenCalled();
});

it('says why the request was not taken, and stays', async () => {
  addOTC.mockResolvedValue({status: 400, error: 'email is not valid'});
  await press();
  expect(Alert.alert).toHaveBeenCalledWith(
    'Request not sent',
    'email is not valid',
  );
  expect(popTo).not.toHaveBeenCalled();
});

it('leaves the sign-in page alone after a logout meanwhile', async () => {
  addOTC.mockImplementation(async () => {
    onRoute('Login');
    return {status: 200};
  });
  await press();
  expect(addOTC).toHaveBeenCalled();
  expect(popTo).not.toHaveBeenCalled();
  onRoute('OTC2Screen');
});

it('takes one request at a time', async () => {
  let answer;
  addOTC.mockReturnValue(
    new Promise(resolve => {
      answer = resolve;
    }),
  );
  await act(async () => {
    submitButton().props.onPress();
  });
  expect(submitButton().props.disabled).toBe(true);
  await act(async () => answer({status: 200}));
});

it('names the provider and opens its terms and risk pages', () => {
  const texts = screen.root
    .findAllByType(Text)
    .map(({props}) => props.children);
  expect(texts).toContain('This service is provided by kimelexchange.com.');
  screen.root.findAllByType('Checkbox').forEach(({props}) => props.onPress());
  expect(openInAppBrowser.mock.calls.map(([url]) => url)).toEqual([
    'https://www.kimelexchange.com/terms',
    'https://www.kimelexchange.com/risk-disclosure',
  ]);
});
