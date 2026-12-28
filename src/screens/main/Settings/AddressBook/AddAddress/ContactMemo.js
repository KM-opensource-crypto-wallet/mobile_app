import React, {useContext, useEffect} from 'react';
import {Text} from 'react-native';
import {TextInput} from 'react-native-paper';
import {isMemoSupportChain} from 'dok-wallet-blockchain-networks/helper';
import {ThemeContext} from 'theme/ThemeContext';
import useAddressMemo from 'hooks/useAddressMemo';
import {setSendFormFields} from 'utils/sendFormFields';
import myStyles from './AddAddressStyles';

/**
 * The memo or tag of a contact, on networks that have one. Many exchanges use
 * one address for all customers and tell them apart by it. A scanned code
 * fills in both: `scanned` is {address, memo, refreshKey}.
 */
const ContactMemo = ({formik, scanned}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const {values, errors, handleChange, handleBlur} = formik;
  const {setValues, setFieldValue} = formik;
  const {address, memo} = scanned;
  const takeMemo = useAddressMemo({
    address: values.address,
    memo: values.memo,
    setFieldValue,
  });

  useEffect(() => {
    if (address) {
      setSendFormFields(setValues, {address, ...takeMemo(address, memo)});
    }
    // A code that is scanned again fills in the same values again.
  }, [address, memo, scanned.refreshKey, takeMemo, setValues]);

  if (!isMemoSupportChain(values.networkInput?.value)) {
    return null;
  }
  // Also untouched: it can come from a code, and "Save" is off then.
  const error = errors.memo;
  return (
    <>
      <TextInput
        style={styles.input}
        textColor={theme.font}
        label="Optional Memo or Tag"
        placeholder={'Enter Memo or Tag'}
        theme={{colors: {onSurfaceVariant: error ? 'red' : theme.gray}}}
        outlineColor={error ? 'red' : theme.gray}
        activeOutlineColor={error ? 'red' : theme.font}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        mode="outlined"
        name="memo"
        onChangeText={handleChange('memo')}
        onBlur={handleBlur('memo')}
        value={values.memo}
      />
      {!!error && <Text style={styles.textConfirm}>{error}</Text>}
    </>
  );
};

export default ContactMemo;
