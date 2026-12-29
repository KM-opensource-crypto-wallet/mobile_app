import React, {useContext} from 'react';
import {View, StyleSheet, Text} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';
import {capitalizeFirstLetter} from 'dok-wallet-blockchain-networks/helper';

// isOneLine: gives way to what stands beside it and ends in "…".
const ChainItem = ({chain_display_name, isOneLine}) => {
  const {theme} = useContext(ThemeContext);
  const style = myStyles(theme);
  return (
    <View style={[style.mainView, isOneLine && style.oneLine]}>
      <Text style={style.textStyle} numberOfLines={isOneLine ? 1 : undefined}>
        {chain_display_name || ''}
      </Text>
    </View>
  );
};
const myStyles = theme =>
  StyleSheet.create({
    mainView: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      backgroundColor: theme.lightBackground,
      borderRadius: 6,
      marginLeft: 4,
    },
    oneLine: {
      flexShrink: 1,
    },
    textStyle: {
      color: theme.primary,
      fontSize: 12,
      fontFamily: 'Roboto-Regular',
    },
  });
export default ChainItem;
