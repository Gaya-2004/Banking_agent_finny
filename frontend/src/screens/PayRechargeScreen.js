import React from 'react';
import { colors } from '../theme/colors';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';

const QuickActionBtn = ({ icon, label, iconType="ionicon", onPress }) => (
  <TouchableOpacity style={styles.actionBtn} onPress={onPress}>
    <View style={styles.actionIconWrap}>
      {iconType === 'material' ? (
        <MaterialCommunityIcons name={icon} size={24} color="#A582F7" />
      ) : (
        <Ionicons name={icon} size={24} color="#A582F7" />
      )}
    </View>
    <Text style={styles.actionLabel}>{label}</Text>
  </TouchableOpacity>
);

const PersonAvatar = ({ name, initial, image, color }) => (
  <View style={styles.personWrap}>
    <View style={styles.avatarWrap}>
      {image ? (
        <Image source={image} style={styles.avatarImg} />
      ) : (
        <View style={[styles.initialBg, color ? { backgroundColor: color } : {}]}>
          <Text style={styles.initialText}>{initial}</Text>
        </View>
      )}
    </View>
    <Text style={styles.personName}>{name}</Text>
  </View>
);

const BillCategory = ({ icon, label, iconType="ionicon", onPress }) => (
  <TouchableOpacity style={styles.billCatBtn} onPress={onPress}>
    <View style={styles.billCatIconWrap}>
      {iconType === 'material' ? (
        <MaterialCommunityIcons name={icon} size={24} color="#A582F7" />
      ) : (
        <Ionicons name={icon} size={24} color="#A582F7" />
      )}
    </View>
    <Text style={styles.billCatLabel}>{label}</Text>
  </TouchableOpacity>
);

export default function PayRechargeScreen() {
  const navigation = useNavigation();
  useScreenNarration('Welcome to the bills and recharge center. Which bill would you like to pay today?');

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Pay & Recharge</Text>
          <Text style={styles.headerSubtitle}>Scan, pay & top-up</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Bills & Recharge */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bills & Recharge</Text>
          <View style={styles.billsGrid}>
            <BillCategory icon="flash-outline" label="Electricity" onPress={() => navigation.navigate('UtilityBill', { billType: 'electricity' })} />
            <BillCategory icon="phone-portrait-outline" label="Mobile" onPress={() => navigation.navigate('MobileRecharge')} />
            <BillCategory icon="water-outline" label="Water" onPress={() => navigation.navigate('UtilityBill', { billType: 'water' })} />
            <BillCategory icon="wifi-outline" label="Broadband" onPress={() => navigation.navigate('UtilityBill', { billType: 'broadband' })} />
            <BillCategory icon="tv-outline" label="DTH" onPress={() => navigation.navigate('UtilityBill', { billType: 'dth' })} />
            <BillCategory icon="flame-outline" label="Gas" onPress={() => navigation.navigate('UtilityBill', { billType: 'gas' })} />
            <BillCategory icon="card-outline" label="Credit Card" />
            <BillCategory icon="school-outline" label="Education" />
          </View>
        </View>

        <View style={styles.securityBadge}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#8892A6" />
          <Text style={styles.securityText}>100% secure payments · UPI enabled</Text>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backBtn: {
    marginRight: 16,
  },
  headerTextWrap: {
    justifyContent: 'center',
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 20,
    fontFamily: 'Poppins-SemiBold',
  },
  headerSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 120, // leave space for bottom tab bar
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    padding: 20,
    marginBottom: 24,
  },
  scanIconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  bannerTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontFamily: 'Poppins-SemiBold',
  },
  bannerSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    fontFamily: 'Poppins',
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 30,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 16,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  actionIconWrap: {
    marginBottom: 8,
  },
  actionLabel: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  section: {
    marginBottom: 30,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  seeAllText: {
    color: '#8F55FF',
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  peopleScroll: {
    paddingRight: 20,
  },
  personWrap: {
    alignItems: 'center',
    marginRight: 16,
    width: 64,
  },
  avatarWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 8,
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  initialBg: {
    flex: 1,
    backgroundColor: '#1A8EB5', 
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    color: colors.textPrimary,
    fontSize: 20,
    fontFamily: 'Poppins-SemiBold',
  },
  personName: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins',
    textAlign: 'center',
  },
  billsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  billCatBtn: {
    width: '23%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    paddingVertical: 16,
    marginBottom: 12,
  },
  billCatIconWrap: {
    marginBottom: 8,
  },
  billCatLabel: {
    color: colors.textPrimary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    textAlign: 'center',
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  securityText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    marginLeft: 6,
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
