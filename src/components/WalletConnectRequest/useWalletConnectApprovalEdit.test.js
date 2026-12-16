/**
 * The approval amount on the WalletConnect request screen: offered only for an
 * editable approval of a fungible token, kept only on Save, and the request
 * as it will be signed.
 *
 *   npx jest src/components/WalletConnectRequest
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {ethers} from 'ethers';
import {utils as tronUtils} from 'tronweb';
import {checkWalletConnectApprovalToken} from 'dok-wallet-blockchain-networks/service/walletConnectApprovalToken';
import useWalletConnectApprovalEdit from 'components/WalletConnectRequest/useWalletConnectApprovalEdit';
import {render} from 'components/WalletConnectRequest/testUtils';

jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock(
  'dok-wallet-blockchain-networks/service/walletConnectApprovalToken',
  () => ({checkWalletConnectApprovalToken: jest.fn()}),
);

const FROM = '0x2222222222222222222222222222222222222222';
const TOKEN = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
const SPENDER = '0x000000000022D473030F116dDEE9F6B43aC78BA3';
const erc20 = new ethers.Interface([
  'function approve(address spender, uint256 amount)',
]);
const approveParams = amount => ({
  from: FROM,
  to: TOKEN,
  data: erc20.encodeFunctionData('approve', [SPENDER, amount]),
  value: '0x0',
});
const evmRequest = amount => ({
  method: 'eth_sendTransaction',
  tx: approveParams(amount),
});
const USDT = {
  fungible: true,
  known: true,
  decimals: 6,
  symbol: 'USDT',
  balance: '12.5',
};
const coins = [{type: 'token', chain_name: 'ethereum', contractAddress: TOKEN}];

let latest;
const Probe = props => {
  latest = useWalletConnectApprovalEdit(props);
  return null;
};
const mount = async (request, chainName = 'ethereum') => {
  render(
    <Probe
      requestId={7}
      request={request}
      chainName={chainName}
      coins={coins}
    />,
  );
  await act(async () => {});
};
const typeCustom = text => {
  act(() => latest.open());
  act(() => latest.sheetProps.onChoose('custom'));
  act(() => latest.sheetProps.onChangeCustomText(text));
};

describe('useWalletConnectApprovalEdit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    checkWalletConnectApprovalToken.mockResolvedValue(USDT);
  });

  it('offers an edit for an approve of a fungible token', async () => {
    await mount(evmRequest(ethers.MaxUint256));
    expect(checkWalletConnectApprovalToken).toHaveBeenCalledWith({
      editable: expect.objectContaining({kind: 'evmApprove', token: TOKEN}),
      chainName: 'ethereum',
      coins,
    });
    expect(latest.offered).toBe(true);
    expect(latest.viewInput).toEqual({
      offered: true,
      edited: false,
      token: {contract: TOKEN, symbol: 'USDT', decimals: 6},
    });
    expect(latest.sheetProps).toMatchObject({
      siteAmount: 'Unlimited',
      symbol: 'USDT',
      balance: '12.5',
      choice: 'site',
      isSignature: false,
    });
    expect(latest.edited).toBeNull();
    expect(latest.approvalAmount).toBeUndefined();
  });

  it('shows a bounded site amount in token units', async () => {
    await mount(evmRequest(2500000n));
    expect(latest.sheetProps.siteAmount).toBe('2.5 USDT');
  });

  it('offers nothing for a request that is not an approval', async () => {
    await mount({
      method: 'eth_sendTransaction',
      tx: {...approveParams(5n), data: '0x'},
    });
    expect(latest.offered).toBe(false);
    expect(latest.viewInput).toBeNull();
    expect(checkWalletConnectApprovalToken).not.toHaveBeenCalled();
  });

  it('offers nothing when the token is not a fungible token', async () => {
    checkWalletConnectApprovalToken.mockResolvedValue({fungible: false});
    await mount(evmRequest(ethers.MaxUint256));
    expect(latest.offered).toBe(false);
    expect(latest.viewInput).toBeNull();
  });

  it('checks a custom amount as it is typed', async () => {
    await mount(evmRequest(ethers.MaxUint256));
    typeCustom('');
    expect(latest.sheetProps.error).toBe('Enter an amount.');
    act(() => latest.sheetProps.onChangeCustomText('1.1234567'));
    expect(latest.sheetProps.error).toBe(
      'This token has at most 6 decimal places.',
    );
    act(() => latest.sheetProps.onChangeCustomText('5'));
    expect(latest.sheetProps.error).toBeNull();
  });

  it('keeps only digits and one decimal mark in the input', async () => {
    await mount(evmRequest(ethers.MaxUint256));
    typeCustom('1,5');
    expect(latest.sheetProps.customText).toBe('1.5');
    act(() => latest.sheetProps.onChangeCustomText('a 2b'));
    expect(latest.sheetProps.customText).toBe('2');
  });

  it('changes the request only on Save', async () => {
    await mount(evmRequest(ethers.MaxUint256));
    typeCustom('5');
    expect(latest.approvalAmount).toBeUndefined();
    act(() => latest.sheetProps.onSave());
    expect(latest.approvalAmount).toBe('5000000');
    expect(latest.edited).toEqual(approveParams(5000000n));
    expect(latest.viewInput.edited).toBe(true);
  });

  it('reopens on the saved amount, and the site amount undoes it', async () => {
    await mount(evmRequest(ethers.MaxUint256));
    typeCustom('5');
    act(() => latest.sheetProps.onSave());
    act(() => latest.open());
    expect(latest.sheetProps).toMatchObject({
      choice: 'custom',
      customText: '5',
    });
    act(() => latest.sheetProps.onChoose('site'));
    act(() => latest.sheetProps.onSave());
    expect(latest.approvalAmount).toBeUndefined();
    expect(latest.edited).toBeNull();
  });

  it("does not count the site's own amount typed as custom as an edit", async () => {
    await mount(evmRequest(5000000n));
    typeCustom('5');
    act(() => latest.sheetProps.onSave());
    expect(latest.approvalAmount).toBeUndefined();
    expect(latest.edited).toBeNull();
  });

  it('edits a Permit signature, with the note for signatures', async () => {
    const permit = {
      types: {
        EIP712Domain: [{name: 'verifyingContract', type: 'address'}],
        Permit: [
          {name: 'owner', type: 'address'},
          {name: 'spender', type: 'address'},
          {name: 'value', type: 'uint256'},
        ],
      },
      primaryType: 'Permit',
      domain: {verifyingContract: TOKEN},
      message: {owner: FROM, spender: SPENDER, value: '1000000000'},
    };
    await mount({
      method: 'eth_signTypedData_v4',
      signTypeData: JSON.stringify(permit),
    });
    expect(latest.sheetProps).toMatchObject({
      siteAmount: '1000 USDT',
      isSignature: true,
    });
    typeCustom('5');
    act(() => latest.sheetProps.onSave());
    expect(JSON.parse(latest.edited).message.value).toBe('5000000');
  });

  describe('Tron', () => {
    const word = amount => amount.toString(16).padStart(64, '0');
    const tronTx = amount => {
      const tx = {
        visible: true,
        raw_data: {
          contract: [
            {
              type: 'TriggerSmartContract',
              parameter: {
                type_url: 'type.googleapis.com/protocol.TriggerSmartContract',
                value: {
                  owner_address: 'TJCo98saj6WND61g1uuKwJ9GMWMT9WkJFo',
                  contract_address: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
                  data: `095ea7b3${'0'.repeat(24)}${'ad'.repeat(20)}${word(
                    amount,
                  )}`,
                },
              },
            },
          ],
          ref_block_bytes: '4a1b',
          ref_block_hash: '0123456789abcdef',
          expiration: 1900000060000,
          fee_limit: 100000000,
          timestamp: 1900000000000,
        },
      };
      const pb = tronUtils.transaction.txJsonToPb(tx);
      return {
        ...tx,
        raw_data_hex: tronUtils.transaction.txPbToRawDataHex(pb),
        txID: tronUtils.transaction.txPbToTxID(pb).replace(/^0x/, ''),
      };
    };

    it('gives the edited transaction a matching hex and txID', async () => {
      await mount(
        {method: 'tron_signTransaction', tronTx: tronTx(2n ** 256n - 1n)},
        'tron',
      );
      expect(latest.offered).toBe(true);
      typeCustom('5');
      act(() => latest.sheetProps.onSave());
      expect(latest.edited).toEqual(tronTx(5000000n));
    });

    it('offers nothing for a transaction whose JSON does not match its hex', async () => {
      const tx = tronTx(2n ** 256n - 1n);
      await mount(
        {
          method: 'tron_signTransaction',
          tronTx: {...tx, raw_data: {...tx.raw_data, fee_limit: 5}},
        },
        'tron',
      );
      expect(latest.offered).toBe(false);
      expect(checkWalletConnectApprovalToken).not.toHaveBeenCalled();
    });
  });
});
