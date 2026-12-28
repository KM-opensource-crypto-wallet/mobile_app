/**
 * Connecting to a site by its link: a failure is shown, never swallowed.
 *
 *   npx jest src/utils/connectToSite
 */
import {createWalletConnection} from 'dok-wallet-blockchain-networks/service/walletconnect';
import {connectToSite} from 'utils/connectToSite';
import {showToast} from 'utils/toast';

jest.mock('dok-wallet-blockchain-networks/service/walletconnect', () => ({
  createWalletConnection: jest.fn(),
  getConnectErrorMessage: error => `what to do about: ${error.message}`,
}));
jest.mock('utils/toast', () => ({showToast: jest.fn()}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  console.warn.mockRestore();
});

it('connects without a message', async () => {
  createWalletConnection.mockResolvedValue(undefined);
  await connectToSite('wc:abc@2');
  expect(createWalletConnection).toHaveBeenCalledWith({uri: 'wc:abc@2'});
  expect(showToast).not.toHaveBeenCalled();
});

it('says when it did not work, and what to do', async () => {
  createWalletConnection.mockRejectedValue(new Error('Expired'));
  await expect(connectToSite('wc:abc@2')).resolves.toBeUndefined();
  expect(showToast).toHaveBeenCalledWith({
    type: 'errorToast',
    title: 'Could not connect',
    message: 'what to do about: Expired',
  });
});
