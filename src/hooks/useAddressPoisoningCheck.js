import {useCallback, useState} from 'react';
import {useSelector} from 'react-redux';
import {
  findLookalikeAddress,
  toUsualEvmAddress,
} from 'dok-wallet-blockchain-networks/helper/addressPoisoning';
import {getSentAddressHistory} from 'dok-wallet-blockchain-networks/redux/sentAddressHistory/sentAddressHistorySelectors';
import {getAddressBook} from 'dok-wallet-blockchain-networks/redux/addressBook/addressBookSelector';

/**
 * Look-alike address check for any screen that takes a recipient (send, swap
 * to a custom address).
 *
 * checkPoisoningThenProceed(address, proceed) runs `proceed` at once when the
 * address is not a look-alike of one the user sent to before or saved in the
 * address book. Otherwise it sets `poisonWarning` (render
 * <ModalAddressPoisoningWarning/> from it) and `proceed` runs only after the
 * user confirms.
 */
const useAddressPoisoningCheck = chain_name => {
  const sentAddressHistory = useSelector(getSentAddressHistory);
  const addressBook = useSelector(getAddressBook);
  const [poisonWarning, setPoisonWarning] = useState(null);

  const checkPoisoningThenProceed = useCallback(
    (resolvedToAddress, proceed) => {
      const lookalikeAddress = findLookalikeAddress({
        inputAddress: resolvedToAddress,
        chain_name,
        sentHistory: sentAddressHistory,
        addressBook,
      });
      if (lookalikeAddress) {
        setPoisonWarning({
          suspiciousAddress: toUsualEvmAddress(resolvedToAddress),
          matchedAddress: lookalikeAddress,
          onConfirm: proceed,
        });
        return;
      }
      proceed();
    },
    [chain_name, sentAddressHistory, addressBook],
  );
  const cancelPoisonWarning = useCallback(() => setPoisonWarning(null), []);
  const confirmPoisonWarning = useCallback(() => {
    const pending = poisonWarning;
    setPoisonWarning(null);
    pending?.onConfirm?.();
  }, [poisonWarning]);

  return {
    poisonWarning,
    checkPoisoningThenProceed,
    cancelPoisonWarning,
    confirmPoisonWarning,
  };
};

export default useAddressPoisoningCheck;
