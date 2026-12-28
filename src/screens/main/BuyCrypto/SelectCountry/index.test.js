/**
 * Next goes on only when the providers of the chosen country are there: with
 * those of the country before, an order is refused at its last step.
 *
 *   npx jest src/screens/main/BuyCrypto/SelectCountry
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {TouchableOpacity} from 'react-native';
import {showToast} from 'utils/toast';
import {setCountry} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice';
import DokCountryPicker from 'components/DokCountryPicker';
import SelectCountry from './index';

let mockAnswer;
const mockAsked = [];
jest.mock('react-redux', () => ({
  useSelector: selector => selector(),
  useDispatch: () => action => action,
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors',
  () => ({getFetchProvider: () => false, getSelectedCountry: () => 'DE'}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice',
  () => ({
    fetchSupportedBuyCryptoCurrency: ({country}) => {
      mockAsked.push(country);
      return {unwrap: () => mockAnswer()};
    },
    setCountry: jest.fn(),
  }),
);
jest.mock('components/DokCountryPicker', () => jest.fn(() => null));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const pressNext = async ({params, isFocused = true, picked}) => {
  const navigate = jest.fn();
  let screen;
  await act(async () => {
    screen = TestRenderer.create(
      <SelectCountry
        navigation={{navigate, isFocused: () => isFocused}}
        route={{params}}
      />,
    );
  });
  if (picked) {
    await act(async () =>
      screen.root.findByType(DokCountryPicker).props.onSelect({cca2: picked}),
    );
    expect(screen.root.findByType(DokCountryPicker).props.countryCode).toBe(
      picked,
    );
  }
  await act(async () =>
    screen.root.findByType(TouchableOpacity).props.onPress(),
  );
  return navigate.mock.calls;
};

beforeEach(() => {
  mockAnswer = async () => ({});
  showToast.mockClear();
  setCountry.mockClear();
  mockAsked.length = 0;
});

it('goes on to buy or sell', async () => {
  expect(await pressNext({})).toEqual([['iOSBuyCrypto']]);
  expect(await pressNext({params: {isSellCrypto: true}})).toEqual([
    ['SellCrypto'],
  ]);
  expect(showToast).not.toHaveBeenCalled();
});

it('stays and says so when the providers did not load', async () => {
  mockAnswer = async () => {
    throw new Error('timeout');
  };
  expect(await pressNext({})).toEqual([]);
  expect(showToast.mock.lastCall[0].title).toBe('Country not changed');
});

// Else the buy page has the new country with the providers of the old one.
it('saves the country only together with its providers', async () => {
  await pressNext({picked: 'FR'});
  expect(mockAsked).toEqual(['FR']);
  expect(setCountry.mock.calls).toEqual([['FR']]);
  setCountry.mockClear();
  mockAnswer = async () => {
    throw new Error('timeout');
  };
  await pressNext({picked: 'IT'});
  expect(setCountry).not.toHaveBeenCalled();
});

it('opens nothing over a page the user went to meanwhile', async () => {
  expect(await pressNext({isFocused: false})).toEqual([]);
});
