import React, {useContext} from 'react';
import {ActivityIndicator, Text, TouchableOpacity, View} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';
import {cardStyles} from 'components/WalletConnectRequest/styles';
import TokenIcon from 'components/WalletConnectRequest/TokenIcon';

/**
 * What the request moves in and out of the wallet. `assets` comes from
 * buildWalletConnectRequestView: a preview's balance changes, or, while the
 * preview loads, is not available or failed, what the request itself sends,
 * drawn grey under the note that says so.
 */
const AssetsCard = ({assets, onRetry}) => {
  const {theme} = useContext(ThemeContext);
  const styles = cardStyles(theme);
  if (!assets || assets.state === 'none') {
    return null;
  }
  const {items = [], note, totalFiat, simulated, canRetry, state} = assets;
  const signColor = negative =>
    !simulated ? theme.gray : negative ? theme.error : theme.success;
  return (
    <>
      <Text style={styles.section}>{'Assets'}</Text>
      <View style={styles.card}>
        {!!note && (
          <View style={styles.noteRow}>
            {state === 'loading' && (
              <ActivityIndicator size="small" color={theme.gray} />
            )}
            <Text style={[styles.note, styles.grow]}>{note}</Text>
          </View>
        )}
        {items.map((item, index) => (
          <View key={`${item.symbol}-${index}`} style={styles.row}>
            <View style={styles.startWrap}>
              <TokenIcon
                icon={item.icon}
                symbol={item.symbol}
                styles={styles}
              />
              <View style={styles.column}>
                <Text
                  style={[styles.strong, !simulated && {color: theme.gray}]}
                  numberOfLines={2}>
                  {`${item.direction === 'out' ? '−' : '+'}${item.amount} ${
                    item.symbol
                  }`}
                </Text>
                {!item.verified && !item.isNft ? (
                  <Text style={styles.tag}>
                    {item.listed ? 'Not in this wallet' : 'Unverified'}
                  </Text>
                ) : (
                  !!item.name && (
                    <Text style={styles.sub} numberOfLines={1}>
                      {item.name}
                    </Text>
                  )
                )}
              </View>
            </View>
            {!!item.fiat && (
              <Text
                style={[
                  styles.end,
                  {color: signColor(item.direction === 'out')},
                ]}>
                {`${item.direction === 'out' ? '−' : '+'}${item.fiat}`}
              </Text>
            )}
          </View>
        ))}
        {canRetry && (
          <TouchableOpacity onPress={onRetry} accessibilityRole="button">
            <Text style={styles.link}>{'Try again'}</Text>
          </TouchableOpacity>
        )}
        {!!totalFiat && (
          <>
            <View style={styles.divider} />
            <View style={styles.row}>
              <Text style={styles.strong}>{'Balance change'}</Text>
              <Text
                style={[
                  styles.end,
                  {color: signColor(totalFiat.startsWith('−'))},
                ]}>
                {totalFiat}
              </Text>
            </View>
          </>
        )}
      </View>
    </>
  );
};

export default AssetsCard;
