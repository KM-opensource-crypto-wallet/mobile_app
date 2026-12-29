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

// A form that stays open. Async: formik validates after each change.
const open = async (params, options, startValues) => {
  const ref = {current: null};
  const Form = ({currencyRate, ...props}) => {
    const formik = useFormik({
      initialValues: {
        toAddress: '',
        amount: '',
        currencyAmount: '',
        memo: '',
        ...startValues,
      },
      onSubmit: () => {},
    });
    ref.pickContact = useSendFormPrefill(formik, props.params, {
      currencyRate,
      decimals: 8,
      isMemoSupported: true,
      ...options,
    });
    ref.current = formik;
    return null;
  };
  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(<Form params={params} currencyRate="2" />);
  });
  const change = fields =>
    act(async () => {
      ref.current.setValues(prev => ({...prev, ...fields}));
    });
  // What a test does not change stays: a new rate brings no older code back.
  let shown = {params, currencyRate: '2'};
  const rerender = props => {
    shown = {...shown, ...props};
    renderer.update(<Form {...shown} />);
  };
  const update = props => act(async () => rerender(props));
  const setRate = currencyRate => update({currencyRate});
  // Both in one render, like a price refresh that comes with a key press.
  const changeWithRate = (fields, currencyRate) =>
    act(async () => {
      ref.current.setValues(prev => ({...prev, ...fields}));
      rerender({currencyRate});
    });
  const scan = next => update({params: next});
  const pick = contact => act(async () => ref.pickContact(contact));
  return {ref, change, changeWithRate, setRate, scan, pick};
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

  // Prices refresh while the form is open.
  describe('a new rate', () => {
    it('keeps what the user changed after the scan', async () => {
      const {ref, change, setRate} = await open({
        address: 'scanned',
        amount: '5',
      });
      await change({toAddress: 'typed', amount: '7', currencyAmount: '14.00'});
      await setRate('3');
      expect(ref.current.values).toMatchObject({
        toAddress: 'typed',
        amount: '7',
        currencyAmount: '14.00',
      });
    });

    it('keeps Max, and updates the value of the scanned amount', async () => {
      const {ref, change, setRate} = await open({
        address: 'scanned',
        amount: '5',
      });
      expect(ref.current.values.currencyAmount).toBe('10.00');
      await change({isMax: true});
      await setRate('3');
      expect(ref.current.values).toMatchObject({
        amount: '5',
        currencyAmount: '15.00',
        isMax: true,
      });
    });

    it('updates the value of Max, also when it is not the scanned amount', async () => {
      for (const params of [{address: 'scanned', amount: '5'}, {}]) {
        const {ref, change, setRate} = await open(params);
        await change({amount: '10', currencyAmount: '20.00', isMax: true});
        await setRate('3');
        expect(ref.current.values).toMatchObject({
          amount: '10',
          currencyAmount: '30.00',
          isMax: true,
        });
      }
    });

    it('still updates the scanned amount after a code without an amount', async () => {
      const form = await open({address: 'addr', amount: '5'});
      await form.scan({address: 'other'});
      await form.setRate('3');
      expect(form.ref.current.values).toMatchObject({
        toAddress: 'other',
        amount: '5',
        currencyAmount: '15.00',
      });
    });

    it('updates the value of a typed fixed-amount invoice', async () => {
      const {ref, change, setRate} = await open({}, {isLightning: true});
      // 1500u = 0.0015 BTC
      await change({
        toAddress: 'lnbc1500u1pvjluez',
        amount: '0.0015',
        currencyAmount: '0.00',
      });
      await setRate('90000');
      expect(ref.current.values).toMatchObject({
        amount: '0.0015',
        currencyAmount: '135.00',
      });
    });
  });

  // The screen then says "Its amount was not filled in": an amount that is
  // still in the form was meant for another recipient.
  describe('a code for another coin', () => {
    const otherCoin = {address: 'other', amount: '', isOtherCoin: true};
    const EMPTY = {
      toAddress: 'other',
      amount: '',
      currencyAmount: '',
      isMax: false,
    };

    it('takes out Max', async () => {
      const {ref, change, scan} = await open({address: 'friend'});
      await change({amount: '7', currencyAmount: '14.00', isMax: true});
      await scan(otherCoin);
      expect(ref.current.values).toMatchObject(EMPTY);
    });

    it('takes out the amount of the code before it', async () => {
      const {ref, scan} = await open({address: 'friend', amount: '5'});
      await scan(otherCoin);
      expect(ref.current.values).toMatchObject(EMPTY);
    });

    it('takes out the amount again when it is scanned again', async () => {
      const {ref, change, scan} = await open({...otherCoin, refreshKey: '1'});
      await change({amount: '7', currencyAmount: '14.00'});
      await scan({...otherCoin, refreshKey: '2'});
      expect(ref.current.values).toMatchObject(EMPTY);
    });

    it('keeps what the user types after it, also at a new rate', async () => {
      const {ref, change, setRate} = await open(otherCoin);
      await change({amount: '7', currencyAmount: '14.00'});
      await setRate('3');
      expect(ref.current.values).toMatchObject({
        amount: '7',
        currencyAmount: '14.00',
      });
    });

    it('leaves the amount alone for a code of the same coin without one', async () => {
      const {ref, change, scan} = await open({address: 'friend'});
      await change({amount: '7', currencyAmount: '14.00', isMax: true});
      await scan({address: 'shop', amount: '', isOtherCoin: false});
      expect(ref.current.values).toMatchObject({
        toAddress: 'shop',
        amount: '7',
        currencyAmount: '14.00',
        isMax: true,
      });
    });
  });

  // A memo or tag that came with an address is for that address only.
  describe('the memo of a scanned address', () => {
    const scanned = {address: 'exchange', memo: '12345'};
    const memoOf = ref => ref.current.values.memo;

    it('goes when the address changes, and comes back with it', async () => {
      const {ref, change} = await open(scanned);
      expect(memoOf(ref)).toBe('12345');
      await change({toAddress: 'exchangeX'});
      expect(memoOf(ref)).toBe('');
      await change({toAddress: 'exchange '});
      expect(memoOf(ref)).toBe('12345');
    });

    it('is ignored on a chain without memos', async () => {
      const {ref} = await open(scanned, {isMemoSupported: false});
      expect(ref.current.values).toMatchObject({
        toAddress: 'exchange',
        memo: '',
      });
    });

    it('goes when another code without a memo is scanned', async () => {
      const {ref, scan} = await open(scanned);
      await scan({address: 'friend'});
      expect(ref.current.values).toMatchObject({toAddress: 'friend', memo: ''});
    });

    it('is replaced by the memo of another code', async () => {
      const {ref, scan} = await open(scanned);
      await scan({address: 'other', memo: '777'});
      expect(ref.current.values).toMatchObject({
        toAddress: 'other',
        memo: '777',
      });
    });

    it('stays deleted when the user deleted it, also back at its address', async () => {
      const form = await open(scanned);
      await form.change({memo: ''});
      await form.change({toAddress: 'friend'});
      await form.change({toAddress: 'exchange'});
      expect(memoOf(form.ref)).toBe('');
    });

    it('goes together with a new rate, and the value is updated', async () => {
      const form = await open({...scanned, amount: '10'});
      await form.changeWithRate({toAddress: 'friend'}, '3');
      expect(form.ref.current.values).toMatchObject({
        toAddress: 'friend',
        memo: '',
        currencyAmount: '30.00',
      });
    });

    it('leaves a memo the user typed or scanned on its own', async () => {
      const typed = await open(scanned);
      await typed.change({memo: '999'});
      await typed.change({toAddress: 'friend'});
      expect(memoOf(typed.ref)).toBe('999');

      const alone = await open({memo: '555'});
      await alone.change({toAddress: 'friend'});
      expect(memoOf(alone.ref)).toBe('555');
    });
  });

  describe('the memo of a saved contact', () => {
    const contact = {address: 'exchange', memo: '12345'};
    const shown = ({ref}) => [
      ref.current.values.toAddress,
      ref.current.values.memo,
    ];

    it('is filled in, and goes with its address', async () => {
      const form = await open({});
      await form.pick(contact);
      expect(shown(form)).toEqual(['exchange', '12345']);
      await form.change({toAddress: 'friend'});
      expect(shown(form)).toEqual(['friend', '']);
      await form.change({toAddress: 'exchange'});
      expect(shown(form)).toEqual(['exchange', '12345']);
    });

    it('takes the place of the one of a code, also with none of its own', async () => {
      const form = await open({address: 'other', memo: '777', amount: '2'});
      await form.pick(contact);
      expect(shown(form)).toEqual(['exchange', '12345']);
      await form.pick({address: 'friend'});
      expect(shown(form)).toEqual(['friend', '']);
      expect(form.ref.current.values.amount).toBe('2');
    });

    // Exchanges have one address for all customers.
    it('goes also for a contact with the same address and none', async () => {
      const form = await open({address: 'exchange', memo: '777'});
      await form.pick({address: 'exchange', memo: ''});
      expect(shown(form)).toEqual(['exchange', '']);
      await form.pick(contact);
      expect(shown(form)).toEqual(['exchange', '12345']);
      await form.scan({address: 'exchange', refreshKey: '2'});
      expect(shown(form)).toEqual(['exchange', '']);
      // Gone for good: nothing brings it back with the address.
      await form.change({toAddress: 'friend'});
      await form.change({toAddress: 'exchange'});
      expect(shown(form)).toEqual(['exchange', '']);
    });

    it('does not come back when the address comes from one without', async () => {
      const form = await open({});
      await form.pick(contact);
      await form.change({toAddress: 'friend'});
      await form.pick({address: 'exchange'});
      expect(shown(form)).toEqual(['exchange', '']);
    });

    it('leaves the one the user typed', async () => {
      const form = await open({});
      await form.change({toAddress: 'exchange', memo: '42'});
      await form.pick({address: 'exchange'});
      expect(shown(form)).toEqual(['exchange', '42']);
      await form.pick(contact);
      await form.change({memo: '43'});
      await form.pick({address: 'exchange'});
      expect(shown(form)).toEqual(['exchange', '43']);
    });

    it('belongs to the address of the payment that is edited', async () => {
      const saved = {toAddress: 'exchange', memo: '111'};
      const form = await open({}, {}, saved);
      expect(shown(form)).toEqual(['exchange', '111']);
      await form.pick({address: 'friend'});
      expect(shown(form)).toEqual(['friend', '']);
    });

    it('is ignored on a chain without memos', async () => {
      const form = await open({}, {isMemoSupported: false});
      await form.pick(contact);
      expect(shown(form)).toEqual(['exchange', '']);
    });
  });
});
