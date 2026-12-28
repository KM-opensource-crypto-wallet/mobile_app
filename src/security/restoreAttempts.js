import * as secureStore from 'security/secureStore';

// Wrong passwords on the restore screen (security/vaultRecovery). Kept in the
// secure store next to the vault, so deleting and reinstalling the app does not
// reset it (a reinstall is how that screen is reached). Never destroys the
// vault: that is the loss that screen exists to prevent; guessing is slowed
// down instead.
export const RESTORE_ATTEMPT_KEYS = Object.freeze({
  failures: 'restore.failures',
  // No longer written; removed with the count.
  lockedUntil: 'restore.lockedUntil',
});

export const clearRestoreAttempts = async () => {
  await secureStore.remove(RESTORE_ATTEMPT_KEYS.failures);
  await secureStore.remove(RESTORE_ATTEMPT_KEYS.lockedUntil);
};
