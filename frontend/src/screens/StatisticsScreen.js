import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  Dimensions,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import Svg, { G, Path, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import SegmentedControl from '../components/SegmentedControl';
import ScreenBackground from '../components/ScreenBackground';
import ScreenHeader from '../components/ScreenHeader';
import { spacing, colors } from '../theme/colors';
import { useUser } from '../context/UserContext';
import useScreenNarration from '../hooks/useScreenNarration';

const { width: screenWidth } = Dimensions.get('window');
// Increased chart size for better visibility
const chartSize = Math.min(screenWidth - spacing.lg * 2, 280);

// Backend base URL
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

// Exact gradient palette matching the reference image (Color -> Pure Black)
const CATEGORY_GRADIENTS = {
  travel: { start: '#0047FF', end: '#000000' },        // Blue
  shopping: { start: '#7B61FF', end: '#000000' },      // Purple
  entertainment: { start: '#C59AFF', end: '#000000' }, // Pink
  food: { start: '#00D9A5', end: '#000000' },          // Green
  health: { start: '#FFFFFF', end: '#000000' },        // White
  other: { start: '#FFFFFF', end: '#000000' },
  bills: { start: '#F59E0B', end: '#000000' },
  education: { start: '#EC4899', end: '#000000' },
};

// Helper to get gradient colors for a category
const getCategoryGradient = (cat) => {
  const normalized = (cat || '').toLowerCase().trim();
  return CATEGORY_GRADIENTS[normalized] || CATEGORY_GRADIENTS.other;
};

export default function StatisticsScreen({ navigation }) {
  const { t } = useTranslation();
  const { userId, token } = useUser();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('week');

  useScreenNarration("This is your finance analysis. Feel free to explore your spending breakdown, weekly statistics, and overall financial trends here.");

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      // 1. Fetch accounts
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      const accRes = await fetch(`${BASE_URL}/api/accounts`, { headers });
      if (!accRes.ok) throw new Error('Failed to load accounts');
      const accData = await accRes.json();
      const accountList = accData.accounts || [];

      // 2. Fetch transactions for each account
      const txnArrays = await Promise.all(
        accountList.map(async (acc) => {
          try {
            const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
            const queryParams = new URLSearchParams({
              accountId: String(acc.id),
              limit: '100'
            }).toString();
            const txRes = await fetch(
              `${BASE_URL}/api/transactions?${queryParams}`,
              { headers }
            );
            if (!txRes.ok) return [];
            const txData = await txRes.json();
            return txData.transactions || [];
          } catch { return []; }
        })
      );

      // Flatten and sort
      const all = txnArrays.flat().sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      setTransactions(all);
    } catch (err) {
      console.log('Failed to load statistics data', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Aggregate expenses by category with time filter
  const { categoryStats, totalExpenses, filteredTransactions } = useMemo(() => {
    const stats = {};
    let total = 0;

    // Use the most recent transaction date as "now" so mock data always shows
    const now = transactions.length > 0 && transactions[0].timestamp 
      ? new Date(transactions[0].timestamp) 
      : new Date();
      
    let cutoff = new Date(now.getTime());
    if (activeTab === 'week') cutoff.setDate(now.getDate() - 7);
    else if (activeTab === 'month') cutoff.setMonth(now.getMonth() - 1);
    else if (activeTab === 'year') cutoff.setFullYear(now.getFullYear() - 1);

    const filtered = transactions.filter(tx => {
      if (!tx.timestamp) return true; // Keep if no timestamp for safety
      const txDate = new Date(tx.timestamp);
      return txDate >= cutoff;
    });

    filtered.forEach(tx => {
      const type = (tx.type || '').toLowerCase();
      const amount = Number(tx.amount || 0);
      // Robust detection: if explicitly debit OR if amount is negative
      if (type === 'debit' || amount < 0) {
        const cat = tx.category || 'Other';
        const amt = Math.abs(amount);
        stats[cat] = (stats[cat] || 0) + amt;
        total += amt;
      }
    });

    return { categoryStats: stats, totalExpenses: total, filteredTransactions: filtered };
  }, [transactions, activeTab]);

  const groupedTransactions = useMemo(() => {
    const groups = {};
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    filteredTransactions.slice(0, 20).forEach(tx => {
      if (!tx.timestamp) return;
      const date = new Date(tx.timestamp);
      const dateStr = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      
      let key = dateStr;
      if (date.toDateString() === today.toDateString()) key = t('transactions.today');
      else if (date.toDateString() === yesterday.toDateString()) key = t('transactions.yesterday');

      if (!groups[key]) groups[key] = [];
      groups[key].push(tx);
    });
    
    // Convert to flat list with headers
    const flattened = [];
    Object.keys(groups).forEach(date => {
      flattened.push({ type: 'header', date });
      groups[date].forEach(tx => flattened.push({ type: 'transaction', ...tx }));
    });
    return flattened;
  }, [filteredTransactions, t]);

  const formatMoney = (val) => {
    try {
      return Number(val || 0).toLocaleString('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2
      });
    } catch {
      return `₹${Number(val || 0).toFixed(2)}`;
    }
  };

  // Helper to generate SVG pie slices
  const renderChart = () => {
    if (totalExpenses === 0) {
      return <Circle cx={chartSize / 2} cy={chartSize / 2} r={chartSize * 0.4} stroke="#2D3748" strokeWidth={chartSize * 0.15} fill="none" />;
    }

    const categories = Object.keys(categoryStats);
    let cumulativeAngle = 0;
    const radius = chartSize * 0.40;
    const center = chartSize / 2;
    const strokeWidth = chartSize * 0.12;

    return (
      <>
        <Defs>
          {categories.map((cat) => {
            const grad = getCategoryGradient(cat);
            return (
              <LinearGradient id={`grad-${cat}`} key={cat} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={grad.start} />
                <Stop offset="100%" stopColor={grad.end} />
              </LinearGradient>
            );
          })}
        </Defs>
        {categories.map((cat, index) => {
          const amount = categoryStats[cat];
          const percentage = amount / totalExpenses;
          const angle = percentage * 360;

          const gap = angle > 5 ? 2 : 0;
          const startAngle = cumulativeAngle + (gap / 2);
          const endAngle = cumulativeAngle + angle - (gap / 2);
          cumulativeAngle += angle;

          const polarToCartesian = (centerX, centerY, r, angleInDegrees) => {
            const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
            return {
              x: centerX + (r * Math.cos(angleInRadians)),
              y: centerY + (r * Math.sin(angleInRadians))
            };
          };

          const start = polarToCartesian(center, center, radius, endAngle);
          const end = polarToCartesian(center, center, radius, startAngle);
          const largeArcFlag = angle <= 180 ? "0" : "1";

          const d = [
            "M", start.x, start.y,
            "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y
          ].join(" ");

          return (
            <Path
              key={cat}
              d={d}
              fill="none"
              stroke={`url(#grad-${cat})`}
              strokeWidth={strokeWidth}
            />
          );
        })}
      </>
    );
  };

  if (loading) {
    return (
      <ScreenBackground edges={['top']}>
        <View style={[styles.content, { justifyContent: 'center', alignItems: 'center' }]}>
          <ActivityIndicator size="large" color={colors.secondary} />
          <Text style={{ color: '#fff', marginTop: 10 }}>Loading finance analysis...</Text>
        </View>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground edges={['top']}>
      <View style={styles.content}>
        <FlatList
          style={{ flex: 1 }}
          data={groupedTransactions}
          keyExtractor={(item, index) => item.id || String(index)}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <>
              <ScreenHeader onBack={() => navigation.goBack()} onRightPress={() => { }} />

              <Text style={styles.title}>{t('statistics.title')}</Text>

              <SegmentedControl active={activeTab} onChange={setActiveTab} />

              {/* Circular Chart */}
              <View style={styles.chartContainer}>
                <View style={{ width: chartSize, height: chartSize, alignSelf: 'center' }}>
                  <Svg width={chartSize} height={chartSize}>
                    <G rotation="0" origin={`${chartSize / 2}, ${chartSize / 2}`}>
                      {renderChart()}
                    </G>
                  </Svg>
                </View>

                <View style={styles.chartText}>
                  <Text style={styles.amount}>{formatMoney(totalExpenses)}</Text>
                  <Text style={styles.subText}>
                    {t(`statistics.amountSpentThis${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`)}
                  </Text>
                </View>
              </View>

              {/* Category Legend */}
              <View style={styles.legendContainer}>
                {Object.keys(categoryStats).map((cat) => (
                  <View key={cat} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: getCategoryGradient(cat).start }]} />
                    <Text style={styles.legendText}>{cat}</Text>
                    <Text style={styles.legendValue}>{Math.round((categoryStats[cat] / totalExpenses) * 100)}%</Text>
                  </View>
                ))}
              </View>

              <View style={{ height: 20 }} />
            </>
          }
          ListFooterComponent={<View style={{ height: 150 }} />}
          renderItem={({ item }) => {
            if (item.type === 'header') {
              return (
                <View style={styles.headerContainer}>
                  <Text style={styles.today}>{item.date.toUpperCase()}</Text>
                </View>
              );
            }

              const amount = Number(item.amount || 0);
              const isCredit = (item.type || '').toLowerCase() === 'credit' && amount >= 0;
              const category = item.category || 'Other';
              const color = getCategoryGradient(category).start;

              return (
                <View style={styles.transaction}>
                  <View style={[styles.icon, { backgroundColor: color + '25' }]}>
                    <Ionicons name={isCredit ? "trending-up" : "card"} size={20} color={color} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.transName} numberOfLines={1}>{item.description}</Text>
                    <Text style={styles.card}>{category}</Text>
                  </View>

                  <View style={styles.rightSection}>
                    <Text style={[styles.amountText, { color: isCredit ? '#34D399' : '#fff' }]}>
                      {isCredit ? '+' : '-'}{formatMoney(Math.abs(item.amount))}
                    </Text>
                    <Text style={styles.time}>
                      {item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </Text>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color="rgba(255,255,255,0.85)"
                    style={{ marginLeft: 8 }}
                  />
                </View>
              );
            }}
          />
      </View>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  bottomPanel: {
    flex: 1,
    marginTop: 18,
    marginHorizontal: -spacing.lg,
    backgroundColor: 'rgba(0, 9, 18, 1)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: 18,
    paddingBottom: spacing.md,
  },
  listContent: {
    paddingBottom: spacing.md,
  },
  title: {
    color: '#fff',
    marginTop: 16,
    fontSize: 30,
    fontFamily: 'Poppins',
    fontWeight: '700',
  },
  chartContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 10,
  },
  chartText: {
    position: 'absolute',
    alignItems: 'center',
  },
  amount: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '700',
    fontFamily: 'Poppins',
  },
  subText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontFamily: 'Poppins',
    marginTop: 4,
  },
  today: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Poppins',
    marginBottom: 8,
  },
  headerContainer: {
    backgroundColor: 'rgba(0, 9, 18, 1)',
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg + spacing.sm,
    paddingTop: 20,
    paddingBottom: 4,
  },
  transaction: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 9, 18, 1)', // Match bottom panel background
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginHorizontal: -spacing.lg, // Make it full width
    paddingLeft: spacing.lg + spacing.sm,
    paddingRight: spacing.lg + spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
    fontFamily: 'Poppins',
  },
  card: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '400',
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  amountText: {
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Poppins',
  },
  time: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '400',
    textAlign: 'right',
    fontFamily: 'Poppins',
    marginTop: 4,
  },
  rightSection: {
    alignItems: 'flex-end',
    marginRight: 6,
  },
  legendContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    marginTop: 10,
    marginBottom: 10,
    paddingHorizontal: spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  legendText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: 'Poppins',
    marginRight: 4,
  },
  legendValue: {
    color: '#9CA3AF',
    fontSize: 11,
    fontFamily: 'Poppins',
    fontWeight: '600',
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
