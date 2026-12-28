import React, {useCallback, useState} from 'react';
import {
  View,
  TouchableOpacity,
  ScrollView,
  Text,
  ActivityIndicator,
  Platform,
} from 'react-native';
import myStyles from './SelectCountryStyles';
import {useContext} from 'react';
import {ThemeContext} from 'theme/ThemeContext';
import {useDispatch, useSelector} from 'react-redux';
import {
  getFetchProvider,
  getSelectedCountry,
} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProvidersSelectors';
import DokCountryPicker from 'components/DokCountryPicker';
import {getVersion} from 'react-native-device-info';
import {showToast} from 'utils/toast';
import {
  fetchSupportedBuyCryptoCurrency,
  setCountry,
} from 'dok-wallet-blockchain-networks/redux/cryptoProviders/cryptoProviderSlice';

const SelectCountry = ({navigation, route}) => {
  const {theme} = useContext(ThemeContext);
  const styles = myStyles(theme);
  const savedCountry = useSelector(getSelectedCountry);
  // Saved together with its providers: a country with the providers of the one
  // before must not reach the buy and sell pages.
  const [pickedCountry, setPickedCountry] = useState(null);
  const selectedCountry = pickedCountry ?? savedCountry;
  const fetchProvider = useSelector(getFetchProvider);
  const dispatch = useDispatch();

  const {isSellCrypto} = route.params || {};

  const onPressNext = useCallback(async () => {
    try {
      await dispatch(
        fetchSupportedBuyCryptoCurrency({
          fromDevice: Platform.OS,
          appVersion: getVersion(),
          country: selectedCountry,
        }),
      ).unwrap();
      dispatch(setCountry(selectedCountry));
    } catch (e) {
      showToast({
        type: 'errorToast',
        title: 'Country not changed',
        message:
          'The providers for this country could not be loaded. Check your connection and try again.',
      });
      return;
    }
    if (navigation.isFocused()) {
      navigation.navigate(isSellCrypto ? 'SellCrypto' : 'iOSBuyCrypto');
    }
  }, [dispatch, isSellCrypto, navigation, selectedCountry]);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.contentContainer}>
        <View style={styles.countryContainer}>
          <Text
            style={{
              ...styles.title,
            }}>
            {'Select Country'}
          </Text>
          <DokCountryPicker
            isVisible={false}
            onSelect={countryDetails => {
              setPickedCountry(countryDetails?.cca2);
            }}
            countryCode={selectedCountry}
          />
          <TouchableOpacity
            style={styles.button}
            onPress={onPressNext}
            disabled={fetchProvider || !selectedCountry}>
            {fetchProvider ? (
              <ActivityIndicator color={'white'} size={'large'} />
            ) : (
              <Text style={styles.buttonTitle}>{'Next'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

export default SelectCountry;
