import React, {
  forwardRef,
  useContext,
  useImperativeHandle,
  useRef,
} from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  BottomSheetScrollView,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import DokBottomSheet from 'components/BottomSheet';
import {ThemeContext} from 'theme/ThemeContext';

const SIGNATURE_NOTE =
  "The site may not accept a changed amount. If it fails, try again with the site's amount.";

const Choice = ({selected, title, children, onPress, styles}) => (
  <TouchableOpacity
    style={[styles.choice, selected && styles.choiceSelected]}
    onPress={onPress}
    accessibilityRole="radio"
    accessibilityState={{selected}}>
    <View style={[styles.radio, selected && styles.radioSelected]}>
      {selected && <View style={styles.radioDot} />}
    </View>
    <View style={styles.choiceBody}>
      <Text style={styles.choiceTitle}>{title}</Text>
      {children}
    </View>
  </TouchableOpacity>
);

/**
 * The approval amount of a WalletConnect approve or permit: the amount the
 * site asked for, or a custom one in token units. Display and input only:
 * the state, the checks and what Save keeps live in
 * useWalletConnectApprovalEdit; the walletConnect thunk checks the amount
 * again before signing.
 */
const ApprovalAmountSheet = forwardRef(
  (
    {
      siteAmount,
      symbol,
      balance,
      choice,
      customText,
      error,
      isSignature,
      onChoose,
      onChangeCustomText,
      onSave,
    },
    ref,
  ) => {
    const {theme} = useContext(ThemeContext);
    const {height: windowHeight} = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const styles = myStyles(theme, insets.bottom);
    const bottomSheetRef = useRef(null);

    useImperativeHandle(ref, () => ({
      present: () => bottomSheetRef.current?.present(),
      close: () => bottomSheetRef.current?.close(),
    }));
    const close = () => bottomSheetRef.current?.close();
    const isCustom = choice === 'custom';
    const saveDisabled = isCustom && !!error;

    return (
      <DokBottomSheet
        bottomSheetRef={sheetRef => (bottomSheetRef.current = sheetRef)}
        enableDynamicSizing={true}
        maxDynamicContentSize={Math.round(windowHeight * 0.85)}
        onDismiss={close}>
        <BottomSheetScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <MaterialCommunityIcons
              name="pencil-outline"
              size={24}
              color={theme.background}
            />
            <Text style={styles.title}>{'Approval amount'}</Text>
          </View>
          <Text style={styles.hint}>
            {`The most ${
              symbol || 'of this token'
            } the spender may move from your wallet.`}
          </Text>
          <Choice
            selected={!isCustom}
            title="Requested by site"
            onPress={() => onChoose('site')}
            styles={styles}>
            <Text style={styles.choiceValue}>{siteAmount}</Text>
          </Choice>
          <Choice
            selected={isCustom}
            title="Custom amount"
            onPress={() => onChoose('custom')}
            styles={styles}>
            {isCustom && (
              <>
                <View
                  style={[
                    styles.inputRow,
                    {borderColor: error ? theme.error : theme.headerBorder},
                  ]}>
                  <BottomSheetTextInput
                    style={styles.input}
                    value={customText}
                    onChangeText={onChangeCustomText}
                    placeholder="Enter amount"
                    placeholderTextColor={theme.gray}
                    keyboardType="decimal-pad"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoFocus
                  />
                  {!!symbol && <Text style={styles.symbol}>{symbol}</Text>}
                </View>
                {balance != null && (
                  <Text style={styles.hint}>
                    {`Your balance: ${balance}${symbol ? ` ${symbol}` : ''}`}
                  </Text>
                )}
                {!!error && <Text style={styles.errorText}>{error}</Text>}
              </>
            )}
          </Choice>
          {isSignature && <Text style={styles.note}>{SIGNATURE_NOTE}</Text>}
          <TouchableOpacity
            style={[styles.button, saveDisabled && styles.buttonDisabled]}
            disabled={saveDisabled}
            onPress={() => {
              onSave();
              close();
            }}>
            <Text style={styles.buttonText}>{'Save'}</Text>
          </TouchableOpacity>
        </BottomSheetScrollView>
      </DokBottomSheet>
    );
  },
);

const myStyles = (theme, bottomInset = 0) =>
  StyleSheet.create({
    content: {
      padding: 20,
      paddingBottom: 20 + bottomInset,
      backgroundColor: theme.backgroundColor,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 12,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.headerBorder,
    },
    title: {
      fontSize: 18,
      fontFamily: 'Roboto-Regular',
      color: theme.font,
      fontWeight: '600',
    },
    choice: {
      flexDirection: 'row',
      gap: 12,
      padding: 14,
      marginTop: 12,
      borderWidth: 1.5,
      borderColor: theme.headerBorder,
      borderRadius: 12,
    },
    choiceSelected: {
      borderColor: theme.background,
      borderWidth: 2,
      backgroundColor: theme.background + '15',
    },
    radio: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: theme.gray,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    radioSelected: {borderColor: theme.background},
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.background,
    },
    choiceBody: {flex: 1, gap: 6},
    choiceTitle: {
      fontSize: 15,
      fontFamily: 'Roboto-Regular',
      color: theme.font,
      fontWeight: '600',
    },
    choiceValue: {
      fontSize: 14,
      fontFamily: 'Roboto-Regular',
      color: theme.gray,
    },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      height: 50,
      borderWidth: 1,
      borderRadius: 10,
      paddingHorizontal: 14,
      marginTop: 4,
    },
    input: {
      flex: 1,
      fontSize: 16,
      fontFamily: 'Roboto-Regular',
      color: theme.font,
    },
    symbol: {
      fontSize: 14,
      fontFamily: 'Roboto-Regular',
      color: theme.gray,
      marginLeft: 8,
    },
    hint: {
      fontSize: 12,
      fontFamily: 'Roboto-Regular',
      color: theme.gray,
      lineHeight: 18,
    },
    errorText: {
      fontSize: 12,
      fontFamily: 'Roboto-Regular',
      color: theme.error,
      lineHeight: 18,
    },
    note: {
      fontSize: 13,
      fontFamily: 'Roboto-Regular',
      color: theme.font,
      lineHeight: 19,
      marginTop: 16,
    },
    button: {
      height: 50,
      borderRadius: 12,
      backgroundColor: theme.background,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 20,
      marginBottom: 16,
    },
    buttonDisabled: {
      backgroundColor: '#708090',
    },
    buttonText: {
      fontSize: 16,
      fontFamily: 'Roboto-Regular',
      color: theme.title,
      fontWeight: '600',
    },
  });

export default ApprovalAmountSheet;
