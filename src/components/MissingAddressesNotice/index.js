import React, {useContext, useState} from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useDispatch, useSelector} from 'react-redux';
import {getMissingAddressesText} from 'dok-wallet-blockchain-networks/helper/restoreResult';
import {
  selectCurrentWalletClientId,
  selectMissingAddresses,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {forgetMissingAddresses} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {ThemeContext} from 'theme/ThemeContext';
import homeStyles from 'screens/main/Home/HomeScreen/HomeScreenStyles';
import modalStyles from 'components/ModalDelegation/ModalDelegationStyles';

// Names the addresses of the open wallet that a restore could not bring back.
// Not a toast: the next one would take its place, a long list would be cut, and
// it would outlast a wallet that hides itself.
const MissingAddressesNotice = () => {
  const {theme} = useContext(ThemeContext);
  const styles = homeStyles(theme);
  const windowStyles = modalStyles(theme);
  const dispatch = useDispatch();
  const clientId = useSelector(selectCurrentWalletClientId);
  const text = getMissingAddressesText(useSelector(selectMissingAddresses));
  const [openedFor, setOpenedFor] = useState(null);

  // A wallet that hid itself and is opened again starts with the closed list.
  if (openedFor && openedFor !== clientId) {
    setOpenedFor(null);
  }
  if (!text) {
    return null;
  }

  const close = () => setOpenedFor(null);
  const forget = () => {
    close();
    dispatch(forgetMissingAddresses({clientId}));
  };

  return (
    <View style={styles.syncView}>
      <Text style={styles.syncTitle} numberOfLines={2}>
        Some addresses of this wallet are missing
      </Text>
      <TouchableOpacity
        style={styles.syncButton}
        onPress={() => setOpenedFor(clientId)}>
        <Text style={styles.syncButtonTitle}>View</Text>
      </TouchableOpacity>
      <Modal
        visible={openedFor === clientId}
        transparent
        animationType="fade"
        onRequestClose={close}>
        <View style={windowStyles.overlay}>
          <View style={[windowStyles.card, localStyles.card]}>
            <Text style={windowStyles.title}>Missing addresses</Text>
            <ScrollView style={localStyles.list}>
              <Text style={windowStyles.message} selectable>
                {text}
              </Text>
            </ScrollView>
            <Text style={windowStyles.message}>
              Press "Done" when you no longer need this list.
            </Text>
            <View style={windowStyles.btnRow}>
              <TouchableOpacity
                style={windowStyles.secondaryBtn}
                onPress={close}>
                <Text style={windowStyles.secondaryBtnText}>Later</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={windowStyles.primaryBtnInRow}
                onPress={forget}>
                <Text style={windowStyles.primaryBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const localStyles = StyleSheet.create({
  card: {maxHeight: '80%'},
  // Shorter than its text when there is no room: then it scrolls.
  list: {flexGrow: 0, flexShrink: 1},
});

export default MissingAddressesNotice;
