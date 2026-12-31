import React, {useContext, useEffect} from 'react';
import Toast from 'react-native-toast-message';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import {ThemeContext} from 'theme/ThemeContext';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import IoniconsIcon from 'react-native-vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import RpcErrorToast from 'components/RpcErrorToast';
import {addWalletToast} from 'utils/toast';

// Closes the message with its wallet. By its own `hide`: `Toast.hide` closes
// the newest message, which can be one of the lock.
const CloseWithWallet = ({hide, walletClientId}) => {
  useEffect(() => addWalletToast(hide, walletClientId), [hide, walletClientId]);
  return null;
};

// The toast grows with its text. The message has a limit because some network
// errors are hundreds of characters long and would cover the screen.
const ToastText = ({title, message, styles: toastStyles}) => (
  <>
    <Text style={toastStyles.titleColor} numberOfLines={2}>
      {title}
    </Text>
    {!!message && (
      <Text style={toastStyles.description} numberOfLines={6}>
        {message}
      </Text>
    )}
  </>
);

const ViewTransactionLink = ({onPress, styles: toastStyles}) =>
  onPress ? (
    <TouchableOpacity
      style={toastStyles.viewTransactionBtn}
      onPress={() => {
        Toast.hide();
        onPress();
      }}>
      <Text style={toastStyles.viewTransactionText}>
        View Transaction Details
      </Text>
      <IoniconsIcon name={'chevron-forward'} size={14} color={'white'} />
    </TouchableOpacity>
  ) : null;

const toastConfig = theme => {
  const myStyles = styles(theme);
  return {
    progressToast: ({text1, text2, props}) => (
      <View style={myStyles.progressView}>
        <TouchableOpacity
          hitSlop={{top: 6, bottom: 8, left: 8, right: 8}}
          style={myStyles.closeIconStyle}
          onPress={() => {
            Toast.hide();
          }}>
          <MaterialCommunityIcons name={'close'} size={24} color={'white'} />
        </TouchableOpacity>
        <View style={myStyles.containerView}>
          <View style={myStyles.leftView}>
            <ActivityIndicator size={'large'} color={'white'} />
          </View>
          <View style={myStyles.rightView}>
            <ToastText title={text1} message={text2} styles={myStyles} />
          </View>
        </View>
        <ViewTransactionLink
          onPress={props?.onViewTransaction}
          styles={myStyles}
        />
        <View style={myStyles.progressBottomBorder} />
      </View>
    ),
    successToast: ({text1, text2, props}) => (
      <View style={myStyles.progressView}>
        <TouchableOpacity
          hitSlop={{top: 6, bottom: 8, left: 8, right: 8}}
          style={myStyles.closeIconStyle}
          onPress={() => {
            Toast.hide();
          }}>
          <MaterialCommunityIcons name={'close'} size={24} color={'white'} />
        </TouchableOpacity>
        <View style={myStyles.containerView}>
          <View style={myStyles.leftView}>
            <MaterialCommunityIcons
              name={'check-decagram'}
              size={24}
              color={theme.successBottom}
            />
          </View>
          <View style={myStyles.rightView}>
            <ToastText title={text1} message={text2} styles={myStyles} />
          </View>
        </View>
        <ViewTransactionLink
          onPress={props?.onViewTransaction}
          styles={myStyles}
        />
        <View style={myStyles.successBottomBorder} />
      </View>
    ),
    errorToast: ({text1, text2, props}) => (
      <View style={myStyles.progressView}>
        <TouchableOpacity
          hitSlop={{top: 6, bottom: 8, left: 8, right: 8}}
          style={myStyles.closeIconStyle}
          onPress={() => {
            Toast.hide();
          }}>
          <MaterialCommunityIcons name={'close'} size={24} color={'white'} />
        </TouchableOpacity>
        <View style={myStyles.containerView}>
          <View style={myStyles.leftView}>
            <MaterialCommunityIcons
              name={'alert-circle'}
              size={24}
              color={'#FB0024'}
            />
          </View>
          <View style={myStyles.rightView}>
            <ToastText title={text1} message={text2} styles={myStyles} />
          </View>
        </View>
        <ViewTransactionLink
          onPress={props?.onViewTransaction}
          styles={myStyles}
        />
        <View style={myStyles.errorBottomBorder} />
      </View>
    ),
    warningToast: ({text1, text2, props, hide}) => (
      <View style={myStyles.progressView}>
        {!!props?.walletClientId && (
          <CloseWithWallet hide={hide} walletClientId={props.walletClientId} />
        )}
        <TouchableOpacity
          hitSlop={{top: 6, bottom: 8, left: 8, right: 8}}
          style={myStyles.closeIconStyle}
          onPress={() => {
            Toast.hide();
          }}>
          <MaterialCommunityIcons name={'close'} size={24} color={'white'} />
        </TouchableOpacity>
        <View style={myStyles.containerView}>
          <View style={myStyles.leftView}>
            <IoniconsIcon
              name={'warning'}
              size={24}
              color={theme.warningBottom}
            />
          </View>
          <View style={myStyles.rightView}>
            <ToastText title={text1} message={text2} styles={myStyles} />
          </View>
        </View>
        <View style={myStyles.warningBottomBorder} />
      </View>
    ),
    rpcError: ({props}) => (
      <RpcErrorToast
        visible={true}
        chain_name={props?.chain_name}
        chainDisplayName={props?.chainDisplayName}
        hasCustomRpc={props?.hasCustomRpc}
        customRpcUrl={props?.customRpcUrl}
        onDismiss={() => Toast.hide()}
      />
    ),
  };
};

