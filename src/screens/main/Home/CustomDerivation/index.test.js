/**
 * Deleting addresses, and copying a private key.
 *
 *   npx jest src/screens/main/Home/CustomDerivation
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {useSelector} from 'react-redux';
import {
  findText,
  press,
  render,
} from 'components/WalletConnectRequest/testUtils';
import {
  deleteDeriveAddressInCurrentCoin,
  deleteMultipleDeriveAddressesInCurrentCoin,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {copyPrivateKey} from 'utils/copyPrivateKey';
import {CustomDerivation} from '.';

jest.mock('react-redux', () => ({
  useSelector: jest.fn(),
  useDispatch: () => jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({selectCurrentCoin: jest.fn()}),
);
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  addCustomDeriveAddress: jest.fn(),
  deleteDeriveAddressInCurrentCoin: jest.fn(),
  deleteMultipleDeriveAddressesInCurrentCoin: jest.fn(),
}));
jest.mock('hooks/usePreventScreenshot', () => ({
  usePreventScreenshot: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({bottom: 0}),
}));
jest.mock('react-native-vector-icons/Entypo', () => 'Dots');
jest.mock('@d11/react-native-fast-image', () => 'FastImage');
jest.mock('react-native-toast-message', () => ({show: jest.fn()}));
jest.mock('react-native-paper', () => ({TextInput: 'TextInput'}));
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('components/DokDropdown', () => 'DokDropdown');
jest.mock('components/Checkbox', () => 'Checkbox');
jest.mock('components/AddressTypeBadge', () => 'AddressTypeBadge');
jest.mock('components/DeriveAddressSheet', () => 'DeriveAddressSheet');
jest.mock('components/ModalConfirmTransaction', () => 'ConfirmModal');
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'View'}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('utils/copyPrivateKey', () => ({copyPrivateKey: jest.fn()}));

// The public example of BIP-84, without money.
const FIRST = {
  address: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu',
  derivePath: "m/84'/0'/0'/0/0",
};
const SECOND = {
  address: 'bc1qnjg0jd8228aq7egyzacy8cys3knf9xvrerkf9g',
  derivePath: "m/84'/0'/0'/0/1",
};
const TYPED = {
  address: 'bc1qp59yckz4ae5c4efgw2s5wfyvrz0ala7rgvuz8z',
  derivePath: "m/84'/0'/3'/0/0",
  isCustom: true,
};
const bitcoin = {
  chain_name: 'bitcoin',
  address: FIRST.address,
  extendedPublicKey:
    'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs',
  extendedPrivateKey:
    'zprvAdG4iTXWBoARxkkzNpNh8r6Qag3irQB8PzEMkAFeTRXxHpbF9z4QgEvBRmfvqWvGp42t42nvgGpNgYSJA9iefm1yYNZKEm7z6qUWCroSQnE',
};

const setOptions = jest.fn();
const open = coin => {
  useSelector.mockReturnValue(coin);
  return render(<CustomDerivation navigation={{setOptions}} />);
};
const headerButton = () => setOptions.mock.lastCall[0].headerRight();
const pressHeader = () => act(() => headerButton().props.onPress());
const confirm = screen =>
  act(() => screen.root.findByType('ConfirmModal').props.onSuccess());

beforeEach(() => jest.clearAllMocks());

it('offers no deleting when the wallet would list every address again', () => {
  open({...bitcoin, deriveAddresses: [FIRST, SECOND]});
  expect(headerButton()).toBeNull();
});

it('"Select All" takes only what stays away', () => {
  const screen = open({...bitcoin, deriveAddresses: [FIRST, SECOND, TYPED]});
  pressHeader();
  press(screen, 'Select All');
  // One tick for the whole list, one for the address that was typed in.
  const ticks = screen.root.findAllByType('Checkbox');
  expect(ticks.map(tick => tick.props.checked)).toEqual([true, true]);
  press(screen, 'Delete (1)');
  confirm(screen);
  expect(deleteMultipleDeriveAddressesInCurrentCoin).toHaveBeenCalledWith({
    addresses: [TYPED.address],
  });
});

it('still deletes addresses of other networks', () => {
  const screen = open({
    chain_name: 'ethereum',
    address: '0x1',
    deriveAddresses: ['0x1', '0x2', '0x3'].map(address => ({address})),
  });
  pressHeader();
  press(screen, 'Select All');
  press(screen, 'Delete (2)');
  confirm(screen);
  expect(deleteMultipleDeriveAddressesInCurrentCoin).toHaveBeenCalledWith({
    addresses: ['0x2', '0x3'],
  });
});

it('copies the key of an address that has none of its own', () => {
  const screen = open({...bitcoin, deriveAddresses: [FIRST, SECOND]});
  const [, dots] = screen.root
    .findAllByType('Dots')
    .map(({parent}) => parent)
    .map(node => {
      while (typeof node.props.onPress !== 'function') {
        node = node.parent;
      }
      return node;
    });
  act(() => dots.props.onPress());
  act(() =>
    screen.root
      .findByType('DeriveAddressSheet')
      .props.onItemPress('copy_private_key'),
  );
  confirm(screen);
  expect(copyPrivateKey).toHaveBeenCalledWith(
    'Kxpf5b8p3qX56DKEe5NqWbNUP9MnqoRFzZwHRtsFqhzuvUJsYZCy',
  );
  expect(deleteDeriveAddressInCurrentCoin).not.toHaveBeenCalled();
  expect(findText(screen, 'Select All')).toBeUndefined();
});
