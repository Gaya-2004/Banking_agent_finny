import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../theme/colors';

/**
 * Shared icon header used across screens (matches Budget screen header layout).
 * Renders the top icon row only; screen titles should be rendered below this row.
 */
export default function ScreenHeader({
  onBack,
  onRightPress,
  rightIconName = 'grid-outline',
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIconBtn} onPress={onBack} activeOpacity={0.85}>
        <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
      </TouchableOpacity>

      <View style={{ flex: 1 }} />

      <TouchableOpacity style={styles.headerIconBtn} onPress={onRightPress || (() => {})} activeOpacity={0.85}>
        <Ionicons name={rightIconName} size={20} color={colors.textPrimary} />
      </TouchableOpacity>
    </View>
  );
}

const getStyles = () => StyleSheet.create({
  header: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});




let _stylesCache = null;
let _stylesTheme = null;

const styles = new Proxy({}, {
  get(target, prop) {
    const theme = global.isDarkMode;
    if (_stylesCache && _stylesTheme === theme) {
      return _stylesCache[prop];
    }
    _stylesTheme = theme;
    _stylesCache = getStyles();
    return _stylesCache[prop];
  },
  ownKeys(target) {
    return Reflect.ownKeys(getStyles());
  },
  getOwnPropertyDescriptor(target, prop) {
    return Reflect.getOwnPropertyDescriptor(getStyles(), prop);
  }
});
