import React, {
  useState,
  useEffect,
  useCallback,
  useContext,
  useRef,
} from 'react';
import {TouchableOpacity, View, Text, Keyboard} from 'react-native';
import {TextInput} from 'react-native-paper';
import {Formik} from 'formik';
import {useDispatch, useSelector} from 'react-redux';
import {
  fingerprintAuthSuccess,
  loadingOff,
  loadingOn,
} from 'dok-wallet-blockchain-networks/redux/auth/authSlice';
import {getFingerprintAuth} from 'dok-wallet-blockchain-networks/redux/auth/authSelectors';
import {
  secretAccessWaitMessage,
  verifySecretAccessBiometric,
  verifySecretAccessPassword,
} from 'security/secretAccess';
import {validationSchemaLogin} from 'utils/validationSchema';
import ModalReset from 'components/ModalReset';
import {isFingerprint} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {ThemeContext} from 'theme/ThemeContext';
import myStyles from './VerifyLoginScreenStyles';

import {IS_IOS} from 'utils/dimensions';
import {usePreventScreenshot} from 'hooks/usePreventScreenshot';

export const VerifyLoginScreen = ({navigation, route}) => {
  // Secrets are typed or shown here: no screenshots or screen recording.
  usePreventScreenshot();
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);

  const dispatch = useDispatch();
  // On the way to a first backup the phrase page goes on to its confirmation.
  const isHideNextButton = !route?.params?.isBackup;
  // The wallet to show; without it the active one.
  const walletClientId = route?.params?.walletClientId;
  const [hide, setHide] = useState(true);
  const [wrong, setWrong] = useState(false);
  // Set while wrong passwords make the next try wait.
  const [waitMessage, setWaitMessage] = useState(null);
  const [modal, setModal] = useState(false);
  const fingerprint = useSelector(isFingerprint);
  const isFinger = useSelector(getFingerprintAuth);

  // The vault's own biometric copy must open the vault; a bare sensor
  // "yes" is not enough. Without such a copy the password is asked.
  const handleFingerprintAuth = useCallback(async () => {
    if (fingerprint && (await verifySecretAccessBiometric())) {
      dispatch(fingerprintAuthSuccess(true));
      navigation.navigate('VerifyCreate', {isHideNextButton, walletClientId});
    }
  }, [dispatch, fingerprint, navigation, isHideNextButton, walletClientId]);

  useEffect(() => {
    dispatch(loadingOff());
    setTimeout(() => {
      handleFingerprintAuth().then();
    }, 200);
  }, [dispatch, handleFingerprintAuth]);

  useEffect(() => {
    if (!isFinger) {
      handleFingerprintAuth().then();
    }
  }, [isFinger, handleFingerprintAuth]);

  // One password at a time: one typo must not count as often as it was sent.
  const isChecking = useRef(false);
  const handleSubmit = async values => {
    if (isChecking.current) {
      return;
    }
    isChecking.current = true;
    dispatch(loadingOn());
    Keyboard.dismiss();
    // Verified by unwrapping the vault key, not by comparing a stored value.
    // Wrong passwords in a row make the next try wait.
    const {ok, waitSeconds} = await verifySecretAccessPassword(values.password);
    isChecking.current = false;
    if (ok) {
      setWaitMessage(null);
      dispatch(loadingOff());
      dispatch(fingerprintAuthSuccess(true));
      navigation.navigate('VerifyCreate', {isHideNextButton, walletClientId});
    } else {
      setWrong(true);
      setWaitMessage(
        waitSeconds > 0 ? secretAccessWaitMessage(waitSeconds) : null,
      );
      dispatch(loadingOff());
    }
  };

  return (
    <>
      <View style={styles.container}>
        <View style={styles.formInput}>
          <Text style={[styles.resetTitle, {marginBottom: 16}]}>
            {'Please enter your password to access the seed phrase'}
          </Text>
          <Formik
            initialValues={{password: ''}}
            validationSchema={validationSchemaLogin}
            onSubmit={handleSubmit}>
            {({
              handleChange,
              handleBlur,
              handleSubmit,
              values,
              errors,
              touched,
            }) => (
              <View>
                <TextInput
                  style={styles.input}
                  label="Password"
                  textColor={theme.font}
                  theme={{
                    colors: {
                      onSurfaceVariant: '#989898',
                      primary: errors.password ? 'red' : '#989898',
                    },
                  }}
                  outlineColor={errors.password ? 'red' : '#989898'}
                  activeOutlineColor={
                    errors.password ? 'red' : theme.borderActiveColor
                  }
                  autoCapitalize="none"
                  returnKeyType="next"
                  mode="outlined"
                  secureTextEntry={hide ? true : false}
                  blurOnSubmit={false}
                  right={
                    <TextInput.Icon
                      icon={hide ? 'eye' : 'eye-off'}
                      onPress={() => setHide(!hide)}
                    />
                  }
                  name="password"
                  autoFocus={true}
                  onChangeText={handleChange('password')}
                  onBlur={handleBlur('password')}
                  value={values.password}
                />
                {errors.password && touched.password && (
                  <Text style={styles.textConfirm}>{errors.password}</Text>
                )}
                {wrong === true && (
                  <Text style={styles.textWarning}>
                    {waitMessage || '* You have entered an invalid password'}
                  </Text>
                )}

                <TouchableOpacity style={styles.button} onPress={handleSubmit}>
                  <Text style={styles.buttonTitle}>Verify</Text>
                </TouchableOpacity>
              </View>
            )}
          </Formik>
          {/*<View style={styles.reset}>*/}
          {/*  <Text style={styles.resetTitle}>Forgot you password?</Text>*/}
          {/*  <TouchableOpacity*/}
          {/*    // onPress={() => navigation.navigate('Registration')}*/}
          {/*    onPress={() => setModal(true)}>*/}
          {/*    <Text style={styles.resetText}>*/}
          {/*      Reset your wallet by using you seed phrase*/}
          {/*    </Text>*/}
          {/*  </TouchableOpacity>*/}
          {/*</View>*/}
        </View>
      </View>
      {/*<ModalReset*/}
      {/*  visible={modal}*/}
      {/*  hideModal={setModal}*/}
      {/*  navigation={navigation}*/}
      {/*  page={'Forgot'}*/}
      {/*/>*/}
    </>
  );
};
