/**
 * A contact can be saved for every network the wallet can pay on.
 *
 *   npx jest src/utils/contactNetworks.test.js
 */
import {CHAIN_CONFIG} from 'dok-wallet-blockchain-networks/config/config';
import {CONTACT_NETWORKS} from './contactNetworks';

it('has every network once, but Lightning', () => {
  const values = CONTACT_NETWORKS.map(({value}) => value);
  const all = Object.keys(CHAIN_CONFIG).filter(
    name => name !== 'bitcoin_lightning',
  );
  expect([...values].sort()).toEqual(all.sort());
  expect(CONTACT_NETWORKS.every(({label}) => !!label)).toBe(true);
});
