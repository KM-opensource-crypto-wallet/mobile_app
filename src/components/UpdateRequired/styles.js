import {StyleSheet} from 'react-native';

const myStyles = theme =>
  StyleSheet.create({
    safeAreaView: {
      flex: 1,
      backgroundColor: theme.backgroundColor,
    },
    container: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: 24,
    },
    iconContainer: {
      alignItems: 'center',
      marginBottom: 16,
    },
    title: {
      color: theme.font,
      fontSize: 22,
      fontWeight: 'bold',
      textAlign: 'center',
      fontFamily: 'Roboto-Regular',
      marginBottom: 16,
    },
    info: {
      color: theme.font,
      fontSize: 16,
      lineHeight: 24,
      textAlign: 'center',
      fontFamily: 'Roboto-Regular',
      marginBottom: 24,
    },
    step: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
    },
    stepText: {
      flex: 1,
      marginLeft: 12,
      color: theme.font,
      fontSize: 14,
      lineHeight: 20,
      fontFamily: 'Roboto-Regular',
    },
    button: {
      height: 56,
      margin: 24,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.background,
    },
    buttonText: {
      color: '#FFFFFF',
      fontSize: 17,
      fontWeight: '600',
      fontFamily: 'Roboto-Regular',
    },
  });

export default myStyles;
