import React from 'react';
import {act, create} from 'react-test-renderer';
import InscriptionsNotice from 'components/InscriptionsNotice';
import {INSCRIPTIONS_NOTICE} from 'dok-wallet-blockchain-networks/helper/inscriptionsNotice';

const shows = props => {
  let tree;
  act(() => {
    tree = create(<InscriptionsNotice {...props} />);
  });
  return tree.root.findAll(
    node =>
      typeof node.type === 'string' &&
      node.props.children === INSCRIPTIONS_NOTICE,
  ).length;
};

describe('InscriptionsNotice', () => {
  it('shows on the Taproot receive screen and on Bitcoin send forms', () => {
    expect(shows({chainName: 'bitcoin_taproot', isReceive: true})).toBe(1);
    expect(shows({chainName: 'bitcoin'})).toBe(1);
    expect(shows({chainName: 'bitcoin_taproot'})).toBe(1);
  });

  it('is not shown elsewhere', () => {
    expect(shows({chainName: 'bitcoin', isReceive: true})).toBe(0);
    expect(shows({chainName: 'ethereum'})).toBe(0);
  });
});
