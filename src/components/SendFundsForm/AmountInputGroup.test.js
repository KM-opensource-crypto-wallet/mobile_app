/**
 * `isMax` says the amount came from the Max button: only then may a send
 * follow the balance. Typing the same number is not Max.
 *
 *   npx jest src/components/SendFundsForm
 */
import React from 'react';
import {TouchableOpacity} from 'react-native';
import {TextInput} from 'react-native-paper';
import TestRenderer, {act} from 'react-test-renderer';
import {useFormik} from 'formik';
import AmountInputGroup from './AmountInputGroup';

jest.mock('theme/ThemeContext', () => {
  const {createContext} = require('react');
  return {ThemeContext: createContext({theme: {}})};
});
jest.mock('react-native-paper', () => ({TextInput: () => null}));

const coin = {currencyRate: '2', decimal: 6};

const renderForm = (formCoin = coin) => {
  const formikRef = {current: null};
  const Form = () => {
    const formik = useFormik({
      initialValues: {toAddress: 'addr', amount: '', currencyAmount: ''},
      onSubmit: () => {},
    });
    formikRef.current = formik;
    return (
      <AmountInputGroup
        formik={formik}
        coin={formCoin}
        localCurrency="USD"
        availableAmount="1.5"
        availableAmountCurrency="3.00"
      />
    );
  };
  let renderer;
  act(() => {
    renderer = TestRenderer.create(<Form />);
  });
  const run = action => act(async () => action(renderer.root));
  return {
    values: () => formikRef.current.values,
    pressMax: index =>
      run(root => root.findAllByType(TouchableOpacity)[index].props.onPress()),
    type: (index, text) =>
      run(root =>
        root.findAllByType(TextInput)[index].props.onChangeText(text),
      ),
  };
};

const CRYPTO = 0;
const FIAT = 1;

// The coin amount is what is sent: it must not stay from before.
it.each([[0], [undefined]])(
  'has no coin amount for a typed fiat amount without a rate (%s)',
  async currencyRate => {
    const form = renderForm({...coin, currencyRate});
    await form.type(CRYPTO, '1');
    await form.type(FIAT, '50');
    expect(form.values()).toMatchObject({amount: '', currencyAmount: '50'});
  },
);

describe('AmountInputGroup isMax', () => {
  it.each([
    ['crypto', CRYPTO],
    ['fiat', FIAT],
  ])('is set by the %s Max button and cleared by an edit', async (_, field) => {
    const form = renderForm();
    await form.pressMax(field);
    expect(form.values()).toMatchObject({amount: '1.5', isMax: true});
    await form.type(field, '1');
    expect(form.values().isMax).toBe(false);
  });

  it('is not set by typing the whole balance', async () => {
    const form = renderForm();
    await form.type(CRYPTO, '1.5');
    expect(form.values()).toMatchObject({amount: '1.5', isMax: false});
  });
});