const Toasts = ({bottomOffset = 0}) => {
  const {theme} = useContext(ThemeContext);
  const {top} = useSafeAreaInsets();
  return (
    <Toast
      config={toastConfig(theme)}
      position={'bottom'}
      topOffset={top}
      {...(bottomOffset ? {bottomOffset} : {})}
    />
  );
};
const styles = theme =>
  StyleSheet.create({
    progressView: {
      minHeight: 90,
      width: '100%',
      backgroundColor: theme.toastBackground,
    },
    viewTransactionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginHorizontal: 14,
      marginBottom: 12,
      marginTop: 4,
      paddingVertical: 9,
      paddingHorizontal: 16,
      backgroundColor: theme.background,
      borderRadius: 8,
      gap: 6,
    },
    viewTransactionText: {
      fontSize: 13,
      color: 'white',
      fontFamily: 'Roboto',
      fontWeight: '700',
      letterSpacing: 0.3,
    },
    containerView: {
      flex: 1,
      flexDirection: 'row',
    },
    titleColor: {
      fontSize: 18,
      color: 'white',
      fontWeight: 'bold',
      fontFamily: 'Roboto-Bold',
      marginBottom: 8,
      paddingRight: 25,
    },
    description: {
      fontSize: 14,
      color: '#FAF9F6',
      fontWeight: '600',
      fontFamily: 'Roboto',
      flex: 1,
    },
    progressBottomBorder: {
      height: 8,
      width: '100%',
      backgroundColor: theme.progressBottom,
    },
    successBottomBorder: {
      height: 8,
      width: '100%',
      backgroundColor: theme.successBottom,
    },
    warningBottomBorder: {
      height: 8,
      width: '100%',
      backgroundColor: theme.warningBottom,
    },
    errorBottomBorder: {
      height: 8,
      width: '100%',
      backgroundColor: '#FB0024',
    },
    leftView: {
      width: '20%',
      height: '100%',
      backgroundColor: theme.leftToastBackground,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rightView: {
      flex: 1,
      paddingVertical: 12,
      paddingLeft: 12,
      paddingRight: 12,
    },
    closeIconStyle: {
      position: 'absolute',
      right: 8,
      top: 6,
      zIndex: 99999999,
    },
  });
export default Toasts;
