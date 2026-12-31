/**
 * What Sentry notes about a touch: the name of the element, never its text.
 * With Sentry's own touch recorder, only its client is replaced.
 *
 *   npx jest src/services/logger/touch.test.js
 */
import React from 'react';
import {Text, View} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import {TouchEventBoundary} from '@sentry/react-native/dist/js/touchevents';
import {wrapApp} from 'services/logger';

const mockCrumbs = [];
jest.mock('@sentry/core', () => ({
  ...jest.requireActual('@sentry/core'),
  addBreadcrumb: crumb => mockCrumbs.push(crumb),
}));
// As in the library: the options go to the recorder around the app.
jest.mock('@sentry/react-native', () => ({
  wrap: (Root, options) => {
    const Boundary =
      require('@sentry/react-native/dist/js/touchevents').TouchEventBoundary;
    return () => (
      <Boundary {...options?.touchEventBoundaryProps}>
        <Root />
      </Boundary>
    );
  },
}));

const WORDS = ['ribbon', 'velvet'];
const App = () => (
  <View>
    {WORDS.map((word, index) => (
      <View key={word} accessibilityLabel="Row">
        <Text>{index + 1}</Text>
        <Text>{word}</Text>
      </View>
    ))}
  </View>
);

const touch = (screen, node) => {
  let fiber = node._fiber;
  while (fiber.child) {
    fiber = fiber.child;
  }
  screen.root
    .findByType(TouchEventBoundary)
    .instance._onTouchStart({_targetInst: fiber});
};

it('leaves out the text of what was touched', () => {
  const Root = wrapApp(App);
  let screen;
  act(() => {
    screen = TestRenderer.create(<Root />);
  });
  screen.root.findAllByType(Text).forEach(node => {
    // Several quick taps are noted a second time, as one.
    [1, 2, 3, 4].forEach(() => touch(screen, node));
  });
  const noted = JSON.stringify(mockCrumbs);
  expect(noted).toContain('Row');
  WORDS.forEach(word => expect(noted).not.toContain(word));
  act(() => screen.unmount());
});
