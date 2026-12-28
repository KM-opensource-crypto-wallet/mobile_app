/**
 * Importing a wallet by its private key: the network the user chose is part of
 * the check, and a key that does not fit it gets the reason.
 *
 *   npx jest src/screens/main/ResetWallet/ImportWalletByPrivateKey
 */
import React from 'react';
import {act} from 'react-test-renderer';
import ImportWalletByPrivateKey from '.';
import {render, texts} from 'components/WalletConnectRequest/testUtils';
import {getChain} from 'dok-wallet-blockchain-networks/cryptoChain';

// The path react-native-paper/babel turns its import into.
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => {
    const TextInput = () => null;
    TextInput.Icon = () => null;
    return TextInput;
  },
);
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('components/SelectInput', () => 'SelectInput');
jest.mock('hooks/usePreventScreenshot', () => ({
  usePreventScreenshot: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({
  getChain: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  PrivateKeyList: [{label: 'Bitcoin', value: 'bitcoin'}],
}));

const TextInput = require('react-native-paper/lib/module/components/TextInput/TextInput');

const importKey = async (chain, key = '5Kkey', network = 'bitcoin') => {
  getChain.mockReturnValue(chain);
  const navigation = {navigate: jest.fn()};
  const screen = render(<ImportWalletByPrivateKey navigation={navigation} />);
  if (network) {
    await act(async () =>
      screen.root.findByType('SelectInput').props.setValue({value: network}),
    );
  }
  await act(async () =>
    screen.root.findByType(TextInput).props.onChangeText(key),
  );
  // The title says "Import" too; the button is the one that can be pressed.
  const button = screen.root
    .findAll(node => typeof node.props.onPress === 'function')
    .find(node => !node.props.disabled);
  await act(async () => button?.props.onPress());
  return {screen, navigation, button};
};

it('asks for the chosen network and shows why the key does not fit', async () => {
  const chain = {
    isValidPrivateKey: jest.fn(() => false),
    getPrivateKeyProblem: jest.fn(() => 'Choose Bitcoin Legacy.'),
  };
  const {screen, navigation} = await importKey(chain);
  const asked = {privateKey: '5Kkey', chain_name: 'bitcoin'};
  expect(chain.isValidPrivateKey).toHaveBeenCalledWith(asked);
  expect(chain.getPrivateKeyProblem).toHaveBeenCalledWith(asked);
  expect(texts(screen)).toContain('Choose Bitcoin Legacy.');
  expect(navigation.navigate).not.toHaveBeenCalled();
});

it('says "Invalid privateKey" on a network without such a reason', async () => {
  const {screen, navigation} = await importKey({
    isValidPrivateKey: async () => false,
  });
  expect(texts(screen)).toContain('Invalid privateKey');
  expect(navigation.navigate).not.toHaveBeenCalled();
});

it('goes on with a right key', async () => {
  const {navigation} = await importKey({isValidPrivateKey: () => true});
  expect(navigation.navigate).toHaveBeenCalledWith('CreateWallet', {
    privateKey: '5Kkey',
    chain_name: 'bitcoin',
  });
});

it('takes a key that was copied with a space or a line break', async () => {
  const {navigation} = await importKey(
    {isValidPrivateKey: ({privateKey}) => privateKey === '5Kkey'},
    ' 5Kkey \n',
  );
  expect(navigation.navigate).toHaveBeenCalledWith('CreateWallet', {
    privateKey: '5Kkey',
    chain_name: 'bitcoin',
  });
});

it.each([
  ['a network', ['5Kkey', null]],
  ['a key', [' \n']],
])('cannot be pressed without %s', async (_, args) => {
  const {button} = await importKey({isValidPrivateKey: () => true}, ...args);
  expect(button).toBeUndefined();
});
