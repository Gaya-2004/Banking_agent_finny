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

export default function SendOptionsScreen() {
  const navigation = useNavigation();

  const people = [
    { name: 'Data udipi', initial: 'DU', color: '#E74C3C', account: '911020304050', phone: '9876543210' },
    { name: 'Rohan', initial: 'RG', color: '#1A8EB5', account: '502100228841', phone: '9123456780' },
    { name: 'Dada', initial: 'D', color: '#27AE60', account: '4455667788', phone: '9988776655' },
    { name: 'Kabir', initial: 'K', color: '#F39C12', account: '8899001122', phone: '9900112233' },
    { name: 'Neha', initial: 'NR', color: '#1A8EB5', account: '7766554433', phone: '9887766554' },
  ];

  return (
    <ScreenBackground>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} activeOpacity={0.8} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Send Money</Text>
          <Text style={styles.headerSubtitle}>Choose a payment option</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Scan & Pay Banner */}
        <TouchableOpacity
          style={styles.bannerTouch}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('MyQR', { activeTab: 'Scan' })}
        >
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.bannerGradient}
          >
            <View style={styles.bannerIconWrap}>
              <Ionicons name="scan-outline" size={24} color="#FFF" />
            </View>
            <View style={styles.bannerTextWrap}>
              <Text style={styles.bannerTitle}>Scan & Pay</Text>
              <Text style={styles.bannerSubtitle}>Pay any QR code instantly</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(255, 255, 255, 0.8)" style={styles.bannerChevron} />
          </LinearGradient>
        </TouchableOpacity>

        {/* Options Cards Row */}
        <View style={styles.optionsRow}>
          {/* Card 1: To Contact */}
          <TouchableOpacity
            style={styles.optionCard}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('SendMoney')}
          >
            <View style={styles.cardIconWrap}>
              <Ionicons name="people-outline" size={24} color="#A582F7" />
            </View>
            <Text style={styles.cardText}>To Contact</Text>
          </TouchableOpacity>

          {/* Card 2: To Bank */}
          <TouchableOpacity
            style={styles.optionCard}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('FundTransfers')}
          >
            <View style={styles.cardIconWrap}>
              <Ionicons name="business-outline" size={24} color="#A582F7" />
            </View>
            <Text style={styles.cardText}>To Bank</Text>
          </TouchableOpacity>
        </View>

        {/* People Section */}
        <View style={styles.peopleSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>People</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.peopleScroll}>
            {people.map((person, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.personWrap}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('SendMoney', {
                  recipientName: person.name,
                  recipientAccount: person.account,
                  recipientPhone: person.phone,
                })}
              >
                <View style={styles.avatarWrap}>
                  <View style={[styles.initialBg, { backgroundColor: person.color }]}>
                    <Text style={styles.initialText}>{person.initial}</Text>
                  </View>
                </View>
                <Text style={styles.personName} numberOfLines={2}>{person.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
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
    paddingBottom: 40,
  },
  bannerTouch: {
    width: '100%',
    marginBottom: 20,
    borderRadius: 20,
    overflow: 'hidden',
  },
  bannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
  },
  bannerIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    color: '#FFF',
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  bannerSubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  bannerChevron: {
    marginLeft: 8,
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 30,
  },
  optionCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardIconWrap: {
    marginBottom: 10,
  },
  cardText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    textAlign: 'center',
  },
  peopleSection: {
    marginTop: 10,
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  peopleScroll: {
    paddingRight: 20,
  },
  personWrap: {
    alignItems: 'center',
    marginRight: 16,
    width: 70,
  },
  avatarWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 8,
    overflow: 'hidden',
  },
  initialBg: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    color: '#FFF',
    fontSize: 18,
    fontFamily: 'Poppins-Bold',
  },
  personName: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    textAlign: 'center',
    marginTop: 4,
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
