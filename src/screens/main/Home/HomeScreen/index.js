import React, {
  useState,
  useEffect,
  useContext,
  useRef,
  useCallback,
} from 'react';
import {AppState, TouchableOpacity, View, Text} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import myStyles from './HomeScreenStyles';
import {Portal, Provider} from 'react-native-paper';
import {ModalQR} from 'components/ModalQR';
import {useSelector, useDispatch, useStore, shallowEqual} from 'react-redux';

import {ErrorBoundary} from 'react-error-boundary';
import {captureError} from 'services/logger';
import {ThemeContext} from 'theme/ThemeContext';

import {
  foundCoinInCurrentWallet,
  getEthereumCoin,
  isBatchDelegationExposed,
  selectCurrentWallet,
  selectIsBackedUp,
  selectCurrentWalletSortOption,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSelector';
import {
  checkBatchDelegation,
  refreshCoins,
  sortCurrentWalletCoins,
} from 'dok-wallet-blockchain-networks/redux/wallets/walletsSlice';
import {getUnreadCoinsNote} from 'dok-wallet-blockchain-networks/helper/unreadNotes';
import {VerifyInfoModal} from 'components/VerifyInfo';
import ModalBatchDelegation from 'components/ModalBatchDelegation';
import {
  getNewsMessage,
  isAskedBackedUpModal,
} from 'dok-wallet-blockchain-networks/redux/currency/currencySelectors';
import {
  setIsAskedBackupModal,
  setNewsMessage,
  searchAndAddCoins,
} from 'dok-wallet-blockchain-networks/redux/currency/currencySlice';
import {
  selectRequestedModalVisible,
  selectTransactionModalVisible,
} from 'dok-wallet-blockchain-networks/redux/walletConnect/walletConnectSelectors';
import {
  triggerHapticFeedbackHeavy,
  triggerHapticFeedbackLight,
} from 'utils/hapticFeedback';
import QRCodeIcon from 'assets/images/sidebarIcons/QRCode.svg';
import BurgerMenuIcon from 'assets/images/sidebarIcons/BurgerMenu.svg';
import FilterListIcon from 'assets/images/icons/filter-list.svg';
import SortMenu from 'components/SortMenu';
import {MainNavigation} from 'utils/navigation';
import {TabView, TabBar} from 'react-native-tab-view';
import {SCREEN_WIDTH} from 'utils/dimensions';
import Coins from 'components/Coins';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import NewsBottomSheet from 'components/NewsBottomSheet';
import MessageBubble from 'components/MessageBubble';
import {
  addConversation,
  addMessagesToConversation,
  getConversation,
  setSelectedConversation,
} from 'dok-wallet-blockchain-networks/redux/messages/messageSlice';
import {IS_CHAT_AVAILABLE, XMTP} from 'utils/xmtp';
import {openSendForm} from 'utils/openSendForm';
import {showToast} from 'utils/toast';
import {UNCLEAR_COIN_TOAST} from 'dok-wallet-blockchain-networks/helper/paymentLinkFields';
import {getCustomizePublicAddress} from 'dok-wallet-blockchain-networks/helper';
import {
  getConversationName,
  getConversations,
  getSelectedConversations,
} from 'dok-wallet-blockchain-networks/redux/messages/messageSelector';
import {
  setPaymentData,
  setRouteStateData,
  setWcUri,
} from 'dok-wallet-blockchain-networks/redux/extraData/extraDataSlice';
import {
  getIsWalletConnectInitialized,
  getPaymentData,
  getRouteStateData,
  getWCUri,
} from 'dok-wallet-blockchain-networks/redux/extraData/extraSelectors';
import {isChatOptions} from 'dok-wallet-blockchain-networks/redux/settings/settingsSelectors';
import Clipboard from '@react-native-clipboard/clipboard';
import Toast from 'react-native-toast-message';
import {DokSafeAreaView} from 'components/DokSafeAreaView';
import {connectToSite} from 'utils/connectToSite';
import {LOGO_SINGLE, LOGO_SINGLE_DARK} from 'utils/wlData';
import AddCoins from 'components/AddCoins';
import AddCircle from 'assets/images/icons/add-circle.svg';

export const SORT_OPTIONS = {
  DEFAULT: 'default',
  VALUE_DESC: 'value_desc',
  VALUE_ASC: 'value_asc',
  BALANCE_DESC: 'balance_desc',
  BALANCE_ASC: 'balance_asc',
  NAME_ASC: 'name_asc',
  NAME_DESC: 'name_desc',
  SYMBOL_ASC: 'symbol_asc',
  SYMBOL_DESC: 'symbol_desc',
};

const SORT_LIST = [
  {label: 'Default', value: SORT_OPTIONS.DEFAULT},
  {label: 'Value High to Low', value: SORT_OPTIONS.VALUE_DESC},
  {label: 'Value Low to High', value: SORT_OPTIONS.VALUE_ASC},
  {label: 'Balance High to Low', value: SORT_OPTIONS.BALANCE_DESC},
  {label: 'Balance Low to High', value: SORT_OPTIONS.BALANCE_ASC},
  {label: 'Name A-Z', value: SORT_OPTIONS.NAME_ASC},
  {label: 'Name Z-A', value: SORT_OPTIONS.NAME_DESC},
  {label: 'Symbol A-Z', value: SORT_OPTIONS.SYMBOL_ASC},
  {label: 'Symbol Z-A', value: SORT_OPTIONS.SYMBOL_DESC},
];

const RenderTabBar = props => {
  const {styles} = props;
  return (
    <TabBar
      {...props}
      indicatorStyle={styles.indicatorStyle}
      style={styles.tabBarStyle}
      labelStyle={styles.tabBarFontStyle}
    />
  );
};

const HomeScreen = ({navigation, route}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const dispatch = useDispatch();
  const store = useStore();
  const [modalVisible, setmodalVisible] = useState(false);
  const [backupModalVisible, setBackupModalVisible] = useState(false);
  const [addCoinModalVisible, setAddCoinModalVisible] = useState(false);
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [menuPosition, setMenuPosition] = useState({top: 0, right: 0});
  const filterButtonRef = useRef(null);
  const sortOption = useSelector(selectCurrentWalletSortOption);
  // const allCoins = useSelector(getAllCoins);
  const requestedModalVisible = useSelector(selectRequestedModalVisible);
  const transactionModalVisible = useSelector(selectTransactionModalVisible);
  const selectedConversation = useSelector(
    getSelectedConversations,
    shallowEqual,
  );
  const conversations = useSelector(getConversations, shallowEqual);
  const ethereumCoin = useSelector(getEthereumCoin, shallowEqual);
  const isBackup = useSelector(selectIsBackedUp);
  const isChatOptionsEnabled = useSelector(isChatOptions) && IS_CHAT_AVAILABLE;
  const currentWallet = useSelector(selectCurrentWallet);
  const isAskedBackup = useSelector(isAskedBackedUpModal);
  const newsMessage = useSelector(getNewsMessage);
  const paymentData = useSelector(getPaymentData);
  const isWalletConnectInitialized = useSelector(getIsWalletConnectInitialized);
  const wcUri = useSelector(getWCUri);
  const routeStateData = useSelector(getRouteStateData);
  const conversationName = useSelector(getConversationName);
  const [batchDelegationNotice, setBatchDelegationNotice] = useState(null);
  // A null check result (throttled, failed read) keeps the notice; it hides
  // only once its address is marked cleared (e.g. by the post-revoke checks).
  // eslint-disable-next-line react-redux/useSelector-prefer-selectors
  const isNoticeAddressExposed = useSelector(state =>
    isBatchDelegationExposed(state, batchDelegationNotice?.address),
  );

  const newsBottomSheetRef = useRef();
  const selectedTopicRef = useRef();
  const conversationsRef = useRef([]);
  const showModal = route.params?.showModal;
  const qrAddress = route.params?.qrAddress;
  const qrScheme = route.params?.qrScheme;
  const qrAmount = route.params?.qrAmount;
  const newDateToString = route.params?.newDateToString;

  // App launch, wallet or Ethereum address switch, return to the foreground and
  // network recovery. The thunk throttles (10 min per wallet address; a failed
  // read does not count) and skips unlisted addresses without any network call.
  useEffect(() => {
    let active = true;
    const runCheck = () => {
      dispatch(checkBatchDelegation())
        .unwrap()
        .then(notice => {
          if (active && notice) {
            setBatchDelegationNotice(notice);
          }
        })
        .catch(() => {});
    };
    runCheck();
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        runCheck();
      }
    });
    let wasConnected = true;
    const unsubscribeNetInfo = NetInfo.addEventListener(state => {
      const isConnected = !!state?.isConnected;
      if (isConnected && !wasConnected) {
        runCheck();
        // What a refresh without internet could not read.
        const {coins} = selectCurrentWallet(store.getState()) || {};
        if (getUnreadCoinsNote(coins || [])) {
          dispatch(refreshCoins());
        }
      }
      wasConnected = isConnected;
    });
    return () => {
      active = false;
      appStateSubscription.remove();
      unsubscribeNetInfo();
    };
  }, [currentWallet?.clientId, ethereumCoin?.address, dispatch, store]);

  useEffect(() => {
    if (routeStateData?.navigateToTransactionList) {
      dispatch(setRouteStateData({navigateToTransactionList: false}));
      navigation.navigate('TransactionList');
    }
  }, [routeStateData?.navigateToTransactionList, navigation, dispatch]);

  useEffect(() => {
    if (routeStateData?.navigateToWallets) {
      dispatch(setRouteStateData({navigateToWallets: false}));
      navigation.navigate('Wallets');
    }
  }, [routeStateData?.navigateToWallets, navigation, dispatch]);
  const [routes] = React.useState([{key: 'coins', title: 'Coins'}]);
  const [index, setIndex] = React.useState(0);
  const currentEthereumAddress = useRef(null);
  const messageProccessed = useRef({});
  const conversationNameRef = useRef(conversationName);

  useEffect(() => {
    selectedTopicRef.current = selectedConversation?.topic;
  }, [selectedConversation?.topic]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    conversationNameRef.current = conversationName;
  }, [conversationName]);

  useEffect(() => {
    if (wcUri && isWalletConnectInitialized) {
      // A link works once: it must not be tried again when Home opens again.
      dispatch(setWcUri(''));
      connectToSite(wcUri);
    }
  }, [wcUri, isWalletConnectInitialized, dispatch]);

  useEffect(() => {
    setAddCoinModalVisible(false);
    if (paymentData?.address && paymentData?.currency) {
      dispatch(
        searchAndAddCoins({
          currency: paymentData.currency,
          contract: paymentData.contract,
        }),
      )
        .unwrap()
        .then(data => {
          if (data?.isUnclear) {
            showToast(UNCLEAR_COIN_TOAST);
            dispatch(setPaymentData(null));
          } else if (data?.coinId) {
            setTimeout(() => {
              const isOpened = openSendForm({
                dispatch,
                navigation,
                coinId: data.coinId,
                params: {
                  ...paymentData,
                  amount: paymentData?.amount,
                  address: paymentData?.address,
                  memo: paymentData?.memo,
                  date: new Date().toISOString(),
                },
              });
              if (isOpened) {
                dispatch(setPaymentData(null));
              } else {
                setAddCoinModalVisible(true);
              }
            }, 1000);
          } else {
            setAddCoinModalVisible(true);
          }
        })
        .catch(err => {
          console.error('Failed to searchAndAddCoins:', err);
          setAddCoinModalVisible(true);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentData]);

  useEffect(() => {
    if (requestedModalVisible) {
      triggerHapticFeedbackHeavy();
      navigation.navigate('WalletConnectRequestModal');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedModalVisible]);
  useEffect(() => {
    if (transactionModalVisible) {
      triggerHapticFeedbackHeavy();
      navigation.navigate('WalletConnectTransactionModal');
    } else if (
      !transactionModalVisible &&
      MainNavigation?.getCurrentRouteName() === 'WalletConnectTransactionModal'
    ) {
      navigation.goBack();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactionModalVisible]);

  useEffect(() => {
    if (!isChatOptionsEnabled && ethereumCoin?.address) {
      XMTP.unSubscribeStream();
    }
    currentEthereumAddress.current = ethereumCoin?.address;

    if (isChatOptionsEnabled && ethereumCoin?.address) {
      dispatch(getConversation())
        .unwrap()
        .then(async () => {
          const client = XMTP.getClient();

          const onMessageReceived = message => {
            if (messageProccessed.current[message?.id]) {
              return;
            }
            messageProccessed.current[message?.id] = true;
            const topic = message.topic;
            const address = currentEthereumAddress.current;
            const formattedMessages = XMTP.formatMessage([message]);
            dispatch(
              addMessagesToConversation({
                topic,
                messages: formattedMessages,
                address,
              }),
            );
            if (
              address !== message.senderAddress &&
              !!conversationsRef.current?.find(
                item =>
                  item?.topic === topic && item?.consentState !== 'denied',
              ) &&
              (MainNavigation?.getCurrentRouteName() !== 'Message' ||
                (MainNavigation?.getCurrentRouteName() === 'Message' &&
                  selectedTopicRef.current !== topic))
            ) {
              const peerAddress = message.senderAddress;
              const title =
                conversationNameRef.current &&
                Object.prototype.hasOwnProperty.call(
                  conversationNameRef.current,
                  peerAddress,
                )
                  ? conversationNameRef.current[peerAddress]
                  : getCustomizePublicAddress(peerAddress);
              showToast({
                type: 'messageToast',
                title,
                message: message.content(),
                position: 'top',
                onPress: () => {
                  dispatch(
                    setSelectedConversation({
                      address: address,
                      topic: topic,
                    }),
                  );
                  navigation.navigate('Message');
                },
              });
            }
          };
          const onNewConversation = async conversation => {
            const topic = conversation.topic;
            const address = currentEthereumAddress.current;
            const formattedConversation = await XMTP.formatConversation([
              conversation,
            ]);
            dispatch(
              addConversation({
                topic,
                conversationData: formattedConversation[0],
                address,
              }),
            );
          };
          await client.conversations.streamAllMessages(onMessageReceived);
          await client.conversations.stream(onNewConversation);
        });
    }
    return () => {
      if (isChatOptionsEnabled) {
        XMTP.unSubscribeStream();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChatOptionsEnabled, ethereumCoin?.address]);

  useEffect(() => {
    if (!isBackup && !isAskedBackup[currentWallet?.walletName]) {
      setTimeout(() => setBackupModalVisible(true), 1000);
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setmodalVisible(showModal || false);
  }, [newDateToString, showModal]);

  useEffect(() => {
    if (qrAddress && qrScheme) {
      const foundCoin = foundCoinInCurrentWallet(currentWallet, qrScheme);
      if (foundCoin !== null) {
        setTimeout(() => {
          openSendForm({
            dispatch,
            navigation,
            coinId: foundCoin?._id,
            params: {qrAddress, qrAmount},
          });
        }, 500);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newDateToString, qrAddress, qrScheme, qrAmount]);

  const handleSortApply = useCallback(
    newSortOption => {
      dispatch(sortCurrentWalletCoins({sortOption: newSortOption}));
    },
    [dispatch],
  );

  const renderScene = useCallback(({route: sceneRoute}) => {
    switch (sceneRoute.key) {
      case 'coins':
        return <Coins />;
      default:
        return null;
    }
  }, []);

  return (
    <>
      <ErrorBoundary
        onError={(error, info) =>
          captureError(error, {
            tags: {boundary: 'home'},
            extra: {componentStack: info?.componentStack},
          })
        }
        fallbackRender={() => (
          <View>
            <Text>Something went wrong in HomeScreen</Text>
            {/* <Button title="Try again" onPress={resetErrorBoundary} /> */}
          </View>
        )}>
        <Provider>
          <Portal>
            <DokSafeAreaView style={styles.container}>
              <View style={styles.container}>
                {!!ethereumCoin?.address && isChatOptionsEnabled && (
                  <MessageBubble />
                )}
                <View style={styles.navigationHeader}>
                  <TouchableOpacity
                    activeOpacity={1}
                    hitSlop={{top: 12, left: 12, right: 12, bottom: 12}}
                    onPress={() => {
                      navigation.toggleDrawer();
                    }}>
                    <BurgerMenuIcon
                      width="22"
                      height="18"
                      fill={theme.borderActiveColor}
                    />
                  </TouchableOpacity>
                  <View style={styles.rowFlex}>
                    {theme.backgroundColor === '#121212' ? (
                      <LOGO_SINGLE_DARK width={40} height={40} />
                    ) : (
                      <LOGO_SINGLE width={40} height={40} />
                    )}
                    <TouchableOpacity
                      onPress={() => {
                        Clipboard.setString(currentWallet?.walletName);
                        triggerHapticFeedbackLight();
                        Toast.show({
                          type: 'successToast',
                          text1: 'copied',
                        });
                      }}
                      activeOpacity={0.6}>
                      <Text style={styles.mainTitle} numberOfLines={1}>
                        {currentWallet?.walletName}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.rightHeaderIcons}>
                    <TouchableOpacity
                      ref={filterButtonRef}
                      hitSlop={{top: 12, left: 12, right: 12, bottom: 12}}
                      activeOpacity={1}
                      onPress={() => {
                        if (filterButtonRef.current) {
                          filterButtonRef.current.measure(
                            (_x, _y, _width, height, _pageX, pageY) => {
                              setMenuPosition({
                                top: pageY + height,
                                right: 16,
                              });
                              setSortModalVisible(true);
                            },
                          );
                        }
                      }}>
                      <FilterListIcon
                        width="22"
                        height="22"
                        fill={theme.borderActiveColor}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      hitSlop={{top: 12, left: 12, right: 12, bottom: 12}}
                      activeOpacity={1}
                      onPress={() =>
                        navigation.navigate('Scanner', {
                          page: 'Home',
                          walletConnect: true,
                        })
                      }>
                      <QRCodeIcon fill={theme.background} />
                    </TouchableOpacity>
                  </View>
                </View>
                {!!newsMessage && (
                  <View style={styles.syncView}>
                    <Text style={styles.syncTitle} numberOfLines={2}>
                      {'Important News!'}
                    </Text>
                    <TouchableOpacity
                      style={styles.syncButton}
                      onPress={() => {
                        newsBottomSheetRef?.current?.close();
                        newsBottomSheetRef?.current?.present();
                      }}>
                      <Text style={styles.syncButtonTitle}>{'View'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        dispatch(setNewsMessage(''));
                      }}>
                      <MaterialCommunityIcons
                        name={'close'}
                        size={24}
                        color={theme.font}
                      />
                    </TouchableOpacity>
                  </View>
                )}
                <TabView
                  navigationState={{index, routes}}
                  renderScene={renderScene}
                  onIndexChange={setIndex}
                  initialLayout={{width: SCREEN_WIDTH}}
                  renderTabBar={props => (
                    <RenderTabBar {...props} styles={styles} />
                  )}
                  lazy={true}
                />
                <TouchableOpacity
                  style={styles.btn}
                  onPress={() => navigation.navigate('ManageCoins')}>
                  <AddCircle height="25" width="25" style={styles.circle} />
                  <Text style={styles.btnText}>More Coins</Text>
                </TouchableOpacity>
              </View>
            </DokSafeAreaView>
            <ModalQR
              visible={modalVisible}
              hideModal={setmodalVisible}
              qrScheme={qrScheme}
            />
            <NewsBottomSheet
              onDismiss={() => {
                newsBottomSheetRef?.current?.close();
              }}
              bottomSheetRef={ref => (newsBottomSheetRef.current = ref)}
              message={newsMessage}
            />
            {addCoinModalVisible && (
              <AddCoins
                visible={addCoinModalVisible}
                hideModal={setAddCoinModalVisible}
              />
            )}
            <SortMenu
              visible={sortModalVisible}
              onClose={() => setSortModalVisible(false)}
              onSelect={handleSortApply}
              currentSort={sortOption}
              position={menuPosition}
              sortOptions={SORT_LIST}
              title="Sort Coins"
            />
          </Portal>
        </Provider>
      </ErrorBoundary>
      <ModalBatchDelegation
        notice={isNoticeAddressExposed ? batchDelegationNotice : null}
        onClose={() => setBatchDelegationNotice(null)}
      />
      {!requestedModalVisible && !transactionModalVisible && (
        <VerifyInfoModal
          visible={backupModalVisible}
          onClose={() => {
            setBackupModalVisible(false);
            dispatch(setIsAskedBackupModal(currentWallet?.walletName));
          }}
        />
      )}
    </>
  );
};
export default HomeScreen;
