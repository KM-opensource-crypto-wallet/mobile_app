import React, {useState, useEffect, useContext, useRef} from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import {TextInput} from 'react-native-paper';
import {Formik} from 'formik';
import {useDispatch} from 'react-redux';
import {changePasswordSuccess} from 'dok-wallet-blockchain-networks/redux/auth/authSlice';
import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {VAULT_ERROR_CODES} from 'dok-wallet-blockchain-networks/security/errors';
import {captureError} from 'services/logger';
import {
  secretAccessWaitMessage,
  verifySecretAccessPassword,
} from 'security/secretAccess';
import myStyles from './ChangePasswordStyles';
import {useFloatingHeight} from 'utils/dimensions';
import {validationSchemaChangePassword} from 'utils/validationSchema';
import {ThemeContext} from 'theme/ThemeContext';
import {DokSafeAreaView} from 'components/DokSafeAreaView';
import {showToast} from 'utils/toast';
import {usePreventScreenshot} from 'hooks/usePreventScreenshot';

const WRONG = 'You have entered an invalid password';

const ChangePassword = ({navigation}) => {
  // Secrets are typed or shown here: no screenshots or screen recording.
  usePreventScreenshot();
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);

  const dispatch = useDispatch();
  const [hide, setHide] = useState(true);
  const floatingHeight = useFloatingHeight();
  // What is wrong with the current password, or null.
  const [wrong, setWrong] = useState(null);
  // One password at a time; a state would only count after the next render.
  const isBusy = useRef(false);

  const showNotUpdated = error => {
    captureError(error, {tags: {area: 'vault', op: 'change_password'}});
    showToast({
      type: 'errorToast',
      title: 'Password not updated',
      message: 'Secure storage is unavailable. Please try again.',
    });
  };

  // Re-wraps the vault key under the new password; the current password is
  // enforced by the unwrap (previously nothing blocked a wrong one — D1).
  const handleSubmit = async values => {
    if (isBusy.current) {
      return;
    }
    isBusy.current = true;
    // The same limit as in front of a payment: after 5 wrong passwords the
    // next try has to wait.
    const {ok, waitSeconds, error} = await verifySecretAccessPassword(
      values.currentPassword,
    );
    if (error) {
      isBusy.current = false;
      showNotUpdated(error);
      return;
    }
    if (!ok) {
      isBusy.current = false;
      setWrong(waitSeconds ? secretAccessWaitMessage(waitSeconds) : WRONG);
      return;
    }
    try {
      await vault.changePassword(values.currentPassword, values.newPassword);
    } catch (error) {
      isBusy.current = false;
      if (error?.code === VAULT_ERROR_CODES.INVALID_PASSWORD) {
        setWrong(WRONG);
        return;
      }
      showNotUpdated(error);
      return;
    }
    isBusy.current = false;
    setWrong(null);
    dispatch(changePasswordSuccess());
    showToast({
      type: 'successToast',
      title: 'Password updated',
      message: 'Your password has been updated successfully!.',
    });
    navigation.goBack();
  };

  return (
    <DokSafeAreaView style={styles.container}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View
          style={{
            ...styles.container,
            paddingVertical: floatingHeight > 400 ? 40 : 10,
          }}>
          <View style={styles.formInput}>
            <Formik
              enableReinitialize={true}
              initialValues={{
                currentPassword: '',
                newPassword: '',
                retypePassword: '',
              }}
              validationSchema={validationSchemaChangePassword}
              onSubmit={handleSubmit}>
              {({
                handleChange,
                handleBlur,
                handleSubmit,
                values,
                errors,
                touched,
                isValid,
              }) => (
                <View
                  style={{
                    flex: 1,
                    justifyContent: 'space-between',
                  }}>
                  <View>
                    <TextInput
                      style={styles.input}
                      label={!values.currentPassword && 'Current Password'}
                      textColor={theme.font}
                      underlineColor={
                        errors.currentPassword ? 'red' : '#989898'
                      }
                      theme={{
                        colors: {
                          onSurfaceVariant: '#989898',
                          primary: errors.currentPassword ? 'red' : '#989898',
                        },
                      }}
                      activeOutlineColor={
                        errors.currentPassword ? 'red' : theme.borderActiveColor
                      }
                      autoCapitalize="none"
                      returnKeyType="next"
                      secureTextEntry={hide ? true : false}
                      blurOnSubmit={false}
                      right={
                        <TextInput.Icon
                          icon={hide ? 'eye' : 'eye-off'}
                          onPress={() => setHide(!hide)}
                        />
                      }
                      name="currentPassword"
                      onChangeText={handleChange('currentPassword')}
                      // onBlur={handleBlur('currentPassword')}
                      onBlur={() => {
                        setWrong(null);
                        handleBlur('currentPassword');
                      }}
                      onSubmitEditing={handleSubmit}
                      value={values.currentPassword}
                    />
                    {errors.currentPassword && touched.currentPassword && (
                      <Text style={styles.textConfirm}>
                        {errors.currentPassword}
                      </Text>
                    )}

                    {!!wrong && (
                      <Text style={styles.textWarning}>{`* ${wrong}`}</Text>
                    )}

                    <TextInput
                      style={styles.input}
                      label={!values.newPassword && 'New Password'}
                      textColor={theme.font}
                      underlineColor={errors.newPassword ? 'red' : '#989898'}
                      theme={{
                        colors: {
                          onSurfaceVariant: '#989898',
                          primary: errors.newPassword ? 'red' : '#989898',
                        },
                      }}
                      activeOutlineColor={
                        errors.newPassword ? 'red' : theme.borderActiveColor
                      }
                      autoCapitalize="none"
                      returnKeyType="next"
                      secureTextEntry={hide ? true : false}
                      blurOnSubmit={false}
                      right={
                        <TextInput.Icon
                          icon={hide ? 'eye' : 'eye-off'}
                          onPress={() => setHide(!hide)}
                        />
                      }
                      name="newPassword"
                      onChangeText={handleChange('newPassword')}
                      onBlur={handleBlur('newPassword')}
                      value={values.newPassword}
                    />
                    {errors.newPassword && touched.newPassword && (
                      <Text style={styles.textConfirm}>
                        {errors.newPassword}
                      </Text>
                    )}
                    <TextInput
                      style={styles.input}
                      label={!values.retypePassword && 'New Password'}
                      textColor={theme.font}
                      underlineColor={errors.retypePassword ? 'red' : '#989898'}
                      theme={{
                        colors: {
                          onSurfaceVariant: '#989898',
                          primary: errors.retypePassword ? 'red' : '#989898',
                        },
                      }}
                      activeOutlineColor={
                        errors.retypePassword ? 'red' : theme.borderActiveColor
                      }
                      autoCapitalize="none"
                      returnKeyType="next"
                      secureTextEntry={hide ? true : false}
                      blurOnSubmit={false}
                      right={
                        <TextInput.Icon
                          icon={hide ? 'eye' : 'eye-off'}
                          onPress={() => setHide(!hide)}
                        />
                      }
                      name="retypePassword"
                      onChangeText={handleChange('retypePassword')}
                      onBlur={handleBlur('retypePassword')}
                      value={values.retypePassword}
                    />
                    {errors.retypePassword && touched.retypePassword && (
                      <Text style={styles.textConfirm}>
                        {errors.retypePassword}
                      </Text>
                    )}
                  </View>

                  <View>
                    <TouchableOpacity
                      disabled={isValid ? false : true}
                      style={{
                        ...styles.button,
                        // marginTop: isValid
                        //   ? floatingBtnHeight
                        //   : floatingBtnHeight - 30,
                        opacity: !isValid && 0.5,
                      }}
                      onPress={handleSubmit}>
                      <Text style={styles.buttonTitle}>Update password</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </Formik>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </DokSafeAreaView>
  );
};

export default ChangePassword;
