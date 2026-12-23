/*
 * Price alerts of a removed account that the server still has to delete.
 *
 * "Delete all data" asks the server to delete the account's alerts. Without
 * network that request is lost, and the ids the alerts belong to are wiped
 * with everything else, so the alerts would keep coming. Only those ids are
 * kept here, in a small store that the wipe leaves alone, and every start
 * asks again until the server confirmed.
 */
import {createMMKV} from 'react-native-mmkv';
import {deleteSubscriptionsBulk} from 'dok-wallet-blockchain-networks/service/dokApi';
import {captureError} from 'services/logger';

export const PENDING_ALERT_DELETION_STORE_ID = 'dok.pendingAlertDeletion';
const OWNER_IDS_KEY = 'ownerIds';

let store;
const getStore = () => {
  store = store ?? createMMKV({id: PENDING_ALERT_DELETION_STORE_ID});
  return store;
};

const readOwnerIds = () => {
  try {
    const saved = JSON.parse(getStore().getString(OWNER_IDS_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (e) {
    captureError(e, {tags: {area: 'wipe', op: 'pending_alerts_read'}});
    return [];
  }
};

const writeOwnerIds = ownerIds => {
  try {
    if (ownerIds.length) {
      getStore().set(OWNER_IDS_KEY, JSON.stringify(ownerIds));
    } else {
      getStore().remove(OWNER_IDS_KEY);
    }
  } catch (e) {
    captureError(e, {tags: {area: 'wipe', op: 'pending_alerts_write'}});
  }
};

export const addPendingAlertOwners = ownerIds =>
  writeOwnerIds([...new Set([...readOwnerIds(), ...ownerIds])]);

// Nothing is written when nothing was removed: a list that could not be read
// looks empty here, and saving that would lose the ids still in it.
export const removePendingAlertOwners = ownerIds => {
  const saved = readOwnerIds();
  const left = saved.filter(id => !ownerIds.includes(id));
  if (left.length !== saved.length) {
    writeOwnerIds(left);
  }
};

/**
 * Asks the server again, once per id. `currentOwnerIds`: the ids the account
 * on this device uses now. One of those is here only when the wipe never
 * finished, and its alerts stay, also when it cannot be taken off the list.
 */
export const retryPendingAlertDeletions = async currentOwnerIds => {
  removePendingAlertOwners(currentOwnerIds);
  const removedOwnerIds = readOwnerIds().filter(
    id => !currentOwnerIds.includes(id),
  );
  for (const userId of removedOwnerIds) {
    try {
      await deleteSubscriptionsBulk({userId});
      removePendingAlertOwners([userId]);
    } catch (e) {
      // No network or no answer: the next start tries again.
      console.warn('The alerts of a removed account are still there');
    }
  }
};
