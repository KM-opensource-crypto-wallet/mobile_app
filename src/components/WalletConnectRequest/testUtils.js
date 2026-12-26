/**
 * Render helpers for the WalletConnect request cards: a light theme and the
 * text of a rendered tree.
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {ThemeContext, lightTheme} from 'theme/ThemeContext';

export const theme = lightTheme;

export const render = element => {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      <ThemeContext.Provider value={{theme}}>{element}</ThemeContext.Provider>,
    );
  });
  return renderer;
};

const textOf = node =>
  (Array.isArray(node.props.children)
    ? node.props.children
    : [node.props.children]
  )
    .map(child =>
      typeof child === 'string' || typeof child === 'number'
        ? String(child)
        : child?.props
        ? textOf(child)
        : '',
    )
    .join('');

export const texts = renderer => renderer.root.findAllByType(Text).map(textOf);

export const findText = (renderer, value) =>
  renderer.root.findAllByType(Text).find(node => textOf(node) === value);

export const flatStyle = style =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

// The nearest pressable ancestor of a text.
export const press = (renderer, value) => {
  let node = findText(renderer, value);
  while (node && typeof node.props.onPress !== 'function') {
    node = node.parent;
  }
  if (!node) {
    throw new Error(`Nothing to press for "${value}"`);
  }
  // No promise back: an async handler goes on in the test's next act().
  act(() => {
    node.props.onPress();
  });
};
