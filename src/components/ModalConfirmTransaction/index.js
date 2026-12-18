import React, {
  useState,
  useEffect,
  useContext,
  useCallback,
  useRef,
} from 'react';
import {Dimensions, TouchableOpacity, View} from 'react-native';
import {Modal, Portal, Text, TextInput} from 'react-native-paper';
import myStyles from './ModalConfirmTransactionStyles';
import CloseIcon from 'assets/images/icons/close.svg';
import {Formik} from 'formik';
import {IS_IOS, useFloatingHeight} from 'utils/dimensions';
import {validationSchemaFingerprintVerification} from 'utils/validationSchema';
import {useKeyboardHeight} from 'hooks/useKeyboardHeight';
import {useSelector} from 'react-redux';
import {ThemeContext} from 'theme/ThemeContext';
import {isFingerprint} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import {
  secretAccessWaitMessage,
  verifySecretAccessBiometric,
  verifySecretAccessPassword,
} from 'security/secretAccess';

const WIDTH = Dimensions.get('window').width + 80;
const {height: screenHeight} = Dimensions.get('window');
const modalMinHeight = screenHeight / 2.5;
const modalMaxHeight = screenHeight / 3;

const isIpad = WIDTH >= 768;

let ITEM_WIDTH;

if (isIpad) {
  ITEM_WIDTH = Math.round(WIDTH * 0.6);
} else {
  ITEM_WIDTH = Math.round(WIDTH * 0.7);
}

const DEFAULT_TITLE =
  'Please enter your password or fingerprint for confirm the transfer';

const ModalConfirmTransaction = ({
  visible,
  hideModal,
  onSuccess,
  title = DEFAULT_TITLE,
}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);

  const floatingModalHeight = useFloatingHeight();
  const keyboardHeight = useKeyboardHeight();
  const [wrong, setWrong] = useState(false);
  // Set while wrong passwords make the next try wait.
  const [waitMessage, setWaitMessage] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const fingerprint = useSelector(isFingerprint);
  const isSubmittingRef = useRef(false);

  // Which opening of this window a check belongs to: closed in the meantime,
  // the check confirms nothing any more.
  const openingRef = useRef(0);

  useEffect(() => {
    if (!visible) {
      isSubmittingRef.current = false;
    }
    return () => {
      openingRef.current += 1;
    };
  }, [visible]);

  // The screen as it is when the check ends, not when it began.
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  const triggerSuccess = useCallback(() => {
    if (isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    onSuccessRef.current?.();
  }, []);

  // The vault's own biometric copy must open the vault; a bare sensor
  // "yes" is not enough. Without such a copy the password is asked.
  const handleFingerprintAuth = useCallback(async () => {
    const opening = openingRef.current;
    if (
      fingerprint &&
      visible &&
      (await verifySecretAccessBiometric()) &&
      opening === openingRef.current
    ) {
      triggerSuccess();
    }
  }, [fingerprint, triggerSuccess, visible]);

  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    const timer = setTimeout(handleFingerprintAuth, 200);
    return () => clearTimeout(timer);
  }, [handleFingerprintAuth, visible]);

  // One PBKDF2 (600k) per confirm: the KDF is the verifier. `verifying`
  // keeps a double tap from starting a second derivation.
  const onSubmit = async values => {
    if (verifying) {
      return;
    }
    setVerifying(true);
    const opening = openingRef.current;
    try {
      const {ok, waitSeconds} = await verifySecretAccessPassword(
        values.currentPassword,
      );
      if (opening !== openingRef.current) {
        return;
      }
      if (ok) {
        setWaitMessage(null);
        triggerSuccess();
      } else {
        setWrong(true);
        setWaitMessage(
          waitSeconds > 0 ? secretAccessWaitMessage(waitSeconds) : null,
        );
      }
    } catch (e) {
      console.error('Error verifying password', e);
      setWrong(true);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Portal>
      <Modal
        visible={visible}
        contentContainerStyle={{
          marginBottom: keyboardHeight ? 150 : 0,
          backgroundColor: theme.secondaryBackgroundColor,
          width: ITEM_WIDTH,
          alignSelf: 'center',
          borderRadius: 10,
          height: floatingModalHeight > 350 ? modalMaxHeight : modalMinHeight,
        }}
        dismissable={false}>
        <View style={styles.infoList}>
          <View style={styles.infoHeader}>
            <Text style={styles.titleInfo}>{title}</Text>
            <TouchableOpacity
              style={styles.infoIcon}
              onPress={() => {
                hideModal(false);
                setWrong(false);
              }}>
              <CloseIcon width="20" height="20" fill={theme.font} />
            </TouchableOpacity>
          </View>

          <Formik
            enableReinitialize={true}
            initialValues={{
              currentPassword: '',
            }}
            validationSchema={validationSchemaFingerprintVerification}
            onSubmit={onSubmit}>
            {({
              handleChange,
              handleBlur,
              handleSubmit,
              values,
              errors,
              touched,
            }) => (
              <View style={styles.formInput}>
                <TextInput
                  style={styles.input}
                  textColor={theme.font}
                  underlineColor={errors.currentPassword ? 'red' : '#989898'}
                  theme={{
                    colors: {
                      onSurfaceVariant: '#989898',
                      primary: wrong === true ? 'red' : '#989898',
                    },
                  }}
                  activeOutlineColor={errors.currentPassword ? 'red' : '#222'}
                  autoCapitalize="none"
                  returnKeyType="next"
                  secureTextEntry={true}
                  textAlign="center"
                  blurOnSubmit={false}
                  name="currentPassword"
                  onChangeText={handleChange('currentPassword')}
                  onBlur={handleBlur('currentPassword')}
                  onSubmitEditing={handleSubmit}
                  value={values.currentPassword}
                  autoFocus={!fingerprint}
                />

                {wrong === true ? (
                  <Text style={styles.textWarning}>
                    {waitMessage || '* Wrong password'}
                  </Text>
                ) : (
                  <>
                    {errors.currentPassword && touched.currentPassword && (
                      <Text style={styles.textConfirm}>
                        {errors.currentPassword}
                      </Text>
                    )}
                  </>
                )}

                <TouchableOpacity
                  style={{
                    ...styles.button,
                    ...styles.shadow,
                  }}
                  onPress={handleSubmit}>
                  <Text style={styles.buttonTitle}>Verify</Text>
                </TouchableOpacity>
              </View>
            )}
          </Formik>
        </View>
      </Modal>
    </Portal>
  );
};

export default ModalConfirmTransaction;
