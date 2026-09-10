import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius } from '../theme/colors';

const SupportScreen = ({ navigation }) => {
  const handleCall = () => {
    Linking.openURL('tel:18001234567');
  };

  const handleEmail = () => {
    Linking.openURL('mailto:support@finnybank.com');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Contact Support</Text>
        <View style={{ width: 40 }} /> {/* Spacer */}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        <View style={styles.headerBanner}>
          <Text style={styles.bannerTitle}>Need Help?</Text>
          <Text style={styles.bannerSubtitle}>We are here to assist you 24×7</Text>
        </View>

        {/* Support Options */}
        <View style={styles.cardsContainer}>
          {/* Call Us */}
          <TouchableOpacity style={styles.supportCard} onPress={handleCall} activeOpacity={0.7}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(52, 199, 89, 0.1)' }]}>
              <Ionicons name="call-outline" size={24} color="#34C759" />
            </View>
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle}>Call Us</Text>
              <Text style={styles.cardSubtitle}>1800-123-4567</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Email */}
          <TouchableOpacity style={styles.supportCard} onPress={handleEmail} activeOpacity={0.7}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(255, 149, 0, 0.1)' }]}>
              <Ionicons name="mail-outline" size={24} color="#FF9500" />
            </View>
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle}>Email</Text>
              <Text style={styles.cardSubtitle}>support@finnybank.com</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Live Chat */}
          <TouchableOpacity style={styles.supportCard} onPress={() => navigation.navigate('Chat')} activeOpacity={0.7}>
            <View style={[styles.iconContainer, { backgroundColor: 'rgba(12, 202, 255, 0.1)' }]}>
              <Ionicons name="chatbubbles-outline" size={24} color={colors.secondary} />
            </View>
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle}>Live Chat</Text>
              <Text style={styles.cardSubtitle}>Available 24×7</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Complaints & Requests</Text>

        <View style={styles.complaintContainer}>
          <TouchableOpacity style={styles.actionItem} activeOpacity={0.7}>
            <View style={styles.actionIconContainer}>
              <Ionicons name="create-outline" size={20} color={colors.primary} />
            </View>
            <Text style={styles.actionTitle}>Raise Complaint</Text>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.actionItem, { borderBottomWidth: 0 }]} activeOpacity={0.7}>
            <View style={styles.actionIconContainer}>
              <Ionicons name="search-outline" size={20} color={colors.primary} />
            </View>
            <Text style={styles.actionTitle}>Track Complaint</Text>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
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
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl + 40,
  },
  headerBanner: {
    marginTop: spacing.md,
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  bannerTitle: {
    fontSize: 28,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  bannerSubtitle: {
    fontSize: 15,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    marginTop: 4,
  },
  cardsContainer: {
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  supportCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  cardInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: 13,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  complaintContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  actionIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(111, 60, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  actionTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
});

export default SupportScreen;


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
