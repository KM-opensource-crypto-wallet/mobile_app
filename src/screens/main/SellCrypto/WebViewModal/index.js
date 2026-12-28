import React, {useContext, useState} from 'react';
import {
  ActivityIndicator,
  Modal,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import {ThemeContext} from 'theme/ThemeContext';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {IS_ANDROID} from 'utils/dimensions';
import {readSellReturnUrl, sellReturnLinkData} from 'utils/sellReturnUrl';
import {useVisibleUnlessLocked} from 'hooks/useVisibleUnlessLocked';
import {showToast} from 'utils/toast';
import myStyles from './WebViewModalStyles';

const getHost = urlString => {
  try {
    return new URL(urlString).host;
  } catch (e) {
    return '';
  }
};

export const WebViewModal = props => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const insets = useSafeAreaInsets();
  const [currentUrl, setCurrentUrl] = useState('');
  const isShown = useVisibleUnlessLocked(props.visible);

  // The modal renders in its own window with statusBarTranslucent, where
  // SafeAreaView reports no insets - on Android the app is not edge-to-edge
  // so insets.top is 0 while the window still draws under the status bar.
  // Pad manually and fall back to the status bar height.
  const topInset = Math.max(
    insets.top,
    IS_ANDROID ? StatusBar.currentHeight || 0 : 0,
  );
  const displayHost = getHost(currentUrl) || getHost(props.uri);

  const closeModal = (success, data) => {
    setCurrentUrl('');
    props.onClose?.(success, data);
  };

  const onCloseHandler = () => {
    closeModal();
  };

  const onShouldStartLoadWithRequest = request => {
    const queryParams = readSellReturnUrl(request.url);
    if (queryParams) {
      closeModal(true, sellReturnLinkData(queryParams));
      return false;
    }
    // The provider page may only open web pages inside this view. Any other
    // link type (the wallet's own links, other apps, phone numbers) is
    // neither loaded nor handed to the phone.
    return /^https:\/\//i.test(request.url) || request.url === 'about:blank';
  };

  const onNavigationStateChange = navState => {
    setCurrentUrl(navState?.url || '');
  };

  const onWebViewError = syntheticEvent => {
    const {nativeEvent} = syntheticEvent;
    // The page address can carry the wallet address, so only the code and
    // text of the error are logged.
    console.warn('WebView error:', nativeEvent?.code, nativeEvent?.description);
    closeModal(false);
    showToast({
      type: 'errorToast',
      title: 'Page not loaded',
      message:
        'The page of the provider could not be loaded. Check your connection and try again.',
    });
  };

  return (
    <Modal
      animationType="slide"
      visible={isShown}
      statusBarTranslucent={true}
      onRequestClose={onCloseHandler}>
      <View style={[styles.container, {paddingBottom: insets.bottom}]}>
        <View style={[styles.headerContainer, {paddingTop: topInset}]}>
          <View style={styles.header}>
            <View style={styles.headerCenter}>
              {!!props.title && (
                <Text style={styles.title} numberOfLines={1}>
                  {props.title}
                </Text>
              )}
              {!!displayHost && (
                <Text style={styles.domain} numberOfLines={1}>
                  {displayHost}
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.doneButton}
              hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
              onPress={onCloseHandler}>
              <Text style={styles.doneText}>{'Done'}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <WebView
          // Every link goes through onShouldStartLoadWithRequest; links
          // outside this list would be handed to the phone unchecked.
          originWhitelist={['*']}
          source={{uri: props.uri}}
          style={styles.webview}
          onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
          onNavigationStateChange={onNavigationStateChange}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          allowsBackForwardNavigationGestures={false}
          cacheEnabled={false}
          sharedCookiesEnabled={false}
          onError={onWebViewError}
          renderLoading={() => (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={theme.background} />
            </View>
          )}
        />
      </View>
    </Modal>
  );
};
