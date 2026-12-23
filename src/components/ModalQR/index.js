import React, {useContext} from 'react';
import {Dimensions, View} from 'react-native';
import {Modal, Text} from 'react-native-paper';
import myStyles from './ModalQRStyles';
import {ThemeContext} from 'theme/ThemeContext';

// Says that a scanned code or an opened link is for a chain the wallet does
// not support.
export const ModalQR = ({visible, hideModal, qrScheme}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);

  const WIDTH = Dimensions.get('window').width + 80;
  const ITEM_WIDTH = Math.round(WIDTH * 0.7);
  const {height: screenHeight} = Dimensions.get('window');

  const containerStyle = {
    backgroundColor: 'white',
    padding: 10,
    width: ITEM_WIDTH,
    flexDirection: 'column',
    alignSelf: 'center',
    borderRadius: 10,
    height: screenHeight / 8,
  };

  return (
    <Modal
      visible={visible}
      contentContainerStyle={containerStyle}
      onDismiss={() => hideModal(false)}>
      <View>
        <Text style={styles.info2}>
          {qrScheme
            ? `Currently we are not supporting "${
                typeof qrScheme === 'string'
                  ? qrScheme?.toUpperCase()
                  : 'not known'
              }" chain`
            : 'Address not supported yet'}
        </Text>
      </View>
    </Modal>
  );
};
