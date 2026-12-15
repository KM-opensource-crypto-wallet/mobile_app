import React from 'react';
import {Text, View} from 'react-native';
import FastImage from '@d11/react-native-fast-image';

// A token's icon, or its first letter when the wallet has no icon for it
// ("?" for a token known only by its address).
const TokenIcon = ({icon, symbol, styles}) => {
  if (icon) {
    return (
      <FastImage
        source={{uri: icon}}
        style={styles.icon}
        resizeMode="contain"
      />
    );
  }
  const text = String(symbol || '');
  const letter = !text || /^0x|^\d/i.test(text) ? '?' : text[0].toUpperCase();
  return (
    <View style={styles.iconFallback}>
      <Text style={styles.iconFallbackText}>{letter}</Text>
    </View>
  );
};

export default TokenIcon;
