// Finny Banking - Accounts Screen (Redesigned)
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, shadows } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { useTranslation } from 'react-i18next';
import useScreenNarration from '../hooks/useScreenNarration';

const { width } = Dimensions.get('window');

// Backend base URL
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

const AccountsScreen = ({ navigation }) => {
  const { t } = useTranslation();
  const { userId, userProfile, token } = useUser();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showFullAccount, setShowFullAccount] = useState({});

  const toggleAccountVisibility = (id) => {
    setShowFullAccount(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const loadAccounts = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      const res = await fetch(`${BASE_URL}/api/accounts`, { headers });
      if (!res.ok) throw new Error('Failed to load accounts');
      const data = await res.json();
      setAccounts(data.accounts || []);
    } catch (e) {
      setError('Could not load accounts. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const totalBalance = accounts.reduce((sum, acc) => {
    if ((acc.account_type || acc.type) === 'credit') return sum;
    return sum + (acc.balance || 0);
  }, 0);

  const getAccountGradient = (type) => {
    return ['#6A52FC', '#429BFB']; // Purple + blue gradient for all accounts
  };

  const getCardTextColor = (type) => {
    return '#FFFFFF';
  };
  
  const getCardSubtextColor = (type) => {
    const textColor = getCardTextColor(type);
    return textColor === '#000000' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
  };

  const formatINR = (amount) => {
    try {
      return Number(amount || 0).toLocaleString('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      return `₹${Number(amount || 0).toFixed(2)}`;
    }
  };

  useScreenNarration("Here are your accounts. You can check your balances, total net worth, and quick statistics from this page.");

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.headerIconButton} 
            onPress={() => {
              if (navigation.canGoBack()) {
                navigation.goBack();
              } else {
                navigation.navigate('Main');
              }
            }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('accounts.title')}</Text>
          <TouchableOpacity style={styles.headerIconButton} onPress={loadAccounts}>
            <Ionicons name="refresh" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Total Net Worth */}
        <View style={styles.totalContainer}>
          <Text style={styles.totalLabel}>{t('accounts.totalNetWorth')}</Text>
          <Text style={styles.totalAmount}>{formatINR(totalBalance)}</Text>
          <View style={styles.changeBadge}>
            <Ionicons name="trending-up" size={14} color={colors.success} />
            <Text style={styles.changeText}>+ ₹2,345.00 this month</Text>
          </View>
        </View>

        {/* Account Cards */}
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : error ? (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadAccounts}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.accountsList}>
            {accounts.map((account) => {
              const type = (account.account_type || account.type || 'checking').toLowerCase();
              const name = account.account_name || account.name || (userProfile ? `${userProfile.first_name}'s Account` : 'Account');
              const accId = account.accountId || account.id || 'ACC000001';
              const fullAccId = account.fullAccountNumber || accId;
              const isVisible = showFullAccount[account.id];
              const displayId = isVisible ? fullAccId : accId;
              const dynamicName = isVisible ? (account.fullAccountNumber || account.account_number) : account.account_number;
              
              const textColor = getCardTextColor(type);
              const subtextColor = getCardSubtextColor(type);
              const isCredit = type === 'credit';
              
              return (
                <TouchableOpacity key={account.id} activeOpacity={0.9}>
                  <LinearGradient
                    colors={getAccountGradient(type)}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.accountCard}
                  >
                    {/* Decorative Background Elements */}
                    <View style={[styles.cardDecor1, { backgroundColor: textColor === '#000000' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.15)' }]} />
                    <View style={[styles.cardDecor2, { backgroundColor: textColor === '#000000' ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.1)' }]} />

                    <View style={styles.cardTopRow}>
                      <View style={[styles.iconCircle, { backgroundColor: textColor === '#000000' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.2)' }]}>
                        <Ionicons 
                          name={isCredit ? "card" : "wallet"} 
                          size={18} 
                          color={textColor === '#000000' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.8)'} 
                        />
                      </View>
                      <View style={{ marginLeft: 10 }}>
                        <Text style={[styles.accTypeText, { color: textColor }]}>
                          {type.charAt(0).toUpperCase() + type.slice(1)}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }} />
                      <Ionicons name="chevron-forward" size={24} color={subtextColor} />
                    </View>

                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                      <Text style={[styles.accName, { color: textColor, marginTop: 0, marginRight: 8 }]}>
                        {dynamicName}
                      </Text>
                      <TouchableOpacity onPress={() => toggleAccountVisibility(account.id)} hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
                        <Ionicons 
                          name={isVisible ? "eye-off-outline" : "eye-outline"} 
                          size={18} 
                          color={textColor} 
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.cardFooter}>
                      <View>
                        <Text style={[styles.balLabel, { color: subtextColor }]}>
                          {isCredit ? 'Current Balance' : 'Available Balance'}
                        </Text>
                        <Text style={[styles.balAmount, { color: textColor }]}>
                          {formatINR(account.balance || 0)}
                          {isCredit ? ' owed' : ''}
                        </Text>
                      </View>
                      <View style={styles.currencyBadge}>
                        <Text style={[styles.currencyLabel, { color: subtextColor }]}>Currency</Text>
                        <Text style={[styles.currencyValue, { color: textColor }]}>INR</Text>
                      </View>
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Quick Stats Section */}
        <View style={styles.statsSection}>
          <Text style={styles.sectionTitle}>Quick Stats</Text>
          <View style={styles.statsGrid}>
            <StatCard 
              icon="person" 
              value={userProfile ? `${userProfile.first_name} ${userProfile.last_name}` : '—'} 
              label="Account Holder" 
              color={colors.primary}
            />
            <StatCard 
              icon="cash" 
              value={userProfile?.annual_income ? formatINR(userProfile.annual_income) : '—'} 
              label="Annual Income" 
              color={colors.success}
            />
            <StatCard 
              icon="shield-checkmark" 
              value={userProfile?.kyc_status ?? 'Verified'} 
              label="KYC Status" 
              color={colors.secondary}
            />
            <StatCard 
              icon="trending-up" 
              value={userProfile?.risk_profile ?? '-'} 
              label="Risk Profile" 
              color={colors.primary}
            />
          </View>
        </View>

        <View style={{ height: 50 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const StatCard = ({ icon, value, label, color }) => (
  <View style={styles.statCard}>
    <View style={styles.statIconWrap}>
      <Ionicons name={icon} size={20} color={color} />
    </View>
    <View style={{ marginTop: 12 }}>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  </View>
);

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
  },
  totalContainer: {
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  totalLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  totalAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
  },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 217, 165, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 8,
  },
  changeText: {
    fontSize: 12,
    color: colors.success,
    marginLeft: 6,
    fontWeight: '500',
    fontFamily: 'Poppins',
  },
  accountsList: {
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  accountCard: {
    width: '100%',
    height: 180,
    borderRadius: 24,
    padding: spacing.lg,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'space-between',
  },
  cardDecor1: {
    position: 'absolute',
    top: -20,
    right: -20,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.borderLight,
  },
  cardDecor2: {
    position: 'absolute',
    bottom: -60,
    right: 20,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.borderLight,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accTypeText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
  },
  accIdText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.6)',
    fontFamily: 'Poppins',
    marginTop: 1,
  },
  accName: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    marginTop: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  balLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  balAmount: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
  },
  currencyBadge: {
    alignItems: 'flex-end',
  },
  currencyLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.6)',
    fontFamily: 'Poppins',
  },
  currencyValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  statsSection: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    marginBottom: spacing.md,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    width: (width - spacing.lg * 2 - 12) / 2,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    fontFamily: 'Poppins',
  },
  statLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  centered: {
    paddingVertical: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: colors.error,
    marginBottom: 16,
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: '#000',
    fontWeight: '600',
  },
});

export default AccountsScreen;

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






