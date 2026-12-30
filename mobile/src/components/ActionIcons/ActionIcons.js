import React from 'react';
import { View } from 'react-native';
import styles from './ActionIcons.styles';

export function SaveDiskIcon({ color = '#FFFFFF' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.diskOuter, { borderColor: color }]}>
        <View style={[styles.diskShutter, { borderColor: color }]} />
        <View style={[styles.diskLabel, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function BackArrowIcon({ color = '#1F2937' }) {
  return (
    <View style={styles.backArrowWrap}>
      <View style={[styles.backArrowShaft, { backgroundColor: color }]} />
      <View
        style={[
          styles.backArrowHead,
          { borderLeftColor: color, borderBottomColor: color },
        ]}
      />
    </View>
  );
}

export function CloseIcon({ color = '#374151' }) {
  return (
    <View style={styles.iconBox}>
      <View
        style={[styles.closeBar, styles.closeBarA, { backgroundColor: color }]}
      />
      <View
        style={[styles.closeBar, styles.closeBarB, { backgroundColor: color }]}
      />
    </View>
  );
}

export function PlusIcon({ color = '#FFFFFF' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.plusBarH, { backgroundColor: color }]} />
      <View style={[styles.plusBarV, { backgroundColor: color }]} />
    </View>
  );
}

export function TrashIcon({ color = '#FFFFFF' }) {
  return (
    <View style={styles.iconBox}>
      <View style={styles.trashWrap}>
        <View style={[styles.trashHandle, { borderColor: color }]} />
        <View style={[styles.trashLid, { backgroundColor: color }]} />
        <View style={[styles.trashBody, { borderColor: color }]}>
          <View style={[styles.trashRib, { backgroundColor: color }]} />
          <View style={[styles.trashRib, { backgroundColor: color }]} />
        </View>
      </View>
    </View>
  );
}

export function PencilIcon({ color = '#FFFFFF' }) {
  return (
    <View style={styles.pencilWrap}>
      <View style={styles.pencilRotated}>
        <View style={[styles.pencilEraser, { backgroundColor: color }]} />
        <View style={[styles.pencilShaft, { backgroundColor: color }]} />
        <View style={[styles.pencilTip, { borderTopColor: color }]} />
      </View>
    </View>
  );
}

export function FilterIcon({ color = '#1F2937' }) {
  return (
    <View style={styles.filterWrap}>
      <View style={[styles.filterBarTop, { backgroundColor: color }]} />
      <View style={[styles.filterBarMid, { backgroundColor: color }]} />
      <View style={[styles.filterBarBot, { backgroundColor: color }]} />
    </View>
  );
}

export function ResetIcon({ color = '#374151' }) {
  return (
    <View style={styles.iconBox}>
      <View
        style={[
          styles.resetArc,
          {
            borderTopColor: color,
            borderRightColor: color,
            borderBottomColor: color,
          },
        ]}
      />
      <View
        style={[
          styles.resetArrowHead,
          { borderLeftColor: color, borderBottomColor: color },
        ]}
      />
    </View>
  );
}

export function CheckIcon({ color = '#FFFFFF' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.checkMark, { borderColor: color }]} />
    </View>
  );
}

export function UserIcon({ color = '#374151' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.userHead, { borderColor: color }]} />
      <View style={[styles.userShoulders, { borderColor: color }]} />
    </View>
  );
}

export function UsersIcon({ color = '#1D4ED8' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.usersBackHead, { borderColor: color }]} />
      <View style={[styles.usersFrontHead, { borderColor: color }]} />
      <View style={[styles.usersFrontShoulders, { borderColor: color }]} />
    </View>
  );
}

export function LogoutIcon({ color = '#DC2626' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.logoutDoor, { borderColor: color }]} />
      <View style={[styles.logoutShaft, { backgroundColor: color }]} />
      <View
        style={[
          styles.logoutHead,
          { borderTopColor: color, borderRightColor: color },
        ]}
      />
    </View>
  );
}

export function SearchIcon({ color = '#FFFFFF' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.searchLens, { borderColor: color }]} />
      <View style={[styles.searchHandle, { backgroundColor: color }]} />
    </View>
  );
}

export function BellIcon({ color = '#6B7280' }) {
  return (
    <View style={styles.iconBox}>
      <View style={[styles.bellBody, { borderColor: color }]} />
      <View style={[styles.bellBase, { backgroundColor: color }]} />
      <View style={[styles.bellClapper, { backgroundColor: color }]} />
    </View>
  );
}
