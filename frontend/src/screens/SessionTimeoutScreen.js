// Finny Banking - Session Timeout Screen
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { colors as themeColors, gradients as themeGradients, spacing, borderRadius, shadows } from '../theme/colors';

// Static dark theme colors for entry and admin screens (isolated from light theme)
const colors = {
  primary: '#5A40C3',
  primaryDark: '#3A2885',
  primaryLight: '#8F55FF',
  secondary: '#429BFB',
  secondaryLight: '#66B2FF',
  textPrimary: '#FFFFFF',
  textSecondary: '#8892A6',
  textMuted: '#5A6478',
  success: '#00D9A5',
  warning: '#FFB84D',
  error: '#FF6B6B',
  info: '#00B4D8',
  border: '#1E2D45',
  borderLight: '#2A3B56',
  surface: '#111D31',
  surfaceLight: '#1A2744',
  background: '#0A1628',
  overlay: 'rgba(10, 22, 40, 0.9)',
};

const gradients = {
  primary: ['#00D9A5', '#00B4D8'],
  secondary: ['#6A52FC', '#429BFB'],
  dark: ['#0A1628', '#111D31'],
  card: ['#1A2744', '#111D31'],
  gold: ['#FFD700', '#FFA500'],
  welcome: ['#6F3CFF', '#4B2BFF', '#0B0830'],
};

const { width } = Dimensions.get('window');

export default function SessionTimeoutScreen({ navigation }) {
  const handleGoToLogin = () => {
    navigation.reset({
      index: 0,
      routes: [{ name: 'Login' }],
    });
  };

  return (
    <ScreenBackground edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.contentCard}>
          {/* Expired Icon Indicator */}
          <View style={styles.iconWrapper}>
            <LinearGradient
              colors={['rgba(255, 184, 77, 0.15)', 'rgba(255, 107, 107, 0.05)']}
              style={styles.iconCircle}
            >
              <Ionicons name="hourglass-outline" size={48} color={colors.warning} />
            </LinearGradient>
            {/* Soft indicator dot */}
            <View style={styles.pulseDot} />
          </View>

          {/* Alert Message */}
          <Text style={styles.title}>Session Expired</Text>
          <Text style={styles.description}>
            Your session has timed out due to inactivity. For your security, you have been logged out. Please log in again to access your account.
          </Text>

          {/* CTA Button */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleGoToLogin}
            style={styles.buttonOuter}
          >
            <LinearGradient
              colors={gradients.secondary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              <Text style={styles.buttonText}>LOG IN AGAIN</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" style={styles.buttonIcon} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  contentCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
    ...Platform.select({
      web: {
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
      },
    }),
  },
  iconWrapper: {
    position: 'relative',
    marginBottom: spacing.lg,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.warning + '40',
  },
  pulseDot: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.error,
    borderWidth: 2,
    borderColor: colors.background,
  },
  title: {
    fontSize: 24,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.md,
    letterSpacing: 0.5,
  },
  description: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  buttonOuter: {
    width: '100%',
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    ...shadows.medium,
  },
  button: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
    letterSpacing: 1,
    fontWeight: '700',
  },
  buttonIcon: {
    marginLeft: spacing.sm,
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
