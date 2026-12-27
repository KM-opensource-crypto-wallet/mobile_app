import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Text,
  TouchableOpacity,
  Dimensions,
  Linking,
  View,
  StyleSheet,
} from 'react-native';

// import QRCodeScanner from 'react-native-qrcode-scanner';
import * as Animatable from 'react-native-animatable';
import myStyles from './ScannerStyles';
import {ThemeContext} from 'theme/ThemeContext';
import {
  parseCryptoQrCodeString,
  PAYMENT_LINK_CONFLICT_TOAST,
} from 'dok-wallet-blockchain-networks/helper/paymentLinkFields';
import {shallowEqual, useDispatch, useSelector} from 'react-redux';
import {selectUserCoins} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {getQrCoinCandidates, getQrCoinLabel} from 'utils/qrScan';
import {showToast} from 'utils/toast';
import {setCurrentCoin} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import DeviceInfo from 'react-native-device-info';
import {TextInput} from 'react-native-paper';
import {connectToSite} from 'utils/connectToSite';
import {
  Camera,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  markExpectedBackground,
  consumeExpectedBackground,
} from 'utils/expectedBackground';

const {width: SCREEN_WIDTH, height: SCREEN_HEIGHT} = Dimensions.get('window');
const screenAspectRatio = SCREEN_HEIGHT / SCREEN_WIDTH;

console.disableYellowBox = true;

// The pages that take an address, and maybe an amount, from a scanned code.
const ADDRESS_PAGES = [
  'ManageCoins',
  'SendFunds',
  'AddAddress',
  'SchedulePayment',
  'Home',
];

// export let web3wallet: IWeb3Wallet <- Add if using TS
// export let core: ICore <- Add if using TS

// const core = new Core({
//   projectId: '9017845dff00ce0da473dd63f21cbef9', //process.env.PROJECT_ID,
// });

// export async function createWeb3Wallet() {
//   const web3wallet = await Web3Wallet.init({
//     core, // <- pass the shared `core` instance
//     metadata: {
//       name: 'Demo React Native Wallet',
//       description: 'Demo RN Wallet to interface with Dapps',
//       url: 'www.walletconnect.com',
//       icons: [],
//     },
//   });
// }

