/**
 * The provider's page in the sell window cannot be loaded.
 *
 *   npx jest src/screens/main/SellCrypto/WebViewModal
 */
import React from 'react';
import {act} from 'react-test-renderer';
import {render} from 'components/WalletConnectRequest/testUtils';
import {showToast} from 'utils/toast';
import {WebViewModal} from 'screens/main/SellCrypto/WebViewModal';

jest.mock('react-native-webview', () => ({WebView: 'WebView'}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0}),
}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));

it('never closes without a word when the page does not load', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const steps = [];
  showToast.mockImplementation(({title}) => steps.push(title));
  const {root} = render(
    <WebViewModal
      visible
      uri="https://sell.test"
      onClose={isDone => steps.push(isDone ? 'done' : 'closed')}
    />,
  );
  act(() =>
    root.findByType('WebView').props.onError({nativeEvent: {code: -1009}}),
  );
  // The message would lie behind the open window.
  expect(steps).toEqual(['closed', 'Page not loaded']);
});
