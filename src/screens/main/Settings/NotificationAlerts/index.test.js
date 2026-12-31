/**
 * The page of the transaction notifications.
 *
 *   npx jest src/screens/main/Settings/NotificationAlerts
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {render, texts} from 'components/WalletConnectRequest/testUtils';
import {initOneSignal} from 'utils/onesignal';
import NotificationAlerts from 'screens/main/Settings/NotificationAlerts';

const ALERT = {id: 'a', coinSymbol: 'ETH', coinName: 'Ethereum'};
let mockAlerts = [ALERT];
let mockStatus = 'granted';
jest.mock('react-redux', () => ({
  useDispatch: () => async () => {},
  useSelector: selector => selector(),
}));
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSelector',
  () => ({
    getNotificationAlerts: () => mockAlerts,
    getVisibleNotificationAlerts: () => mockAlerts,
  }),
);
jest.mock(
  'dok-wallet-blockchain-networks/redux/notificationAlerts/notificationAlertsSlice',
  () => ({
    fetchSubscriptionsThunk: Object.assign(jest.fn(), {
      rejected: {match: () => false},
    }),
  }),
);
jest.mock('@react-navigation/native', () => ({useFocusEffect: jest.fn()}));
jest.mock('react-native-permissions', () => ({
  checkNotifications: async () => ({status: mockStatus}),
  requestNotifications: async () => ({status: 'granted'}),
  RESULTS: {GRANTED: 'granted'},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({bottom: 0}),
}));
jest.mock('react-native-paper/lib/module/components/Searchbar', () => 'Search');
jest.mock('react-native-vector-icons/Ionicons', () => 'Icon');
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('utils/onesignal', () => ({initOneSignal: jest.fn()}));
jest.mock('utils/openNotificationSettings', () => ({}));
jest.mock('components/NotificationAlertItem', () => 'AlertItem');
jest.mock('components/ModalConfirm', () => 'ModalConfirm');
jest.mock('components/KeyboardHeightView', () => 'KeyboardHeight');

it('a search without a hit does not say that there are no alerts', async () => {
  const page = render(
    <NotificationAlerts
      navigation={{navigate: jest.fn(), setOptions: jest.fn()}}
    />,
  );
  await act(async () => {});
  expect(page.root.findAllByType('AlertItem')).toHaveLength(1);
  act(() => page.root.findByType('Search').props.onChangeText('btc'));
  expect(page.root.findAllByType('AlertItem')).toHaveLength(0);
  expect(texts(page)).toContain('No alerts found');
  expect(texts(page)).not.toContain('No notification alerts configured');
  act(() => page.unmount());
});

// OneSignal collects data as soon as it runs: not before the first one is saved.
it.each([
  ['stays off without a notification', [], 0],
  ['goes on for the ones that are there', [ALERT], 1],
])('allowed to notify, OneSignal %s', async (_, alerts, starts) => {
  mockAlerts = alerts;
  mockStatus = 'denied';
  initOneSignal.mockClear();
  const navigation = {navigate: jest.fn(), setOptions: jest.fn()};
  const page = render(<NotificationAlerts navigation={navigation} />);
  await act(async () => {});
  const {headerRight} = navigation.setOptions.mock.lastCall[0];
  await act(async () => headerRight().props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('AddNotificationAlert');
  expect(initOneSignal).toHaveBeenCalledTimes(starts);
  act(() => page.unmount());
});
