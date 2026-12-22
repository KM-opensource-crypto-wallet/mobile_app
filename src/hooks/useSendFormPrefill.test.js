/**
 * Prefilling a send form from a scanned code or a payment link: the amount is
 * cut to the coin's decimals, so the form shows what will be signed.
 *
 *   npx jest src/hooks/useSendFormPrefill.test.js
 */
import TestRenderer, {act} from 'react-test-renderer';
import {useFormik} from 'formik';
import useSendFormPrefill from 'hooks/useSendFormPrefill';

const renderPrefilled = (params, options) => {
  const ref = {current: null};
  const Form = () => {
    const formik = useFormik({
      initialValues: {toAddress: '', amount: '', currencyAmount: '', memo: ''},
      onSubmit: () => {},
    });
    useSendFormPrefill(formik, params, options);
    ref.current = formik;
    return null;
  };
  act(() => {
    TestRenderer.create(<Form />);
  });
  return ref;
};

describe('useSendFormPrefill', () => {
  it('cuts the amount to the coin decimals, never rounding up', () => {
    const zero = renderPrefilled(
      {address: 'addr', amount: '0.5'},
      {currencyRate: '2', decimals: 0},
    );
    expect(zero.current.values.amount).toBe('0');
    expect(zero.current.values.currencyAmount).toBe('0.00');

    const two = renderPrefilled(
      {address: 'addr', amount: '1.999'},
      {currencyRate: '1', decimals: '2'},
    );
    expect(two.current.values.amount).toBe('1.99');
    expect(two.current.values.toAddress).toBe('addr');
  });

  it('keeps an amount that fits, and the amount when decimals are unknown', () => {
    const fits = renderPrefilled(
      {address: 'addr', amount: '12.5'},
      {currencyRate: '1', decimals: 6},
    );
    expect(fits.current.values.amount).toBe('12.5');
    const unknown = renderPrefilled(
      {address: 'addr', amount: '1.23456'},
      {currencyRate: '1'},
    );
    expect(unknown.current.values.amount).toBe('1.23456');
  });

  it('does not touch the amount of a fixed-amount Lightning invoice', () => {
    // 2500u = 0.0025 BTC
    const invoice = renderPrefilled(
      {address: 'lnbc2500u1pvjluez', amount: '9'},
      {isLightning: true, currencyRate: '1', decimals: 0},
    );
    expect(invoice.current.values.amount).toBe('0.0025');
  });

  // Only the Max button makes a send follow the balance.
  it('is never Max', () => {
    const scanned = renderPrefilled(
      {address: 'addr', amount: '5'},
      {currencyRate: '1', decimals: 6},
    );
    expect(scanned.current.values.isMax).toBe(false);
  });
});
