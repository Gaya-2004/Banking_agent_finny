import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius } from '../theme/colors';

const HELP_TOPICS = [
  { id: '1', title: 'Getting Started', icon: 'rocket-outline' },
  { id: '2', title: 'How to Register/Login', icon: 'log-in-outline' },
  { id: '3', title: 'Password & MPIN Reset', icon: 'key-outline' },
  { id: '4', title: 'Fingerprint/Face ID Setup', icon: 'finger-print-outline' },
  { id: '5', title: 'Fund Transfer Guide', icon: 'swap-horizontal-outline' },
  { id: '6', title: 'UPI Setup & Management', icon: 'phone-portrait-outline' },
  { id: '7', title: 'Card Management (Block/Unblock)', icon: 'card-outline' },
  { id: '8', title: 'Loan & EMI FAQs', icon: 'cash-outline' },
  { id: '9', title: 'Fixed Deposit FAQs', icon: 'briefcase-outline' },
  { id: '10', title: 'Security Tips', icon: 'shield-checkmark-outline' },
  { id: '11', title: 'Common Error Messages', icon: 'alert-circle-outline' },
  { id: '12', title: 'Video Tutorials', icon: 'play-circle-outline' },
];

const HelpScreen = ({ navigation }) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTopics = HELP_TOPICS.filter(topic =>
    topic.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Help Center</Text>
        <View style={{ width: 40 }} /> {/* Spacer */}
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={20} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search for FAQs, topics, etc."
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>
        
        <View style={styles.topicsContainer}>
          {filteredTopics.map((topic) => (
            <TouchableOpacity key={topic.id} style={styles.topicItem} activeOpacity={0.7}>
              <View style={styles.topicIconContainer}>
                <Ionicons name={topic.icon} size={22} color={colors.secondary} />
              </View>
              <Text style={styles.topicTitle}>{topic.title}</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
          {filteredTopics.length === 0 && (
            <Text style={styles.noResultsText}>No help topics found for "{searchQuery}"</Text>
          )}
        </View>

        <View style={styles.contactSupportCard}>
          <LinearGradient
            colors={['rgba(17,29,49,0.7)', 'rgba(10,18,35,0.9)']}
            style={styles.contactSupportGradient}
          >
            <View style={styles.contactSupportContent}>
              <Ionicons name="chatbubbles-outline" size={32} color={colors.secondary} />
              <View style={styles.contactSupportTextContainer}>
                <Text style={styles.contactSupportTitle}>Need more help?</Text>
                <Text style={styles.contactSupportSubtitle}>Chat with our support team</Text>
              </View>
              <TouchableOpacity 
                style={styles.contactSupportButton}
                onPress={() => navigation.navigate('Support')}
              >
                <Text style={styles.contactSupportButtonText}>Contact Us</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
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
  searchContainer: {
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? spacing.sm : spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchIcon: {
    marginRight: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Poppins-Medium',
    fontSize: 15,
    color: colors.textPrimary,
    minHeight: 40,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl + 40,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  topicsContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  topicItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topicIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(12, 202, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  topicTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  noResultsText: {
    padding: spacing.xl,
    textAlign: 'center',
    color: colors.textMuted,
    fontFamily: 'Poppins',
  },
  contactSupportCard: {
    marginTop: spacing.xl,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(136, 117, 255, 0.3)',
  },
  contactSupportGradient: {
    padding: spacing.lg,
  },
  contactSupportContent: {
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
  },
  contactSupportTextContainer: {
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  contactSupportTitle: {
    fontSize: 18,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
  },
  contactSupportSubtitle: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textMuted,
    marginTop: 4,
  },
  contactSupportButton: {
    backgroundColor: colors.secondary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    marginTop: spacing.sm,
  },
  contactSupportButtonText: {
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
    fontSize: 15,
  },
});

export default HelpScreen;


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
