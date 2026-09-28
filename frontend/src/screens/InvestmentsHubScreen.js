import React, { useState, useEffect, useCallback } from 'react';
import { colors } from '../theme/colors';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { getUserAccounts } from '../api/backendClient';
import useScreenNarration from '../hooks/useScreenNarration';

const { width } = Dimensions.get('window');

const WEEKLY_DATA = [
  { day: 'Mon', height: 48 },
  { day: 'Tue', height: 32 },
  { day: 'Wed', height: 85 },
  { day: 'Thu', height: 68 },
  { day: 'Fri', height: 45 },
  { day: 'Sat', height: 78 },
  { day: 'Sun', height: 92 },
];

const MOCK_STOCKS = [
  { symbol: 'RELIANCE', name: 'Reliance Industries', category: 'Equity | Large Cap', price: 2945.50, change: 1.25, tone: 'up', invested: 145000, current: 168500, pnl: 23500, sparkPoints: [30, 42, 38, 55, 50, 68, 62, 78, 85] },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', category: 'Banking | Large Cap', price: 1610.20, change: -0.45, tone: 'down', invested: 98000, current: 96500, pnl: -1500, sparkPoints: [75, 68, 72, 58, 50, 42, 45, 35, 30] },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd.', category: 'Automobile | Mid Cap', price: 965.30, change: 2.10, tone: 'up', invested: 54000, current: 67200, pnl: 13200, sparkPoints: [20, 32, 28, 48, 55, 68, 64, 78, 88] },
  { symbol: 'INFY', name: 'Infosys Ltd.', category: 'IT | Large Cap', price: 1495.80, change: 0.80, tone: 'up', invested: 82000, current: 89400, pnl: 7400, sparkPoints: [40, 45, 42, 52, 48, 58, 65, 72] },
  { symbol: 'TCS', name: 'Tata Consultancy Services', category: 'IT | Large Cap', price: 3912.40, change: -0.15, tone: 'down', invested: 120000, current: 118900, pnl: -1100, sparkPoints: [65, 60, 62, 52, 54, 48, 44, 42] },
];

const MOCK_FUNDS = [
  { symbol: 'MOTILAL_MID', name: 'Motilal Oswal Midcap Fund', category: 'Growth  |  Equity - Mid Cap', invested: 245678, current: 545678, pnl: 732.34, change: 2.95, tone: 'up', nav: 78.40, units: 3133.65, sparkPoints: [25, 35, 30, 48, 44, 62, 58, 75, 88] },
  { symbol: 'MOTILAL_MID_2', name: 'Motilal Oswal Midcap Fund', category: 'Growth  |  Equity - Mid Cap', invested: 245678, current: 545678, pnl: 732.34, change: 2.95, tone: 'down', nav: 78.40, units: 3133.65, sparkPoints: [88, 78, 80, 64, 58, 46, 50, 34, 25] },
  { symbol: 'SBI_BLUE', name: 'SBI Bluechip Fund (G)', category: 'Growth  |  Equity - Large Cap', invested: 25000, current: 28450, pnl: 3450.00, change: 1.45, tone: 'up', nav: 82.45, units: 345.05, sparkPoints: [30, 45, 38, 55, 60, 72, 80] },
  { symbol: 'AXIS_LTE', name: 'Axis Long Term Equity (G)', category: 'ELSS  |  Tax Saver', invested: 15000, current: 16820, pnl: 1820.00, change: 0.92, tone: 'up', nav: 105.12, units: 160.01, sparkPoints: [40, 48, 42, 58, 62, 70, 78] },
  { symbol: 'KOTAK_EE', name: 'Kotak Emerging Equity (G)', category: 'Growth  |  Mid Cap', invested: 20000, current: 22430, pnl: 2430.00, change: 2.15, tone: 'up', nav: 115.80, units: 193.70, sparkPoints: [20, 32, 38, 52, 65, 78, 92] },
  { symbol: 'ICICI_TECH', name: 'ICICI Pru Technology Fund (G)', category: 'Sectoral  |  Technology', invested: 10000, current: 9850, pnl: -150.00, change: -0.35, tone: 'down', nav: 182.20, units: 54.06, sparkPoints: [78, 70, 72, 58, 48, 40, 34] },
];

