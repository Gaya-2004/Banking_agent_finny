// Finny Banking - Transactions Screen (Live Data)
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { useTranslation } from 'react-i18next';
import i18n, { getSpeechLocale } from '../i18n';
import useScreenNarration from '../hooks/useScreenNarration';

// Backend base URL
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

import { getAllCustomerTransactions } from '../api/backendClient';

const TransactionsScreen = ({ navigation, route }) => {
  const filterAccountId = route?.params?.accountId || '';
  const { t } = useTranslation();
  const { userId, token } = useUser();
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const filters = [
    { id: 'all', label: t('transactions.filters.all') },
    { id: 'income', label: t('transactions.filters.income') },
    { id: 'expense', label: t('transactions.filters.expense') },
    { id: 'transfer', label: t('transactions.filters.transfer') },
  ];

  useScreenNarration("You're on the transactions page. You can easily search your history or filter by income and expenses.");

  const loadTransactions = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const txData = await getAllCustomerTransactions(
        { accountId: filterAccountId, limit: 100 },
        userId,
        token
      );
      setTransactions(txData.transactions || []);
    } catch (e) {
      setError('Could not load transactions. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [userId, token, filterAccountId]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions, route?.params?.refreshTimestamp]);

  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', () => {
      loadTransactions();
    });
    return unsubscribe;
  }, [navigation, loadTransactions]);

  // Map backend transaction type to display category
  const getCategory = (tx) => {
    const type = (tx.type || '').toLowerCase();
    const desc = (tx.description || '').toLowerCase();
    if (desc.includes('transfer')) return 'transfer';
    if (type === 'credit') return 'income';
    return 'expense';
  };

  const getCategoryIcon = (category) => {
    const icons = {
      income: 'trending-up',
      transfer: 'swap-horizontal',
      expense: 'card',
    };
    return icons[category] || 'card';
  };

  const getCategoryColor = (category) => {
    const colorMap = {
      income: '#00D9A5',
      transfer: '#6C5CE7',
      expense: '#FF6B6B',
    };
    return colorMap[category] || colors.textSecondary;
  };

  const formatINR = (amount) => {
    try {
      return Number(amount || 0).toLocaleString('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
      });
    } catch {
      return `₹${Number(amount || 0).toFixed(2)}`;
    }
  };

  const filteredTransactions = transactions.filter((txn) => {
    const q = searchQuery.toLowerCase();
    const desc = (txn.description || '').toLowerCase();
    const acct = (txn.accountName || '').toLowerCase();
    const rec = (txn.receiverName || '').toLowerCase();
    const tid = (txn.transactionId || txn.id || '').toLowerCase();
    const matchesSearch = desc.includes(q) || acct.includes(q) || rec.includes(q) || tid.includes(q);
    if (!matchesSearch) return false;

    const cat = getCategory(txn);
    if (activeFilter === 'all') return true;
    if (activeFilter === 'income') return cat === 'income';
    if (activeFilter === 'expense') return cat === 'expense';
    if (activeFilter === 'transfer') return cat === 'transfer';
    return true;
  });

  // Group by date (YYYY-MM-DD from ISO timestamp)
  const groupedTransactions = filteredTransactions.reduce((groups, txn) => {
    const date = txn.timestamp ? txn.timestamp.split('T')[0] : 'Unknown';
    if (!groups[date]) groups[date] = [];
    groups[date].push(txn);
    return groups;
  }, {});

  const formatDate = (dateString) => {
    try {
      const date = new Date(dateString);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      if (dateString === today.toISOString().split('T')[0]) return t('transactions.today');
      if (dateString === yesterday.toISOString().split('T')[0]) return t('transactions.yesterday');
      const locale = getSpeechLocale(i18n.language);
      return date.toLocaleDateString(locale, { weekday: 'long', month: 'short', day: 'numeric' });
    } catch {
      return dateString;
    }
  };

  // Removed duplicate narration string

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity 
            style={[styles.filterButton, { marginRight: spacing.md }]} 
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('transactions.title')}</Text>
        </View>
        <TouchableOpacity style={styles.filterButton} onPress={loadTransactions}>
          <Ionicons name="refresh" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('transactions.searchPlaceholder')}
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

      {/* Filter Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filtersContainer}
        contentContainerStyle={styles.filtersContent}
      >
        {filters.map((filter) => (
          <TouchableOpacity
            key={filter.id}
            style={[styles.filterTab, activeFilter === filter.id && styles.filterTabActive]}
            onPress={() => setActiveFilter(filter.id)}
          >
            <Text
              style={[
                styles.filterTabText,
                activeFilter === filter.id && styles.filterTabTextActive,
              ]}
            >
              {filter.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Transactions List */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={styles.loadingText}>Loading transactions…</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Ionicons name="alert-circle-outline" size={36} color={colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadTransactions}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.transactionsContainer}
          contentContainerStyle={styles.transactionsContent}
        >
          {filteredTransactions.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={28} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>{t('transactions.emptyTitle')}</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery.length > 0
                  ? t('transactions.emptySubtitleSearch')
                  : t('transactions.emptySubtitleDefault')}
              </Text>
            </View>
          ) : (
            Object.entries(groupedTransactions)
              .sort(([a], [b]) => new Date(b) - new Date(a))
              .map(([date, txns]) => (
                <View key={date} style={styles.dateGroup}>
                  <Text style={styles.dateHeader}>{formatDate(date)}</Text>
                  <View style={styles.transactionsList}>
                    {txns.map((txn, index) => {
                      const category = getCategory(txn);
                      const isCredit = txn.type === 'credit';
                      return (
                        <TouchableOpacity
                          key={txn.id + index}
                          style={[
                            styles.transactionItem,
                            index < txns.length - 1 && styles.transactionItemBorder,
                          ]}
                          activeOpacity={0.7}
                        >
                          <View
                            style={[
                              styles.transactionIcon,
                              { backgroundColor: getCategoryColor(category) + '20' },
                            ]}
                          >
                            <Ionicons
                              name={getCategoryIcon(category)}
                              size={20}
                              color={getCategoryColor(category)}
                            />
                          </View>
                          <View style={styles.transactionDetails}>
                            <Text style={styles.transactionMerchant} numberOfLines={1}>
                              {txn.receiverName
                                ? `${txn.transactionType || 'Money Transfer'} • ${txn.receiverName}`
                                : (txn.description || 'Transaction')}
                            </Text>
                            <Text style={styles.transactionDescription} numberOfLines={1}>
                              {(txn.transactionId || txn.id) + (txn.createdAt ? ` • ${new Date(txn.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : '')}
                            </Text>
                          </View>
                          <View style={styles.transactionAmountContainer}>
                            <Text
                              style={[
                                styles.transactionAmount,
                                { color: isCredit ? colors.income : colors.expense },
                              ]}
                            >
                              {isCredit ? '+' : '-'}
                              {formatINR(txn.amount || 0)}
                            </Text>
                            <View
                              style={[
                                styles.statusBadge,
                                {
                                  backgroundColor:
                                    (txn.transactionStatus === 'Failed'
                                      ? colors.error
                                      : txn.transactionStatus === 'Pending'
                                      ? '#FFB84D'
                                      : colors.success) + '20',
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusText,
                                  {
                                    color:
                                      txn.transactionStatus === 'Failed'
                                        ? colors.error
                                        : txn.transactionStatus === 'Pending'
                                        ? '#FFB84D'
                                        : colors.success,
                                  },
                                ]}
                              >
                                {txn.transactionStatus || t('transactions.completed')}
                              </Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))
          )}
        </ScrollView>
      )}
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: spacing.lg,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: colors.textPrimary,
    marginLeft: spacing.sm,
    paddingVertical: spacing.xs,
  },
  filtersContainer: {
    marginTop: spacing.md,
    maxHeight: 52,
  },
  filtersContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  filterTab: {
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: borderRadius.full,
    backgroundColor: colors.surface,
    marginRight: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    flexGrow: 0,
    flexShrink: 0,
  },
  filterTabActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterTabText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  filterTabTextActive: {
    color: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  loadingText: {
    marginTop: spacing.md,
    color: colors.textSecondary,
    fontSize: 14,
  },
  errorText: {
    marginTop: spacing.md,
    color: colors.error,
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  retryBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
  },
  retryBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  transactionsContainer: {
    flex: 1,
    marginTop: spacing.md,
  },
  transactionsContent: {
    paddingTop: spacing.md,
    paddingBottom: 120,
  },
  dateGroup: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  dateHeader: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  transactionsList: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  transactionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
  },
  transactionItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  transactionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  transactionDetails: {
    flex: 1,
    marginLeft: spacing.md,
  },
  transactionMerchant: {
    fontSize: 16,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  transactionDescription: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  transactionAmountContainer: {
    alignItems: 'flex-end',
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: '600',
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    marginTop: spacing.xs,
  },
  statusText: {
    fontSize: 11,
    color: colors.success,
    fontWeight: '500',
  },
  emptyState: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: spacing.md,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  emptySubtitle: {
    marginTop: spacing.xs,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

export default TransactionsScreen;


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
