/**
 * "Send now" on a scheduled payment pays the occurrence its card shows.
 *
 *   npx jest src/components/ScheduledPaymentItem/index.test.js
 */
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {MenuOption} from 'react-native-popup-menu';
import {ThemeContext} from 'theme/ThemeContext';
import ScheduledPaymentItem from 'components/ScheduledPaymentItem';
import {getNextOccurrence, REPEAT_TYPE} from 'utils/scheduleRecurrence';

jest.mock('theme/ThemeContext', () => ({
  ThemeContext: require('react').createContext({theme: {}}),
}));
jest.mock('react-native-popup-menu', () => {
  const {createElement} = require('react');
  const {View} = require('react-native');
  const Pass = ({children}) => createElement(View, null, children);
  return {
    Menu: Pass,
    MenuOptions: Pass,
    MenuTrigger: Pass,
    MenuOption: ({children}) => createElement(View, null, children),
  };
});
jest.mock('components/ChainItem', () => () => null);
jest.mock('components/ExchangeHistory/SwapCoinIcon', () => () => null);
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('react-native-vector-icons/Entypo', () => () => null);

const DAY = 24 * 60 * 60 * 1000;

const renderCard = (item, onSendNow) => {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      <ThemeContext.Provider value={{theme: {}}}>
        <ScheduledPaymentItem item={item} onSendNow={onSendNow} />
      </ThemeContext.Provider>,
    );
  });
  return renderer;
};

const pressSendNow = renderer => {
  const [sendNow] = renderer.root.findAllByType(MenuOption);
  act(() => sendNow.props.onSelect());
};

describe('ScheduledPaymentItem Send now', () => {
  it('passes the occurrence the card shows', () => {
    const item = {
      id: 'p1',
      amount: '1',
      asset: {symbol: 'ETH'},
      chain: 'ethereum',
      scheduledAt: Date.now() - 8 * DAY,
      recurrence: {type: REPEAT_TYPE.WEEKLY, interval: 1},
    };
    const onSendNow = jest.fn();
    pressSendNow(renderCard(item, onSendNow));
    expect(onSendNow).toHaveBeenCalledWith(
      item,
      getNextOccurrence(item).timestamp,
    );
  });

  it('passes the date a one-time payment was due', () => {
    const item = {
      id: 'p2',
      amount: '1',
      asset: {symbol: 'ETH'},
      chain: 'ethereum',
      scheduledAt: Date.now() - DAY,
      recurrence: {type: REPEAT_TYPE.NONE},
    };
    const onSendNow = jest.fn();
    pressSendNow(renderCard(item, onSendNow));
    expect(onSendNow).toHaveBeenCalledWith(item, item.scheduledAt);
  });
});
