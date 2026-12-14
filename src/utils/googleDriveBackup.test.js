/**
 * Drive backup file: reading every version, never merging an old backup
 * without a password, and never losing the previous backup on a failed
 * upload.
 *
 *   npx jest src/utils/googleDriveBackup.test.js
 */
// process.env values are put into the code when it is built (from .env),
// so the test reads the same app secret the module uses; it never prints it.

jest.mock('react-native-quick-crypto', () => jest.requireActual('node:crypto'));
jest.mock('react-native', () => ({Platform: {OS: 'ios'}}));
jest.mock('utils/wlData', () => ({WEB_GOOGLE_CLIENT_ID: 'client'}), {
  virtual: true,
});
jest.mock('./wlData', () => ({WEB_GOOGLE_CLIENT_ID: 'client'}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {configure: jest.fn()},
}));
jest.mock('@robinbobin/react-native-google-drive-api-wrapper', () => ({
  GDrive: jest.fn(),
  ListQueryBuilder: jest.fn(),
}));

const nodeCrypto = jest.requireActual('node:crypto');
const {Buffer} = jest.requireActual('buffer');
const {
  BACKUP_ERROR_CODES,
  backupWalletsToDrive,
  decryptBackup,
  fetchEncryptedBackup,
  googleDrive,
  isLegacyBackup,
  isPasswordBackup,
} = require('./googleDriveBackup');

// Builds a backup the way each app version writes it.
const makeBackup = (prefix, data, password, rounds) => {
  const salt = nodeCrypto.randomBytes(16);
  const nonce = nodeCrypto.randomBytes(12);
  const material = password
    ? `${password}\x00${process.env.WALLET_BACKUP_SECRET}`
    : process.env.WALLET_BACKUP_SECRET;
  const key = nodeCrypto.pbkdf2Sync(
    Buffer.from(material, 'utf8'),
    salt,
    rounds,
    32,
    'sha256',
  );
  const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key, nonce);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(data), 'utf8'),
    cipher.final(),
  ]);
  return (
    prefix +
    Buffer.concat([salt, nonce, encrypted, cipher.getAuthTag()]).toString(
      'base64',
    )
  );
};

const DATA = {wallets: [{clientId: 'w1', phrase: 'p1'}], version: 2};

describe('reading backups', () => {
  beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('reads v1 without a password, v2 and v3 with it', () => {
    expect(decryptBackup(makeBackup('v1-gcm:', DATA, null, 100000))).toEqual(
      DATA,
    );
    expect(
      decryptBackup(makeBackup('v2-gcm:', DATA, 'pw', 100000), 'pw'),
    ).toEqual(DATA);
    expect(
      decryptBackup(makeBackup('v3-gcm:', DATA, 'pw', 600000), 'pw'),
    ).toEqual(DATA);
  });

  it('asks for the password of v2 and v3 backups and refuses a wrong one', () => {
    const v3 = makeBackup('v3-gcm:', DATA, 'pw', 600000);
    expect(() => decryptBackup(v3)).toThrow(
      expect.objectContaining({code: BACKUP_ERROR_CODES.PASSWORD_REQUIRED}),
    );
    expect(() => decryptBackup(v3, 'nope')).toThrow(
      expect.objectContaining({code: BACKUP_ERROR_CODES.WRONG_PASSWORD}),
    );
  });

  it('tells the kinds apart', () => {
    const v1 = makeBackup('v1-gcm:', DATA, null, 100000);
    const v2 = makeBackup('v2-gcm:', DATA, 'pw', 100000);
    const v3 = makeBackup('v3-gcm:', DATA, 'pw', 600000);
    expect([v1, v2, v3].map(isLegacyBackup)).toEqual([true, false, false]);
    expect([v1, v2, v3].map(isPasswordBackup)).toEqual([false, true, true]);
    expect(isLegacyBackup(undefined)).toBe(false);
    expect(isPasswordBackup('v9-gcm:x')).toBe(false);
  });
});

