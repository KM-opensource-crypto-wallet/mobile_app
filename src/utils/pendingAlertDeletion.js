/*
 * Transaction notifications ("alerts") of a removed account that the server
 * still has to delete.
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
// One entry per id, so adding or removing one never has to read, and could
// never lose, the others.
const OWNER_KEY_PREFIX = 'owner:';

let store;
const getStore = () => {
  store = store ?? createMMKV({id: PENDING_ALERT_DELETION_STORE_ID});
  return store;
};

const readOwnerIds = () => {
  try {
    return getStore()
      .getAllKeys()
      .filter(key => key.startsWith(OWNER_KEY_PREFIX))
      .map(key => key.slice(OWNER_KEY_PREFIX.length));
  } catch (e) {
    captureError(e, {tags: {area: 'wipe', op: 'pending_alerts_read'}});
    return [];
  }
};

const changeEach = (ownerIds, change) =>
  ownerIds.forEach(id => {
    try {
      change(getStore(), `${OWNER_KEY_PREFIX}${id}`);
    } catch (e) {
      captureError(e, {tags: {area: 'wipe', op: 'pending_alerts_write'}});
    }
  });

export const addPendingAlertOwners = ownerIds =>
  changeEach(ownerIds, (saved, key) => saved.set(key, true));

export const removePendingAlertOwners = ownerIds =>
  changeEach(ownerIds, (saved, key) => saved.remove(key));

/**
 * Asks the server again, once per id. `currentOwnerIds`: the ids the account
 * on this device uses now. One of those is here only when the wipe never
 * finished, and its alerts stay, also when it cannot be taken off the list.
 * Rejects while alerts are left, so it is tried again.
 */
export const retryPendingAlertDeletions = async currentOwnerIds => {
  removePendingAlertOwners(currentOwnerIds);
  const removedOwnerIds = readOwnerIds().filter(
    id => !currentOwnerIds.includes(id),
  );
  let isLeft = false;
  for (const userId of removedOwnerIds) {
    try {
      await deleteSubscriptionsBulk({userId});
      removePendingAlertOwners([userId]);
    } catch (e) {
      isLeft = true;
    }
  }
  if (isLeft) {
    throw new Error('The alerts of a removed account are still there');
  }
};
