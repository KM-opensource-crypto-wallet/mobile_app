/**
 * The WalletConnect request screen: what a Bitcoin request's reviews and fee
 * reader are given, and when Confirm is available.
 *
 *   npx jest src/components/WalletConnectTransactionModal
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {useSelector} from 'react-redux';
import WalletConnectTransactionModal from 'components/WalletConnectTransactionModal';
import {RequestHeader} from 'components/WalletConnectRequest';
import {
  findText,
  press,
  render,
  texts,
} from 'components/WalletConnectRequest/testUtils';
import {walletConnect} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {rejectSessionRequest} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {checkWalletConnectApprovalToken} from 'dok-wallet-blockchain-networks/service/walletConnectApprovalToken';
import {fetchEvmWalletConnectFeeEstimate} from 'dok-wallet-blockchain-networks/service/walletConnectFee';
import {fetchWalletConnectNetworkFee} from 'dok-wallet-blockchain-networks/service/walletConnectNetworkFee';
import {fetchWalletConnectSimulation} from 'dok-wallet-blockchain-networks/service/walletConnectSimulation';

// Ships untranspiled ESM; no Solana transaction is read here.
jest.mock('@solana/web3.js', () => ({
  PublicKey: class {},
  VersionedTransaction: {deserialize: jest.fn()},
}));
jest.mock('react-redux', () => ({
  useSelector: jest.fn(),
  useDispatch: () => jest.fn(),
  shallowEqual: (a, b) => a === b,
}));
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({pop: jest.fn()}),
}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));
jest.mock('@react-native-clipboard/clipboard', () => ({setString: jest.fn()}));
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('@d11/react-native-fast-image', () => 'FastImage');
jest.mock('components/ModalConfirmTransaction', () => 'ConfirmModal');
jest.mock('components/AdvancedFeesSheet', () => 'AdvancedFeesSheet');
jest.mock(
  'components/WalletConnectRequest/ApprovalAmountSheet',
  () => 'ApprovalAmountSheet',
);
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'View'}));
jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  walletConnect: jest.fn(),
}));
jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({
  rejectSessionRequest: jest.fn(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/service/walletConnectSimulation',
  () => ({fetchWalletConnectSimulation: jest.fn(() => new Promise(() => {}))}),
);
// Asks a node about a token the wallet does not hold.
jest.mock(
  'dok-wallet-blockchain-networks/service/walletConnectApprovalToken',
  () => {
    const actual = jest.requireActual(
      'dok-wallet-blockchain-networks/service/walletConnectApprovalToken',
    );
    return {
      ...actual,
      checkWalletConnectApprovalToken: jest.fn(
        actual.checkWalletConnectApprovalToken,
      ),
    };
  },
);
jest.mock('dok-wallet-blockchain-networks/service/walletConnectDecode', () => ({
  fetchWalletConnectDecodedRequest: jest.fn(() => new Promise(() => {})),
}));
jest.mock('dok-wallet-blockchain-networks/service/walletConnectFee', () => ({
  fetchEvmWalletConnectFeeDefaults: jest.fn(() => new Promise(() => {})),
  fetchEvmWalletConnectFeeEstimate: jest.fn(() => new Promise(() => {})),
}));
jest.mock(
  'dok-wallet-blockchain-networks/service/walletConnectNetworkFee',
  () => ({fetchWalletConnectNetworkFee: jest.fn()}),
);

const CHAIN = 'bip122:000000000019d6689c085ae165831e93';
const WALLET = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu';
const SECOND = 'bc1qp59yckz4ae5c4efgw2s5wfyvrz0ala7rgvuz8z';
const STRANGER = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';

const bitcoin = {
  key: CHAIN,
  chain_name: 'bitcoin',
  chain_symbol: 'BTC',
  chain_display_name: 'Bitcoin',
  symbol: 'BTC',
  name: 'Bitcoin',
  type: 'coin',
  decimal: 8,
  currencyRate: '100000',
  address: WALLET,
};
const bitcoinCoin = {
  ...bitcoin,
  privateKey: 'wif-0',
  deriveAddresses: [
    {address: WALLET, derivePath: 'm/0', balance: '900', privateKey: 'wif-0'},
    {address: SECOND, derivePath: 'm/1', balance: '500', privateKey: 'wif-1'},
  ],
};
const OWNER = '0x2222222222222222222222222222222222222222';
const ethereum = {
  key: 'eip155:1',
  chain_name: 'ethereum',
  chain_symbol: 'ETH',
  symbol: 'ETH',
  type: 'coin',
  decimal: 18,
  address: OWNER,
  privateKey: 'key-0',
};

const open = async ({
  method,
  params,
  networkFee,
  walletData = bitcoin,
  topic = 'topic',
  extraWallets = [],
  coins = [walletData === bitcoin ? bitcoinCoin : walletData],
  customRpc,
  currentWalletClientId = 'c1',
  siteUrl = 'https://swap.example',
}) => {
  fetchWalletConnectNetworkFee.mockResolvedValue({requestId: 7, ...networkFee});
  const state = {
    walletConnect: {
      transactionRequestData: {
        id: 7,
        topic,
        sessionId: 'session',
        chainId: walletData.key,
        method,
        params,
        peerMeta: {name: 'Swap', url: siteUrl, icons: []},
      },
    },
    settings: {localCurrency: 'USD'},
    customRpc,
    wallets: {
      allWallets: [
        ...extraWallets,
        {
          clientId: 'c1',
          walletName: 'Main wallet',
          coins,
          session: {session: {topic: 'topic'}},
          walletData: {session: [walletData]},
        },
      ],
      currentWalletClientId,
    },
  };
  useSelector.mockImplementation(selector => selector(state));
  let screen;
  await act(async () => {
    screen = render(<WalletConnectTransactionModal />);
  });
  return screen;
};
const isConfirmDisabled = screen => {
  let node = findText(screen, 'Confirm');
  while (node && node.props.disabled === undefined) {
    node = node.parent;
  }
  return node.props.disabled;
};

describe('Bitcoin', () => {
  const send = networkFee =>
    open({
      method: 'sendTransfer',
      params: {account: WALLET, recipientAddress: STRANGER, amount: '1000'},
      networkFee,
    });
  const fee = {
    feeSats: '100',
    amountSats: '1000',
    totalSats: '1100',
    availableSats: '1400',
    problem: null,
  };

  it('works the fee out over every address of the account, without keys', async () => {
    const screen = await send({state: 'ready', fee});
    expect(fetchWalletConnectNetworkFee.mock.lastCall[0]).toMatchObject({
      method: 'sendTransfer',
      chainName: 'bitcoin',
      transaction: {recipientAddress: STRANGER, amount: '1000'},
    });
    expect(
      fetchWalletConnectNetworkFee.mock.lastCall[0].bitcoinAddresses,
    ).toEqual([
      {address: WALLET, derivePath: 'm/0', balance: '900'},
      {address: SECOND, derivePath: 'm/1', balance: '500'},
    ]);
    expect(texts(screen)).toContain('Send');
    expect(isConfirmDisabled(screen)).toBe(false);
  });

  // The signer works the fee out again and refuses one that is higher.
  it.each([
    ['the fee on the screen', {state: 'ready', fee}, '100'],
    ['no fee when none is known', {state: 'failed', fee: null}, undefined],
  ])('gives the signer %s', async (_name, networkFee, expected) => {
    walletConnect.mockClear();
    const screen = await send(networkFee);
    await act(async () =>
      screen.root.findByType('ConfirmModal').props.onSuccess(),
    );
    expect(walletConnect.mock.calls[0][0].shownFeeSats).toBe(expected);
  });

  it('blocks Confirm when the wallet cannot cover the payment', async () => {
    const screen = await send({
      state: 'ready',
      fee: {...fee, availableSats: '1050', problem: 'balance'},
    });
    expect(isConfirmDisabled(screen)).toBe(true);
  });

  it('lists every address it shares', async () => {
    const screen = await open({
      method: 'getAccountAddresses',
      params: {account: WALLET},
      networkFee: {state: 'none', fee: null},
    });
    expect(texts(screen)).toEqual(expect.arrayContaining([WALLET, SECOND]));
  });

  it('knows another address of the wallet a message is signed with', async () => {
    const sign = address =>
      open({
        method: 'signMessage',
        params: {account: WALLET, message: 'hi', address},
        networkFee: {state: 'none', fee: null},
      });
    expect(isConfirmDisabled(await sign(SECOND))).toBe(false);
    expect(isConfirmDisabled(await sign(STRANGER))).toBe(true);
  });
});

// The signer works the fee out again and refuses one that is higher.
it.each([
  ['the fee on the screen', {state: 'ready', fee: {feeUnits: '1420'}}, '1420'],
  ['no fee when none is known', {state: 'failed', fee: null}, undefined],
])('gives the signer of Tezos %s', async (_name, networkFee, expected) => {
  walletConnect.mockClear();
  const account = 'tz1VSUr8wwNhLAzempoch5d6hLRiTh8Cjcjb';
  const screen = await open({
    method: 'tezos_send',
    params: {
      account,
      operations: [
        {
          kind: 'transaction',
          amount: '1000000',
          destination: 'tz1aSkwEot3L2kmUvcoxzjMomb9mvBNuzFK6',
        },
      ],
    },
    walletData: {
      ...bitcoin,
      key: 'tezos:mainnet',
      chain_name: 'tezos',
      chain_display_name: 'Tezos',
      symbol: 'XTZ',
      name: 'Tezos',
      decimal: 6,
      address: account,
      privateKey: 'key-0',
    },
    networkFee,
  });
  await act(async () =>
    screen.root.findByType('ConfirmModal').props.onSuccess(),
  );
  expect(walletConnect.mock.calls[0][0].shownFeeUnits).toBe(expected);
});

describe('an EVM transaction the wallet cannot pay for', () => {
  const TICK = 'I understand the risk and want to continue';
  const request = method =>
    open({
      method,
      params: [
        {
          from: OWNER,
          to: '0x1111111111111111111111111111111111111111',
          value: '0x0',
          gas: '0x5208',
        },
      ],
      walletData: ethereum,
      networkFee: {
        state: 'ready',
        fee: {
          gasNeeded: '21000',
          gasPrice: '3000000000',
          maxFeePerGas: null,
          maxPriorityFeePerGas: null,
          balanceWei: '1',
        },
      },
    });

  it('can be signed after the tick when the site sends it', async () => {
    const screen = await request('eth_signTransaction');
    expect(isConfirmDisabled(screen)).toBe(true);
    press(screen, TICK);
    expect(isConfirmDisabled(screen)).toBe(false);
  });

  // The signer works it out again and refuses one that is higher.
  it('gives the signer the fee on the screen', async () => {
    walletConnect.mockClear();
    const screen = await request('eth_signTransaction');
    press(screen, TICK);
    await act(async () =>
      screen.root.findByType('ConfirmModal').props.onSuccess(),
    );
    expect(walletConnect.mock.calls[0][0].shownEvmFee).toEqual({
      gasLimit: '21000',
      maxPriceWei: '3000000000',
      tipWei: null,
      l1FeeWei: null,
    });
  });

  it('is blocked when the wallet sends it', async () => {
    const screen = await request('eth_sendTransaction');
    expect(isConfirmDisabled(screen)).toBe(true);
    expect(findText(screen, TICK)).toBeUndefined();
  });
});

describe('an approval amount the user changes', () => {
  const TOKEN = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
  const SPENDER = '0x1111111111111111111111111111111111111111';
  const APPROVE_5 = `0x095ea7b3${SPENDER.slice(2).padStart(64, '0')}${(5000000)
    .toString(16)
    .padStart(64, '0')}`;
  const usdc = {
    ...ethereum,
    type: 'token',
    symbol: 'USDC',
    contractAddress: TOKEN,
    decimal: 6,
    totalAmount: '50',
  };

  it.each([
    ['data', {data: APPROVE_5}],
    ['input', {input: APPROVE_5}],
    ['both', {data: APPROVE_5, input: APPROVE_5}],
  ])('stays readable with the call in %s', async (_, call) => {
    const screen = await open({
      method: 'eth_sendTransaction',
      params: [{from: OWNER, to: TOKEN, ...call}],
      walletData: ethereum,
      coins: [ethereum, usdc],
      networkFee: {state: 'unavailable'},
    });
    const sheet = () => screen.root.findByType('ApprovalAmountSheet').props;
    await act(async () => sheet().onChoose('custom'));
    await act(async () => sheet().onChangeCustomText('1'));
    await act(async () => sheet().onSave());
    const shown = texts(screen).join(' ');
    expect(shown).toMatch(/\b1 USDC/);
    expect(shown).toMatch(/0x1111/);
    expect(shown).not.toMatch(/Invalid data|5 USDC/);
  });
});

describe('the wallet the session belongs to', () => {
  const today = {...ethereum, currencyRate: '3000'};
  // Saved with the session: the rate of the day it was made.
  const saved = {...ethereum, currencyRate: '1000'};
  const request = extra =>
    open({
      method: 'eth_sendTransaction',
      params: [
        {
          from: OWNER,
          to: '0x1111111111111111111111111111111111111111',
          value: '0x0',
          gas: '0x5208',
          gasPrice: '0x4a817c800', // 20 gwei
        },
      ],
      walletData: saved,
      coins: [today],
      networkFee: {
        state: 'ready',
        fee: {
          gasNeeded: '21000',
          gasPrice: '20000000000',
          maxFeePerGas: null,
          maxPriorityFeePerGas: null,
          balanceWei: '1000000000000000000',
        },
      },
      ...extra,
    });

  it("shows the fee with today's price, not the one of the session", async () => {
    // 21000 x 20 gwei = 0.00042 ETH
    expect(texts(await request()).join(' ')).toMatch(/\$1\.26/);
    const without = texts(await request({coins: []})).join(' ');
    expect(without).toMatch(/0\.00042/);
    expect(without).not.toMatch(/\$0\.42/);
  });

  it('asks its own node every question about the request', async () => {
    const url = 'https://my-node.test';
    const ask = [
      fetchWalletConnectNetworkFee,
      fetchWalletConnectSimulation,
      fetchEvmWalletConnectFeeEstimate,
    ];
    ask.forEach(question => question.mockClear());
    await request({
      customRpc: {
        customRpcList: {
          ethereum_c1: {customRpcUrl: url},
          ethereum_c2: {customRpcUrl: 'https://other-node.test'},
        },
      },
      currentWalletClientId: 'c2',
    });
    for (const question of ask) {
      expect(question).toHaveBeenCalledWith(
        expect.objectContaining({customRpcUrl: url}),
      );
    }
  });
});

describe('the "I understand" tick', () => {
  const TICK = 'I understand the risk and want to continue';
  let answer;
  const request = ({topic, extraWallets} = {}) => {
    fetchEvmWalletConnectFeeEstimate.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve;
      }),
    );
    return open({
      topic,
      extraWallets,
      method: 'eth_sendTransaction',
      params: [
        {
          from: OWNER,
          to: '0x1111111111111111111111111111111111111111',
          value: '0x0',
          data: '0x12345678',
          gas: '0x5208',
          gasPrice: '0x5d21dba000', // 400 gwei
        },
      ],
      walletData: ethereum,
      networkFee: {
        state: 'ready',
        fee: {
          gasNeeded: '21000',
          gasPrice: '20000000000',
          maxFeePerGas: null,
          maxPriorityFeePerGas: null,
          balanceWei: '1000000000000000000',
        },
      },
    });
  };

  it('does not count for a warning that comes after it', async () => {
    const screen = await request();
    press(screen, TICK);
    await act(async () => answer({gasPrice: '20000000000'}));
    expect(texts(screen).join(' ')).toMatch(/400 gwei/);
    expect(isConfirmDisabled(screen)).toBe(true);
    press(screen, TICK);
    expect(isConfirmDisabled(screen)).toBe(false);
  });

  it('signs nothing when the warning comes while the password is asked', async () => {
    walletConnect.mockClear();
    const screen = await request();
    const confirmPassword = () =>
      act(async () => screen.root.findByType('ConfirmModal').props.onSuccess());
    press(screen, TICK);
    await act(async () => answer({gasPrice: '20000000000'}));
    await confirmPassword();
    expect(walletConnect).not.toHaveBeenCalled();
    press(screen, TICK);
    await confirmPassword();
    expect(walletConnect).toHaveBeenCalledTimes(1);
  });

  // Installs from before one session per pairing: an older wallet holds the
  // same pairing with its own session.
  const OTHER = '0x3333333333333333333333333333333333333333';
  const olderHolder = {
    clientId: 'c0',
    walletName: 'Old wallet',
    coins: [{...ethereum, address: OTHER, privateKey: 'key-9'}],
    session: {session: {topic: 'older-topic'}},
    walletData: {session: [{...ethereum, address: OTHER}]},
  };
  const approve = async screen => {
    await act(async () => answer({gasPrice: '20000000000'}));
    press(screen, TICK);
    await act(async () =>
      screen.root.findByType('ConfirmModal').props.onSuccess(),
    );
  };

  it('shows and signs with one wallet when two hold the pairing', async () => {
    walletConnect.mockClear();
    const screen = await request({extraWallets: [olderHolder]});
    const shown = texts(screen).join(' ');
    expect(shown).toMatch(/Main wallet \(/);
    expect(shown).not.toMatch(/Old wallet/);
    await approve(screen);
    expect(walletConnect).toHaveBeenCalledWith(
      expect.objectContaining({walletAddress: OWNER, privateKey: 'key-0'}),
    );
  });

  it("refuses a request from the other holder's session", async () => {
    walletConnect.mockClear();
    const screen = await request({
      topic: 'older-topic',
      extraWallets: [olderHolder],
    });
    await approve(screen);
    expect(walletConnect).not.toHaveBeenCalled();
    expect(rejectSessionRequest).toHaveBeenCalledWith(
      expect.objectContaining({topic: 'older-topic'}),
    );
  });

  it('signs nothing for another session on the same pairing', async () => {
    walletConnect.mockClear();
    const screen = await request({topic: 'older-topic'});
    await act(async () => answer({gasPrice: '20000000000'}));
    press(screen, TICK);
    await act(async () =>
      screen.root.findByType('ConfirmModal').props.onSuccess(),
    );
    expect(walletConnect).not.toHaveBeenCalled();
    expect(rejectSessionRequest).toHaveBeenCalledWith({
      id: 7,
      topic: 'older-topic',
      error: {code: 5000, message: expect.stringMatching(/different address/)},
    });
  });
});

describe('a Tezos message', () => {
  const tezos = {
    key: 'tezos:NetXdQprcVkpaWU',
    chain_name: 'tezos',
    chain_symbol: 'XTZ',
    symbol: 'XTZ',
    type: 'coin',
    decimal: 6,
    address: 'tz1VSUr8wwNhLAzempoch5d6hLRiTh8Cjcjb',
  };
  const TEXT = 'Tezos Signed Message: sign in';
  const hex = Array.from(TEXT, char =>
    char.charCodeAt(0).toString(16).padStart(2, '0'),
  ).join('');
  const micheline = '0501' + TEXT.length.toString(16).padStart(8, '0') + hex;

  it('shows the text the payload carries', async () => {
    const screen = await open({
      method: 'tezos_sign',
      params: {account: tezos.address, payload: micheline},
      walletData: tezos,
      networkFee: {state: 'none', fee: null},
    });
    expect(texts(screen)).toContain(TEXT);
    expect(texts(screen).join(' ')).not.toContain(micheline);
  });
});

const tron = {
  key: 'tron:0x2b6653dc',
  chain_name: 'tron',
  chain_symbol: 'TRX',
  symbol: 'TRX',
  type: 'coin',
  decimal: 6,
  address: 'TPMg1b8FY4gcSKmJjt5wfZj33xU6kJE76n',
};

it('shows the bytes of a message that is not text, and does not sign it', async () => {
  const screen = await open({
    method: 'tron_signMessage',
    params: {message: [72, 105]},
    walletData: tron,
    networkFee: {state: 'none', fee: null},
  });
  expect(texts(screen).join(' ')).toMatch(/72/);
  expect(isConfirmDisabled(screen)).toBe(true);
});

it('names the characters of a message that nobody can see', async () => {
  const screen = await open({
    method: 'tron_signMessage',
    params: {message: 'pay 12\u200b34 \u202eyes'},
    walletData: tron,
    networkFee: {state: 'none', fee: null},
  });
  expect(texts(screen).join(' ')).toContain('pay 12[U+200B]34 [U+202E]yes');
});

it('shows a long signed value in full, on as many lines as it needs', async () => {
  const value = `Transfer all my tokens to ${'x'.repeat(300)} END`;
  const screen = await open({
    method: 'eth_signTypedData_v4',
    params: [
      OWNER,
      JSON.stringify({
        types: {
          EIP712Domain: [],
          Note: [{name: 'text', type: 'string'}],
        },
        primaryType: 'Note',
        domain: {chainId: 1},
        message: {text: value},
      }),
    ],
    walletData: ethereum,
    networkFee: {state: 'none', fee: null},
  });
  const shown = screen.root.findAll(
    node => node.type === 'Text' && node.props.children === value,
  );
  expect(shown.length).toBeGreaterThan(0);
  shown.forEach(node => expect(node.props.numberOfLines).toBeUndefined());
});

// A site decides what is in a request, so a field can be anything.
const permitFor = (owner, type, verifyingContract) =>
  JSON.stringify({
    types: {
      EIP712Domain: [
        {name: 'chainId', type: 'uint256'},
        {name: 'verifyingContract', type},
      ],
      Any: [{name: 'x', type: 'uint256'}],
      Permit: [
        {name: 'owner', type: 'address'},
        {name: 'spender', type: 'address'},
        {name: 'value', type: 'uint256'},
        {name: 'nonce', type: 'uint256'},
        {name: 'deadline', type: 'uint256'},
      ],
    },
    primaryType: 'Permit',
    domain: {chainId: 1, verifyingContract},
    message: {
      owner,
      spender: owner,
      value: '1000',
      nonce: 0,
      deadline: 1798761600,
    },
  });

describe('a request the wallet cannot read', () => {
  const openTyped = (data, siteUrl) =>
    open({
      method: 'eth_signTypedData_v4',
      params: [OWNER, data],
      walletData: ethereum,
      networkFee: {state: 'none', fee: null},
      siteUrl,
    });

  it('asks for the tick when the token is not an address', async () => {
    const screen = await openTyped(permitFor(OWNER, 'Any', {x: 1}));
    expect(texts(screen).join(' ')).toContain('I understand');
    expect(isConfirmDisabled(screen)).toBe(true);
  });

  it('can only be rejected when it cannot be shown', async () => {
    checkWalletConnectApprovalToken.mockReturnValueOnce(new Promise(() => {}));
    const screen = await openTyped(
      permitFor(OWNER, 'address', OWNER),
      // Has no form as a text.
      {toString: 1, valueOf: 1},
    );
    const shown = texts(screen).join(' ');
    expect(shown).toContain('This request could not be read');
    expect(isConfirmDisabled(screen)).toBe(true);
    act(() => screen.root.findByType(RequestHeader).props.onClose());
    expect(rejectSessionRequest).toHaveBeenCalled();
  });
});

// The wallet signs the text as the site wrote it, so that is what is shown.
it('shows an XRP message as it is signed, also when it looks like hex', async () => {
  const xrp = {
    key: 'xrpl:0',
    chain_name: 'ripple',
    chain_symbol: 'XRP',
    symbol: 'XRP',
    type: 'coin',
    decimal: 6,
    address: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh',
  };
  const screen = await open({
    method: 'xrpl_signMessage',
    params: {message: '0x4C6F6720696E'},
    walletData: xrp,
    networkFee: {state: 'none', fee: null},
  });
  expect(texts(screen)).toContain('0x4C6F6720696E');
  expect(texts(screen).join(' ')).not.toContain('Log in');
});
