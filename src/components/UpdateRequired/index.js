import React, {useContext} from 'react';
import {Linking, ScrollView, Text, TouchableOpacity, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {getBundleId} from 'react-native-device-info';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThemeContext} from 'theme/ThemeContext';
import {IS_ANDROID, IS_IOS} from 'utils/dimensions';
import {
  consumeExpectedBackground,
  markExpectedBackground,
} from 'utils/expectedBackground';
import {IOS_APPSTORE_URL, IS_KIML_WALLET, WL_APP_NAME} from 'utils/wlData';
import myStyles from './styles';

const APK_STEPS = [
  {
    icon: 'web',
    text: 'Tap "Open Kimlwallet" button below to visit kimlwallet.com',
  },
  {
    icon: 'download',
    text: 'On the website, locate and tap the "Download APK" button',
  },
  {
    icon: 'folder-open',
    text: 'Once the APK is downloaded, locate it in your Downloads folder',
  },
  {
    icon: 'cog-outline',
    text: 'Enable "Install from Unknown Sources" in your device settings if prompted',
  },
  {
    icon: 'check-circle',
    text: 'Open the downloaded APK file and follow the installation prompts',
  },
];

// Where this app gets its new version from.
const getUpdateSource = () => {
  if (IS_KIML_WALLET && IS_ANDROID) {
    return {
      url: 'https://kimlwallet.com',
      button: 'Open Kimlwallet',
      text: `A new version of ${WL_APP_NAME} is available. Please download and install the latest APK to continue using the app.`,
      steps: APK_STEPS,
    };
  }
  return {
    url: IS_IOS
      ? IOS_APPSTORE_URL
      : `https://play.google.com/store/apps/details?id=${getBundleId()}`,
    button: 'Update',
    text: `There is a new version of ${WL_APP_NAME} in the ${
      IS_IOS ? 'App Store' : 'Play Store'
    }. Please update it to continue using the app.`,
    steps: [],
  };
};

/** Shown instead of the app while it is too old. `message`: of the server. */
const UpdateRequired = ({message}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const {url, button, text, steps} = getUpdateSource();

  const onPressUpdate = async () => {
    try {
      markExpectedBackground();
      await Linking.openURL(url);
    } catch (e) {
      consumeExpectedBackground();
      console.error('Error in click of update', e);
    }
  };

  return (
    <SafeAreaView style={styles.safeAreaView}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.iconContainer}>
          <MaterialCommunityIcons
            name="cloud-download"
            size={60}
            color={theme.background}
          />
        </View>
        <Text style={styles.title}>{'New Update Available!'}</Text>
        <Text style={styles.info}>{message || text}</Text>
        {steps.map(step => (
          <View style={styles.step} key={step.icon}>
            <MaterialCommunityIcons
              name={step.icon}
              size={22}
              color={theme.background}
            />
            <Text style={styles.stepText}>{step.text}</Text>
          </View>
        ))}
      </ScrollView>
      <TouchableOpacity style={styles.button} onPress={onPressUpdate}>
        <Text style={styles.buttonText}>{button}</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

export default UpdateRequired;
