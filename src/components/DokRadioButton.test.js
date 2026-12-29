/**
 * The round circle of a choice (theme, auto lock, re-hide a wallet) takes its
 * own taps: without a handler there a tap on it does nothing.
 *
 *   npx jest src/components/DokRadioButton
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {TouchableOpacity} from 'react-native';
import DokRadioButton from 'components/DokRadioButton';

jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

const OPTIONS = [{label: 'Light Theme'}, {label: 'Dark Theme'}];

let screen;
let setChecked;
beforeEach(async () => {
  setChecked = jest.fn();
  await act(async () => {
    screen = TestRenderer.create(
      <DokRadioButton
        title="Theme"
        options={OPTIONS}
        checked="Light Theme"
        setChecked={setChecked}
      />,
    );
  });
});
afterEach(() => act(() => screen.unmount()));

it('a tap on the circle selects the choice, once', () => {
  // What the library draws, not our own props: it ignores handlers it does
  // not know.
  const circles = screen.root.findAll(
    ({type, props}) =>
      typeof type === 'string' && props.testID === 'RNE__CheckBox__Wrapper',
  );
  expect(circles).toHaveLength(2);
  act(() => circles[1].props.onClick({nativeEvent: {}}));
  expect(setChecked.mock.calls).toEqual([['Dark Theme']]);
});

it('a tap on the text selects it too', () => {
  act(() => screen.root.findAllByType(TouchableOpacity)[1].props.onPress());
  expect(setChecked.mock.calls).toEqual([['Dark Theme']]);
});
