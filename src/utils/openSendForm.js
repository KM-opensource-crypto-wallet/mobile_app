import {setCurrentCoin} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';

/**
 * Opens the send form of a coin with what a link or a code asks for. The form
 * takes the coin that is open, so the coin is opened here, in the same moment:
 * one the user tapped while the link was read must not get its address and
 * amount. False when the open wallet does not have the coin.
 */
export const openSendForm = ({dispatch, navigation, coinId, params}) => {
  try {
    dispatch(setCurrentCoin(coinId));
  } catch (e) {
    // The user switched to a wallet without this coin meanwhile.
    return false;
  }
  navigation.navigate('SendFunds', params);
  return true;
};
