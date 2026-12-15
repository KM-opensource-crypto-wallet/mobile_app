import React, {useContext, useState} from 'react';
import {Text, TouchableOpacity, View} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import FastImage from '@d11/react-native-fast-image';
import IoniconIcon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {ThemeContext} from 'theme/ThemeContext';
import {showToast} from 'utils/toast';
import {cardStyles} from 'components/WalletConnectRequest/styles';

const VERIFIED_COLOR = '#2E9E5B';

const copy = text => {
  Clipboard.setString(String(text));
  showToast({type: 'successToast', title: 'Copied to clipboard'});
};

// One row: the label, and the value under it. Addresses are shown in full
// (the screen is where they are checked) and copy on tap, like tokens and
// the signing wallet.
const Row = ({row, site, styles, theme, onEditApproval}) => {
  const copyable = !!row.copy && row.kind !== 'site';
  // The approval amount the user may change (the view model's edit flag).
  const editable =
    row.edit === 'approval' && typeof onEditApproval === 'function';
  const shown = row.kind === 'address' ? row.copy : row.value;
  let value;
  if (row.kind === 'site') {
    // `host` and `status` come from the view model: the origin Verify
    // reported, else the URL's host as a browser reads it. Shown in full;
    // anything Verify did not confirm says so.
    const risky = row.status === 'mismatch' || row.status === 'scam';
    value = (
      <View style={styles.startWrap}>
        {!!site?.icon && (
          <FastImage source={{uri: site.icon}} style={styles.smallIcon} />
        )}
        <View style={styles.column}>
          <Text style={styles.value} numberOfLines={1}>
            {row.value}
          </Text>
          {!!row.host && <Text style={styles.sub}>{row.host}</Text>}
        </View>
        {(row.status === 'verified' || risky) && (
          <MaterialCommunityIcons
            name={risky ? 'shield-alert' : 'shield-check'}
            size={16}
            color={risky ? theme.error : VERIFIED_COLOR}
          />
        )}
        {row.status !== 'verified' && (
          <Text style={styles.tag}>{'Not verified'}</Text>
        )}
      </View>
    );
  } else {
    value = (
      <View style={styles.startWrap}>
        {row.kind === 'token' && !!row.icon && (
          <FastImage source={{uri: row.icon}} style={styles.smallIcon} />
        )}
        <Text style={[styles.value, row.danger && {color: theme.error}]}>
          {shown}
        </Text>
        {row.kind === 'token' && !row.verified && (
          <Text style={styles.tag}>{'Unverified'}</Text>
        )}
        {row.edited && <Text style={styles.editedTag}>{'Edited'}</Text>}
        {copyable && (
          <IoniconIcon name="copy-outline" size={14} color={theme.gray} />
        )}
        {editable && (
          <View style={styles.editLink}>
            <MaterialCommunityIcons
              name="pencil-outline"
              size={14}
              color={theme.background}
            />
            <Text style={styles.editText}>{'Edit'}</Text>
          </View>
        )}
      </View>
    );
  }
  const onPress = editable
    ? onEditApproval
    : copyable
    ? () => copy(row.copy)
    : undefined;
  return (
    <TouchableOpacity
      style={styles.stackedRow}
      activeOpacity={onPress ? 0.6 : 1}
      disabled={!onPress}
      accessibilityLabel={editable ? 'Edit approval amount' : undefined}
      onPress={onPress}>
      <Text style={styles.label}>{row.label}</Text>
      {value}
    </TouchableOpacity>
  );
};

/**
 * The request's details: `details.first` always, `details.more` behind Show
 * more. `site`: {icon} of the requesting site. `title` names the card
 * (default "Details"). `onEditApproval` opens the approval amount editor
 * from an Amount row the view model flagged.
 */
const DetailsCard = ({details, site, title = 'Details', onEditApproval}) => {
  const {theme} = useContext(ThemeContext);
  const styles = cardStyles(theme);
  const [expanded, setExpanded] = useState(false);
  const first = details?.first || [];
  const more = details?.more || [];
  const rows = expanded ? [...first, ...more] : first;
  return (
    <>
      <Text style={styles.section}>{title}</Text>
      <View style={styles.card}>
        {rows.map((row, index) => (
          <Row
            key={`${row.key}-${index}`}
            row={row}
            site={site}
            styles={styles}
            theme={theme}
            onEditApproval={onEditApproval}
          />
        ))}
        {more.length > 0 && (
          <>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.centerLink}
              onPress={() => setExpanded(value => !value)}
              accessibilityRole="button">
              <Text style={styles.link}>
                {expanded ? 'Show less' : 'Show more'}
              </Text>
              <IoniconIcon
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={theme.background}
              />
            </TouchableOpacity>
          </>
        )}
      </View>
    </>
  );
};

export default DetailsCard;
