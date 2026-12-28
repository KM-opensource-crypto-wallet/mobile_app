/**
 * The backup reminder opens by itself after the sign-in: while the app is
 * locked it waits, because it would lie over the lock.
 *
 *   npx jest src/components/VerifyInfo
 */
import React from 'react';
import {Modal} from 'react-native';
import {act} from 'react-test-renderer';
import {VerifyInfoModal} from 'components/VerifyInfo';
import {render} from 'components/WalletConnectRequest/testUtils';
import {setAppLocked} from 'hooks/useVisibleUnlessLocked';

jest.mock('assets/images/verify/warning.svg', () => 'Warning');
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));
jest.mock('components/CryptoCheckbox', () => 'CryptoCheckbox');
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: jest.fn()}),
}));

it('waits for the unlock', () => {
  act(() => setAppLocked(true));
  const screen = render(<VerifyInfoModal visible onClose={jest.fn()} />);
  const isOpen = () => screen.root.findByType(Modal).props.visible;
  expect(isOpen()).toBe(false);
  act(() => setAppLocked(false));
  expect(isOpen()).toBe(true);
  // One that was open before stays; the lock lies over it.
  act(() => setAppLocked(true));
  expect(isOpen()).toBe(true);
  act(() => setAppLocked(false));
});