describe('writing backups', () => {
  let files;
  let contents;

  const stubDrive = () => {
    jest
      .spyOn(googleDrive, 'getFileList')
      .mockImplementation(async () => ({files: files.map(f => ({...f}))}));
    jest
      .spyOn(googleDrive, 'getTextFromGDriveFile')
      .mockImplementation(async id => contents[id]);
    jest
      .spyOn(googleDrive, 'updateGDriveFile')
      .mockImplementation(async (id, base64) => {
        contents[id] = Buffer.from(base64, 'base64').toString('utf8');
      });
    jest.spyOn(googleDrive, 'moveToGDrive').mockImplementation(async base64 => {
      files.unshift({id: 'new', name: 'wallet_backup_encrypted.json'});
      contents.new = Buffer.from(base64, 'base64').toString('utf8');
    });
    jest.spyOn(googleDrive, 'deleteGDriveFile').mockImplementation(async id => {
      files = files.filter(f => f.id !== id);
      delete contents[id];
    });
  };
  const fileWith = (id, ciphertext) => {
    files.push({id, name: 'wallet_backup_encrypted.json'});
    contents[id] = JSON.stringify({data: ciphertext, version: 2});
  };
  const payload = {wallets: [{clientId: 'w2', phrase: 'p2'}]};

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    files = [];
    contents = {};
    stubDrive();
  });

  it('creates the file when there is none', async () => {
    await backupWalletsToDrive(payload, 'pw');
    expect(googleDrive.moveToGDrive).toHaveBeenCalledTimes(1);
    const {encryptedData} = await fetchEncryptedBackup();
    expect(encryptedData.startsWith('v2-gcm:')).toBe(true);
    expect(decryptBackup(encryptedData, 'pw').wallets).toEqual(payload.wallets);
  });

  it('updates the existing file in place and merges a backup with the same password', async () => {
    fileWith('f1', makeBackup('v2-gcm:', DATA, 'pw', 100000));
    await backupWalletsToDrive(payload, 'pw');
    expect(googleDrive.updateGDriveFile).toHaveBeenCalledWith(
      'f1',
      expect.any(String),
    );
    expect(googleDrive.deleteGDriveFile).not.toHaveBeenCalled();
    const {encryptedData} = await fetchEncryptedBackup();
    expect(
      decryptBackup(encryptedData, 'pw').wallets.map(w => w.clientId),
    ).toEqual(['w1', 'w2']);
  });

  it('keeps the previous backup when the upload fails', async () => {
    const previous = makeBackup('v2-gcm:', DATA, 'pw', 100000);
    fileWith('f1', previous);
    googleDrive.updateGDriveFile.mockRejectedValueOnce(new Error('offline'));
    await expect(backupWalletsToDrive(payload, 'pw')).rejects.toThrow(
      'offline',
    );
    expect(googleDrive.deleteGDriveFile).not.toHaveBeenCalled();
    expect((await fetchEncryptedBackup()).encryptedData).toBe(previous);
  });

  it('removes older copies only after the newest one was written', async () => {
    fileWith('newest', makeBackup('v2-gcm:', DATA, 'pw', 100000));
    fileWith('older', makeBackup('v2-gcm:', DATA, 'pw', 100000));
    await backupWalletsToDrive(payload, 'pw');
    const order = [
      ...googleDrive.updateGDriveFile.mock.invocationCallOrder,
      ...googleDrive.deleteGDriveFile.mock.invocationCallOrder,
    ];
    expect(order[0]).toBeLessThan(order[1]);
    expect(files.map(f => f.id)).toEqual(['newest']);
  });

  it('never merges an old backup without a password', async () => {
    fileWith('f1', makeBackup('v1-gcm:', DATA, null, 100000));
    await expect(backupWalletsToDrive(payload, 'pw')).rejects.toMatchObject({
      code: BACKUP_ERROR_CODES.LEGACY_BACKUP_EXISTS,
    });
    expect(googleDrive.updateGDriveFile).not.toHaveBeenCalled();

    // The user agreed to replace it: only the new wallets are in the backup.
    await backupWalletsToDrive(payload, 'pw', {replaceLegacy: true});
    const {encryptedData, isLegacy} = await fetchEncryptedBackup();
    expect(isLegacy).toBe(false);
    expect(
      decryptBackup(encryptedData, 'pw').wallets.map(w => w.clientId),
    ).toEqual(['w2']);
  });

  it('still refuses a different password for an existing backup', async () => {
    fileWith('f1', makeBackup('v2-gcm:', DATA, 'pw', 100000));
    await expect(backupWalletsToDrive(payload, 'other')).rejects.toMatchObject({
      code: BACKUP_ERROR_CODES.WRONG_PASSWORD,
    });
  });
});
