import {useCallback} from 'react';
import DokDropdown from './DokDropdown';

const data = [
  {label: 'Receive via Lightning Address', value: 'lightning_address'},
  {label: 'Receive via BTC mainnet', value: 'btc_mainnet'},
  {label: 'Receive via Invoice', value: 'invoice'},
];

export default function LightningDropDown({
  isLightning,
  value,
  handleLightningDropDownChange,
}) {
  const handleOnChangeValue = useCallback(
    item => {
      handleLightningDropDownChange(item.value);
    },
    [handleLightningDropDownChange],
  );

  if (!isLightning) return null;

  return (
    <DokDropdown
      title=""
      data={data}
      value={value}
      onChangeValue={handleOnChangeValue}
      placeholder="Select Invoice Type"
    />
  );
}
