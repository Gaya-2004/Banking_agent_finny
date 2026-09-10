import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing } from '../theme/colors';

const TransferOption = ({ title, subtitle, badges, icon, iconType = "ionicon", onPress }) => (
  <TouchableOpacity style={styles.optionCard} activeOpacity={0.8} onPress={onPress}>
    <LinearGradient
      colors={['#6A52FC', '#429BFB']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.iconWrap}
    >
      {iconType === 'material' ? (
        <MaterialCommunityIcons name={icon} size={20} color="#FFF" />
      ) : (
        <Ionicons name={icon} size={20} color="#FFF" />
      )}
    </LinearGradient>
    
    <View style={styles.optionContent}>
      <Text style={styles.optionTitle}>{title}</Text>
      <Text style={styles.optionSubtitle}>{subtitle}</Text>
      <View style={styles.badgesRow}>
        {badges.map((badge, index) => (
          <View key={index} style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ))}
      </View>
    </View>

    <Ionicons name="chevron-forward" size={20} color="#8892A6" />
  </TouchableOpacity>
);

export default function FundTransfersScreen() {
  const navigation = useNavigation();

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Fund Transfers</Text>
          <Text style={styles.headerSubtitle}>Choose a transfer type</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <TransferOption 
          title="Self Transfer"
          subtitle="Move money between your own account"
          badges={['Instant', 'No limit']}
          icon="swap-horizontal"
          onPress={() => navigation.navigate('SelfTransfer')}
        />
        
        <TransferOption 
          title="Bank to Bank"
          subtitle="Transfer to another account"
          badges={['Instant', '₹10,00,000/txn']}
          icon="business"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Rohan Gupta',
            accountSubtitle: 'HDFC Bank • 5021••••8841',
            badgeText: 'Bank to Bank',
            iconText: 'RG'
          })}
        />

        <TransferOption 
          title="UPI Transfer"
          subtitle="Pay by UPI ID or number"
          badges={['Instant', '₹10,00,000/txn']}
          icon="at"
          onPress={() => navigation.navigate('UPITransfer')}
        />

        <TransferOption 
          title="IMPS"
          subtitle="Immediate Payment Service"
          badges={['Instant', '₹5,00,000/txn']}
          icon="flash"
          onPress={() => navigation.navigate('IMPSTransfer')}
        />

        <TransferOption 
          title="NEFT"
          subtitle="National Electronic Funds Transfer"
          badges={['Upto 2 hrs', 'No limit']}
          icon="time"
          onPress={() => navigation.navigate('NEFTTransfer')}
        />

        <TransferOption 
          title="RTGS"
          subtitle="Real Time Gross Settlement"
          badges={['Instant', 'No limit']}
          icon="bank"
          iconType="material"
          onPress={() => navigation.navigate('RTGSTransfer')}
        />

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
    paddingBottom: 40,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  optionContent: {
    flex: 1,
  },
  optionTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  optionSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 8,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  badge: {
    backgroundColor: colors.surfaceLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 8,
  },
  badgeText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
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
