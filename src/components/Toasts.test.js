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
import Toast from 'react-native-toast-message';
import {closeWalletToasts, showToast} from 'utils/toast';

const mockToast = jest.fn(() => null);
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: Object.assign(props => mockToast(props), {
    hide: jest.fn(),
    show: jest.fn(),
  }),
}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0}),
}));
jest.mock('components/RpcErrorToast', () => 'RpcErrorToast');
jest.mock('services/logger', () => ({addBreadcrumb: jest.fn()}));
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

// The lock has toasts of its own on top, so each message closes itself.
describe('a message of a wallet that can hide itself', () => {
  const show = (props, hide) => {
    act(() => {
      create(<Toasts />);
    });
    const {config} = mockToast.mock.calls.at(-1)[0];
    let tree;
    act(() => {
      tree = create(config.warningToast({text1: TITLE, props, hide}));
    });
    return tree;
  };

  it('closes when the wallet is not open any more', () => {
    const hide = jest.fn();
    show({walletClientId: 'b'}, hide);
    closeWalletToasts({except: ['a', 'b']});
    expect(hide).not.toHaveBeenCalled();
    closeWalletToasts({except: ['a']});
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('leaves other messages alone, also one that took its place', () => {
    const hide = jest.fn();
    show({}, hide);
    const tree = show({walletClientId: 'b'}, hide);
    act(() => tree.unmount());
    closeWalletToasts({except: []});
    expect(hide).not.toHaveBeenCalled();
  });

  // Whoever shows it keeps what it says until the user closed it.
  it('tells only a close by the user', () => {
    const onDismiss = jest.fn();
    showToast({
      type: 'warningToast',
      title: TITLE,
      props: {walletClientId: 'b'},
      onDismiss,
    });
    const {onHide, ...shown} = Toast.show.mock.lastCall[0];
    expect(shown).not.toHaveProperty('onDismiss');
    // The library calls `onHide` for every close.
    show({walletClientId: 'b'}, onHide);
    closeWalletToasts({except: ['a']});
    expect(onDismiss).not.toHaveBeenCalled();
    onHide();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
