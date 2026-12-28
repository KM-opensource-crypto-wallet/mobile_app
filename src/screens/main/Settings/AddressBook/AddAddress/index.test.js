/**
 * Editing a contact with a scan in between: the scanner comes back with values
 * of its own in place of the contact's.
 *
 *   npx jest src/screens/main/Settings/AddressBook/AddAddress
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {press, render, theme} from 'components/WalletConnectRequest/testUtils';
import {ThemeContext} from 'theme/ThemeContext';
import {updateAddressBook} from 'dok-wallet-blockchain-networks/redux/addressBook/addressBookSlice';
import AddAddress from 'screens/main/Settings/AddressBook/AddAddress';

const mockContact = {
  id: 'c1',
  name: 'Exchange',
  label: 'Work',
  memo: '111',
  address: 'rOld',
  chain_name: 'ripple',
  chain_display_name: 'Ripple',
  isEVM: false,
  wallets: ['open', 'hidden'],
};
const mockVisible = [{clientId: 'open', walletName: 'Open'}];
jest.mock('react-redux', () => ({
  useDispatch: () => () => {},
  useSelector: selector => selector(),
}));
jest.mock('uuid', () => ({v4: () => 'a new contact'}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectCurrentWallet: () => null,
    selectVisibleWallets: () => mockVisible,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/addressBook/addressBookSelector',
  () => ({getAddressBook: () => [mockContact]}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/addressBook/addressBookSlice',
  () => ({addAddressBook: jest.fn(), updateAddressBook: jest.fn()}),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors',
  () => ({getCustomRPCWithData: () => null, selectAllCustomRpc: () => []}),
);
jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({
  getChain: () => ({isValidAddress: async () => true}),
}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: 'ScrollView',
}));
jest.mock('components/SelectInput', () => 'SelectInput');
jest.mock('components/WalletsPicker', () => 'WalletsPicker');
jest.mock('components/Checkbox', () => 'Checkbox');

const navigation = {navigate: jest.fn(), pop: jest.fn(), setOptions: jest.fn()};
const page = params => <AddAddress navigation={navigation} route={{params}} />;
const edit = async (...codes) => {
  const form = render(page(mockContact));
  for (const code of codes) {
    await act(async () =>
      form.update(
        <ThemeContext.Provider value={{theme}}>
          {page(code)}
        </ThemeContext.Provider>,
      ),
    );
  }
  press(form, 'Save');
  // The form checks itself first.
  await act(() => new Promise(resolve => setTimeout(resolve)));
  return updateAddressBook.mock.lastCall?.[0];
};
beforeEach(() => jest.clearAllMocks());

it('a scan does not make a new contact of the one that is edited', async () => {
  expect(await edit({qrAddress: 'rNew', memo: '222'})).toEqual({
    ...mockContact,
    address: 'rNew',
    memo: '222',
  });
});

it('a tag does not stay for an address it did not come with', async () => {
  const saved = await edit(
    {qrAddress: 'rNew', memo: '222'},
    {qrAddress: 'rOther'},
  );
  expect(saved).toMatchObject({address: 'rOther', memo: ''});
});
