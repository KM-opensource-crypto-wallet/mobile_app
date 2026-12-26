/**
 * Advanced on the WalletConnect request screen: the sheet's state, seeded
 * from the network, saved only on Save.
 *
 *   npx jest src/components/WalletConnectRequest
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {fetchEvmWalletConnectFeeDefaults} from 'dok-wallet-blockchain-networks/service/walletConnectFee';
import {buildEvmWalletConnectTx} from 'dok-wallet-blockchain-networks/helper/evmTxReview';
import useWalletConnectFeeSettings from 'components/WalletConnectRequest/useWalletConnectFeeSettings';
import {render} from 'components/WalletConnectRequest/testUtils';

jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('dok-wallet-blockchain-networks/service/walletConnectFee', () => ({
  fetchEvmWalletConnectFeeDefaults: jest.fn(),
}));

const GWEI = 1000000000n;
const tx = buildEvmWalletConnectTx(
  {
    from: '0x2222222222222222222222222222222222222222',
    to: '0x1111111111111111111111111111111111111111',
    data: '0x',
    value: '0x1',
  },
  {chainId: 'eip155:1'},
);
const DEFAULTS = {
  gasLimit: '21000',
  gasPrice: (20n * GWEI).toString(),
  maxFeePerGas: (30n * GWEI).toString(),
  maxPriorityFeePerGas: (2n * GWEI).toString(),
  nonce: '4',
};

let latest;
const Probe = props => {
  latest = useWalletConnectFeeSettings(props);
  return null;
};
const mount = async (props = {}) => {
  render(
    <Probe requestId={7} tx={tx} chainName="ethereum" enabled {...props} />,
  );
  await act(async () => {});
};

describe('useWalletConnectFeeSettings', () => {
  beforeEach(() => {
    fetchEvmWalletConnectFeeDefaults.mockResolvedValue(DEFAULTS);
  });

  it('seeds the sheet from the network', async () => {
    await mount();
    expect(fetchEvmWalletConnectFeeDefaults).toHaveBeenCalledWith({
      chain_name: 'ethereum',
      tx,
    });
    expect(latest.sheetProps).toMatchObject({
      feesOptions: [{title: 'Recommended', gasPrice: '30'}],
      selectedFeesType: 'recommended',
      isEip1559: true,
      noncePlaceholder: '4',
      gasLimitPlaceholder: '21000',
      showGasLimit: true,
      doneLabel: 'Save',
      customFeesError: null,
    });
    expect(latest.saved).toBeNull();
  });

  it("offers the site's own nonce, which is used when the field stays empty", async () => {
    await mount({tx: {...tx, nonce: '0x9'}});
    expect(latest.sheetProps.noncePlaceholder).toBe('9');
  });

  it('starts Custom from Recommended and saves the overrides on Save', async () => {
    await mount();
    act(() => latest.sheetProps.onSelectFeesType('custom'));
    expect(latest.sheetProps.customFees).toBe('30');
    expect(latest.sheetProps.customPriorityFee).toBe('2');
    act(() => latest.sheetProps.onChangeCustomFees('40'));
    act(() => latest.sheetProps.onChangeCustomNonce('9a'));
    expect(latest.sheetProps.customNonce).toBe('9');
    expect(latest.saved).toBeNull();
    act(() => latest.sheetProps.onDone());
    expect(latest.saved).toMatchObject({
      overrides: {
        maxFeePerGas: '0x' + (40n * GWEI).toString(16),
        maxPriorityFeePerGas: '0x' + (2n * GWEI).toString(16),
        nonce: '0x9',
      },
      maxFeeWei: 21000n * 40n * GWEI,
    });
  });

  it('drops what was typed but not saved when the sheet opens again', async () => {
    await mount();
    act(() => latest.sheetProps.onChangeCustomGasLimit('60000'));
    act(() => latest.sheetProps.onDone());
    act(() => latest.sheetProps.onChangeCustomGasLimit('70000'));
    act(() => latest.open());
    expect(latest.sheetProps.customGasLimit).toBe('60000');
    expect(latest.saved.overrides).toEqual({gasLimit: '0xea60'});
  });

  it('shows the error and saves nothing invalid', async () => {
    await mount();
    act(() => latest.sheetProps.onChangeCustomGasLimit('100'));
    expect(latest.sheetProps.customFeesError).toBe(
      'Gas limit must be between 21,000 and 30,000,000',
    );
  });

  it('asks nothing for a request that cannot take fee settings', async () => {
    fetchEvmWalletConnectFeeDefaults.mockClear();
    await mount({enabled: false});
    expect(fetchEvmWalletConnectFeeDefaults).not.toHaveBeenCalled();
    expect(latest.saved).toBeNull();
  });
});
