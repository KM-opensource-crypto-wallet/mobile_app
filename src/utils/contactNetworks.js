import {PrivateKeyList} from 'dok-wallet-blockchain-networks/helper';

/**
 * The networks a contact can be saved for: also those whose keys cannot be
 * imported. Not Lightning: an invoice is paid only once.
 */
export const CONTACT_NETWORKS = [
  ...PrivateKeyList,
  {label: 'Cardano', value: 'cardano'},
  {label: 'Ripple', value: 'ripple'},
  {label: 'Robinhood', value: 'robinhood'},
  {label: 'THORChain', value: 'thorchain'},
];
