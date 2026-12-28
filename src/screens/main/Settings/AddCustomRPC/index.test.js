/**
 * Hidden wallets in the lists of own servers and contacts: not shown, and not
 * lost when a visible one is edited.
 *
 *   npx jest src/screens/main/Settings/AddCustomRPC
 */
import React from 'react';
import {FlatList, Text} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import {Formik} from 'formik';
import {customRpcSlice} from 'dok-wallet-blockchain-networks/redux/customRpc/customRpcSlice';
import CustomRPC from 'components/CustomRPC';
import AddCustomRPC from 'screens/main/Settings/AddCustomRPC';
import {showToast} from 'utils/toast';
import AddAddress from 'screens/main/Settings/AddressBook/AddAddress';

const mockDispatch = jest.fn();
let mockValidate;
const mockWallets = [
  {clientId: 'w1', walletName: 'One'},
  {clientId: 'w2', walletName: 'Two'},
];
const mockEntry = (walletClientId, customRpcUrl) => ({
  chain_name: 'ethereum',
  chain_display_name: 'Ethereum',
  customRpcUrl,
  walletClientId,
});
const mockSaved = {
  ethereum_w1: mockEntry('w1', 'https://one.example'),
  ethereum_w2: mockEntry('w2', 'https://two.example'),
  ethereum_hidden: mockEntry('hidden', 'https://hidden.example'),
};
const navigation = {
  setOptions: jest.fn(),
  pop: jest.fn(),
  goBack: jest.fn(),
  navigate: jest.fn(),
  isFocused: jest.fn(() => true),
};

jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch,
  useSelector: selector => selector(),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: jest.fn()}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/wallets/walletsSelector',
  () => ({
    selectVisibleWallets: () => mockWallets,
    selectCurrentWallet: () => mockWallets[0],
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors',
  () => ({
    selectAllCustomRpc: () => mockSaved,
    getCustomRPCWithData: () => null,
  }),
);
jest.mock('dok-wallet-blockchain-networks/helper', () => ({
  CustomRPCList: [],
  PrivateKeyList: [],
  isEqualArray: () => true,
  isEVMChain: name => name === 'ethereum',
  isMemoSupportChain: name => ['ripple', 'stellar'].includes(name),
  validateSupportedChain: () => true,
}));
jest.mock('dok-wallet-blockchain-networks/rpcUrls/rpcUrls', () => ({
  getRPCUrl: () => '',
}));
jest.mock('dok-wallet-blockchain-networks/service/rpcService', () => ({
  validateRpcUrl: (...args) => mockValidate(...args),
}));
jest.mock('dok-wallet-blockchain-networks/cryptoChain', () => ({
  getChain: () => ({isValidAddress: () => true}),
}));
jest.mock('react-native-popup-menu', () => ({
  Menu: 'Menu',
  MenuOption: 'MenuOption',
  MenuOptions: 'MenuOptions',
  MenuTrigger: 'MenuTrigger',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({bottom: 0}),
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('utils/dimensions', () => ({IS_ANDROID: false}));
jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/addressBook/addressBookSelector',
  () => ({getAddressBook: () => []}),
);
jest.mock('@d11/react-native-fast-image', () => 'FastImage');
jest.mock('react-native-vector-icons/Entypo', () => 'Icon');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('assets/chain_logo', () => ({chainLogoMap: {}}));
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'TextInput',
);
jest.mock('components/Checkbox', () => 'Checkbox');
jest.mock('components/SelectInput', () => 'SelectInput');
jest.mock('components/WalletsPicker', () => 'WalletsPicker');
jest.mock('react-native-keyboard-aware-scroll-view', () => ({
  KeyboardAwareScrollView: 'KeyboardAwareScrollView',
}));

let screen;
const render = async element => {
  await act(async () => {
    screen = TestRenderer.create(element);
  });
  return screen.root;
};
const submit = async (root, changed) => {
  const form = root.findByType(Formik);
  const values = {...form.props.initialValues, ...changed};
  await act(() => form.props.onSubmit(values));
  return mockDispatch.mock.lastCall[0];
};

beforeEach(() => {
  jest.clearAllMocks();
  mockValidate = async () => ({isValid: true});
});
afterEach(() => act(() => screen.unmount()));

it('the list of servers does not show those of hidden wallets', async () => {
  const root = await render(<CustomRPC />);
  expect(
    root.findByType(FlatList).props.data.map(item => item.customRpcUrl),
  ).toEqual(['https://one.example', 'https://two.example']);
});

it('editing one server leaves those of other wallets alone', async () => {
  const root = await render(
    <AddCustomRPC
      navigation={navigation}
      route={{
        params: {
          chain_name: 'ethereum',
          chain_display_name: 'Ethereum',
          customRpcUrl: 'https://one.example',
          wallets: ['w1'],
        },
      }}
    />,
  );
  const action = await submit(root, {
    networkInput: {value: 'ethereum', label: 'Ethereum'},
    customRpcUrl: 'https://new.example',
  });
  const {customRpcList} = customRpcSlice.reducer(
    {customRpcList: mockSaved},
    action,
  );
  expect(
    Object.fromEntries(
      Object.entries(customRpcList).map(([key, item]) => [
        key,
        item.customRpcUrl,
      ]),
    ),
  ).toEqual({
    ethereum_w1: 'https://new.example',
    ethereum_w2: 'https://two.example',
    ethereum_hidden: 'https://hidden.example',
  });
});

it('a hidden wallet that uses a contact keeps it when the contact is edited', async () => {
  const root = await render(
    <AddAddress
      navigation={navigation}
      route={{
        params: {
          id: 'c1',
          name: 'Ann',
          chain_name: 'ethereum',
          chain_display_name: 'Ethereum',
          address: '0x1111111111111111111111111111111111111111',
          wallets: ['w1', 'hidden'],
        },
      }}
    />,
  );
  const {initialValues} = root.findByType(Formik).props;
  expect(
    initialValues.wallets.map(item => [item.clientId, item.isSelected]),
  ).toEqual([
    ['w1', true],
    ['w2', false],
  ]);
  const {payload} = await submit(root, {
    name: 'Anna',
    networkInput: {value: 'ethereum', label: 'Ethereum'},
  });
  expect(payload).toMatchObject({id: 'c1', name: 'Anna'});
  expect(payload.wallets).toEqual(['w1', 'hidden']);
});

it('a code scanned while a contact is edited changes only its address', async () => {
  const contact = {
    id: 'c1',
    name: 'Ann',
    label: 'friend',
    chain_name: 'ethereum',
    chain_display_name: 'Ethereum',
    address: '0x1111111111111111111111111111111111111111',
    wallets: ['w1', 'hidden'],
  };
  const root = await render(
    <AddAddress navigation={navigation} route={{params: contact}} />,
  );
  const qrAddress = '0x2222222222222222222222222222222222222222';
  // The scanner comes back with values of its own only.
  await act(async () =>
    screen.update(
      <AddAddress
        navigation={navigation}
        route={{params: {showModal: false, qrAddress}}}
      />,
    ),
  );
  const form = root.findByType(Formik).props.innerRef.current;
  expect(form.values.address).toBe(qrAddress);
  await act(() => root.findByType(Formik).props.onSubmit(form.values));
  expect(mockDispatch.mock.lastCall[0]).toMatchObject({
    type: expect.stringContaining('update'),
    payload: {
      id: 'c1',
      name: 'Ann',
      label: 'friend',
      address: qrAddress,
      wallets: ['w1', 'hidden'],
    },
  });
});

describe('the memo of a contact', () => {
  const RIPPLE = {value: 'ripple', label: 'Ripple'};
  const contact = {
    id: 'c1',
    name: 'Exchange',
    label: '',
    isEVM: false,
    chain_name: 'ripple',
    chain_display_name: 'Ripple',
    address: 'rEx',
    memo: '12345',
    wallets: ['w1'],
  };
  const formOf = root => root.findByType(Formik).props.innerRef.current;
  const open = params =>
    render(<AddAddress navigation={navigation} route={{params}} />);
  const change = (root, fields) =>
    act(async () => {
      await formOf(root).setValues(prev => ({...prev, ...fields}));
    });
  // The scanner comes back with values of its own only.
  const scan = params =>
    act(async () =>
      screen.update(<AddAddress navigation={navigation} route={{params}} />),
    );
  const save = root => submit(root, formOf(root).values);
  const hasMemoField = root =>
    root
      .findAllByType('TextInput')
      .some(({props}) => /memo/i.test(props.label || ''));

  it('is saved with the scanned address', async () => {
    const root = await open({});
    await scan({qrAddress: 'rEx', memo: '12345', newDateToString: '1'});
    expect(hasMemoField(root)).toBe(false);
    await change(root, {name: 'Exchange', networkInput: RIPPLE});
    expect(hasMemoField(root)).toBe(true);
    expect((await save(root)).payload).toMatchObject({
      address: 'rEx',
      memo: '12345',
    });
  });

  it('goes with another address, scanned or typed', async () => {
    const root = await open(contact);
    expect(formOf(root).values.memo).toBe('12345');
    await scan({qrAddress: 'rOther', newDateToString: '1'});
    expect(formOf(root).values).toMatchObject({address: 'rOther', memo: ''});
    await scan({qrAddress: 'rEx', memo: '777', newDateToString: '2'});
    expect(formOf(root).values).toMatchObject({address: 'rEx', memo: '777'});
    await change(root, {address: 'rTyped'});
    expect(formOf(root).values.memo).toBe('');
    // The same code once more.
    await scan({qrAddress: 'rEx', memo: '777', newDateToString: '3'});
    expect(formOf(root).values).toMatchObject({address: 'rEx', memo: '777'});
    // Another code of that exchange, without a tag.
    await scan({qrAddress: 'rEx', newDateToString: '4'});
    expect(formOf(root).values).toMatchObject({address: 'rEx', memo: ''});
  });

  // Otherwise "Save" stays off without a reason.
  it('says at once what is wrong with a scanned one', async () => {
    const root = await open({});
    await scan({qrAddress: 'rEx', memo: 'text', newDateToString: '1'});
    await change(root, {name: 'Exchange', networkInput: RIPPLE});
    expect(formOf(root).isValid).toBe(false);
    const texts = root.findAllByType(Text).map(({props}) => props.children);
    expect(texts).toContain(
      'The destination tag must be a whole number from 0 to 4294967295.',
    );
  });

  it('stops no contact on a network without memos', async () => {
    const root = await open({});
    await scan({qrAddress: '0x1', memo: 'x'.repeat(201), newDateToString: '1'});
    await change(root, {
      name: 'Exchange',
      networkInput: {value: 'ethereum', label: 'Ethereum'},
    });
    expect(formOf(root).isValid).toBe(true);
  });

  it('can be saved for XRP, whose key cannot be imported', async () => {
    const root = await open({});
    const networks = root
      .findByType('SelectInput')
      .props.listData.map(({value}) => value);
    expect(networks).toEqual(
      expect.arrayContaining(['ripple', 'thorchain', 'cardano', 'robinhood']),
    );
  });

  it('is not kept for a network that has none', async () => {
    const root = await open(contact);
    await change(root, {networkInput: {value: 'ethereum', label: 'Ethereum'}});
    expect(hasMemoField(root)).toBe(false);
    expect((await save(root)).payload.memo).toBe('');
  });

  it('can be changed alone, and must be a tag for XRP', async () => {
    const root = await open(contact);
    const errorsWith = async memo => {
      await change(root, {memo});
      return formOf(root).validateForm();
    };
    expect(await errorsWith('12345')).toHaveProperty('customField');
    expect(await errorsWith('999')).not.toHaveProperty('customField');
    expect(await errorsWith('abc')).toHaveProperty('memo');
    await change(root, {networkInput: {value: 'stellar', label: 'Stellar'}});
    expect(await errorsWith('abc')).not.toHaveProperty('memo');
  });
});

describe('saving a server', () => {
  const SERVER = {
    networkInput: {value: 'ethereum', label: 'Ethereum'},
    customRpcUrl: 'https://new.example',
  };
  const open = () =>
    render(<AddCustomRPC navigation={navigation} route={{params: {}}} />);
  const press = (root, values = SERVER) => {
    const form = root.findByType(Formik);
    return form.props.onSubmit({...form.props.initialValues, ...values});
  };

  it('saves once and closes one page after two taps', async () => {
    const root = await open();
    await act(() => Promise.all([press(root), press(root)]));
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(navigation.pop).toHaveBeenCalledTimes(1);
  });

  it('closes no other page when the user already went back', async () => {
    const root = await open();
    navigation.isFocused.mockReturnValueOnce(false);
    await act(() => press(root));
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(navigation.pop).not.toHaveBeenCalled();
  });

  it.each([
    ['refused', async () => ({isValid: false, error: 'Wrong network'})],
    [
      'not checked',
      async () => {
        throw new Error('offline');
      },
    ],
  ])('says why when it was %s, and can be tried again', async (_, check) => {
    const root = await open();
    mockValidate = check;
    await act(() => press(root));
    expect(showToast.mock.lastCall[0].type).toBe('errorToast');
    expect(navigation.pop).not.toHaveBeenCalled();
    mockValidate = async () => ({isValid: true});
    await act(() => press(root));
    expect(navigation.pop).toHaveBeenCalledTimes(1);
  });
});
