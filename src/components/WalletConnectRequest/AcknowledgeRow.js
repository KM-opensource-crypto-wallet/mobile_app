import React, {useContext} from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThemeContext} from 'theme/ThemeContext';

// The tick a risky request needs before Confirm is enabled.
const AcknowledgeRow = ({checked, onToggle}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{checked: !!checked}}
      activeOpacity={0.7}>
      <MaterialCommunityIcons
        name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
        size={24}
        color={checked ? theme.background : theme.gray}
      />
      <Text style={styles.text}>
        {'I understand the risk and want to continue'}
      </Text>
    </TouchableOpacity>
  );
};

const myStyles = theme =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
    },
    text: {
      flex: 1,
      fontSize: 14,
      color: theme.font,
      fontFamily: 'Roboto-Regular',
    },
  });

export default AcknowledgeRow;
