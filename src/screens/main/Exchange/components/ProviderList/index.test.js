/**
 * "No offers" is said only after offers were asked for.
 *
 *   npx jest src/screens/main/Exchange/components/ProviderList
 */
import React from 'react';
import {Text} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import ProviderList from '.';

jest.mock('../ProviderCard', () => 'ProviderCard');
jest.mock('../RateRefreshCountdown', () => 'Countdown');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

it.each([
  [false, /^Choose two coins and an amount/],
  [true, /^There are no offers for this pair/],
])('asked: %s', (isAsked, text) => {
  let list;
  act(() => {
    list = TestRenderer.create(<ProviderList rows={[]} isAsked={isAsked} />);
  });
  expect(list.root.findAllByType(Text).at(-1).props.children).toMatch(text);
  act(() => list.unmount());
});
