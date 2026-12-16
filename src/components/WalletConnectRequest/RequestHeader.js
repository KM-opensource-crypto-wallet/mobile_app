import React, {useContext} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import {ThemeContext} from 'theme/ThemeContext';

/**
 * ✕ (rejects the request), the title, and ⚙ for Advanced only when
 * `onAdvanced` is given.
 */
const RequestHeader = ({title, onClose, onAdvanced}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  return (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.button}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Reject">
        <IoniconIcon name="close" size={26} color={theme.font} />
      </TouchableOpacity>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {onAdvanced ? (
        <TouchableOpacity
          style={styles.button}
          onPress={onAdvanced}
          accessibilityRole="button"
          accessibilityLabel="Advanced">
          <IoniconIcon name="settings-outline" size={22} color={theme.font} />
        </TouchableOpacity>
      ) : (
        <View style={styles.button} />
      )}
    </View>
  );
};

const myStyles = theme =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      paddingVertical: 8,
    },
    button: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      flex: 1,
      textAlign: 'center',
      fontSize: 18,
      fontWeight: '700',
      color: theme.font,
      fontFamily: 'Roboto-Regular',
    },
  });

export default RequestHeader;
