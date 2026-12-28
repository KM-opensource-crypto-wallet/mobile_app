/**
 * A link opens the send form of its own coin, whatever the user opened while
 * the link was read.
 *
 *   npx jest src/utils/openSendForm.test.js
 */
import {setCurrentCoin} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {openSendForm} from 'utils/openSendForm';

jest.mock('dok-wallet-blockchain-networks/redux/wallets/walletsSlice', () => ({
  setCurrentCoin: jest.fn(coinId => ({coinId})),
}));

const params = {address: '0xto', amount: '2'};
const open = dispatch => {
  const navigation = {navigate: jest.fn()};
  const isOpened = openSendForm({
    dispatch,
    navigation,
    coinId: 'eth',
    params,
  });
  return {isOpened, navigation};
};

it('opens the coin first, then its form', () => {
  const dispatch = jest.fn();
  const {isOpened, navigation} = open(dispatch);
  expect(isOpened).toBe(true);
  expect(setCurrentCoin).toHaveBeenCalledWith('eth');
  expect(navigation.navigate).toHaveBeenCalledWith('SendFunds', params);
  expect(dispatch.mock.invocationCallOrder[0]).toBeLessThan(
    navigation.navigate.mock.invocationCallOrder[0],
  );
});

it('opens nothing when the open wallet does not have the coin', () => {
  const {isOpened, navigation} = open(() => {
    throw Error('Coin id does not exist');
  });
  expect(isOpened).toBe(false);
  expect(navigation.navigate).not.toHaveBeenCalled();
});