export default function InvestmentsHubScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { userId, token, userProfile, setUserProfile } = useUser();

  const initialTab = route.params?.initialTab || 'funds';
  const [activeTab, setActiveTab] = useState(initialTab); // 'funds' | 'stocks'
  
  // State variables
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [stockIndices, setStockIndices] = useState(null);
  
  // Stateful portfolio values for live interactive updates
  const [stocksVal, setStocksVal] = useState(274450);
  const [fundsVal, setFundsVal] = useState(192115);
  const [fundsList, setFundsList] = useState(MOCK_FUNDS);
  const [stocksList, setStocksList] = useState(MOCK_STOCKS);
  
  // Buy Modal States
  const [buyModalVisible, setBuyModalVisible] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [investAmount, setInvestAmount] = useState('5000');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Audio narration
  const narrationText = activeTab === 'stocks'
    ? "Welcome to your investments. Here are the live stock market indices, your watchlist, and your current holdings."
    : "Welcome to your investments. Let's look at your mutual fund portfolio and top performers.";
  useScreenNarration(narrationText);

  // Load indices and accounts
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const res = await getUserAccounts(userId, token);
        if (res && res.accounts) {
          setAccounts(res.accounts);
          if (res.accounts.length > 0) {
            setSelectedAccount(res.accounts[0]);
          }
        }
      } catch (err) {
        console.log('Failed to fetch accounts in investments:', err);
        const mockAccounts = [
          { id: 'acc_1', name: 'PRIMARY SAVINGS - 6788', balance: 623074, accountId: 'ACC000001' },
          { id: 'acc_1_2', name: 'CURRENT ACCOUNT - 1234', balance: 120000, accountId: 'ACC000002' }
        ];
        setAccounts(mockAccounts);
        setSelectedAccount(mockAccounts[0]);
      }

      // Fetch stock indices and watchlist
      try {
        const DEFAULT_LOCAL_URL = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
        const RUNTIME_BACKEND_URL = typeof window !== 'undefined' && window.__ENV ? window.__ENV.EXPO_PUBLIC_BACKEND_URL : undefined;
        const BASE_URL = (RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };

        // 1. Fetch live stock indices and market stocks
        const res = await fetch(`${BASE_URL}/api/stocks/indices`, { headers });
        if (res.ok) {
          const data = await res.json();
          setStockIndices(data);
          if (data && data.stocks && data.stocks.length > 0) {
            setStocksList(prev => data.stocks.map((s, idx) => ({
              ...s,
              category: s.category || prev[idx % prev.length]?.category || 'Equity | Stock',
              sparkPoints: s.sparkPoints || prev[idx % prev.length]?.sparkPoints || [30, 45, 40, 60, 75],
              invested: prev[idx % prev.length]?.invested || 120000,
              current: prev[idx % prev.length]?.current || 135000,
              pnl: prev[idx % prev.length]?.pnl || 15000,
            })));
          }
        }

        // 2. Fetch user investments directly from Cosmos DB backend endpoint
        const invRes = await fetch(`${BASE_URL}/api/user/investments`, { headers });
        if (invRes.ok) {
          const invData = await invRes.json();
          if (invData && invData.investments && invData.investments.length > 0) {
            const dbFunds = invData.investments.map((inv, idx) => ({
              symbol: inv.id || inv.symbol || `FUND_${idx}`,
              name: inv.name || 'Mutual Fund',
              category: inv.category || 'Growth  |  Equity Fund',
              invested: inv.investment?.invested || 245678,
              current: inv.investment?.current || 545678,
              pnl: inv.performance?.profitLoss !== undefined ? inv.performance.profitLoss : 732.34,
              change: inv.performance?.percentage !== undefined ? inv.performance.percentage : 2.95,
              tone: inv.performance?.trend || ((inv.performance?.profitLoss || 0) >= 0 ? 'up' : 'down'),
              nav: inv.investment?.nav || 78.40,
              units: inv.investment?.units || 3133.65,
              sparkPoints: inv.sparkPoints || [25, 35, 30, 48, 44, 62, 58, 75, 88]
            }));
            setFundsList(dbFunds);
            const totalFunds = dbFunds.reduce((sum, f) => sum + (f.current || 0), 0);
            if (totalFunds > 0) setFundsVal(totalFunds);
          }
        }
      } catch (err) {
        console.log('Failed to fetch stock indices / investments from backend DB:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [userId, token]);

  // Handle mock buy transaction via backend
  const handleConfirmInvestment = async () => {
    if (!selectedAsset) return;
    setErrorMsg('');
    setSuccessMsg('');

    const amt = Number(investAmount);
    if (isNaN(amt) || amt <= 0) {
      setErrorMsg('Please enter a valid investment amount.');
      return;
    }

    if (!selectedAccount) {
      setErrorMsg('Please select a payment account.');
      return;
    }

    const availableBal = selectedAccount.balance?.available ?? selectedAccount.balance ?? 0;
    if (availableBal < amt) {
      setErrorMsg('Insufficient funds in the selected account.');
      return;
    }

    setSubmitting(true);
    try {
      const DEFAULT_LOCAL_URL = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
      const RUNTIME_BACKEND_URL = typeof window !== 'undefined' && window.__ENV ? window.__ENV.EXPO_PUBLIC_BACKEND_URL : undefined;
      const BASE_URL = (RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
      };

      const response = await fetch(`${BASE_URL}/api/pay-bill`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          accountId: selectedAccount.accountId || selectedAccount.id,
          billerName: 'INVESTMENT',
          consumerId: selectedAsset.symbol,
          amount: amt
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to complete investment.');
      }

      setSuccessMsg(`Successfully invested ₹${amt.toLocaleString('en-IN')} in ${selectedAsset.name}!`);
      
      if (userProfile) {
        setUserProfile(prev => ({
          ...prev,
          balance: prev.balance - amt
        }));
      }

      if (selectedAsset.type === 'stock') {
        setStocksVal(prev => prev + amt);
      } else if (selectedAsset.type === 'fund') {
        setFundsVal(prev => prev + amt);
        setFundsList(prevList => prevList.map(fund => {
          if (fund.symbol === selectedAsset.symbol) {
            const addedUnits = Number((amt / (fund.nav || 100)).toFixed(2));
            return {
              ...fund,
              invested: fund.invested + amt,
              current: fund.current + amt,
              units: Number(((fund.units || 0) + addedUnits).toFixed(2))
            };
          }
          return fund;
        }));
      }

      const accRes = await getUserAccounts(userId, token);
      if (accRes && accRes.accounts) {
        setAccounts(accRes.accounts);
        const updated = accRes.accounts.find(a => a.id === selectedAccount.id);
        if (updated) setSelectedAccount(updated);
      }

      setTimeout(() => {
        setBuyModalVisible(false);
        setSuccessMsg('');
      }, 2000);

    } catch (err) {
      setErrorMsg(err.message || 'Transaction failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const openBuyModal = (asset) => {
    setSelectedAsset(asset);
    setInvestAmount('5000');
    setErrorMsg('');
    setSuccessMsg('');
    setBuyModalVisible(true);
  };

  // Sparkline generator matching uploaded design
  const renderSparkline = (points, tone, width = 85, height = 36) => {
    if (!points || points.length === 0) return null;
    const max = Math.max(...points);
    const min = Math.min(...points);
    const range = max - min || 1;
    const stroke = tone === 'down' ? '#FF5252' : '#00E676';

    const pathD = points.map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - 4 - ((p - min) / range) * (height - 8);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');

    const lastX = width;
    const lastY = height - 4 - ((points[points.length - 1] - min) / range) * (height - 8);

    return (
      <Svg width={width} height={height}>
<<<<<<< HEAD
        <Path
          d={pathD}
          fill="none"
          stroke={stroke}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={lastX} cy={lastY} r={3} fill={stroke} />
        <Circle cx={lastX} cy={lastY} r={7} fill={stroke} opacity={0.25} />
=======
        <Circle cx={width} cy={height - ((points[points.length - 1] - min) / range) * height} r={2} fill={stroke} />
        <Circle cx={width} cy={height - ((points[points.length - 1] - min) / range) * height} r={5} fill={stroke} opacity={0.3} />
        <G fill="none" stroke={stroke} strokeWidth={1.5}>
          <Circle cx={width} cy={height - ((points[points.length - 1] - min) / range) * height} r={1} />
          {points.length > 0 && <Path d={path} />}
        </G>
>>>>>>> c8f029a5e32233b0a14d2a8c505b3a52e8590025
      </Svg>
    );
  };

  // SVG Allocation Donut variables
  const totalVal = stocksVal + fundsVal;
  const radius = 45;
  const strokeWidth = 10;
  const circ = 2 * Math.PI * radius;

  const segments = [
    { label: 'Stocks', val: stocksVal, percentage: Math.round((stocksVal / totalVal) * 100), color: '#00E676' },
    { label: 'Mutual Funds', val: fundsVal, percentage: 100 - Math.round((stocksVal / totalVal) * 100), color: '#7E52FF' }
  ];

  let cumulativeOffset = 0;
  const userName = userProfile?.name ? userProfile.name.split(' ')[0] : 'Vasu';

  const getGreeting = () => {
    const hours = new Date().getHours();
    if (hours < 12) return 'Good Morning!';
    if (hours < 17) return 'Good Afternoon!';
    return 'Good Evening!';
  };

  return (
    <ScreenBackground>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Bar Navigation & Dynamic Greeting */}
          <View style={styles.topUserHeader}>
            <TouchableOpacity
              style={styles.backBtnHeader}
              onPress={() => navigation.goBack()}
              activeOpacity={0.8}
            >
              <Ionicons name="chevron-back" size={24} color="#FFF" />
            </TouchableOpacity>

            <View style={styles.userTextCol}>
              <Text style={styles.greetingTitle}>{getGreeting()} {userName}</Text>
              <Text style={styles.greetingSubtitle}>What can I do for you today?</Text>
            </View>
          </View>

          {/* Hero Investment Gradient Card (Matching Image Design) */}
          <LinearGradient
            colors={['#6E44FF', '#4C28D7', '#1E43DF']}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.heroCard}
          >
            {/* Action buttons & Balance row */}
            <View style={styles.heroBalanceRow}>
              <TouchableOpacity
                style={styles.heroCircleBtn}
                onPress={() => openBuyModal({ symbol: 'MOTILAL_MID', name: 'Motilal Oswal Midcap Fund', type: 'fund' })}
                activeOpacity={0.8}
              >
                <Ionicons name="add" size={24} color="#FFF" />
              </TouchableOpacity>

              <View style={styles.heroBalanceCenter}>
                <Text style={styles.heroBalanceValue}>
                  3,545.63
                </Text>
                <Text style={styles.heroHighBadge}>High +</Text>
              </View>

              <TouchableOpacity
                style={styles.heroCircleBtn}
                onPress={() => setActiveTab(prev => prev === 'funds' ? 'stocks' : 'funds')}
                activeOpacity={0.8}
              >
                <Ionicons name="swap-vertical" size={20} color="#FFF" />
              </TouchableOpacity>
            </View>

            {/* Weekly Bar Chart Visualization */}
            <View style={styles.barChartRow}>
              {WEEKLY_DATA.map((item, index) => (
                <View key={index} style={styles.barChartCol}>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { height: `${item.height}%` }]} />
                  </View>
                  <Text style={styles.barDayText}>{item.day}</Text>
                </View>
              ))}
            </View>
          </LinearGradient>

          {/* Section Heading & Category Tabs */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>TOP PERFORMERS</Text>

            {/* Tab switch buttons */}
            <View style={styles.pillTabContainer}>
              <TouchableOpacity
                style={[styles.pillTabBtn, activeTab === 'funds' && styles.pillTabBtnActive]}
                onPress={() => setActiveTab('funds')}
                activeOpacity={0.8}
              >
                <Text style={[styles.pillTabText, activeTab === 'funds' && styles.pillTabTextActive]}>Mutual Funds</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.pillTabBtn, activeTab === 'stocks' && styles.pillTabBtnActive]}
                onPress={() => setActiveTab('stocks')}
                activeOpacity={0.8}
              >
                <Text style={[styles.pillTabText, activeTab === 'stocks' && styles.pillTabTextActive]}>Stocks</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Live Market Indices Summary Row */}
          {activeTab === 'stocks' && (
            <View style={styles.indicesContainer}>
              <View style={styles.indexMiniCard}>
                <Text style={styles.indexName}>NIFTY 50</Text>
                <Text style={styles.indexValue}>
                  {stockIndices?.nse?.value?.toLocaleString('en-IN') || '23,719.30'}
                </Text>
                <Text style={[styles.indexChangeText, { color: stockIndices?.nse?.direction === 'down' ? '#FF5252' : '#00E676' }]}>
                  {stockIndices?.nse?.changePercent !== undefined ? `${stockIndices.nse.changePercent >= 0 ? '+' : ''}${stockIndices.nse.changePercent}%` : '+0.27%'}
                </Text>
              </View>

              <View style={styles.indexMiniCard}>
                <Text style={styles.indexName}>SENSEX</Text>
                <Text style={styles.indexValue}>
                  {stockIndices?.bse?.value?.toLocaleString('en-IN') || '75,415.60'}
                </Text>
                <Text style={[styles.indexChangeText, { color: stockIndices?.bse?.direction === 'down' ? '#FF5252' : '#00E676' }]}>
                  {stockIndices?.bse?.changePercent !== undefined ? `${stockIndices.bse.changePercent >= 0 ? '+' : ''}${stockIndices.bse.changePercent}%` : '+0.31%'}
                </Text>
              </View>
            </View>
          )}

          {/* MUTUAL FUNDS LIST / TOP PERFORMERS */}
          {activeTab === 'funds' && (
            <View style={styles.cardsList}>
              {fundsList.map((fund, idx) => {
                const isUp = fund.tone === 'up';
                const pnlFormatted = fund.pnl >= 0 ? `$${fund.pnl.toFixed(2)}` : `-$${Math.abs(fund.pnl).toFixed(2)}`;
                const changeFormatted = `${isUp ? '+' : ''}${fund.change}%`;
                
                return (
                  <TouchableOpacity
                    key={fund.symbol + idx}
                    style={styles.performerCard}
                    activeOpacity={0.85}
                    onPress={() => openBuyModal({ symbol: fund.symbol, name: fund.name, type: 'fund' })}
                  >
                    {/* Top Row: Title, Subtitle, Sparkline */}
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.cardTitleCol}>
                        <Text style={styles.cardTitleText}>{fund.name}</Text>
                        <Text style={styles.cardSubtitleText}>{fund.category}</Text>
                      </View>
                      <View style={styles.sparklineWrap}>
                        {renderSparkline(fund.sparkPoints, fund.tone)}
                      </View>
                    </View>

                    {/* Bottom Row: P&L, Invested, Current */}
                    <View style={styles.cardMetricsRow}>
                      <View style={styles.metricCol}>
                        <Text style={styles.metricLabel}>P&L</Text>
                        <Text style={[styles.metricValuePrimary, { color: isUp ? '#00E676' : '#FF5252' }]}>
                          {pnlFormatted}
                        </Text>
                        <Text style={[styles.metricSubText, { color: isUp ? '#00E676' : '#FF5252' }]}>
                          {changeFormatted}
                        </Text>
                      </View>

                      <View style={styles.metricCol}>
                        <Text style={styles.metricLabel}>Invested</Text>
                        <Text style={styles.metricValueSecondary}>${fund.invested}</Text>
                      </View>

                      <View style={styles.metricColRight}>
                        <Text style={styles.metricLabel}>Current</Text>
                        <Text style={styles.metricValueSecondary}>${fund.current}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* STOCKS LIST / WATCHLIST */}
          {activeTab === 'stocks' && (
            <View style={styles.cardsList}>
              {stocksList.map((stock, idx) => {
                const isUp = stock.tone === 'up';
                const changeVal = stock.changePercent !== undefined ? stock.changePercent : stock.change;
                const changeFormatted = `${isUp ? '+' : ''}${changeVal}%`;
                
                return (
                  <TouchableOpacity
                    key={stock.symbol + idx}
                    style={styles.performerCard}
                    activeOpacity={0.85}
                    onPress={() => openBuyModal({ symbol: stock.symbol, name: stock.name, type: 'stock' })}
                  >
                    {/* Top Row: Title, Subtitle, Sparkline */}
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.cardTitleCol}>
                        <Text style={styles.cardTitleText}>{stock.name}</Text>
                        <Text style={styles.cardSubtitleText}>{stock.category || stock.symbol}</Text>
                      </View>
                      <View style={styles.sparklineWrap}>
                        {renderSparkline(stock.sparkPoints, stock.tone)}
                      </View>
                    </View>

                    {/* Bottom Row: Price, Invested, Current */}
                    <View style={styles.cardMetricsRow}>
                      <View style={styles.metricCol}>
                        <Text style={styles.metricLabel}>Price</Text>
                        <Text style={[styles.metricValuePrimary, { color: isUp ? '#00E676' : '#FF5252' }]}>
                          ₹{stock.price?.toLocaleString('en-IN')}
                        </Text>
                        <Text style={[styles.metricSubText, { color: isUp ? '#00E676' : '#FF5252' }]}>
                          {changeFormatted}
                        </Text>
                      </View>

                      <View style={styles.metricCol}>
                        <Text style={styles.metricLabel}>Invested</Text>
                        <Text style={styles.metricValueSecondary}>${stock.invested || 120000}</Text>
                      </View>

                      <View style={styles.metricColRight}>
                        <Text style={styles.metricLabel}>Current</Text>
                        <Text style={styles.metricValueSecondary}>${stock.current || 135000}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* SVG Asset Donut Chart Allocation Card */}
          <View style={styles.donutCard}>
            <View style={styles.donutTextCol}>
              <Text style={styles.donutCardTitle}>Asset Allocation</Text>
              <Text style={styles.donutTotalVal}>₹{totalVal.toLocaleString('en-IN')}</Text>
              
              <View style={styles.legendContainer}>
                {segments.map((s, idx) => (
                  <View key={idx} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: s.color }]} />
                    <Text style={styles.legendText}>{s.label} ({s.percentage}%)</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.donutContainer}>
              <Svg width={110} height={110} viewBox="0 0 110 110">
                <G transform="rotate(-90 55 55)">
                  {segments.map((seg, idx) => {
                    const dashArray = `${(seg.percentage / 100) * circ} ${circ}`;
                    const dashOffset = -cumulativeOffset;
                    cumulativeOffset += (seg.percentage / 100) * circ;
                    return (
                      <Circle
                        key={idx}
                        cx={55}
                        cy={55}
                        r={radius}
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </G>
                <SvgText x={55} y={52} textAnchor="middle" fill="#8892A6" fontSize="9" fontFamily="Poppins">Invested</SvgText>
                <SvgText x={55} y={67} textAnchor="middle" fill="#FFF" fontSize="12" fontWeight="bold" fontFamily="Poppins-SemiBold">₹{(totalVal / 100000).toFixed(2)}L</SvgText>
              </Svg>
            </View>
          </View>
        </ScrollView>

        {/* INVESTMENT PURCHASE MODAL */}
        {buyModalVisible && selectedAsset && (
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeaderRow}>
                <Text style={styles.modalTitle}>Confirm Investment</Text>
                <TouchableOpacity onPress={() => setBuyModalVisible(false)}>
                  <Ionicons name="close" size={24} color="#8892A6" />
                </TouchableOpacity>
              </View>

              <View style={styles.assetHeader}>
                <View style={styles.assetAvatarCircle}>
                  <Ionicons name={selectedAsset.type === 'stock' ? "trending-up" : "pie-chart"} size={22} color="#7E52FF" />
                </View>
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={styles.assetNameText}>{selectedAsset.name}</Text>
                  <Text style={styles.assetSubText}>{selectedAsset.symbol} • {selectedAsset.type.toUpperCase()}</Text>
                </View>
              </View>

              {/* Amount input */}
              <View style={styles.modalInputWrapper}>
                <Text style={styles.modalInputLabel}>INVESTMENT AMOUNT (INR)</Text>
                <TextInput
                  style={styles.modalTextInput}
                  keyboardType="numeric"
                  value={investAmount}
                  onChangeText={(val) => setInvestAmount(val.replace(/[^0-9]/g, ''))}
                  placeholder="e.g. 5000"
                  placeholderTextColor="#556080"
                />
                <View style={styles.quickInputRow}>
                  {['1000', '5000', '10000', '25000'].map(val => (
                    <TouchableOpacity key={val} style={styles.quickInputPill} onPress={() => setInvestAmount(val)}>
                      <Text style={styles.quickInputText}>+₹{Number(val).toLocaleString('en-IN')}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Select account */}
              <View style={styles.accountWrapper}>
                <Text style={styles.modalInputLabel}>PAY FROM ACCOUNT</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accountScrollBox}>
                  {accounts.map(acc => {
                    const isActive = selectedAccount?.id === acc.id;
                    const bal = acc.balance?.available ?? acc.balance ?? 0;
                    return (
                      <TouchableOpacity
                        key={acc.id}
                        style={[styles.accountCardBtn, isActive && styles.accountCardBtnActive]}
                        onPress={() => setSelectedAccount(acc)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.accNameText, isActive && styles.accNameTextActive]}>{acc.name}</Text>
                        <Text style={styles.accBalText}>Bal: ₹{bal.toLocaleString('en-IN')}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {errorMsg.length > 0 && (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color="#FF5252" style={{ marginRight: 6 }} />
                  <Text style={styles.errorBoxText}>{errorMsg}</Text>
                </View>
              )}

              {successMsg.length > 0 && (
                <View style={styles.successBox}>
                  <Ionicons name="checkmark-circle" size={16} color="#00E676" style={{ marginRight: 6 }} />
                  <Text style={styles.successBoxText}>{successMsg}</Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.modalActionBtnWrap}
                activeOpacity={0.8}
                onPress={handleConfirmInvestment}
                disabled={submitting || successMsg.length > 0}
              >
                <LinearGradient
                  colors={['#6E44FF', '#3E25B8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.modalActionBtn}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.modalActionBtnText}>
                      Confirm Investment of ₹{Number(investAmount || 0).toLocaleString('en-IN')}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  scrollContent: {
    paddingBottom: 110,
  },
  topUserHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 56 : 42,
    paddingBottom: 16,
  },
  backBtnHeader: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  userTextCol: {
    flex: 1,
  },
  greetingTitle: {
    color: '#E8ECF8',
    fontSize: 15,
    fontFamily: 'Poppins-Regular',
  },
  greetingSubtitle: {
    color: '#D4DCF5',
    fontSize: 17,
    fontFamily: 'Poppins-SemiBold',
    marginTop: -2,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    marginHorizontal: 16,
    borderRadius: 36,
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 20,
    marginBottom: 24,
    shadowColor: '#5A38EC',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  heroBalanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 26,
  },
  heroCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBalanceCenter: {
    alignItems: 'center',
  },
  heroBalanceValue: {
    color: '#FFF',
    fontSize: 34,
    fontFamily: 'Poppins-SemiBold',
    letterSpacing: 0.5,
  },
  heroHighBadge: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    marginTop: -2,
  },
  barChartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 140,
    paddingHorizontal: 8,
  },
  barChartCol: {
    alignItems: 'center',
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTrack: {
    width: 14,
    height: 105,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    shadowColor: '#FFF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  barDayText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    marginTop: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#A0AEC0',
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
    letterSpacing: 1.2,
  },
  pillTabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 3,
  },
  pillTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9,
  },
  pillTabBtnActive: {
    backgroundColor: '#7E52FF',
  },
  pillTabText: {
    color: '#8892A6',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  pillTabTextActive: {
    color: '#FFF',
    fontFamily: 'Poppins-SemiBold',
  },
  indicesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  indexMiniCard: {
    width: '48%',
    backgroundColor: '#0F1524',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  indexName: {
    color: '#8892A6',
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
  },
  indexValue: {
    color: '#FFF',
    fontSize: 15,
    fontFamily: 'Poppins-SemiBold',
    marginTop: 2,
  },
  indexChangeText: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginTop: 2,
  },
  cardsList: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  performerCard: {
    backgroundColor: '#0E1322',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    padding: 18,
    marginBottom: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  cardTitleCol: {
    flex: 1,
    marginRight: 10,
  },
  cardTitleText: {
    color: '#FFF',
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    lineHeight: 22,
  },
  cardSubtitleText: {
    color: '#64748B',
    fontSize: 12,
    fontFamily: 'Poppins',
    marginTop: 3,
  },
  sparklineWrap: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingTop: 4,
  },
  cardMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    paddingTop: 12,
  },
  metricCol: {
    flex: 1,
  },
  metricColRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  metricValuePrimary: {
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
  },
  metricSubText: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginTop: 2,
  },
  metricValueSecondary: {
    color: '#E2E8F0',
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
  },
  donutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0E1322',
    marginHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    padding: 18,
    marginBottom: 20,
  },
  donutTextCol: {
    flex: 1,
  },
  donutCardTitle: {
    color: '#64748B',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  donutTotalVal: {
    color: '#FFF',
    fontSize: 20,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 10,
  },
  legendContainer: {
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  legendText: {
    color: '#94A3B8',
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  donutContainer: {
    marginLeft: 10,
  },
  floatingBarWrapper: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 999,
  },
  floatingPillBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 30,
    paddingHorizontal: 8,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  floatingPurpleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#6E44FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  floatingVoiceBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1EFFE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  floatingChatBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  modalCard: {
    width: width * 0.88,
    backgroundColor: '#0E1322',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: '#FFF',
    fontSize: 18,
    fontFamily: 'Poppins-SemiBold',
  },
  assetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161E33',
    borderRadius: 16,
    padding: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  assetAvatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(126,82,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  assetNameText: {
    color: '#FFF',
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
  },
  assetSubText: {
    color: '#8892A6',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  modalInputWrapper: {
    marginBottom: 20,
  },
  modalInputLabel: {
    color: '#8892A6',
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginLeft: 2,
  },
  modalTextInput: {
    backgroundColor: '#161E33',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    color: '#FFF',
    paddingHorizontal: 20,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  quickInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  quickInputPill: {
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickInputText: {
    color: '#94A3B8',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  accountWrapper: {
    marginBottom: 24,
  },
  accountScrollBox: {
    paddingRight: 10,
  },
  accountCardBtn: {
    backgroundColor: '#161E33',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    width: 140,
  },
  accountCardBtnActive: {
    borderColor: '#7E52FF',
    backgroundColor: 'rgba(126,82,255,0.12)',
  },
  accNameText: {
    color: '#8892A6',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  accNameTextActive: {
    color: '#FFF',
  },
  accBalText: {
    color: '#64748B',
    fontSize: 10,
    fontFamily: 'Poppins',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,82,82,0.1)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
  },
  errorBoxText: {
    color: '#FF5252',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    flex: 1,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,230,118,0.1)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
  },
  successBoxText: {
    color: '#00E676',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    flex: 1,
  },
  modalActionBtnWrap: {
    width: '100%',
  },
  modalActionBtn: {
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  modalActionBtnText: {
    color: '#FFF',
    fontSize: 14,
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
  },
});

