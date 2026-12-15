import React, {useContext} from 'react';
import {Text, View} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';
import {cardStyles} from 'components/WalletConnectRequest/styles';
import TokenIcon from 'components/WalletConnectRequest/TokenIcon';

/**
 * Network fee: the chain's coin on the left; fiat and the amount on the
 * right. Without an amount (the wallet sets the fee, or the check is
 * running) `note` takes its place.
 */
const FeeCard = ({native, symbol, icon, fiat, note}) => {
  const {theme} = useContext(ThemeContext);
  const styles = cardStyles(theme);
  const amount = native ? `${native} ${symbol || ''}`.trim() : null;
  const top = fiat || amount || note || '—';
  const below = [fiat ? amount : null, amount ? note : null].filter(Boolean);
  return (
    <>
      <Text style={styles.section}>{'Network fee'}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.startWrap}>
            <TokenIcon icon={icon} symbol={symbol} styles={styles} />
            <Text style={styles.strong}>{symbol || ''}</Text>
          </View>
          <View style={styles.endColumn}>
            <Text style={styles.end}>{top}</Text>
            {below.map(text => (
              <Text key={text} style={styles.endSub}>
                {text}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </>
  );
};

export default FeeCard;
