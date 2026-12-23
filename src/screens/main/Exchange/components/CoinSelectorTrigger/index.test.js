/**
 * Two coins with the same symbol: a screen reader hears which one is picked.
 *
 *   npx jest src/screens/main/Exchange/components/CoinSelectorTrigger
 */
import TestRenderer, {act} from 'react-test-renderer';
import {TouchableOpacity} from 'react-native';
import CoinSelectorTrigger from 'screens/main/Exchange/components/CoinSelectorTrigger';

jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('assets/images/buy/arrow-down.svg', () => () => null);
jest.mock('@d11/react-native-fast-image', () => () => null);

it.each([
  [
    {symbol: 'usdt', contract_label: '0xdAC1...1ec7'},
    'Change coin, USDT, 0xdAC1...1ec7',
  ],
  [{symbol: 'eth'}, 'Change coin, ETH'],
  [undefined, 'Select coin'],
])('reads %j as "%s"', (options, label) => {
  let tree;
  act(() => {
    tree = TestRenderer.create(
      <CoinSelectorTrigger option={{options}} onPress={jest.fn()} />,
    );
  });
  expect(tree.root.findByType(TouchableOpacity).props.accessibilityLabel).toBe(
    label,
  );
});
