/**
 * The check in front of showing a phrase, copying a key or confirming a
 * payment.
 *
 *   npx jest src/security/secretAccess.test.js
 */
jest.mock('dok-wallet-blockchain-networks/security/vault', () => ({
  verifyPassword: jest.fn(),
  hasBiometric: jest.fn(),
  verifyBiometric: jest.fn(),
}));
jest.mock('utils/wlData', () => ({WL_APP_NAME: 'Dok Wallet'}));

import * as vault from 'dok-wallet-blockchain-networks/security/vault';
import {VAULT_ERROR_CODES} from 'dok-wallet-blockchain-networks/security/errors';
import {
  __resetSecretAccessForTests,
  getSecretAccessWaitSeconds,
  verifySecretAccessBiometric,
  verifySecretAccessPassword,
} from 'security/secretAccess';

let clock = 0;

describe('secret access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetSecretAccessForTests();
    clock = 1000;
    jest.spyOn(globalThis.performance, 'now').mockImplementation(() => clock);
    vault.verifyPassword.mockImplementation(
      async password => password === 'right',
    );
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('a password that could not be checked is no wrong one', async () => {
    const broken = new Error('storage');
    vault.verifyPassword.mockImplementation(async () => {
      throw broken;
    });
    for (let i = 0; i < 6; i++) {
      expect(await verifySecretAccessPassword('right')).toEqual({
        ok: false,
        waitSeconds: 0,
        error: broken,
      });
    }
  });

  it('accepts the right password', async () => {
    await expect(verifySecretAccessPassword('right')).resolves.toEqual({
      ok: true,
    });
  });

  it('lets 4 wrong passwords through without a wait, then waits 30 seconds', async () => {
    for (let i = 0; i < 4; i++) {
      await expect(verifySecretAccessPassword('wrong')).resolves.toEqual({
        ok: false,
        waitSeconds: 0,
      });
    }
    await expect(verifySecretAccessPassword('wrong')).resolves.toEqual({
      ok: false,
      waitSeconds: 30,
    });
    expect(getSecretAccessWaitSeconds()).toBe(30);
  });

  it('does not check any password while waiting, not even the right one', async () => {
    for (let i = 0; i < 5; i++) {
      await verifySecretAccessPassword('wrong');
    }
    vault.verifyPassword.mockClear();
    clock += 10 * 1000;
    await expect(verifySecretAccessPassword('right')).resolves.toEqual({
      ok: false,
      waitSeconds: 20,
    });
    expect(vault.verifyPassword).not.toHaveBeenCalled();
  });

  it('doubles the wait for each further wrong password, up to 5 minutes', async () => {
    const waits = [];
    for (let i = 0; i < 10; i++) {
      const result = await verifySecretAccessPassword('wrong');
      waits.push(result.waitSeconds);
      clock += result.waitSeconds * 1000;
    }
    expect(waits).toEqual([0, 0, 0, 0, 30, 60, 120, 240, 300, 300]);
  });

  it('the device clock plays no part in the wait', async () => {
    for (let i = 0; i < 5; i++) {
      await verifySecretAccessPassword('wrong');
    }
    jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2099, 0, 1));
    expect(getSecretAccessWaitSeconds()).toBe(30);
  });

  it('the right password after a wait starts the count again', async () => {
    for (let i = 0; i < 5; i++) {
      await verifySecretAccessPassword('wrong');
    }
    clock += 30 * 1000;
    await expect(verifySecretAccessPassword('right')).resolves.toEqual({
      ok: true,
    });
    for (let i = 0; i < 4; i++) {
      expect((await verifySecretAccessPassword('wrong')).waitSeconds).toBe(0);
    }
  });

  describe('biometric', () => {
    it("uses the vault's own biometric copy", async () => {
      vault.hasBiometric.mockResolvedValue(true);
      vault.verifyBiometric.mockResolvedValue(true);
      await expect(verifySecretAccessBiometric()).resolves.toBe(true);
      expect(vault.verifyBiometric).toHaveBeenCalledWith(
        expect.objectContaining({title: expect.any(String)}),
      );
    });

    it('asks for nothing when there is no biometric copy', async () => {
      vault.hasBiometric.mockResolvedValue(false);
      await expect(verifySecretAccessBiometric()).resolves.toBe(false);
      expect(vault.verifyBiometric).not.toHaveBeenCalled();
    });

    it('is false when the user cancels or the check fails', async () => {
      vault.hasBiometric.mockResolvedValue(true);
      vault.verifyBiometric.mockRejectedValueOnce({
        code: VAULT_ERROR_CODES.BIOMETRIC_CANCELLED,
      });
      await expect(verifySecretAccessBiometric()).resolves.toBe(false);
      vault.verifyBiometric.mockRejectedValueOnce({
        code: VAULT_ERROR_CODES.BIOMETRIC_INVALIDATED,
      });
      await expect(verifySecretAccessBiometric()).resolves.toBe(false);
      vault.verifyBiometric.mockRejectedValueOnce(new Error('wrong key'));
      await expect(verifySecretAccessBiometric()).resolves.toBe(false);
    });

    it('a passed biometric check ends a password wait', async () => {
      for (let i = 0; i < 5; i++) {
        await verifySecretAccessPassword('wrong');
      }
      vault.hasBiometric.mockResolvedValue(true);
      vault.verifyBiometric.mockResolvedValue(true);
      await verifySecretAccessBiometric();
      expect(getSecretAccessWaitSeconds()).toBe(0);
    });
  });
});
