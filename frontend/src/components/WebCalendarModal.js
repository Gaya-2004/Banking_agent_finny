import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, shadows, spacing, borderRadius } from '../theme/colors';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function WebCalendarModal({ visible, onClose, value, onSelect }) {
  const [viewDate, setViewDate] = useState(new Date());

  useEffect(() => {
    if (visible) {
      if (value) {
        const parts = value.split('/');
        if (parts.length === 3) {
          setViewDate(new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10)));
          return;
        }
      }
      setViewDate(new Date());
    }
  }, [visible, value]);

  if (!visible) return null;

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();
  
  const daySlots = [];
  for (let i = 0; i < firstDayIndex; i++) {
    daySlots.push({ day: null, key: `empty-${i}` });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    daySlots.push({ day: d, key: `day-${d}` });
  }
  
  let selectedDay = null;
  let selectedMonth = null;
  let selectedYear = null;
  if (value) {
    const parts = value.split('/');
    if (parts.length === 3) {
      selectedDay = parseInt(parts[0], 10);
      selectedMonth = parseInt(parts[1], 10) - 1;
      selectedYear = parseInt(parts[2], 10);
    }
  }
  
  const handleDaySelect = (day) => {
    if (!day) return;
    const dayStr = day.toString().padStart(2, '0');
    const monthStr = (month + 1).toString().padStart(2, '0');
    onSelect(`${dayStr}/${monthStr}/${year}`);
    onClose();
  };

  const changeMonth = (offset) => {
    const newDate = new Date(year, month + offset, 1);
    setViewDate(newDate);
  };

  const changeYear = (newYear) => {
    const newDate = new Date(newYear, month, 1);
    setViewDate(newDate);
  };

  const yearsList = [];
  const currentYear = new Date().getFullYear();
  for (let y = currentYear; y >= 1940; y--) {
    yearsList.push(y);
  }

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity 
        style={styles.modalOverlay} 
        activeOpacity={1} 
        onPress={onClose}
      >
        <TouchableWithoutFeedback onPress={(e) => {
          if (e && e.stopPropagation) {
            e.stopPropagation();
          }
        }}>
          <View style={styles.webCalendarCard}>
          <View style={styles.webCalendarHeader}>
            <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.calendarNavBtn}>
              <Ionicons name="chevron-back" size={20} color={colors.primary} />
            </TouchableOpacity>
            
            <View style={styles.calendarHeaderTitles}>
              <Text style={styles.calendarMonthTitle}>{MONTHS[month]}</Text>
              
              <View style={styles.yearPickerContainer}>
                <select
                  style={{
                    backgroundColor: 'transparent',
                    borderWidth: 0,
                    color: colors.primary,
                    fontFamily: 'Poppins-SemiBold',
                    fontSize: 14,
                    outline: 'none',
                    cursor: 'pointer',
                    appearance: 'none',
                    WebkitAppearance: 'none'
                  }}
                  value={year}
                  onChange={(e) => changeYear(parseInt(e.target.value, 10))}
                >
                  {yearsList.map(y => (
                    <option key={y} value={y} style={styles.webYearOption}>{y}</option>
                  ))}
                </select>
                <Ionicons name="chevron-down" size={12} color={colors.primary} style={{ marginLeft: 4 }} />
              </View>
            </View>

            <TouchableOpacity onPress={() => changeMonth(1)} style={styles.calendarNavBtn}>
              <Ionicons name="chevron-forward" size={20} color={colors.primary} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekdayRow}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, index) => (
              <Text key={index} style={styles.weekdayText}>{d}</Text>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {daySlots.map((slot) => {
              const isSelected = selectedDay === slot.day && selectedMonth === month && selectedYear === year;
              return (
                <TouchableOpacity
                  key={slot.key}
                  style={[
                    styles.dayGridCell,
                    slot.day === null && styles.dayGridCellEmpty,
                    isSelected && styles.dayGridCellActive
                  ]}
                  onPress={() => slot.day !== null && handleDaySelect(slot.day)}
                  disabled={slot.day === null}
                >
                  <Text style={[
                    styles.dayGridText,
                    isSelected && styles.dayGridTextActive,
                    slot.day === null && { color: 'transparent' }
                  ]}>
                    {slot.day}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </TouchableWithoutFeedback>
    </TouchableOpacity>
    </Modal>
  );
}

const getStyles = () => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  webCalendarCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: 'rgba(17, 29, 49, 0.98)',
    borderWidth: 1.5,
    borderColor: '#1E2D45',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.large,
  },
  webCalendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: spacing.sm,
  },
  calendarNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarHeaderTitles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calendarMonthTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  yearPickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  webYearOption: {
    backgroundColor: '#111D31',
    color: colors.textPrimary,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  weekdayText: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontFamily: 'Poppins-Bold',
    color: colors.textSecondary,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayGridCell: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    marginBottom: 4,
  },
  dayGridCellEmpty: {
    backgroundColor: 'transparent',
  },
  dayGridCellActive: {
    backgroundColor: colors.primary,
    ...shadows.medium,
  },
  dayGridText: {
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  dayGridTextActive: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Bold',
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
