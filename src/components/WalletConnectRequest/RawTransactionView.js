import React, {useContext} from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import {ThemeContext} from 'theme/ThemeContext';
import {showToast} from 'utils/toast';

// The exact request, as text, with Copy. Shown in place of the request
// screen; back returns to it.
const RawTransactionView = ({raw, onBack}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const onCopy = () => {
    Clipboard.setString(String(raw ?? ''));
    showToast({type: 'successToast', title: 'Copied to clipboard'});
  };
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.button}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back">
          <IoniconIcon name="chevron-back" size={26} color={theme.font} />
        </TouchableOpacity>
        <Text style={styles.title}>{'Raw transaction'}</Text>
        <View style={styles.button} />
      </View>
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}>
        <Text style={styles.raw} selectable>
          {String(raw ?? '')}
        </Text>
      </ScrollView>
      <TouchableOpacity
        style={styles.copy}
        onPress={onCopy}
        accessibilityRole="button">
        <IoniconIcon name="copy-outline" size={18} color={theme.title} />
        <Text style={styles.copyText}>{'Copy'}</Text>
      </TouchableOpacity>
    </View>
  );
};

const myStyles = theme =>
  StyleSheet.create({
    container: {flex: 1, paddingHorizontal: 16},
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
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
    body: {
      flex: 1,
      backgroundColor: theme.whiteOutline,
      borderRadius: 12,
      marginTop: 8,
    },
    bodyContent: {padding: 12},
    raw: {
      fontSize: 12,
      lineHeight: 18,
      color: theme.font,
      fontFamily: 'Courier',
    },
    copy: {
      flexDirection: 'row',
      gap: 8,
      backgroundColor: theme.background,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      marginVertical: 16,
    },
    copyText: {
      color: theme.title,
      fontSize: 16,
      fontFamily: 'Roboto-Regular',
      fontWeight: 'bold',
    },
  });

export default RawTransactionView;
