/**
 * A toast shows its whole text: up to two title lines and six message lines
 * (some network errors are hundreds of characters long), and draws nothing
 * for a message it does not have.
 *
 *   npx jest src/components/Toasts.test.js
 */
import React from 'react';
import {act, create} from 'react-test-renderer';
import Toasts from 'components/Toasts';

const mockToast = jest.fn(() => null);
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: Object.assign(props => mockToast(props), {hide: jest.fn()}),
}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0}),
}));
jest.mock('components/RpcErrorToast', () => 'RpcErrorToast');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));

const TITLE = 'Not added to batch';
const MESSAGE =
  'The receiver is the address of the USDT token itself, not a wallet. Tokens sent there are lost.';

const textsOf = (type, toast) => {
  act(() => {
    create(<Toasts />);
  });
  const {config} = mockToast.mock.calls.at(-1)[0];
  let tree;
  act(() => {
    tree = create(config[type](toast));
  });
  return tree.root
    .findAll(node => node.type === 'Text')
    .map(({props}) => [props.children, props.numberOfLines]);
};

describe.each(['progressToast', 'successToast', 'errorToast', 'warningToast'])(
  '%s',
  type => {
    it('gives the title two lines and the message six', () => {
      expect(textsOf(type, {text1: TITLE, text2: MESSAGE})).toEqual([
        [TITLE, 2],
        [MESSAGE, 6],
      ]);
    });

    it('draws no message line without a message', () => {
      expect(textsOf(type, {text1: 'Copied to clipboard'})).toEqual([
        ['Copied to clipboard', 2],
      ]);
    });
  },
);
