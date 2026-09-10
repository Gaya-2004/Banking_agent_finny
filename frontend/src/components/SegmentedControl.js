import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors,  spacing  } from '../theme/colors';

const { width } = Dimensions.get('window');
const isSmallDevice = width < 375;

export default function SegmentedControl({ active, onChange }) {
  const { t } = useTranslation();
  // Fallback to internal state if props are missing
  const [internalActive, setInternalActive] = useState('week');
  const currentActive = active || internalActive;
  const setTab = onChange || setInternalActive;

  const tabs = [
    { id: 'week', label: t('budget.tabs.week') },
    { id: 'month', label: t('budget.tabs.month') },
    { id: 'year', label: t('budget.tabs.year') },
  ];

  return (
    <View style={styles.row}>
      {tabs.map((tab, idx, arr) => {
        const isActive = currentActive === tab.id;

        return (
          <TouchableOpacity
            key={tab.id}
            activeOpacity={0.8}
            onPress={() => setTab(tab.id)}
            style={[
              styles.segment,
              idx !== arr.length - 1 && styles.segmentSpacing,
              isActive && styles.activeSegment,
              !isActive && styles.inactiveSegment,
            ]}
          >
            <Text
              style={[
                styles.text,
                isActive && styles.activeText,
                !isActive && styles.inactiveText,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const getStyles = () => StyleSheet.create({
  row: {
    marginTop: 18,
    marginBottom: 32,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: isSmallDevice ? 10 : 18,
    alignItems: 'center',
    borderRadius: 999,
  },
  segmentSpacing: {
    marginRight: 12,
  },
  activeSegment: {
    backgroundColor: '#FFFFFF',  // White active tab
  },
  inactiveSegment: {
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: {
    fontFamily: 'Poppins',
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 14 * 0.04,
  },
  activeText: {
    color: '#0B0F1A',
  },
  inactiveText: {
    color: 'rgba(255,255,255,0.85)',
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
