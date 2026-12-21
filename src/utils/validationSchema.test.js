/**
 * The send form refuses an amount with more decimals than the coin has: the
 * smallest-unit conversion would round it, so the amount signed would differ
 * from the amount shown.
 *
 *   npx jest src/utils/validationSchema.test.js
 */
import {
  validationSchemaSchedulePayment,
  validationSchemaSendFunds,
} from 'utils/validationSchema';

const values = amount => ({toAddress: 'addr', amount, memo: ''});

const amountError = async (schema, amount) => {
  try {
    await schema.validateAt('amount', values(amount));
    return null;
  } catch (e) {
    return e.message;
  }
};

describe('validationSchemaSendFunds decimals', () => {
  it('refuses more decimals than the coin has', async () => {
    const zero = validationSchemaSendFunds({balanceAmount: '10', decimals: 0});
    expect(await amountError(zero, '0.5')).toBe('Whole numbers only');
    const one = validationSchemaSendFunds({balanceAmount: '10', decimals: 1});
    expect(await amountError(one, '0.05')).toBe('Up to 1 decimal');
    const six = validationSchemaSendFunds({balanceAmount: '10', decimals: 6});
    expect(await amountError(six, '1.0000001')).toBe('Up to 6 decimals');
  });

  it('accepts an amount that fits the coin', async () => {
    const six = validationSchemaSendFunds({balanceAmount: '10', decimals: 6});
    expect(await amountError(six, '1.000001')).toBeNull();
    expect(await amountError(six, '1.500000')).toBeNull();
    const zero = validationSchemaSendFunds({balanceAmount: '10', decimals: 0});
    expect(await amountError(zero, '3')).toBeNull();
  });

  it('does not check decimals when the coin has none set', async () => {
    const schema = validationSchemaSendFunds({balanceAmount: '10'});
    expect(await amountError(schema, '0.123456789123')).toBeNull();
  });

  it('applies to scheduled payments too', async () => {
    const schema = validationSchemaSchedulePayment({
      balanceAmount: '10',
      decimals: 2,
    });
    expect(await amountError(schema, '1.234')).toBe('Up to 2 decimals');
  });
});
