import React, {useContext} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';

// The address an approval gives access to, shown before the user approves.
const ApprovalSpender = ({spender}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  if (!spender) {
    return null;
  }
  return (
    <View style={styles.box}>
      <Text style={styles.label}>Address that gets access</Text>
      <Text style={styles.value} selectable>
        {spender}
      </Text>
    </View>
  );
};

const myStyles = theme =>
  StyleSheet.create({
    box: {
      marginBottom: 12,
    },
    label: {
      fontSize: 12,
      fontFamily: 'Roboto-Regular',
      color: theme.gray,
      marginBottom: 2,
    },
    value: {
      fontSize: 13,
      fontFamily: 'Roboto-Regular',
      color: theme.font,
      fontWeight: '500',
    },
  });

export default ApprovalSpender;
