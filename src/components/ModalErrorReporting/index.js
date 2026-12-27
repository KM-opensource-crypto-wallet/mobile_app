import React, {useContext} from 'react';
import {ScrollView, StyleSheet, TouchableOpacity, View} from 'react-native';
import {Modal, Portal, Text} from 'react-native-paper';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThemeContext} from 'theme/ThemeContext';
import myStyles from 'components/ModalHideWalletConfirm/ModalHideWalletConfirmStyles';

const POINTS = [
  {
    icon: 'alert-circle-outline',
    text: 'When the app crashes or something fails, a report goes to Sentry so we can fix it.',
  },
  {
    icon: 'file-document-outline',
    text: 'It includes the error, recent app activity, the transaction ID of a failed payment, app version, device model and Support ID.',
  },
  {
    icon: 'shield-lock-outline',
    text: 'Your recovery phrase, private keys and password are never sent or shared.',
  },
  {
    icon: 'clock-alert-outline',
    text: "If you turn it off, we can't see your errors, so fixes may take longer and support can't look them up.",
  },
  {icon: 'cog-outline', text: 'You can change this anytime in Settings.'},
];

const ModalErrorReporting = ({visible, onChoose}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);

  return (
    <Portal>
      <Modal
        visible={visible}
        dismissable={false}
        contentContainerStyle={styles.contentContainer}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.iconBadge}>
            <MaterialCommunityIcons
              name="bug-outline"
              size={26}
              color={theme.background}
            />
          </View>
          <Text style={styles.title}>Send error reports?</Text>
          <View style={styles.bulletList}>
            {POINTS.map(point => (
              <View style={styles.bulletRow} key={point.icon}>
                <MaterialCommunityIcons
                  name={point.icon}
                  size={18}
                  color={theme.background}
                  style={localStyles.pointIcon}
                />
                <Text style={styles.bulletText}>{point.text}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={styles.btnList}>
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPress={() => onChoose(true)}>
            <Text style={styles.primaryBtnText}>Continue</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.7}
            onPress={() => onChoose(false)}>
            <Text style={styles.secondaryBtnText}>Turn off</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </Portal>
  );
};

const localStyles = StyleSheet.create({
  pointIcon: {
    marginRight: 10,
    marginTop: 1,
  },
});

export default ModalErrorReporting;
