import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

// Says that amounts or a history are the last known ones (helper/unreadNotes).
const UnreadNote = ({text}) =>
  text ? (
    <View style={styles.container}>
      <Text style={styles.text}>{text}</Text>
    </View>
  ) : null;

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFF3CD',
    borderRadius: 8,
    padding: 12,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  text: {
    fontFamily: 'Roboto-Regular',
    fontSize: 13,
    color: '#856404',
    textAlign: 'center',
  },
});

export default UnreadNote;
