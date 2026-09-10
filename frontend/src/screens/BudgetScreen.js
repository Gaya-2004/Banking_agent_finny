import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';

import ScreenBackground from '../components/ScreenBackground';
import ScreenHeader from '../components/ScreenHeader';
import { colors, spacing, borderRadius, shadows } from '../theme/colors';
import { useTranslation } from 'react-i18next';
import { useUser } from '../context/UserContext';
import useScreenNarration from '../hooks/useScreenNarration';

const { width } = Dimensions.get('window');
const isSmallDevice = width < 375;

const TABS = ['daily', 'week', 'month', 'year'];

function buildSmoothLinePath(values, w, h, pad = 8, tension = 1) {
  if (!values?.length) return '';
  if (values.length === 1) return `M ${pad} ${(h / 2).toFixed(2)}`;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const xStep = (w - pad * 2) / (values.length - 1 || 1);
  const toX = (i) => pad + i * xStep;
  const toY = (v) => pad + (h - pad * 2) * (1 - (v - min) / range);

  const pts = values.map((v, i) => ({ x: toX(i), y: toY(v) }));

  // Catmull-Rom -> cubic Bezier. This gives the “wave” look like your reference.
  const t = Math.max(0, Math.min(1, tension));
  const segs = [];

  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;

    const c1 = {
      x: p1.x + ((p2.x - p0.x) / 6) * t,
      y: p1.y + ((p2.y - p0.y) / 6) * t,
    };
    const c2 = {
      x: p2.x - ((p3.x - p1.x) / 6) * t,
      y: p2.y - ((p3.y - p1.y) / 6) * t,
    };

    segs.push(`C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`);
  }

  return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)} ${segs.join(' ')}`;
}

function SegmentedTabs({ tabs = [], value, onChange }) {
  return (
    <View style={styles.tabsRow}>
      {tabs.map((tab, idx) => {
        const active = value === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            activeOpacity={0.9}
            onPress={() => onChange(tab.id)}
            style={[
              styles.tabPill,
              idx !== tabs.length - 1 && styles.tabPillSpacing,
              active ? styles.tabPillActive : styles.tabPillInactive,
            ]}
          >
            <Text style={[styles.tabText, active ? styles.tabTextActive : styles.tabTextInactive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function MultiLineChart({ months }) {
  const chartW = Math.min(width - spacing.lg * 2, 380);
  const chartH = 190;

  // Static demo series (you can swap this later with real budget data)
  const s1 = useMemo(() => [32, 28, 36, 30, 38, 35, 26, 34, 31], []);
  const s2 = useMemo(() => [22, 26, 19, 28, 25, 31, 29, 24, 27], []);
  const s3 = useMemo(() => [14, 18, 12, 16, 10, 14, 20, 15, 13], []);

  const p1 = useMemo(() => buildSmoothLinePath(s1, chartW, chartH, 10, 1), [s1, chartW, chartH]);
  const p2 = useMemo(() => buildSmoothLinePath(s2, chartW, chartH, 10, 1), [s2, chartW, chartH]);
  const p3 = useMemo(() => buildSmoothLinePath(s3, chartW, chartH, 10, 1), [s3, chartW, chartH]);

  return (
    <View style={styles.chartWrap}>
      <Svg width={chartW} height={chartH}>
        <Path
          d={p1}
          stroke="#9B7CFF"
          strokeWidth={2.3}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={0.95}
        />
        <Path
          d={p2}
          stroke="#00C8FF"
          strokeWidth={2.3}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={0.95}
        />
        <Path
          d={p3}
          stroke="#00E7B1"
          strokeWidth={2.3}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={0.95}
        />
      </Svg>

      <View style={styles.monthAxis}>
        {(months || []).map((m) => (
          <Text key={m} style={styles.monthLabel}>
            {m}
          </Text>
        ))}
      </View>
    </View>
  );
}

function StatRow({ iconBg, iconName, iconColor, label, amount, onPress }) {
  return (
    <TouchableOpacity style={styles.statRow} activeOpacity={0.85} onPress={onPress}>
      <View style={[styles.statIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={iconName} size={18} color={iconColor} />
      </View>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={{ flex: 1 }} />
      <Text style={styles.statAmount}>{amount}</Text>
      <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.85)" style={{ marginLeft: 10 }} />
    </TouchableOpacity>
  );
}

export default function BudgetScreen({ navigation }) {
  const { t } = useTranslation();
  const { userProfile } = useUser();
  const [tab, setTab] = useState('month');

  useScreenNarration("Let's look at your budget! Here you can keep track of your monthly spending goals and review your financial summary.");
  const goalIcon = useMemo(() => require('../../assets/budegtvector.png'), []);
  const tabs = useMemo(() => (TABS.map((id) => ({
    id,
    label: t(`budget.tabs.${id}`),
  }))), [t]);
  const months = useMemo(() => {
    const m = t('budget.monthsShort', { returnObjects: true });
    return Array.isArray(m) ? m : [];
  }, [t]);

  const formatMoney = (val) => {
    if (!val) return '₹0';
    try {
      return val.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
    } catch {
      return `₹${val}`;
    }
  };

  const currentBalance = userProfile?.balance || 0;
  const incomeEst = userProfile?.annual_income ? Math.round(userProfile.annual_income / 12) : 0;
  const budgetEst = incomeEst > 0 ? Math.round(incomeEst * 0.8) : 0;

  return (
    <ScreenBackground edges={['top']}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader onBack={() => navigation.goBack()} onRightPress={() => { }} />

        <Text style={styles.title}>{t('budget.title')}</Text>

        <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} />

        <MultiLineChart months={months} />

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('budget.monthTitle')}</Text>

          <StatRow
            iconBg="#8D6BFF"
            iconName="arrow-up"
            iconColor="#0B0F1A"
            label={t('budget.rows.budget')}
            amount={formatMoney(budgetEst)}
            onPress={() => { }}
          />
          <StatRow
            iconBg="#00E7B1"
            iconName="arrow-down"
            iconColor="#0B0F1A"
            label={t('budget.rows.costs')}
            amount={formatMoney(incomeEst - budgetEst)}
            onPress={() => { }}
          />
          <StatRow
            iconBg="#00C8FF"
            iconName="add"
            iconColor="#0B0F1A"
            label={t('budget.rows.save')}
            amount={formatMoney(currentBalance)}
            onPress={() => { }}
          />

          <LinearGradient
            colors={['rgba(111, 80, 234, 1)', 'rgba(189, 221, 255, 1)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.goalPill}
          >
            <View style={styles.goalIconWrap}>
              <Image source={goalIcon} style={styles.goalIconImg} resizeMode="contain" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.goalTitle}>Monthly Goal</Text>
              <Text style={styles.goalSubtitle}>Reached</Text>
            </View>
          </LinearGradient>
        </View>

      </ScrollView>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
  },
  contentContainer: {
    // Keep a small, consistent bottom padding (avoid large visual gap at end of scroll)
    paddingBottom: spacing.md,
  },
  title: {
    marginTop: 16,
    fontSize: 30,
    fontFamily: 'Poppins',
    color: colors.textPrimary,
  },
  tabsRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: isSmallDevice ? 10 : 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  tabPillSpacing: {
    marginRight: 12,
  },
  tabPillInactive: {
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabPillActive: {
    backgroundColor: '#FFFFFF',
  },
  tabText: {
    fontFamily: 'Poppins',
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 14 * 0.04,
  },
  tabTextInactive: {
    color: 'rgba(255,255,255,0.85)',
  },
  tabTextActive: {
    color: '#0B0F1A',
  },
  chartWrap: {
    marginTop: 22,
    alignSelf: 'center',
  },
  monthAxis: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  monthLabel: {
    fontFamily: 'Poppins',
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: 13 * 0.04,
    color: 'rgba(255, 255, 255, 1)',
  },
  card: {
    marginTop: 26,
    // Make this section full-width (it sits inside a padded ScrollView)
    marginHorizontal: -spacing.lg,
    borderRadius: 22,
    // Match Figma: deep navy panel behind the February section
    backgroundColor: 'rgba(0, 9, 18, 1)',
    borderWidth: 1,
    borderColor: colors.border,
    // Keep content aligned with the rest of the screen while the container is full-bleed
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    ...shadows.medium,
  },
  cardTitle: {
    fontFamily: 'Poppins',
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 14 * 0.04,
    color: colors.textPrimary,
    marginBottom: 10,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    marginTop: 12,
  },
  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  statLabel: {
    fontFamily: 'Poppins',
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 14 * 0.04,
    color: colors.textPrimary,
  },
  statAmount: {
    fontFamily: 'Poppins',
    fontSize: 16,
    fontWeight: '400',
    letterSpacing: 16 * 0.04,
    color: colors.textPrimary,
  },
  // divider removed; each row has its own border like the Figma design
  goalPill: {
    marginTop: 18,
    height: 76,
    borderRadius: 47,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadows.large,
  },
  goalIconWrap: {
    width: 72,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  goalIconImg: {
    width: 30,
    height: 30,
    tintColor: '#FFFFFF',
  },
  goalTitle: {
    fontFamily: 'Poppins',
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 14 * 0.04,
    color: colors.textPrimary,
  },
  goalSubtitle: {
    marginTop: 2,
    fontFamily: 'Poppins',
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 14 * 0.04,
    color: 'rgba(255,255,255,0.85)',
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
