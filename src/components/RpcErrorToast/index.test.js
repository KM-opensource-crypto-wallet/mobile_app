/**
 * "Use Default" removes the server that failed, for the wallets that use it.
 * The open wallet can have a working one of its own for the same network.
 *
 *   npx jest src/components/RpcErrorToast
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {Text, TouchableOpacity} from 'react-native';
import {customRpcSlice} from 'dok-wallet-blockchain-networks/redux/customRpc/customRpcSlice';
import {MainNavigation} from 'utils/navigation';
import RpcErrorToast from '.';

const mockEntry = (walletClientId, customRpcUrl) => ({
  chain_name: 'ethereum',
  customRpcUrl,
  walletClientId,
});
const mockState = {
  customRpc: {
    customRpcList: {
      ethereum_open: mockEntry('open', 'https://works.example'),
      ethereum_other: mockEntry('other', 'https://broken.example'),
    },
  },
};
const mockDispatch = jest.fn();
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: selector => selector(mockState),
}));
const mockWallets = [{clientId: 'open'}, {clientId: 'other'}];
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentWallet: () => mockWallets[0],
    selectCoinsForCurrentWallet: () => [],
    selectVisibleWallets: () => mockWallets,
  }),
);
jest.mock('utils/navigation', () => ({MainNavigation: {navigate: jest.fn()}}));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: jest.requireActual('react').createContext({theme: {}}),
}));

let tree;
const press = async label => {
  await act(async () => {
    tree = TestRenderer.create(
      <RpcErrorToast
        visible
        hasCustomRpc
        chain_name="ethereum"
        customRpcUrl="https://broken.example"
      />,
    );
  });
  const button = tree.root
    .findAllByType(TouchableOpacity)
    .find(item =>
      item.findAllByType(Text).some(({props}) => props.children === label),
    );
  await act(async () => button.props.onPress());
};
afterEach(() => act(() => tree.unmount()));

it('leaves the working server of the open wallet alone', async () => {
  await press('Use Default');
  const state = mockDispatch.mock.calls.reduce(
    (current, [action]) => customRpcSlice.reducer(current, action),
    mockState.customRpc,
  );
  expect(Object.keys(state.customRpcList)).toEqual(['ethereum_open']);
});

it('opens the server that failed to change it', async () => {
  await press('Change RPC');
  expect(MainNavigation.navigate.mock.lastCall[0].params).toMatchObject({
    chain_name: 'ethereum',
    customRpcUrl: 'https://broken.example',
    wallets: ['other'],
  });
});
