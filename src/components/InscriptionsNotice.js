import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {
  INSCRIPTIONS_NOTICE,
  showsInscriptionsNotice,
} from 'dok-wallet-blockchain-networks/helper/inscriptionsNotice';

// Bitcoin receive and send screens: the wallet does not track inscriptions
// or runes.
const InscriptionsNotice = ({chainName, isReceive = false}) =>
  showsInscriptionsNotice(chainName, {isReceive}) ? (
    <View style={styles.container}>
      <Text style={styles.text}>{INSCRIPTIONS_NOTICE}</Text>
    </View>
  ) : null;

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFF3CD',
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
  },
  text: {
    fontFamily: 'Roboto-Regular',
    fontSize: 13,
    color: '#856404',
    textAlign: 'center',
  },
});

export default InscriptionsNotice;
