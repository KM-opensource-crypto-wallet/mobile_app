import React, {useContext} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import {ThemeContext} from 'theme/ThemeContext';

// The request's warning: every reason of the reviews, in their words.
const RiskBanner = ({warning}) => {
  const {theme} = useContext(ThemeContext);
  if (!warning || warning.level === 'none' || !warning.reasons?.length) {
    return null;
  }
  const danger = warning.level === 'danger';
  const color = danger ? theme.error : theme.warning;
  const styles = myStyles(color);
  return (
    <View style={styles.banner}>
      {danger ? (
        <MaterialCommunityIcons
          name="shield-alert-outline"
          size={18}
          color={color}
        />
      ) : (
        <IoniconIcon name="warning-outline" size={18} color={color} />
      )}
      <View style={styles.reasons}>
        {warning.reasons.map(reason => (
          <Text key={reason} style={styles.text}>
            {reason}
          </Text>
        ))}
      </View>
    </View>
  );
};

const myStyles = color =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 12,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: color,
    },
    reasons: {flex: 1, gap: 6},
    text: {
      fontSize: 13,
      color,
      fontFamily: 'Roboto-Regular',
      fontWeight: '600',
    },
  });

export default RiskBanner;
