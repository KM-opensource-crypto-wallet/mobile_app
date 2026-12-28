import {useCallback, useEffect, useMemo, useState} from 'react';
import {useSelector} from 'react-redux';
import {getLocalCurrency} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {getPrice} from 'dok-wallet-blockchain-networks/service/coinMarketCap';

const hasRate = coin => Number(coin?.currencyRate) > 0;

/**
 * Prices in US dollars. A coin's `currencyRate` is in the currency the user
 * chose, so it is a dollar price only when that is the dollar.
 * @returns {function(coin): number} 0 while the price is not known, and for a
 * coin the wallet has no price for.
 */
export const useUsdRates = coins => {
  const isDollar = useSelector(getLocalCurrency) === 'USD';
  const [rates, setRates] = useState({});
  const symbols = useMemo(
    () =>
      isDollar
        ? ''
        : [...new Set(coins.filter(hasRate).map(coin => coin.symbol))]
            .sort((a, b) => a.localeCompare(b))
            .join(','),
    [coins, isDollar],
  );

  useEffect(() => {
    if (!symbols) {
      return;
    }
    let isActive = true;
    getPrice(symbols, 'USD').then(prices => {
      if (isActive) {
        setRates(prices);
      }
    });
    return () => {
      isActive = false;
    };
  }, [symbols]);

  return useCallback(
    coin => {
      if (!hasRate(coin)) {
        return 0;
      }
      return Number(isDollar ? coin.currencyRate : rates[coin.symbol]) || 0;
    },
    [isDollar, rates],
  );
};
