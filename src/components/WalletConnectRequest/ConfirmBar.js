import React, {useContext} from 'react';
import {StyleSheet, Text, TouchableOpacity} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';

const ConfirmBar = ({disabled, onConfirm}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  return (
    <TouchableOpacity
      disabled={disabled}
      style={[styles.button, disabled && {backgroundColor: theme.gray}]}
      onPress={onConfirm}
      accessibilityRole="button"
      accessibilityState={{disabled: !!disabled}}>
      <Text style={styles.title}>{'Confirm'}</Text>
    </TouchableOpacity>
  );
};

const myStyles = theme =>
  StyleSheet.create({
    button: {
      backgroundColor: theme.background,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      color: theme.title,
      fontSize: 16,
      fontFamily: 'Roboto-Regular',
      fontWeight: 'bold',
    },
  });

export default ConfirmBar;
