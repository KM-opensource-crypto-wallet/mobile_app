/**
 * The available amount fills the send form on Max, so it must pass the
 * form's own decimals check.
 *
 *   npx jest src/hooks/useAvailableAmount.test.js
 */
import {sumUtxoValues} from 'dok-wallet-blockchain-networks/helper';
import {getAvailableAmount} from 'hooks/useAvailableAmount';
import {validationSchemaSendFunds} from 'utils/validationSchema';

describe('getAvailableAmount', () => {
  it('gives an amount Max can send for manually selected coins', async () => {
    const selectedUTXOsValue = sumUtxoValues([
      {value: 10000 / 1e8},
      {value: 20000 / 1e8},
    ]);
    const available = getAvailableAmount({
      totalAmount: '0.5',
      selectedUTXOsValue,
      decimals: 8,
    });
    expect(available).toBe('0.0003');
    const schema = validationSchemaSendFunds({
      balanceAmount: available,
      decimals: 8,
    });
    await expect(
      schema.validate({toAddress: 'address', amount: available}),
    ).resolves.toBeTruthy();
  });

  it('cuts the amount to the coin decimals, never up', () => {
    expect(
      getAvailableAmount({
        selectedUTXOsValue: 0.0001 + 0.0002,
        decimals: 8,
      }),
    ).toBe('0.0003');
    expect(
      getAvailableAmount({
        totalAmount: '1.239',
        minimumBalance: '0.1',
        decimals: 2,
      }),
    ).toBe('1.13');
  });

  it('keeps the amount when the decimals are not known', () => {
    expect(getAvailableAmount({totalAmount: '1.239'})).toBe('1.239');
  });

  it('is 0 when the reserve is larger than the balance', () => {
    expect(
      getAvailableAmount({totalAmount: '1', minimumBalance: '2', decimals: 2}),
    ).toBe('0');
  });
});
