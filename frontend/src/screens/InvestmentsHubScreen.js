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

const MOCK_STOCKS = [
  { symbol: 'RELIANCE', name: 'Reliance Industries', price: 2945.50, change: 1.25, tone: 'up', sparkPoints: [30, 45, 35, 55, 48, 65, 80] },
  { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd.', price: 1610.20, change: -0.45, tone: 'down', sparkPoints: [60, 50, 55, 40, 48, 35, 30] },
  { symbol: 'TATAMOTORS', name: 'Tata Motors Ltd.', price: 965.30, change: 2.10, tone: 'up', sparkPoints: [20, 30, 28, 48, 55, 68, 85] },
  { symbol: 'INFY', name: 'Infosys Ltd.', price: 1495.80, change: 0.80, tone: 'up', sparkPoints: [40, 45, 42, 50, 46, 52, 60] },
  { symbol: 'TCS', name: 'Tata Consultancy Services', price: 3912.40, change: -0.15, tone: 'down', sparkPoints: [50, 48, 52, 45, 49, 44, 42] },
];

const MOCK_FUNDS = [
  { symbol: 'SBI_BLUE', name: 'SBI Bluechip Fund (G)', invested: 25000, current: 28450, nav: 82.45, change: 1.45, tone: 'up', units: 345.05 },
  { symbol: 'AXIS_LTE', name: 'Axis Long Term Equity (G)', invested: 15000, current: 16820, nav: 105.12, change: 0.92, tone: 'up', units: 160.01 },
  { symbol: 'KOTAK_EE', name: 'Kotak Emerging Equity (G)', invested: 20000, current: 22430, nav: 115.80, change: 2.15, tone: 'up', units: 193.70 },
  { symbol: 'ICICI_TECH', name: 'ICICI Pru Technology Fund (G)', invested: 10000, current: 9850, nav: 182.20, change: -0.35, tone: 'down', units: 54.06 },
];

export default function InvestmentsHubScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { userId, token, userProfile, setUserProfile } = useUser();

  const initialTab = route.params?.initialTab || 'stocks';
  const [activeTab, setActiveTab] = useState(initialTab); // 'stocks' | 'funds'
  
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
    : "Welcome to your investments. Let's look at your mutual fund portfolio and its performance.";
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
        const res = await fetch(`${BASE_URL}/api/stocks/indices`, { headers });
        if (res.ok) {
          const data = await res.json();
          setStockIndices(data);
          if (data && data.stocks && data.stocks.length > 0) {
            setStocksList(data.stocks);
          }
        }
      } catch (err) {
        console.log('Failed to fetch stock indices:', err);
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

      // Call our custom investment/pay-bill backend endpoint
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
      
      // Update local profile balance to match database deduction
      if (userProfile) {
        setUserProfile(prev => ({
          ...prev,
          balance: prev.balance - amt
        }));
      }

      // Update local mock portfolio values dynamically
      if (selectedAsset.type === 'stock') {
        setStocksVal(prev => prev + amt);
      } else if (selectedAsset.type === 'fund') {
        setFundsVal(prev => prev + amt);
        setFundsList(prevList => prevList.map(fund => {
          if (fund.symbol === selectedAsset.symbol) {
            const addedUnits = Number((amt / fund.nav).toFixed(2));
            return {
              ...fund,
              invested: fund.invested + amt,
              current: fund.current + amt,
              units: Number((fund.units + addedUnits).toFixed(2))
            };
          }
          return fund;
        }));
      }

      // Re-fetch accounts to update balances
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

  // Sparkline generator for stock watchlists
  const renderSparkline = (points, tone) => {
    const width = 60;
    const height = 24;
    const max = Math.max(...points);
    const min = Math.min(...points);
    const range = max - min || 1;
    const stroke = tone === 'down' ? '#FF6B6B' : '#00D9A5';

    const path = points.map((p, idx) => {
      const x = (idx / (points.length - 1)) * width;
      const y = height - ((p - min) / range) * height;
      return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
    }).join(' ');

    return (
      <Svg width={width} height={height}>
        <Circle cx={width} cy={height - ((points[points.length - 1] - min) / range) * height} r={2} fill={stroke} />
        <Circle cx={width} cy={height - ((points[points.length - 1] - min) / range) * height} r={5} fill={stroke} opacity={0.3} />
        <G fill="none" stroke={stroke} strokeWidth={1.5}>
          <Circle cx={width} cy={height - ((points[points.length - 1] - min) / range) * height} r={1} />
          {points.length > 0 && <Path d={path} />}
        </G>
      </Svg>
    );
  };

  // SVG Allocation Donut variables
  const totalVal = stocksVal + fundsVal;
  const radius = 50;
  const strokeWidth = 12;
  const circ = 2 * Math.PI * radius; // ~314.16

  // Allocation segments: Stocks, Funds
  const segments = [
    { label: 'Stocks', val: stocksVal, percentage: Math.round((stocksVal / totalVal) * 100), color: '#00D9A5' },
    { label: 'Mutual Funds', val: fundsVal, percentage: 100 - Math.round((stocksVal / totalVal) * 100), color: '#5A40C3' }
  ];

  let cumulativeOffset = 0;

  return (
    <ScreenBackground>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Investments Hub</Text>
          <Text style={styles.headerSubtitle}>Unified market & portfolio tracker</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* Portfolio Summary Card with SVG Donut Chart */}
        <View style={styles.portfolioCard}>
          <View style={styles.portfolioTextCol}>
            <Text style={styles.portfolioLabel}>Total Investments Value</Text>
            <Text style={styles.portfolioAmount}>₹{totalVal.toLocaleString('en-IN')}</Text>
            <View style={styles.returnRow}>
              <Ionicons name="trending-up" size={14} color="#00D9A5" style={{ marginRight: 4 }} />
              <Text style={styles.returnText}>+₹4,250.00 (+0.78%) Today</Text>
            </View>
            
            {/* Donut Legend */}
            <View style={styles.legendContainer}>
              {segments.map((s, idx) => (
                <View key={idx} style={styles.legendItem}>
                  <View style={[styles.legendColorBox, { backgroundColor: s.color }]} />
                  <Text style={styles.legendText}>{s.label} ({s.percentage}%)</Text>
                </View>
              ))}
            </View>
          </View>

          {/* SVG Donut Chart segment rendering */}
          <View style={styles.donutContainer}>
            <Svg width={130} height={130} viewBox="0 0 130 130">
              <G transform="rotate(-90 65 65)">
                {segments.map((seg, idx) => {
                  const dashArray = `${(seg.percentage / 100) * circ} ${circ}`;
                  const dashOffset = -cumulativeOffset;
                  cumulativeOffset += (seg.percentage / 100) * circ;
                  return (
                    <Circle
                      key={idx}
                      cx={65}
                      cy={65}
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
              {/* Central text labels */}
              <SvgText x={65} y={60} textAnchor="middle" fill="#8892A6" fontSize="10" fontFamily="Poppins">Invested</SvgText>
              <SvgText x={65} y={76} textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="bold" fontFamily="Poppins-SemiBold">₹{(totalVal / 100000).toFixed(2)}L</SvgText>
            </Svg>
          </View>
        </View>

        {/* Tab Selection */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'stocks' && styles.tabButtonActive]}
            onPress={() => setActiveTab('stocks')}
            activeOpacity={0.8}
          >
            <Ionicons name="trending-up" size={18} color={activeTab === 'stocks' ? '#FFF' : '#8892A6'} style={{ marginRight: 8 }} />
            <Text style={[styles.tabButtonText, activeTab === 'stocks' && styles.tabButtonTextActive]}>Stocks & Indices</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'funds' && styles.tabButtonActive]}
            onPress={() => setActiveTab('funds')}
            activeOpacity={0.8}
          >
            <Ionicons name="pie-chart" size={18} color={activeTab === 'funds' ? '#FFF' : '#8892A6'} style={{ marginRight: 8 }} />
            <Text style={[styles.tabButtonText, activeTab === 'funds' && styles.tabButtonTextActive]}>Mutual Funds</Text>
          </TouchableOpacity>
        </View>

        {/* STOCKS TAB CONTENT */}
        {activeTab === 'stocks' && (
          <View>
            {/* Indices Row */}
            <Text style={styles.sectionTitle}>MARKET INDICES</Text>
            <View style={styles.indicesRow}>
              <View style={styles.indexCard}>
                <Text style={styles.indexName}>NIFTY 50</Text>
                <Text style={styles.indexValue}>
                  {stockIndices?.nse?.value?.toLocaleString('en-IN') || '23,719.30'}
                </Text>
                <View style={[styles.indexChangeRow, stockIndices?.nse?.direction === 'down' ? styles.bgDown : styles.bgUp]}>
                  <Ionicons name={stockIndices?.nse?.direction === 'down' ? "trending-down" : "trending-up"} size={12} color={stockIndices?.nse?.direction === 'down' ? "#FF6B6B" : "#00D9A5"} />
                  <Text style={[styles.indexChangeText, { color: stockIndices?.nse?.direction === 'down' ? "#FF6B6B" : "#00D9A5" }]}>
                    {stockIndices?.nse?.changePercent !== undefined ? `${stockIndices.nse.changePercent >= 0 ? '+' : ''}${stockIndices.nse.changePercent}%` : '+0.27%'}
                  </Text>
                </View>
              </View>

              <View style={styles.indexCard}>
                <Text style={styles.indexName}>SENSEX</Text>
                <Text style={styles.indexValue}>
                  {stockIndices?.bse?.value?.toLocaleString('en-IN') || '75,415.60'}
                </Text>
                <View style={[styles.indexChangeRow, stockIndices?.bse?.direction === 'down' ? styles.bgDown : styles.bgUp]}>
                  <Ionicons name={stockIndices?.bse?.direction === 'down' ? "trending-down" : "trending-up"} size={12} color={stockIndices?.bse?.direction === 'down' ? "#FF6B6B" : "#00D9A5"} />
                  <Text style={[styles.indexChangeText, { color: stockIndices?.bse?.direction === 'down' ? "#FF6B6B" : "#00D9A5" }]}>
                    {stockIndices?.bse?.changePercent !== undefined ? `${stockIndices.bse.changePercent >= 0 ? '+' : ''}${stockIndices.bse.changePercent}%` : '+0.31%'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Watchlist */}
            <Text style={styles.sectionTitle}>STOCKS WATCHLIST</Text>
            <View style={styles.listCard}>
              {stocksList.map((stock) => {
                const isUp = stock.tone === 'up';
                const changeVal = stock.changePercent !== undefined ? stock.changePercent : stock.change;
                return (
                  <View key={stock.symbol} style={styles.stockItem}>
                    <View style={styles.stockSymbolCol}>
                      <Text style={styles.stockSymbol}>{stock.symbol}</Text>
                      <Text style={styles.stockName}>{stock.name}</Text>
                    </View>
                    
                    <View style={styles.sparklineCol}>
                      {renderSparkline(stock.sparkPoints, stock.tone)}
                    </View>

                    <View style={styles.stockPriceCol}>
                      <Text style={styles.stockPrice}>₹{stock.price.toLocaleString('en-IN')}</Text>
                      <Text style={[styles.stockChangeText, { color: isUp ? '#00D9A5' : '#FF6B6B' }]}>
                        {isUp ? '+' : ''}{changeVal}%
                      </Text>
                    </View>
                    
                    <TouchableOpacity
                      style={styles.buyBtn}
                      activeOpacity={0.8}
                      onPress={() => openBuyModal({ symbol: stock.symbol, name: stock.name, type: 'stock' })}
                    >
                      <Text style={styles.buyBtnText}>Buy</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* MUTUAL FUNDS TAB CONTENT */}
        {activeTab === 'funds' && (
          <View>
            <Text style={styles.sectionTitle}>PORTFOLIO HOLDINGS</Text>
            <View style={styles.listCard}>
              {fundsList.map((fund) => {
                const isUp = fund.tone === 'up';
                const returns = fund.current - fund.invested;
                const returnPercent = ((returns / fund.invested) * 100).toFixed(1);
                
                return (
                  <View key={fund.symbol} style={styles.fundItem}>
                    <View style={styles.fundHeaderRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fundNameText}>{fund.name}</Text>
                        <Text style={styles.fundUnitsText}>Units: {fund.units} • NAV: ₹{fund.nav}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.investMoreBtn}
                        activeOpacity={0.8}
                        onPress={() => openBuyModal({ symbol: fund.symbol, name: fund.name, type: 'fund' })}
                      >
                        <Text style={styles.investMoreBtnText}>Invest</Text>
                      </TouchableOpacity>
                    </View>
                    
                    <View style={styles.fundMetricsRow}>
                      <View style={styles.fundMetricItem}>
                        <Text style={styles.fundMetricLabel}>Invested</Text>
                        <Text style={styles.fundMetricValue}>₹{fund.invested.toLocaleString('en-IN')}</Text>
                      </View>
                      <View style={styles.fundMetricItem}>
                        <Text style={styles.fundMetricLabel}>Current Value</Text>
                        <Text style={styles.fundMetricValue}>₹{fund.current.toLocaleString('en-IN')}</Text>
                      </View>
                      <View style={[styles.fundMetricItem, { alignItems: 'flex-end' }]}>
                        <Text style={styles.fundMetricLabel}>Returns</Text>
                        <Text style={[styles.fundMetricValue, { color: isUp ? '#00D9A5' : '#FF6B6B' }]}>
                          +{returns >= 0 ? '+' : ''}₹{returns.toLocaleString('en-IN')} ({returnPercent}%)
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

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
                <Ionicons name={selectedAsset.type === 'stock' ? "trending-up" : "pie-chart"} size={22} color="#8875FF" />
              </View>
              <View style={{ marginLeft: 12 }}>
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
                <Ionicons name="alert-circle" size={16} color="#FF6B6B" style={{ marginRight: 6 }} />
                <Text style={styles.errorBoxText}>{errorMsg}</Text>
              </View>
            )}

            {successMsg.length > 0 && (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={16} color="#00D9A5" style={{ marginRight: 6 }} />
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
                colors={['#6A52FC', '#429BFB']}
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
    paddingBottom: 100,
  },
  portfolioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 24,
  },
  portfolioTextCol: {
    flex: 1,
  },
  portfolioLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  portfolioAmount: {
    color: colors.textPrimary,
    fontSize: 22,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 6,
  },
  returnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  returnText: {
    color: '#00D9A5',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  legendContainer: {
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  legendColorBox: {
    width: 10,
    height: 10,
    borderRadius: 3,
    marginRight: 8,
  },
  legendText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
  },
  donutContainer: {
    marginLeft: 10,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 24,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  tabButtonActive: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabButtonText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  tabButtonTextActive: {
    color: colors.textPrimary,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  indicesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  indexCard: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    alignItems: 'center',
  },
  indexName: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginBottom: 4,
  },
  indexValue: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 8,
  },
  indexChangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bgUp: {
    backgroundColor: 'rgba(0,217,165,0.1)',
  },
  bgDown: {
    backgroundColor: 'rgba(255,107,107,0.1)',
  },
  indexChangeText: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginLeft: 4,
  },
  listCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  stockItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  stockSymbolCol: {
    width: '30%',
  },
  stockSymbol: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 2,
  },
  stockName: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  sparklineCol: {
    flex: 1,
    alignItems: 'center',
  },
  stockPriceCol: {
    width: '28%',
    alignItems: 'flex-end',
    marginRight: 10,
  },
  stockPrice: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 2,
  },
  stockChangeText: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  buyBtn: {
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  buyBtnText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  fundItem: {
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  fundHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  fundNameText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 2,
  },
  fundUnitsText: {
    color: '#556080',
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  investMoreBtn: {
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  investMoreBtnText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  fundMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fundMetricItem: {
    flex: 1,
  },
  fundMetricLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  fundMetricValue: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  modalOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  modalCard: {
    width: width * 0.85,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontFamily: 'Poppins-SemiBold',
  },
  assetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    padding: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  assetAvatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(136,117,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  assetNameText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-SemiBold',
  },
  assetSubText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  modalInputWrapper: {
    marginBottom: 20,
  },
  modalInputLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginLeft: 2,
  },
  modalTextInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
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
    backgroundColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickInputText: {
    color: colors.textSecondary,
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
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 10,
    borderWidth: 1,
    borderColor: colors.border,
    width: 140,
  },
  accountCardBtnActive: {
    borderColor: '#8875FF',
    backgroundColor: 'rgba(136,117,255,0.08)',
  },
  accNameText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  accNameTextActive: {
    color: colors.textPrimary,
  },
  accBalText: {
    color: '#556080',
    fontSize: 10,
    fontFamily: 'Poppins',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,107,107,0.1)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
  },
  errorBoxText: {
    color: '#FF6B6B',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    flex: 1,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,217,165,0.1)',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
  },
  successBoxText: {
    color: '#00D9A5',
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
    color: colors.textPrimary,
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
  }
});
