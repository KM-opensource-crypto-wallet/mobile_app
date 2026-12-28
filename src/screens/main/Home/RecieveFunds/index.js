import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useContext,
} from 'react';
import myStyles from './RecieveFundsStyles';
import QRCode from 'react-native-qrcode-svg';
import {
  TouchableOpacity,
  View,
  Text,
  ScrollView,
  Dimensions,
} from 'react-native';
import CopyIcon from 'assets/images/icons/copy.svg';
import Share from 'react-native-share';
import {CommonActions} from '@react-navigation/native';
import {useKeyboardHeight} from 'hooks/useKeyboardHeight';
import Clipboard from '@react-native-clipboard/clipboard';
import {useSelector} from 'react-redux';
import {getChain} from 'dok-wallet-blockchain-networks/cryptoChain';
import {ThemeContext} from 'theme/ThemeContext';
import {
  getCurrentWalletPhrase,
  selectCurrentCoin,
  selectCurrentWallet,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import LightningDropDown from 'components/LightningDropDown';
import InscriptionsNotice from 'components/InscriptionsNotice';
import {
  getCustomRPCWithData,
  selectAllCustomRpc,
} from 'dok-wallet-blockchain-networks/redux/customRpc/customRpcSelectors';
import {
  markExpectedBackground,
  consumeExpectedBackground,
} from 'utils/expectedBackground';
import {showToast} from 'utils/toast';
import Loading from 'components/Loading';
const SCREEN_WIDTH = Dimensions.get('window').width;

// The kinds of address of a Lightning wallet and who makes them.
const LIGHTNING_ADDRESSES = {
  lightning_address: 'generateSparkAddress',
  btc_mainnet: 'generateInvoiceViaBitcoinAddress',
  invoice: 'generateInvoiceViaBolt11',
};
const COIN_ADDRESS = {kind: 'lightning_address', address: ''};
// Connecting to the Lightning network has no time limit of its own.
const ANSWER_MS = 30000;

const RecieveFunds = ({navigation}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const currentWallet = useSelector(selectCurrentWallet);
  const currentCoin = useSelector(selectCurrentCoin);
  const currentPhrase = useSelector(getCurrentWalletPhrase);
  const allCustomRPC = useSelector(selectAllCustomRpc);
  const isLightning = currentCoin?.chain_name === 'bitcoin_lightning';
  const isHedera = currentCoin?.chain_name === 'hedera';
  // The Hedera address is always the EVM address; the ledger account id
  // (`0.0.N`) is assigned by the first deposit and stored on the coin. A live
  // lookup covers a wallet funded since the last coin refresh.
  const [hederaIds, setHederaIds] = useState(null);
  const hederaAccountId = currentCoin?.accountId ?? hederaIds?.accountId;
  // The note, the address and the code belong together, so they change
  // together, once the address is there. `askedKind` is still being loaded.
  const [shown, setShown] = useState(COIN_ADDRESS);
  const [askedKind, setAskedKind] = useState(null);
  const lastRequest = useRef(0);
  const waitTimer = useRef(null);
  const shownAddress = shown.address || currentCoin?.address || '';
  const [tempState, setTempState] = useState(false);

  useEffect(
    () => () => {
      // Another coin, or the page is left: an answer on its way is too late.
      lastRequest.current += 1;
      clearTimeout(waitTimer.current);
      setAskedKind(null);
      setShown(COIN_ADDRESS);
    },
    [currentCoin?._id, currentCoin?.address],
  );

  useEffect(() => {
    if (!isHedera || currentCoin?.accountId) {
      setHederaIds(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const chain = getChain(currentCoin?.chain_name, currentWallet?.phrase);
        const ids = await chain.getAccountIdentifiers({
          address: currentCoin?.address,
          privateKey: currentCoin?.privateKey,
        });
        if (!cancelled) {
          setHederaIds(ids);
        }
      } catch (error) {
        console.error('Error resolving hedera account identifiers', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    isHedera,
    currentCoin?.accountId,
    currentCoin?.chain_name,
    currentCoin?.address,
    currentCoin?.privateKey,
    currentWallet?.phrase,
  ]);

  const keyboardHeight = useKeyboardHeight();

  const qrCodeRef = useRef();

  const shareQR = useCallback(async () => {
    qrCodeRef.current?.toDataURL(dataUrl => {
      const shareImageBase64 = {
        title: 'React Native',
        url: `data:image/png;base64,${dataUrl.replace(/(\r\n|\n|\r)/gm, '')}`,
        subject: shownAddress, //  for email
        type: 'PNG',
        filename: 'QRCode.png',
        message: shownAddress,
      };
      markExpectedBackground();
      // iOS can finish sharing without leaving the app: no mark may stay.
      Share.open(shareImageBase64)
        .catch(error => console.log(error))
        .finally(() => consumeExpectedBackground());
    });
    setTimeout(() => {
      setTempState(prevState => !prevState);
    }, 0);
  }, [shownAddress]);

  useEffect(() => {
    navigation.dispatch(CommonActions.setParams({shareQR}));
  }, [navigation, shareQR]);

  const hasCoinAddress = !!currentCoin?.address;
  const handleLightningDropDownChange = useCallback(
    async kind => {
      lastRequest.current += 1;
      const request = lastRequest.current;
      clearTimeout(waitTimer.current);
      if (kind === COIN_ADDRESS.kind && hasCoinAddress) {
        // Known already: it needs no connection.
        setAskedKind(null);
        setShown(COIN_ADDRESS);
        return;
      }
      setAskedKind(kind);
      let address;
      try {
        const customRPC = getCustomRPCWithData(
          allCustomRPC,
          currentCoin?.chain_name,
          currentWallet?.clientId,
        );
        const chain = getChain(
          currentCoin?.chain_name,
          currentWallet?.phrase,
          customRPC,
        );
        const answer = await Promise.race([
          chain[LIGHTNING_ADDRESSES[kind]](currentPhrase),
          new Promise((_, reject) => {
            waitTimer.current = setTimeout(
              () => reject(new Error('No answer in time')),
              ANSWER_MS,
            );
          }),
        ]);
        address = answer?.address;
      } catch (error) {
        console.error('Error in making a Lightning address', error);
      }
      if (request !== lastRequest.current) {
        return;
      }
      clearTimeout(waitTimer.current);
      setAskedKind(null);
      if (address) {
        setShown({kind, address});
      } else {
        showToast({
          type: 'errorToast',
          title: 'Address not loaded',
          message:
            'The address before it is shown again. Choose this kind once more to try again.',
        });
      }
    },
    [
      allCustomRPC,
      currentCoin?.chain_name,
      currentPhrase,
      currentWallet?.clientId,
      currentWallet?.phrase,
      hasCoinAddress,
    ],
  );

  return (
    <View
      style={styles.container}
      behavior={keyboardHeight}
      scrollEnabled={false}>
      <ScrollView style={styles.section}>
        {shown.kind === 'btc_mainnet' && !askedKind && (
          <View style={styles.bannerContainer}>
            <Text style={styles.bannerText}>
              Note: On-chain BTC deposits require 4 confirmations before the
              balance is available. You will need to manually claim the deposit
              once confirmed.
            </Text>
          </View>
        )}
        <Text style={styles.title}>
          Receive funds by providing your address or QR code
        </Text>
        <InscriptionsNotice chainName={currentCoin?.chain_name} isReceive />
        <View style={styles.title}>
          <LightningDropDown
            isLightning={isLightning}
            value={askedKind || shown.kind}
            handleLightningDropDownChange={handleLightningDropDownChange}
          />
        </View>
        {askedKind ? (
          <Loading />
        ) : (
          <>
            <Text style={styles.qrContainer}>
              <QRCode
                value={`${currentCoin?.symbol}:${shownAddress}`}
                size={SCREEN_WIDTH * 0.7}
                quietZone={SCREEN_WIDTH * 0.12}
                getRef={ref => (qrCodeRef.current = ref)}
              />
            </Text>
            <Text style={styles.addressTitle}>YOUR ADDRESS</Text>
            <View style={styles.addressContainer}>
              <Text style={styles.address}>{shownAddress}</Text>
              <TouchableOpacity
                onPress={() => {
                  Clipboard.setString(shownAddress);
                }}>
                <CopyIcon fill={theme.background} width={20} height={30} />
              </TouchableOpacity>
            </View>
          </>
        )}
        {isHedera && (
          <>
            <Text style={styles.addressTitle}>ACCOUNT ID</Text>
            {hederaAccountId ? (
              <View style={styles.addressContainer}>
                <Text style={styles.address}>{hederaAccountId}</Text>
                <TouchableOpacity
                  onPress={() => {
                    Clipboard.setString(hederaAccountId);
                  }}>
                  <CopyIcon fill={theme.background} width={20} height={30} />
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.hederaNote}>
                Assigned automatically after your first HBAR deposit. Anyone can
                send HBAR to the address above; the sender covers the one-time
                account creation fee.
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
};

export default RecieveFunds;
