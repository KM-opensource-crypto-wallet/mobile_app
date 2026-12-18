import React, {useState, useEffect, useContext} from 'react';
import {
  Dimensions,
  TouchableOpacity,
  View,
  ScrollView,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import {Modal, Text, TextInput} from 'react-native-paper';
import {logOut} from 'security/logOut';
import {ThemeContext} from 'theme/ThemeContext';
import myStyles from './ModalResetStyles';
import {useDispatch} from 'react-redux';
import {useKeyboardHeight} from 'hooks/useKeyboardHeight';
import {wipeAccountAndRestart} from 'utils/wipeAccount';

const WIDTH = Dimensions.get('window').width + 80;

const isIpad = WIDTH >= 768;

let ITEM_WIDTH;

if (isIpad) {
  ITEM_WIDTH = Math.round(WIDTH * 0.6);
} else {
  ITEM_WIDTH = Math.round(WIDTH * 0.7);
}

const ModalReset = ({visible, hideModal, navigation, page}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const [text, setText] = useState('');
  const dispatch = useDispatch();
  const [list, setList] = useState('');
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => {
    setList(page);
  }, [page]);

  const handlerNo = () => {
    if (list === 'Delete Account') {
      hideModal(false);
      navigation.popTo('Sidebar', {
        screen: 'Home',
      });
    } else {
      hideModal(false);
    }
  };

  const handlerYes = async () => {
    if (list === 'Delete Account' || list === 'Forgot') {
      // The same full wipe as "Delete all data": alerts, dApp sessions,
      // scheduled reminders, Google and push sign-out, every stored item,
      // then a restart on the start screen.
      hideModal(false);
      await wipeAccountAndRestart({dispatch, reason: list});
    } else {
      hideModal(false);
      // Hides revealed hidden wallets again and closes Lightning before the
      // sign-in screen shows.
      await dispatch(logOut());
      navigation.reset({
        index: 0,
        routes: [{name: 'Login'}],
      });
    }
  };

  return (
    <Modal
      visible={visible}
      contentContainerStyle={{
        backgroundColor: theme.secondaryBackgroundColor,
        width: ITEM_WIDTH,
        alignSelf: 'center',
        borderRadius: 10,
        marginBottom: keyboardHeight > 0 ? keyboardHeight / 2 : 0,
      }}
      dismissable={false}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{flexGrow: 1}}
          showsVerticalScrollIndicator={false}>
          <View style={styles.infoList}>
            <Text style={styles.titleInfo}>{page}</Text>
            <Text style={styles.info}>
              It will delete all wallets and password. Please make sure you have
              a copy of 12/18/24-word seed phrase. You will need it in order to
              restore your wallet. Without it you will NOT be able to restore
              your wallet and you will lose access to your funds.
            </Text>
            <Text style={styles.info}>
              Write confirm to delete all wallets.
            </Text>
            <TextInput
              style={styles.inputStyle}
              textColor={theme.font}
              theme={{
                colors: {
                  onSurfaceVariant: theme.gray,
                },
              }}
              outlineColor={theme.gray}
              activeOutlineColor={theme.font}
              autoCapitalize="none"
              returnKeyType="done"
              mode="outlined"
              onChangeText={setText}
              value={text}
              placeholder={'Confirm'}
              placeholderTextColor={theme.placeholderColor}
              onSubmitEditing={() => {
                if (text.toLowerCase() === 'confirm') {
                  handlerYes();
                }
              }}
            />
          </View>

          <View style={styles.btnList}>
            <View style={styles.learnBorder}>
              <TouchableOpacity
                style={styles.learnBox}
                onPress={() => handlerNo()}>
                <Text style={styles.learnText}>No</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[
                styles.learnBox,
                text.toLowerCase() !== 'confirm' && {opacity: 0.5},
              ]}
              onPress={() => handlerYes()}
              disabled={text.toLowerCase() !== 'confirm'}>
              <Text style={styles.learnText}>Yes</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

export default ModalReset;