const Scanner = ({navigation, route}) => {
  const {theme} = useContext(ThemeContext);
  const {bottom} = useSafeAreaInsets();
  const styles = myStyles(theme, bottom);
  const page = route.params.page;
  const walletConnect = route.params.walletConnect;
  const dispatch = useDispatch();
  const allUserCoins = useSelector(selectUserCoins, shallowEqual);
  const [isSimulator, setIsSimulator] = useState(false);
  const [text, setText] = useState('');
  // Set while the user is asked which network a scanned code is for: the
  // code names a ticker that several of the wallet's coins share.
  const [networkChoice, setNetworkChoice] = useState(null);
  const {hasPermission, requestPermission} = useCameraPermission();
  const device = useCameraDevice('back');
  const format = useCameraFormat(device, [
    {fps: 60},
    {videoAspectRatio: screenAspectRatio},
    {videoResolution: 'max'},
    {photoAspectRatio: screenAspectRatio},
    {photoResolution: 'max'},
  ]);
  const [isCameraRefused, setIsCameraRefused] = useState(false);
  const processingQR = useRef(false);
  // Set once a refused code closes the scanner. The camera reports the code
  // again until it is gone, and going back twice closes the form behind it.
  const isClosing = useRef(false);

  useEffect(() => {
    // const init = async () => {
    //   await createWeb3Wallet();
    // };
    // init();
    DeviceInfo.isEmulator().then(isEmulator => {
      // false
      setIsSimulator(isEmulator);
    });
  }, []);

  // Opens the send screen for one coin with what the code carried.
  const openSendForCoin = useCallback(
    (coin, coinObj) => {
      setNetworkChoice(null);
      dispatch(setCurrentCoin(coin?._id));
      setTimeout(() => {
        navigation.navigate({
          name: 'SendFunds',
          params: {
            showModal: false,
            qrScheme: coinObj?.scheme,
            qrAddress: coinObj?.address,
            qrAmount: coinObj?.parameters?.amount,
            qrSplToken: coinObj?.parameters?.['spl-token'],
            ...(coinObj?.memo ? {memo: coinObj.memo} : {}),
            newDateToString: new Date().toISOString(),
          },
          pop: true,
        });
      }, 0);
    },
    [dispatch, navigation],
  );

  const onSuccess = useCallback(
    ({data}) => {
      if (
        typeof data === 'string' &&
        data?.slice(0, 2) === 'wc' &&
        walletConnect
      ) {
        connectToSite(data);
        navigation.popTo('Sidebar', {
          screen: 'Home',
        });
      } else if (page === 'ImportWalletByPrivateKey' || page === 'NewMessage') {
        navigation.navigate({
          name: page,
          params: {
            data,
          },
          pop: true,
        });
      } else if (
        ADDRESS_PAGES.includes(page) &&
        parseCryptoQrCodeString(data).refusal
      ) {
        isClosing.current = true;
        showToast(parseCryptoQrCodeString(data).refusal);
        navigation.goBack();
      } else if (page === 'ManageCoins') {
        const coinObj = parseCryptoQrCodeString(data);
        navigation.navigate({
          name: route.params.page,
          params: {
            qrContractAddress: coinObj?.address,
            newDateToString: new Date().toISOString(),
            selectedNetwork: route.params.selectedNetwork,
          },
          pop: true,
        });
      } else if (
        page === 'SendFunds' ||
        page === 'AddAddress' ||
        page === 'SchedulePayment'
      ) {
        const coinObj = parseCryptoQrCodeString(data);
        // The send screens check the code's coin against their own
        // (utils/qrScan getQrPrefill): a code for another coin fills in no
        // amount and shows a warning there.
        navigation.navigate({
          name: route.params.page,
          params: {
            showModal: false,
            qrAddress: coinObj?.address,
            qrAmount: coinObj?.parameters?.amount,
            qrScheme: coinObj?.scheme,
            // Solana Pay names a token by its mint.
            qrSplToken: coinObj?.parameters?.['spl-token'],
            // The memo / destination tag of the code, when it has one.
            ...(coinObj?.memo && page !== 'AddAddress'
              ? {memo: coinObj.memo}
              : {}),
            newDateToString: new Date().toISOString(),
          },
          pop: true,
        });
      } else if (typeof page === 'string' && page.endsWith('Memo')) {
        // '<Screen>Memo' returns the scanned memo to <Screen>
        // (SendFundsMemo -> SendFunds, SchedulePaymentMemo -> SchedulePayment).
        navigation.navigate({
          name: page.slice(0, -'Memo'.length),
          params: {
            memo: data,
          },
          pop: true,
        });
      } else if (page === 'Home') {
        const coinObj = parseCryptoQrCodeString(data);
        const candidates = getQrCoinCandidates(
          allUserCoins,
          coinObj?.scheme,
          coinObj?.parameters?.['spl-token'],
        );
        if (candidates.length > 1) {
          // Several networks have this ticker: the user picks, the scanner
          // never does.
          setNetworkChoice({coins: candidates, coinObj});
        } else if (candidates.length === 1) {
          openSendForCoin(candidates[0], coinObj);
        } else {
          navigation.navigate('Sidebar', {
            screen: 'Home',
            params: {
              showModal: true,
              qrScheme: coinObj?.scheme,
              qrAddress: coinObj?.address,
              qrAmount: coinObj?.parameters?.amount,
              newDateToString: new Date().toISOString(),
            },
            pop: true,
          });
        }
      }
      // navigation.navigate({
      //   name: route.params.page,
      //   params: {showModal: true, data},
      // });
    },
    [
      allUserCoins,
      navigation,
      openSendForCoin,
      page,
      route.params.page,
      route.params.selectedNetwork,
      walletConnect,
    ],
  );

  const makeSlideOutTranslation = (translationType, fromValue, toValue) => {
    return {
      from: {
        [translationType]: fromValue,
      },
      to: {
        [translationType]: toValue,
      },
    };
  };

  const onCodeScanned = useCallback(
    async codes => {
      const value = codes[0]?.value;
      if (
        value &&
        !processingQR.current &&
        !isClosing.current &&
        !networkChoice
      ) {
        processingQR.current = true;
        onSuccess({
          data: value,
        });
        processingQR.current = false;
      }
    },
    [onSuccess, networkChoice],
  );

  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned,
  });

  useEffect(() => {
    if (hasPermission) {
      return;
    }
    // The Android system permission dialog backgrounds the app - mark it as
    // self-initiated so the login modal/relock listeners in components/main.js
    // don't treat it as the user leaving. Cleared once the request settles so
    // no stale mark can suppress a later, genuine background (on iOS the
    // dialog never fires 'background', so the mark would otherwise linger).
    markExpectedBackground();
    requestPermission()
      .catch(() => false)
      .then(isAllowed => {
        consumeExpectedBackground();
        // Asked before and refused: the system shows no question any more.
        setIsCameraRefused(!isAllowed);
      });
  }, [hasPermission, requestPermission]);

  const openCameraSettings = useCallback(async () => {
    markExpectedBackground();
    try {
      await Linking.openSettings();
    } catch (e) {
      consumeExpectedBackground();
      console.error('The settings could not be opened', e);
    }
  }, []);

  const networkPicker = networkChoice ? (
    <View style={styles.networkChoice}>
      <Text style={styles.networkChoiceTitle}>
        {`Which network is this ${networkChoice.coinObj?.scheme} code for?`}
      </Text>
      <Text style={styles.networkChoiceInfo}>
        {
          'Ask the receiver if you are not sure. Funds sent on the wrong network can be lost.'
        }
      </Text>
      {networkChoice.coins.map(coin => (
        <TouchableOpacity
          key={coin?._id}
          style={styles.networkChoiceItem}
          onPress={() => openSendForCoin(coin, networkChoice.coinObj)}>
          <Text style={styles.networkChoiceItemText}>
            {getQrCoinLabel(coin)}
          </Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        style={styles.networkChoiceItem}
        onPress={() => setNetworkChoice(null)}>
        <Text style={styles.networkChoiceCancel}>{'Cancel'}</Text>
      </TouchableOpacity>
    </View>
  ) : null;

  if (isSimulator) {
    return (
      <View style={{flex: 1, paddingTop: 100}}>
        <TextInput
          textColor={theme.font}
          label="Scanner Text"
          placeholder={'Enter Scanner Text'}
          autoCapitalize="none"
          mode="outlined"
          name="Scanner text"
          onChangeText={setText}
          value={text}
        />
        <TouchableOpacity
          style={{
            height: 40,
            marginTop: 30,
            width: '100%',
            backgroundColor: 'blue',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onPress={() => {
            onSuccess({data: text});
          }}>
          <Text style={{color: 'white', fontSize: 18}}>Done</Text>
        </TouchableOpacity>
        {networkPicker}
      </View>
    );
  }

  const rectDimensions = SCREEN_WIDTH * 0.65;
  const rectBorderWidth = SCREEN_WIDTH * 0.005;
  const innerRectSize = rectDimensions - rectBorderWidth * 2;
  const scanBarHeight = SCREEN_WIDTH * 0.0025;
  // Animation should move from top to bottom of the inner rectangle
  // Start at top edge: -(innerRectSize / 2 - scanBarHeight / 2)
  // End at bottom edge: (innerRectSize / 2 - scanBarHeight / 2)
  const animationStart = -(innerRectSize / 2 - scanBarHeight / 2);
  const animationEnd = innerRectSize / 2 - scanBarHeight / 2;

  return (
    <>
      {/* Full screen black background to prevent flash */}
      <View
        style={{...StyleSheet.absoluteFillObject, backgroundColor: '#000000'}}
      />

      <View style={{flex: 1}}>
        {/* Overlay structure */}
        <View style={styles.overlayContainer}>
          <View style={styles.topOverlay} />
          <View style={{flexDirection: 'row'}}>
            <View style={styles.leftAndRightOverlay} />

            <View style={styles.rectangle}>
              {/* Camera only in the rectangle */}
              {hasPermission && device && (
                <Camera
                  codeScanner={codeScanner}
                  format={format}
                  device={device}
                  isActive={true}
                  style={styles.cameraView}
                />
              )}

              <Animatable.View
                style={styles.scanBar}
                direction="alternate-reverse"
                iterationCount="infinite"
                duration={1700}
                easing="linear"
                animation={makeSlideOutTranslation(
                  'translateY',
                  animationStart,
                  animationEnd,
                )}
              />
            </View>

            <View style={styles.leftAndRightOverlay} />
          </View>

          <View style={styles.bottomOverlay} />

          <View style={styles.btnContainer}>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Text style={styles.btn}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </View>
        {isCameraRefused && !hasPermission && (
          <View style={styles.networkChoice}>
            <Text style={styles.networkChoiceTitle}>
              {'The camera is not allowed'}
            </Text>
            <Text style={styles.networkChoiceInfo}>
              {
                'To scan a code, allow the camera for this app in the settings of your phone.'
              }
            </Text>
            <TouchableOpacity
              style={styles.networkChoiceItem}
              onPress={openCameraSettings}>
              <Text style={styles.networkChoiceCancel}>{'Open Settings'}</Text>
            </TouchableOpacity>
          </View>
        )}
        {networkPicker}
      </View>
    </>
  );
};

export default Scanner;
