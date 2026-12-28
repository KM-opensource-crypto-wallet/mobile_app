import {memo} from 'react';
import {View, Text, ActivityIndicator, Modal} from 'react-native';
import {useVisibleUnlessLocked} from 'hooks/useVisibleUnlessLocked';
import myStyles from './InteractionBlockerStyles';

const InteractionBlocker = ({visible, theme}) => {
  const styles = myStyles(theme);
  const isShown = useVisibleUnlessLocked(visible);

  if (!isShown) {
    return null;
  }

  return (
    <Modal visible={isShown} transparent={true}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <ActivityIndicator size="large" color={theme.background} />
          <Text style={styles.title}>Creating wallets...</Text>
          <Text style={styles.subtitle}>Please wait, do not close the app</Text>
        </View>
      </View>
    </Modal>
  );
};

export default memo(InteractionBlocker);
