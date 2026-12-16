import React, {useContext} from 'react';
import {Text, TouchableOpacity} from 'react-native';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import {ThemeContext} from 'theme/ThemeContext';
import {cardStyles} from 'components/WalletConnectRequest/styles';

// Opens the raw view of the request.
const RawTransactionButton = ({onPress}) => {
  const {theme} = useContext(ThemeContext);
  const styles = cardStyles(theme);
  return (
    <TouchableOpacity
      style={styles.pill}
      onPress={onPress}
      accessibilityRole="button">
      <Text style={styles.pillText}>{'Raw transaction'}</Text>
      <IoniconIcon name="chevron-forward" size={16} color={theme.font} />
    </TouchableOpacity>
  );
};

export default RawTransactionButton;
