import {useCallback, useEffect, useRef} from 'react';

/**
 * The memo or tag that came with an address (code, link, contact, or the
 * values the form opened with) belongs to it: it goes when the address in the
 * form changes, and comes back with that address, unless the user deleted or
 * changed it before.
 *
 * @returns {Function} takeMemo(address, memo), called when the two are about to
 *   be written into the form. It gives the fields to write with them: {memo},
 *   or {} to leave the memo as it is
 */
const useAddressMemo = ({address, memo, setFieldValue}) => {
  const recipient = address?.trim();
  // {address, memo, isAway, isTaken}: whether the form shows another address,
  // and whether the memo was in the form then and was taken out for it.
  const filledMemoRef = useRef(
    recipient && memo
      ? {address: recipient, memo, isAway: false, isTaken: false}
      : null,
  );
  const formMemoRef = useRef(memo);

  useEffect(() => {
    formMemoRef.current = memo;
  }, [memo]);

  useEffect(() => {
    const filled = filledMemoRef.current;
    const isAway = recipient !== filled?.address;
    if (!filled || filled.isAway === isAway) {
      return;
    }
    filled.isAway = isAway;
    // One field only: setValues would write the whole form as this render has
    // it, over a value another effect may just have set.
    if (isAway) {
      filled.isTaken = memo === filled.memo;
      if (filled.isTaken) {
        setFieldValue('memo', '');
      }
    } else if (filled.isTaken && !memo) {
      setFieldValue('memo', filled.memo);
    }
  }, [recipient, memo, setFieldValue]);

  return useCallback((ownAddress, ownMemo) => {
    const filled = filledMemoRef.current;
    const next = ownAddress?.trim();
    if (ownMemo) {
      filledMemoRef.current = next
        ? {address: next, memo: ownMemo, isAway: false, isTaken: false}
        : null;
      return {memo: ownMemo};
    }
    if (!next || next !== filled?.address) {
      return {};
    }
    // The same address without a memo: an exchange has one address for all
    // customers, and the memo here is that of the contact or code before.
    filledMemoRef.current = null;
    return !filled.isAway && formMemoRef.current === filled.memo
      ? {memo: ''}
      : {};
  }, []);
};

export default useAddressMemo;
