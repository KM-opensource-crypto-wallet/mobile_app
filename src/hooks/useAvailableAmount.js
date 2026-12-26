import {useMemo} from 'react';
import {
  isBitcoinChain,
  multiplyBNWithFixed,
} from 'dok-wallet-blockchain-networks/helper';
import {getAvailableAmount} from 'dok-wallet-blockchain-networks/helper/availableAmount';

// Also used without the hook (LocalNotificationProvider).
export {getAvailableAmount};

export const useAvailableAmount = (coin, {selectedUTXOsValue} = {}) => {
  const utxoValue = isBitcoinChain(coin?.chain_name)
    ? selectedUTXOsValue
    : undefined;
  const availableAmount = useMemo(
    () =>
      getAvailableAmount({
        totalAmount: coin?.totalAmount,
        minimumBalance: coin?.minimumBalance,
        selectedUTXOsValue: utxoValue,
        decimals: coin?.decimal,
      }),
    [coin?.totalAmount, coin?.minimumBalance, utxoValue, coin?.decimal],
  );
  const availableAmountCurrency = useMemo(
    () => multiplyBNWithFixed(availableAmount, coin?.currencyRate, 2),
    [availableAmount, coin?.currencyRate],
  );
  return {availableAmount, availableAmountCurrency};
};

export default useAvailableAmount;
