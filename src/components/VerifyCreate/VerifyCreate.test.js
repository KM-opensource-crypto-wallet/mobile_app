/**
 * The seed phrase page shows the wallet it was opened for, which does not have
 * to be the active one.
 *
 *   npx jest src/components/VerifyCreate
 */
import React from 'react';
import {useSelector} from 'react-redux';
import {VerifyCreate} from 'components/VerifyCreate';
import {press, render, texts} from 'components/WalletConnectRequest/testUtils';

jest.mock('react-redux', () => ({
  useSelector: jest.fn(),
  shallowEqual: (a, b) => a === b,
}));
jest.mock('components/DokSafeAreaView', () => ({DokSafeAreaView: 'View'}));
jest.mock('hooks/usePreventScreenshot', () => ({
  usePreventScreenshot: jest.fn(),
}));
jest.mock('utils/wlData', () => ({wlName: 'dokwallet'}));

const state = {
  wallets: {
    currentWalletClientId: 'a',
    currentWalletIndex: 0,
    allWallets: [
      {clientId: 'a', walletName: 'Active', phrase: 'alpha apple'},
      {clientId: 'b', walletName: 'Edited', phrase: 'bravo banana'},
      {clientId: 'c', walletName: 'Imported with a private key'},
    ],
  },
};
const navigation = {navigate: jest.fn()};
const open = params => {
  useSelector.mockImplementation(selector => selector(state));
  return render(<VerifyCreate navigation={navigation} route={{params}} />);
};

it('shows the wallet that is edited, and confirms that one', () => {
  const screen = open({walletClientId: 'b'});
  expect(texts(screen)).toEqual(expect.arrayContaining(['bravo', 'banana']));
  expect(texts(screen)).not.toContain('alpha');
  press(screen, 'I`ve written it down');
  expect(navigation.navigate).toHaveBeenCalledWith(
    'Verify',
    expect.objectContaining({walletClientId: 'b'}),
  );
});

it('shows the active wallet when no wallet is named', () => {
  expect(texts(open())).toEqual(expect.arrayContaining(['alpha', 'apple']));
});

it.each(['c', 'gone'])('shows no other wallet instead of "%s"', clientId => {
  expect(texts(open({walletClientId: clientId}))).toEqual([]);
});
