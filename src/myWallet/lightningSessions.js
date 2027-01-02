/*
 * Lightning (Breez) connections, as seen from sign-out, hiding and wipe.
 *
 * Each connected SDK holds a wallet's recovery phrase in memory and keeps
 * working on its own, so it must be closed when the session ends.
 * wallet-lightning.service registers how to close them when it first loads.
 * Nothing can be connected before that, so the callers of this module never
 * load the SDK binding themselves (loading it registers the native module).
 */
import {createListenerMiddleware} from '@reduxjs/toolkit';

// Required where used: the store (also in the headless task) loads this
// module, and react-native-fs is only needed for the data folder.
const fs = () => require('react-native-fs');

// Where the SDK keeps its data on the device (its `storageDir`).
export const lightningStorageDir = () =>
  `${fs().DocumentDirectoryPath.replace('file://', '')}/breezSdkSpark`;

/** Makes the SDK's data folder, left out of the backups of an iPhone. */
export const createLightningStorage = () =>
  fs().mkdir(lightningStorageDir(), {NSURLIsExcludedFromBackupKey: true});

/** At every start: older versions made the folder without leaving it out. */
export const excludeLightningFromBackups = async () => {
  if (await fs().exists(lightningStorageDir())) {
    await createLightningStorage();
  }
};

let closeAll = null;

/** For wallet-lightning.service only. */
export const registerLightningSessions = close => {
  closeAll = close;
};

/** Closes every Lightning connection. Failures are reported, never thrown. */
export const disconnectAllLightning = async () => {
  if (closeAll) {
    await closeAll();
  }
};

/**
 * Store listener: when a hidden wallet's keys leave memory
 * (walletsSlice.clearWalletKeys, dispatched by the vaultSync hiding listener
 * once they are sealed), its Lightning connection, which holds the same
 * recovery phrase, is closed too. All connections close; the visible wallet's
 * connects again on its next use.
 */
export const createCloseLightningOnHide = keysClearedAction => {
  const listener = createListenerMiddleware();
  listener.startListening({
    actionCreator: keysClearedAction,
    effect: () => disconnectAllLightning(),
  });
  return listener;
};

/** Removes the SDK's data from the device ("delete all data"). */
export const removeLightningStorage = async () => {
  const dir = lightningStorageDir();
  if (await fs().exists(dir)) {
    await fs().unlink(dir);
  }
};
