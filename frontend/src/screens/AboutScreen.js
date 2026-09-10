import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius } from '../theme/colors';

const AboutScreen = ({ navigation }) => {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>About Finny Bank</Text>
        <View style={{ width: 40 }} /> {/* Spacer */}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        <View style={styles.logoContainer}>
          <View style={styles.logoCircle}>
            <Image source={require('../../assets/finnybot.png')} style={styles.logoImage} />
          </View>
          <Text style={styles.appName}>Finny Bank</Text>
          <Text style={styles.appVersion}>Version 2.3.0</Text>
        </View>

        <View style={styles.cardContainer}>
          <View style={styles.infoRow}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(143, 85, 255, 0.15)' }]}>
              <Ionicons name="business" size={24} color={colors.primary} />
            </View>
            <Text style={styles.infoText}>
              Finny Bank is a secure digital banking platform that offers savings accounts, UPI payments, fund transfers, loans, investments, and more.
            </Text>
          </View>

          <View style={styles.infoRow}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(52, 199, 89, 0.15)' }]}>
              <Ionicons name="shield-checkmark" size={24} color="#34C759" />
            </View>
            <Text style={styles.infoText}>
              Your data is protected using end-to-end encryption and multi-factor authentication.
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.copyrightText}>© 2026 Finny Bank. All Rights Reserved.</Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
};

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.border,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    alignItems: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginTop: spacing.xl,
    marginBottom: spacing.xxl,
  },
  logoCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.borderLight,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  logoImage: {
    width: 70,
    height: 70,
    resizeMode: 'contain',
  },
  appName: {
    fontSize: 26,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  appVersion: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.textMuted,
    marginTop: 4,
  },
  cardContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    width: '100%',
    gap: spacing.lg,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    lineHeight: 22,
    marginTop: 2,
  },
  footer: {
    marginTop: spacing.xxl + 40,
    alignItems: 'center',
  },
  copyrightText: {
    fontSize: 12,
    fontFamily: 'Poppins',
    color: colors.textMuted,
  },
});

export default AboutScreen;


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
