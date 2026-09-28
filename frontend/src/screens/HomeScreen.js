import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
  useWindowDimensions,
  Animated,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, shadows, spacing, borderRadius, gradients } from '../theme/colors';
import ScreenBackground from '../components/ScreenBackground';
import { useTranslation } from 'react-i18next';
import { useUser } from '../context/UserContext';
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


export default function HomeScreen({ navigation }) {
  const { userId, userProfile, setUserProfile, token, hasGreeted, setHasGreeted } = useUser();
  const { t } = useTranslation();
  const [menuVisible, setMenuVisible] = useState(false);
  const [recentTxns, setRecentTxns] = useState([]);
  const [hideBalance, setHideBalance] = useState(false);
  const [cards, setCards] = useState([]);

  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [bannerWidth, setBannerWidth] = useState(0);
  const scrollViewRef = useRef(null);

  const banners = [
    {
      title: "Get More. Pay Less.",
      subtitle: (
        <Text>
          Apply <Text style={{ color: '#429BFB', fontWeight: 'bold' }}>Credit Card</Text> Today!
        </Text>
      ),
      desc: "Enjoy instant approval, exciting rewards & up to 50 days interest-free credit.",
      badges: [
        { icon: "gift", iconType: "ion", text: "Exciting Rewards", color: "#6F6CF2" },
        { icon: "percent", iconType: "material", text: "Low Interest", color: "#429BFB" },
        { icon: "flash", iconType: "ion", text: "Instant Approval", color: "#10B981" },
      ],
      gradient: ['#EAEFFF', '#D3DEFF'],
      illustration: require('../../assets/crypto.png'),
      onPress: () => navigation.navigate('Cards'),
    },
    {
      title: "Grow Your Wealth.",
      subtitle: (
        <Text>
          High-yield <Text style={{ color: '#10B981', fontWeight: 'bold' }}>Fixed Deposit</Text>!
        </Text>
      ),
      desc: "Earn up to 8.5% p.a. interest. Safe, secure, and hassle-free online setup.",
      badges: [
        { icon: "trending-up", iconType: "ion", text: "High Return", color: "#10B981" },
        { icon: "shield-checkmark", iconType: "ion", text: "Zero Risk", color: "#6F6CF2" },
        { icon: "speedometer", iconType: "material", text: "Quick Setup", color: "#429BFB" },
      ],
      gradient: ['#E8F5E9', '#C8E6C9'],
      illustration: require('../../assets/financial_analysis.png'),
      onPress: () => navigation.navigate('InvestmentsHub', { initialTab: 'funds' }),
    },
    {
      title: "Fulfill Your Dreams.",
      subtitle: (
        <Text>
          Instant <Text style={{ color: '#FF8F00', fontWeight: 'bold' }}>Personal Loan</Text>!
        </Text>
      ),
      desc: "Get up to ₹5 Lakhs instantly in your account. Low interest rates & flexible tenures.",
      badges: [
        { icon: "cash", iconType: "ion", text: "Low Interest", color: "#FF8F00" },
        { icon: "ribbon", iconType: "ion", text: "No Collateral", color: "#6F6CF2" },
        { icon: "phone-portrait", iconType: "ion", text: "Paperless", color: "#10B981" },
      ],
      gradient: ['#FFF8E1', '#FFE082'],
      illustration: require('../../assets/crown.png'),
      onPress: () => navigation.navigate('ApplyLoan'),
    }
  ];

  const transitionToBanner = (nextIndex) => {
    if (bannerWidth > 0) {
      scrollViewRef.current?.scrollTo({
        x: nextIndex * bannerWidth,
        animated: true,
      });
      setActiveBannerIndex(nextIndex);
    }
  };

  const handleDotPress = (index) => {
    transitionToBanner(index);
  };

  const onBannerLayout = (event) => {
    const { width: layoutWidth } = event.nativeEvent.layout;
    setBannerWidth(layoutWidth);
  };

  const onScroll = (event) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const currentIndex = Math.round(contentOffsetX / bannerWidth);
    if (currentIndex !== activeBannerIndex && currentIndex >= 0 && currentIndex < banners.length) {
      setActiveBannerIndex(currentIndex);
    }
  };

  useEffect(() => {
    if (bannerWidth <= 0) return;
    const interval = setInterval(() => {
      const nextIndex = (activeBannerIndex + 1) % banners.length;
      transitionToBanner(nextIndex);
    }, 5000);
    return () => clearInterval(interval);
  }, [activeBannerIndex, bannerWidth]);

  // Automatic profile refresh to get latest dynamic data (like all_loans, balances)
  useEffect(() => {
    if (userId) {
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      fetch(`${BASE_URL}/api/user`, { headers })
        .then(res => res.json())
        .then(data => {
          if (data.user) {
            setUserProfile(data.user);
          }
        })
        .catch(err => console.log('Failed to refresh user profile on home screen', err));
    }
  }, [userId, setUserProfile, token]);

  useEffect(() => {
    loadData();
  }, [userId, token]);

  useEffect(() => {
    loadCards();
    const unsubscribe = navigation.addListener('focus', () => {
      loadCards();
    });
    return unsubscribe;
  }, [navigation, userId, token]);

  const loadCards = async () => {
    if (!userId) return;
    try {
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      const res = await fetch(`${BASE_URL}/api/cards`, { headers });
      if (res.ok) {
        const data = await res.json();
        setCards(data.cards || []);
      }
    } catch (err) {
      console.error("Failed to load cards in HomeScreen", err);
    }
  };

  const handleSetPrimary = async (cardId) => {
    const previousCards = [...cards];
    setCards(prevCards => prevCards.map(c => ({
      ...c,
      isPrimary: c.id === cardId
    })));

    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
      };
      const res = await fetch(`${BASE_URL}/api/cards/primary`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ cardId }),
      });
      if (!res.ok) {
        throw new Error('Failed to set primary card');
      }
      loadCards();
    } catch (err) {
      console.error('Error setting primary card in HomeScreen', err);
      setCards(previousCards);
    }
  };

  const loadData = async () => {
    if (!userId) return;
    try {
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      
      // Fetch accounts to get an accountId
      const accRes = await fetch(`${BASE_URL}/api/accounts`, { headers });
      if (!accRes.ok) return;
      const accData = await accRes.json();
      const accounts = accData.accounts || [];
      if (accounts.length === 0) return;
      
      const accountId = accounts[0].id || accounts[0].accountId;

      // Fetch transactions using the retrieved accountId
      const queryParams = new URLSearchParams({
        accountId: String(accountId),
        limit: '5'
      }).toString();
      const res = await fetch(`${BASE_URL}/api/transactions?${queryParams}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setRecentTxns(data.transactions || []);
      }
    } catch (err) {
      console.error("Failed to load transactions", err);
    }
  };

  const navigateFromMenu = (routeName) => {
    const parentNav = typeof navigation?.getParent === 'function' ? navigation.getParent() : null;
    if (parentNav?.navigate) parentNav.navigate(routeName);
    else navigation?.navigate?.(routeName);
  };

  const { width } = useWindowDimensions();
  const isSmallScreen = width < 360;

  // Dynamic dimensions for responsive layout on all phone sizes
  const bankCardWidth = Math.min(320, width * 0.82);
  const actionBtnSize = Math.min(56, (width - spacing.lg * 2 - 20) / 4);

  const totalBalance = userProfile?.balance ?? 0;
  const userName = userProfile?.first_name ?? 'there';
  const initials = userProfile && userProfile.first_name && userProfile.last_name
    ? `${userProfile.first_name[0]}${userProfile.last_name[0]}`.toUpperCase()
    : 'U';

  const formatNumber = (amount, locale = 'en-IN') => {
    try {
      const n = Number(amount || 0);
      return new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(n);
    } catch {
      const n = Number(amount || 0);
      return n.toFixed(2);
    }
  };

  const formatINRNumber = (amount) => formatNumber(amount, 'en-IN');

  const formatCardNumber = (num, isHidden) => {
    if (!num) return "";
    const clean = num.replace(/\s+/g, "");
    if (isHidden) {
      if (clean.length <= 4) return clean;
      const maskedPart = "••••".repeat(Math.ceil((clean.length - 4) / 4));
      const visiblePart = clean.slice(-4);
      const fullMasked = (maskedPart.slice(0, clean.length - 4) + visiblePart);
      return fullMasked.replace(/(.{4})/g, "$1 ").trim();
    } else {
      return clean.replace(/(.{4})/g, "$1 ").trim();
    }
  };

  const getGreetingTime = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Morning';
    if (hour < 17) return 'Afternoon';
    return 'Evening';
  };

  const timeOfDay = getGreetingTime();
  const [greetingText, setGreetingText] = useState(null);

  useEffect(() => {
    if (userId && !hasGreeted && userName !== 'there') {
      setGreetingText(`Good ${timeOfDay}, ${userName}! Welcome back to your home page. Your total balance is ${totalBalance} rupees. What can I help you with today?`);
    } else if (hasGreeted) {
      setGreetingText(null);
    }
  }, [userId, userName, totalBalance, hasGreeted]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('blur', () => {
      if (greetingText) {
        setHasGreeted(true);
      }
    });
    return unsubscribe;
  }, [navigation, greetingText, setHasGreeted]);

  useScreenNarration(greetingText, () => {
    if (greetingText) {
      setHasGreeted(true);
    }
  });

  // Dynamic Savings Goals state
  const [goals, setGoals] = useState([
    { id: '1', title: 'Korea Trip', current: 142500, total: 250000, icon: 'airplane', color: '#429BFB' },
    { id: '2', title: 'Emergency Fund', current: 150000, total: 250000, icon: 'medical-bag', color: '#6F6CF2' },
    { id: '3', title: 'New Car', current: 150000, total: 500000, icon: 'car', color: '#8F55FF' }
  ]);

  // Selected Goal for Details/Edit Modal
  const [selectedGoal, setSelectedGoal] = useState(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [transactionAmount, setTransactionAmount] = useState('');
  
  // Deposit Money Modal States
  const [depositModalVisible, setDepositModalVisible] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState('');
  
  // Create Goal Modal
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalTotal, setNewGoalTotal] = useState('');
  const [newGoalIcon, setNewGoalIcon] = useState('airplane');
  const [newGoalColor, setNewGoalColor] = useState('#429BFB');

  // Edit Goal Modal inline state toggler
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [editGoalTitle, setEditGoalTitle] = useState('');
  const [editGoalTotal, setEditGoalTotal] = useState('');
  const [editGoalIcon, setEditGoalIcon] = useState('airplane');
  const [editGoalColor, setEditGoalColor] = useState('#429BFB');

  const formatLakh = (amount) => {
    const lakhs = amount / 100000;
    return `${lakhs.toFixed(2)}L`;
  };

  const handleAddSavings = () => {
    const amt = parseFloat(transactionAmount);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount to save.');
      return;
    }

    const currentBalance = userProfile?.balance ?? 0;
    if (amt > currentBalance) {
      Alert.alert('Insufficient Balance', 'You do not have enough balance in your account.');
      return;
    }

    // Update goals state
    setGoals(prevGoals =>
      prevGoals.map(g => {
        if (g.id === selectedGoal.id) {
          const updatedCurrent = g.current + amt;
          setSelectedGoal({ ...g, current: updatedCurrent });
          return { ...g, current: updatedCurrent };
        }
        return g;
      })
    );

    // Update user profile balance
    setUserProfile(prev => ({
      ...prev,
      balance: prev.balance - amt
    }));

    setTransactionAmount('');
    Alert.alert('Success', `Saved ₹${amt.toLocaleString('en-IN')} to ${selectedGoal.title}!`);
  };

  const handleWithdrawSavings = () => {
    const amt = parseFloat(transactionAmount);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount to withdraw.');
      return;
    }

    if (amt > selectedGoal.current) {
      Alert.alert('Insufficient Goal Funds', 'You cannot withdraw more than you have saved in this goal.');
      return;
    }

    // Update goals state
    setGoals(prevGoals =>
      prevGoals.map(g => {
        if (g.id === selectedGoal.id) {
          const updatedCurrent = g.current - amt;
          setSelectedGoal({ ...g, current: updatedCurrent });
          return { ...g, current: updatedCurrent };
        }
        return g;
      })
    );

    // Update user profile balance
    setUserProfile(prev => ({
      ...prev,
      balance: prev.balance + amt
    }));

    setTransactionAmount('');
    Alert.alert('Success', `Withdrew ₹${amt.toLocaleString('en-IN')} from ${selectedGoal.title} to your primary balance.`);
  };

  const handleCreateGoal = () => {
    const totalVal = parseFloat(newGoalTotal);
    if (!newGoalTitle.trim()) {
      Alert.alert('Missing Field', 'Please enter a title for the goal.');
      return;
    }
    if (isNaN(totalVal) || totalVal <= 0) {
      Alert.alert('Invalid Target', 'Please enter a valid target amount.');
      return;
    }

    const newGoal = {
      id: String(Date.now()),
      title: newGoalTitle.trim(),
      current: 0,
      total: totalVal,
      icon: newGoalIcon,
      color: newGoalColor
    };

    setGoals([...goals, newGoal]);
    
    // Reset form & close modal
    setNewGoalTitle('');
    setNewGoalTotal('');
    setNewGoalIcon('airplane');
    setNewGoalColor('#429BFB');
    setCreateModalVisible(false);
    Alert.alert('Goal Created', `"${newGoal.title}" has been successfully added to your goals!`);
  };

  const handleSaveEditGoal = () => {
    const totalVal = parseFloat(editGoalTotal);
    if (!editGoalTitle.trim()) {
      Alert.alert('Missing Field', 'Please enter a title for the goal.');
      return;
    }
    if (isNaN(totalVal) || totalVal <= 0) {
      Alert.alert('Invalid Target', 'Please enter a valid target amount.');
      return;
    }

    setGoals(prev => prev.map(g => {
      if (g.id === selectedGoal.id) {
        const updated = {
          ...g,
          title: editGoalTitle.trim(),
          total: totalVal,
          icon: editGoalIcon,
          color: editGoalColor
        };
        setSelectedGoal(updated);
        return updated;
      }
      return g;
    }));

    setIsEditingGoal(false);
    Alert.alert('Goal Updated', 'Your savings goal has been updated.');
  };

  const handleDeleteGoal = () => {
    Alert.alert(
      'Delete Goal',
      `Are you sure you want to delete the "${selectedGoal.title}" savings goal? Any saved funds will be returned to your main balance.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            // Return funds to account balance
            setUserProfile(prev => ({
              ...prev,
              balance: prev.balance + selectedGoal.current
            }));

            // Remove goal
            setGoals(prev => prev.filter(g => g.id !== selectedGoal.id));
            setDetailModalVisible(false);
            setSelectedGoal(null);
            setIsEditingGoal(false);
            Alert.alert('Goal Deleted', `The saved funds of ₹${selectedGoal.current.toLocaleString('en-IN')} have been returned to your account balance.`);
          }
        }
      ]
    );
  };

  const handleDepositMoney = async () => {
    if (!depositAmount || isNaN(Number(depositAmount)) || Number(depositAmount) <= 0) {
      setDepositError('Please enter a valid deposit amount.');
      return;
    }

    setDepositLoading(true);
    setDepositError('');
    try {
      const headers = token ? { 
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      } : { 
        'x-demo-user': String(userId),
        'Content-Type': 'application/json'
      };

      const response = await fetch(`${BASE_URL}/api/user/deposit`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ amount: Number(depositAmount) })
      });

      const data = await response.json();
      if (response.ok) {
        setUserProfile(data.user);
        loadCards();
        setDepositModalVisible(false);
        setDepositAmount('');
        Alert.alert('Success', `Successfully deposited ₹${Number(depositAmount).toLocaleString('en-IN')} to your savings account.`);
      } else {
        setDepositError(data.error || 'Failed to complete deposit.');
      }
    } catch (err) {
      console.error('Deposit Error:', err);
      setDepositError('Network error. Please try again.');
    } finally {
      setDepositLoading(false);
    }
  };

  return (
    <ScreenBackground edges={['top']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity onPress={() => navigation.navigate('Profile')} activeOpacity={0.85}>
              {userProfile?.avatar_url ? (
                <Image
                  source={{ uri: userProfile.avatar_url }}
                  style={styles.avatar}
                />
              ) : (
                <LinearGradient
                  colors={gradients?.secondary || ['#6F6CF2', '#429BFB']}
                  style={[styles.avatar, { justifyContent: 'center', alignItems: 'center' }]}
                >
                  <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>
                    {initials}
                  </Text>
                </LinearGradient>
              )}
            </TouchableOpacity>
            <View style={styles.headerText}>
              <Text style={styles.greeting}>
                Good {timeOfDay}! {userName}
              </Text>
              <Text style={styles.headerSubtitle}>What can I do for you today?</Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.headerAction} onPress={() => setMenuVisible(v => !v)} activeOpacity={0.85}>
              <Ionicons name="options-outline" size={20} color={colors.textPrimary} />
            </TouchableOpacity>

            {menuVisible && (
              <View style={styles.dropdownMenu}>
                <TouchableOpacity
                  style={styles.dropdownItem}
                  activeOpacity={0.85}
                  onPress={() => {
                    setMenuVisible(false);
                    navigateFromMenu('MyWallet');
                  }}
                >
                  <Text style={styles.dropdownItemText}>Your Current Balance</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.dropdownItem}
                  activeOpacity={0.85}
                  onPress={() => {
                    setMenuVisible(false);
                    navigateFromMenu('Performer');
                  }}
                >
                  <Text style={styles.dropdownItemText}>Performer</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* Your Balance Card */}
        <View style={styles.balanceCard}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate('MyWallet')}
            style={{ width: '100%' }}
          >
            <View style={styles.balanceCardHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.balanceCardLabel}>Your Balance</Text>
                <Ionicons name="chevron-forward" size={16} color="#8892A6" style={{ marginLeft: 4 }} />
              </View>
              <TouchableOpacity style={styles.hideBalanceBtn} onPress={(e) => { e.stopPropagation(); setHideBalance(!hideBalance); }}>
                <Ionicons name={hideBalance ? "eye-off" : "eye"} size={14} color="#8892A6" />
                <Text style={styles.hideBalanceText}>{hideBalance ? "Show" : "Hide"}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.balanceCardAmount}>
              <Text style={styles.currencySymbolInr}>₹</Text>
              {hideBalance ? "*******" : formatINRNumber(totalBalance)}
            </Text>
          </TouchableOpacity>

          <View style={styles.actionButtonsRow}>
            <ActionButton icon="send" label="Send" size={actionBtnSize} onPress={() => navigation.navigate('SendOptions')} />
            <ActionButton icon="download" label="Request" size={actionBtnSize} onPress={() => navigation.navigate('RequestMoney')} />
            <ActionButton icon="receipt" label="Pay Bills" size={actionBtnSize} onPress={() => navigation.navigate('PayRecharge')} />
            <ActionButton icon="qr-code" label="Scan" size={actionBtnSize} onPress={() => navigation.navigate('MyQR', { activeTab: 'Scan' })} />
          </View>
        </View>

        {/* My Cards Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>My Cards</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Cards')}>
              <Text style={styles.seeAllText}>See all</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScrollPadding}>
            {cards.map((card, i) => {
              const styleIndex = i % 3;

              if (styleIndex === 0) {
                return (
                  <LinearGradient
                    key={card.id}
                    colors={['#6A52FC', '#429BFB']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.bankCard, { width: bankCardWidth, marginRight: spacing.md }]}
                  >
                    <View style={styles.cardEllipsePurple} pointerEvents="none" />
                    <View style={styles.cardEllipseBlue} pointerEvents="none" />

                    <View style={styles.creditTopRow}>
                      <Text style={styles.creditTitle}>{card.type === 'credit' ? 'Credit card' : 'Debit card'}</Text>
                      {card.isPrimary ? (
                        <View style={styles.primaryPill}>
                          <Image source={require('../../assets/crown.png')} style={styles.primaryIcon} />
                          <Text style={styles.primaryPillText}>Primary</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.setPrimaryContainer}
                          onPress={() => handleSetPrimary(card.id)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="radio-button-off" size={16} color="#FFF" />
                          <Text style={[styles.setPrimaryText, { color: '#FFF' }]}>Set Primary</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <Text style={styles.creditAmount}>
                      <Text style={styles.currencySymbolInr}>₹</Text>
                      {formatINRNumber(card.balance)}
                    </Text>

                    <Text style={styles.creditSubtitle}>
                      {card.linkedAccount}
                    </Text>

                    <View style={styles.creditBottomRow}>
                      <Text style={styles.creditMasked}>{formatCardNumber(card.cardNumber, true)}</Text>
                      <View style={styles.cardDots}>
                        <View style={[styles.dot, { backgroundColor: 'rgba(255,255,255,0.8)' }]} />
                        <View style={[styles.dot, { backgroundColor: 'rgba(255,255,255,0.5)', marginLeft: -8 }]} />
                      </View>
                    </View>
                  </LinearGradient>
                );
              } else if (styleIndex === 1) {
                return (
                  <LinearGradient
                    key={card.id}
                    colors={['#9DE8D7', '#86D7C3']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.bankCard, { width: bankCardWidth, marginRight: spacing.md }]}
                  >
                    <View style={styles.creditTopRow}>
                      <Text style={[styles.creditTitle, { color: '#000' }]}>{card.type === 'credit' ? 'Credit card' : 'Debit card'}</Text>
                      {card.isPrimary ? (
                        <View style={[styles.primaryPill, { backgroundColor: 'rgba(0,0,0,0.1)' }]}>
                          <Image source={require('../../assets/crown.png')} style={[styles.primaryIcon, { tintColor: '#000' }]} />
                          <Text style={[styles.primaryPillText, { color: '#000' }]}>Primary</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.setPrimaryContainer}
                          onPress={() => handleSetPrimary(card.id)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="radio-button-off" size={16} color="#000" />
                          <Text style={styles.setPrimaryText}>Set Primary</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <Text style={[styles.creditAmount, { color: '#000', textShadowColor: 'transparent' }]}>
                      <Text style={[styles.currencySymbolInr, { color: '#000' }]}>₹</Text>
                      {formatINRNumber(card.balance)}
                    </Text>

                    <Text style={[styles.creditSubtitle, { color: 'rgba(0,0,0,0.7)' }]}>
                      {card.linkedAccount}
                    </Text>

                    <View style={styles.creditBottomRow}>
                      <Text style={[styles.creditMasked, { color: 'rgba(0,0,0,0.7)' }]}>{formatCardNumber(card.cardNumber, true)}</Text>
                      <View style={styles.cardDots}>
                        <View style={[styles.dot, { backgroundColor: 'rgba(0,0,0,0.5)' }]} />
                        <View style={[styles.dot, { backgroundColor: 'rgba(0,0,0,0.3)', marginLeft: -8 }]} />
                      </View>
                    </View>
                  </LinearGradient>
                );
              } else {
                return (
                  <View key={card.id} style={[styles.bankCard, { width: bankCardWidth, backgroundColor: '#F0F0F0', marginRight: spacing.md }]}>
                    <View style={[styles.cardEllipsePurple, { backgroundColor: '#D9D9D9', opacity: 1, right: -50, bottom: -120 }]} pointerEvents="none" />
                    <View style={[styles.cardEllipseBlue, { backgroundColor: '#E5E5E5', opacity: 1, right: -120, bottom: -80 }]} pointerEvents="none" />

                    <View style={styles.creditTopRow}>
                      <Text style={[styles.creditTitle, { color: '#000' }]}>{card.type === 'credit' ? 'Credit card' : 'Debit card'}</Text>
                      {card.isPrimary ? (
                        <View style={[styles.primaryPill, { backgroundColor: 'rgba(0,0,0,0.05)' }]}>
                          <Image source={require('../../assets/crown.png')} style={[styles.primaryIcon, { tintColor: '#000' }]} />
                          <Text style={[styles.primaryPillText, { color: '#000' }]}>Primary</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.setPrimaryContainer}
                          onPress={() => handleSetPrimary(card.id)}
                          activeOpacity={0.8}
                        >
                          <Ionicons name="radio-button-off" size={16} color="#000" />
                          <Text style={styles.setPrimaryText}>Set Primary</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <Text style={[styles.creditAmount, { color: '#000', textShadowColor: 'transparent' }]}>
                      <Text style={[styles.currencySymbolInr, { color: '#000' }]}>₹</Text>
                      {formatINRNumber(card.balance)}
                    </Text>

                    <Text style={[styles.creditSubtitle, { color: 'rgba(0,0,0,0.7)' }]}>
                      {card.linkedAccount}
                    </Text>

                    <View style={styles.creditBottomRow}>
                      <Text style={[styles.creditMasked, { color: 'rgba(0,0,0,0.7)' }]}>{formatCardNumber(card.cardNumber, true)}</Text>
                      <View style={styles.cardDots}>
                        <View style={[styles.dot, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
                        <View style={[styles.dot, { backgroundColor: 'rgba(0,0,0,0.1)', marginLeft: -8 }]} pointerEvents="none" />
                      </View>
                    </View>
                  </View>
                );
              }
            })}

            {/* Add Card Button */}
            <TouchableOpacity
              style={styles.addCardButton}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Cards')}
            >
              <Ionicons name="add" size={32} color="#FFFFFF" />
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Services Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Services</Text>
          <View style={styles.servicesGrid}>
            <ServiceTile icon="phone-portrait-outline" label="Recharge" onPress={() => navigation.navigate('MobileRecharge')} />
            <ServiceTile icon="trending-up-outline" label="Invest" onPress={() => navigation.navigate('InvestmentsHub', { initialTab: 'stocks' })} />
            <ServiceTile icon="business-outline" label="Loan" onPress={() => navigation.navigate('ApplyLoan')} />
            <ServiceTile icon="shield-checkmark-outline" label="Insurance" onPress={() => navigation.navigate('Insurance')} />
            <ServiceTile icon="card-outline" label="Credit Card" onPress={() => navigation.navigate('Cards')} />
            <ServiceTile icon="piggy-bank-outline" iconType="material" label="Mutual Fund" onPress={() => navigation.navigate('InvestmentsHub', { initialTab: 'funds' })} />
            <ServiceTile icon="document-text-outline" label="Statements" onPress={() => navigation.navigate('Statements')} />
            <ServiceTile icon="wallet-outline" label="Deposit" onPress={() => {
              setDepositError('');
              setDepositAmount('');
              setDepositModalVisible(true);
            }} />
          </View>
        </View>

        {/* Offers for you Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Offers for you</Text>
          <View style={styles.offerBanner}>
            <View onLayout={onBannerLayout} style={{ width: '100%' }}>
              {bannerWidth > 0 && (
                <ScrollView
                  ref={scrollViewRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                  decelerationRate="fast"
                  snapToInterval={bannerWidth}
                  snapToAlignment="center"
                >
                  {banners.map((banner, index) => (
                    <View key={index} style={{ width: bannerWidth, paddingHorizontal: 4 }}>
                      <LinearGradient
                        colors={banner.gradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.offerBannerGradient}
                      >
                        <View style={styles.offerBannerContent}>
                          <Text style={styles.offerBannerTitle}>{banner.title}</Text>
                          <Text style={styles.offerBannerSubtitle}>
                            {banner.subtitle}
                          </Text>
                          <Text style={styles.offerBannerDesc}>
                            {banner.desc}
                          </Text>

                          <View style={styles.offerBannerBadges}>
                            {banner.badges.map((badge, idx) => (
                              <View key={idx} style={styles.offerBadge}>
                                {badge.iconType === 'material' ? (
                                  <MaterialCommunityIcons name={badge.icon} size={10} color={badge.color} />
                                ) : (
                                  <Ionicons name={badge.icon} size={10} color={badge.color} />
                                )}
                                <Text style={styles.offerBadgeText}>{badge.text}</Text>
                              </View>
                            ))}
                          </View>

                          <TouchableOpacity 
                            style={styles.applyNowBtn}
                            onPress={banner.onPress}
                          >
                            <Text style={styles.applyNowText}>Apply Now</Text>
                            <Ionicons name="arrow-forward" size={12} color="#FFF" />
                          </TouchableOpacity>
                        </View>
                        <View style={styles.offerIllustrationContainer}>
                          <Image 
                            source={banner.illustration} 
                            style={{ width: 80, height: 80, opacity: 0.5 }} 
                            resizeMode="contain" 
                          />
                        </View>
                      </LinearGradient>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
            <View style={styles.paginationDots}>
              {banners.map((_, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => handleDotPress(idx)}
                  style={[
                    styles.pageDot, 
                    activeBannerIndex === idx ? styles.pageDotActive : null
                  ]}
                />
              ))}
            </View>
          </View>
        </View>

        {/* AI Voice Banner */}
        <View style={styles.voiceCta}>
          <View style={styles.voiceCtaGradient}>
            <Image
              source={require('../../assets/Rectangle 126.png')}
              style={styles.voiceNoiseBg}
              resizeMode="cover"
            />
            <View style={styles.voiceTextWrap}>
              <Text
                style={styles.voiceTitle}
                numberOfLines={2}
                allowFontScaling={false}
              >
                Activate your AI-powered banking — just speak.
              </Text>
              <TouchableOpacity
                style={styles.startTalkingButton}
                activeOpacity={0.9}
                onPress={() => navigation.navigate('Chat')}
              >
                <Text style={styles.startTalkingText}>Start Talking</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.voiceIllustration}>
              <Image source={require('../../assets/girl.png')} style={styles.voiceIllustrationImg} />
            </View>
          </View>
        </View>

        {/* Savings Goals Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Savings Goals</Text>
            <TouchableOpacity onPress={() => setCreateModalVisible(true)}>
              <Text style={styles.addGoalBtnText}>+ Add Goal</Text>
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScrollPadding}>
            {goals.map((goal) => {
              const percentage = goal.total > 0 ? Math.round((goal.current / goal.total) * 100) : 0;
              return (
                <TouchableOpacity 
                  key={goal.id} 
                  style={[styles.goalCard, { marginRight: spacing.md }]}
                  onPress={() => {
                    setSelectedGoal(goal);
                    setEditGoalTitle(goal.title);
                    setEditGoalTotal(String(goal.total));
                    setEditGoalIcon(goal.icon);
                    setEditGoalColor(goal.color);
                    setIsEditingGoal(false);
                    setDetailModalVisible(true);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={styles.goalHeader}>
                    <View style={[styles.goalIconWrap, { backgroundColor: goal.color }]}>
                      <MaterialCommunityIcons name={goal.icon} size={18} color="#FFF" />
                    </View>
                    <Text style={styles.goalPercentage}>{percentage}%</Text>
                  </View>
                  <Text style={styles.goalTitle}>{goal.title}</Text>
                  <Text style={styles.goalAmounts}>{formatLakh(goal.current)} of {formatLakh(goal.total)}</Text>
                  <View style={styles.progressBarBg}>
                    <View style={[styles.progressBarFill, { backgroundColor: goal.color, width: `${Math.min(percentage, 100)}%` }]} />
                  </View>
                </TouchableOpacity>
              );
            })}
            
            <TouchableOpacity 
              style={[styles.goalCard, styles.goalCardAdd, { marginRight: spacing.md }]}
              onPress={() => setCreateModalVisible(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={24} color="#8F55FF" />
              <Text style={styles.goalCardAddText}>Create Goal</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Recent Activities */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Recent Activities</Text>
            <TouchableOpacity>
              <Text style={styles.seeAllText}>See All</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.activitiesList}>
            {recentTxns.length > 0 ? (
              recentTxns.map((txn, index) => {
                let icon = 'swap-horizontal';
                let iconColor = '#8F55FF';
                let bgColor = 'rgba(143, 85, 255, 0.15)';
                let amountColor = txn.type === 'credit' ? '#10B981' : '#FFF';
                let amountPrefix = txn.type === 'credit' ? '+ ' : '- ';

                if (txn.category === 'Food') {
                   icon = 'restaurant';
                   iconColor = '#000';
                   bgColor = '#2DD4BF';
                } else if (txn.category === 'Shopping') {
                   icon = 'cart';
                   iconColor = '#000';
                   bgColor = '#E5E7EB';
                } else if (txn.category === 'Bills') {
                   icon = 'document-text';
                   iconColor = '#9CA3AF';
                   bgColor = 'rgba(156, 163, 175, 0.2)';
                } else if (txn.type === 'credit') {
                   icon = 'briefcase';
                   iconColor = '#10B981';
                   bgColor = 'rgba(16, 185, 129, 0.15)';
                }

                const d = new Date(txn.date);
                const dateStr = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

                return (
                  <ActivityItem
                    key={txn.id || index}
                    icon={icon}
                    title={txn.description || 'Transaction'}
                    subtitle={`${txn.category || 'Transfer'} . ${dateStr}, ${timeStr}`}
                    amount={`${amountPrefix}₹${formatINRNumber(txn.amount)}`}
                    amountColor={amountColor}
                    iconColor={iconColor}
                    bgColor={bgColor}
                  />
                );
              })
            ) : (
              <Text style={{color: '#8892A6', textAlign: 'center', marginVertical: 20}}>No recent activities.</Text>
            )}
          </View>
        </View>

      </ScrollView>

      {/* Detail & Edit Saving Goal Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={detailModalVisible}
        onRequestClose={() => setDetailModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            {selectedGoal && (
              <>
                <View style={styles.modalHeaderRow}>
                  <Text style={styles.modalHeaderTitle}>
                    {isEditingGoal ? 'Edit Goal' : 'Savings Goal'}
                  </Text>
                  <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                    <Ionicons name="close" size={24} color="#FFF" />
                  </TouchableOpacity>
                </View>

                {!isEditingGoal ? (
                  // Detail View
                  <View style={styles.goalDetailBody}>
                    <View style={styles.goalDetailHeader}>
                      <View style={[styles.goalDetailIconWrap, { backgroundColor: selectedGoal.color }]}>
                        <MaterialCommunityIcons name={selectedGoal.icon} size={28} color="#FFF" />
                      </View>
                      <View style={{ marginLeft: 16, flex: 1 }}>
                        <Text style={styles.goalDetailTitle}>{selectedGoal.title}</Text>
                        <Text style={styles.goalDetailAmounts}>
                          {formatLakh(selectedGoal.current)} of {formatLakh(selectedGoal.total)} saved
                        </Text>
                      </View>
                    </View>

                    {/* Progress Bar & Percentage */}
                    <View style={styles.goalDetailProgressContainer}>
                      <View style={styles.goalDetailProgressBarBg}>
                        <View 
                          style={[
                            styles.goalDetailProgressBarFill, 
                            { 
                              backgroundColor: selectedGoal.color, 
                              width: `${Math.min(selectedGoal.total > 0 ? Math.round((selectedGoal.current / selectedGoal.total) * 100) : 0, 100)}%` 
                            }
                          ]} 
                        />
                      </View>
                      <Text style={[styles.goalDetailPercentageText, { color: selectedGoal.color }]}>
                        {selectedGoal.total > 0 ? Math.round((selectedGoal.current / selectedGoal.total) * 100) : 0}% Complete
                      </Text>
                    </View>

                    {/* Transaction Forms: Add/Withdraw */}
                    <View style={styles.transactionSection}>
                      <Text style={styles.inputLabel}>Manage Funds</Text>
                      <TextInput
                        style={styles.modalInput}
                        placeholder="Enter amount (e.g. 5000)"
                        placeholderTextColor="#55627A"
                        keyboardType="numeric"
                        value={transactionAmount}
                        onChangeText={setTransactionAmount}
                      />
                      <View style={styles.modalBtnGroup}>
                        <TouchableOpacity 
                          style={[styles.modalActionBtn, { backgroundColor: selectedGoal.color }]} 
                          onPress={handleAddSavings}
                        >
                          <Ionicons name="add" size={16} color="#FFF" style={{ marginRight: 4 }} />
                          <Text style={styles.modalActionBtnText}>Add Funds</Text>
                        </TouchableOpacity>
                        <TouchableOpacity 
                          style={[styles.modalActionBtn, styles.modalWithdrawBtn]} 
                          onPress={handleWithdrawSavings}
                        >
                          <Ionicons name="remove" size={16} color="#FFF" style={{ marginRight: 4 }} />
                          <Text style={styles.modalActionBtnText}>Withdraw</Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.balanceHint}>
                        Available Balance: ₹{userProfile?.balance?.toLocaleString('en-IN') ?? '0'}
                      </Text>
                    </View>

                    {/* Footer Controls (Edit / Delete) */}
                    <View style={styles.footerControlsRow}>
                      <TouchableOpacity 
                        style={styles.editGoalBtn} 
                        onPress={() => {
                          setIsEditingGoal(true);
                        }}
                      >
                        <Ionicons name="pencil" size={14} color="#FFF" />
                        <Text style={styles.editGoalBtnText}>Edit Goal</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={styles.deleteGoalBtn} 
                        onPress={handleDeleteGoal}
                      >
                        <Ionicons name="trash" size={14} color="#EF4444" style={{ marginRight: 4 }} />
                        <Text style={styles.deleteGoalBtnText}>Delete Goal</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  // Edit View
                  <ScrollView style={styles.editGoalBody}>
                    <Text style={styles.inputLabel}>Goal Name</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="e.g. Europe Trip"
                      placeholderTextColor="#55627A"
                      value={editGoalTitle}
                      onChangeText={setEditGoalTitle}
                    />

                    <Text style={styles.inputLabel}>Target Amount (in ₹)</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="e.g. 250000"
                      placeholderTextColor="#55627A"
                      keyboardType="numeric"
                      value={editGoalTotal}
                      onChangeText={setEditGoalTotal}
                    />

                    <Text style={styles.inputLabel}>Select Icon</Text>
                    <View style={styles.pillsContainer}>
                      {['airplane', 'car', 'medical-bag', 'home', 'laptop', 'gift', 'shield', 'school'].map((icon) => (
                        <TouchableOpacity
                          key={icon}
                          style={[
                            styles.iconPill,
                            editGoalIcon === icon ? styles.pillSelected : null,
                            editGoalIcon === icon ? { borderColor: editGoalColor } : null
                          ]}
                          onPress={() => setEditGoalIcon(icon)}
                        >
                          <MaterialCommunityIcons 
                            name={icon} 
                            size={18} 
                            color={editGoalIcon === icon ? editGoalColor : '#8892A6'} 
                          />
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.inputLabel}>Theme Color</Text>
                    <View style={styles.colorsContainer}>
                      {['#429BFB', '#6F6CF2', '#8F55FF', '#10B981', '#FF8F00', '#EF4444'].map((color) => (
                        <TouchableOpacity
                          key={color}
                          style={[
                            styles.colorDot,
                            { backgroundColor: color },
                            editGoalColor === color ? styles.colorDotSelected : null
                          ]}
                          onPress={() => setEditGoalColor(color)}
                        />
                      ))}
                    </View>

                    <View style={styles.modalBtnGroup}>
                      <TouchableOpacity 
                        style={[styles.modalActionBtn, { backgroundColor: '#10B981' }]} 
                        onPress={handleSaveEditGoal}
                      >
                        <Text style={styles.modalActionBtnText}>Save Changes</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={[styles.modalActionBtn, styles.modalWithdrawBtn]} 
                        onPress={() => setIsEditingGoal(false)}
                      >
                        <Text style={styles.modalActionBtnText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  </ScrollView>
                )}
              </>
            )}
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Create Saving Goal Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={createModalVisible}
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Create New Goal</Text>
              <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.editGoalBody}>
              <Text style={styles.inputLabel}>Goal Name</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Emergency Fund"
                placeholderTextColor="#55627A"
                value={newGoalTitle}
                onChangeText={setNewGoalTitle}
              />

              <Text style={styles.inputLabel}>Target Amount (in ₹)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. 500000"
                placeholderTextColor="#55627A"
                keyboardType="numeric"
                value={newGoalTotal}
                onChangeText={setNewGoalTotal}
              />

              <Text style={styles.inputLabel}>Select Icon</Text>
              <View style={styles.pillsContainer}>
                {['airplane', 'car', 'medical-bag', 'home', 'laptop', 'gift', 'shield', 'school'].map((icon) => (
                  <TouchableOpacity
                    key={icon}
                    style={[
                      styles.iconPill,
                      newGoalIcon === icon ? styles.pillSelected : null,
                      newGoalIcon === icon ? { borderColor: newGoalColor } : null
                    ]}
                    onPress={() => setNewGoalIcon(icon)}
                  >
                    <MaterialCommunityIcons 
                      name={icon} 
                      size={18} 
                      color={newGoalIcon === icon ? newGoalColor : '#8892A6'} 
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Theme Color</Text>
              <View style={styles.colorsContainer}>
                {['#429BFB', '#6F6CF2', '#8F55FF', '#10B981', '#FF8F00', '#EF4444'].map((color) => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      styles.colorDot,
                      { backgroundColor: color },
                      newGoalColor === color ? styles.colorDotSelected : null
                    ]}
                    onPress={() => setNewGoalColor(color)}
                  />
                ))}
              </View>

              <View style={styles.modalBtnGroup}>
                <TouchableOpacity 
                  style={[styles.modalActionBtn, { backgroundColor: newGoalColor }]} 
                  onPress={handleCreateGoal}
                >
                  <Text style={styles.modalActionBtnText}>Create Goal</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.modalActionBtn, styles.modalWithdrawBtn]} 
                  onPress={() => setCreateModalVisible(false)}
                >
                  <Text style={styles.modalActionBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Deposit Money Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={depositModalVisible}
        onRequestClose={() => setDepositModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Deposit Funds</Text>
              <TouchableOpacity onPress={() => setDepositModalVisible(false)}>
                <Ionicons name="close" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.modalHelpText}>
                Add money to your Primary Savings Account. You can load funds via card, net banking, or UPI.
              </Text>

              {/* Current Account Details */}
              <View style={styles.depositBalanceCard}>
                <Text style={styles.depositBalanceLabel}>Primary Savings Account Balance</Text>
                <Text style={styles.depositBalanceValue}>₹{totalBalance.toLocaleString('en-IN')}</Text>
              </View>

              <Text style={styles.inputLabel}>Deposit Amount (₹)</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Enter amount (e.g. ₹5,000)"
                placeholderTextColor="#8892A6"
                keyboardType="numeric"
                value={depositAmount}
                onChangeText={(v) => { setDepositAmount(v); setDepositError(''); }}
              />

              {/* Quick Amount Suggestion Badges */}
              <View style={styles.quickSelectRow}>
                {['1000', '5000', '10000', '25000'].map((amt) => (
                  <TouchableOpacity
                    key={amt}
                    style={styles.quickAmtBadge}
                    onPress={() => { setDepositAmount(amt); setDepositError(''); }}
                  >
                    <Text style={styles.quickAmtText}>+ ₹{Number(amt).toLocaleString('en-IN')}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Error display */}
              {!!depositError && (
                <View style={styles.goalErrorRow}>
                  <Ionicons name="alert-circle-outline" size={14} color="#EF4444" />
                  <Text style={styles.goalErrorText}>{depositError}</Text>
                </View>
              )}

              {/* Action Buttons */}
              <View style={styles.modalBtnGroup}>
                <TouchableOpacity 
                  style={[styles.modalActionBtn, { backgroundColor: '#6A52FC' }]} 
                  onPress={handleDepositMoney}
                  disabled={depositLoading}
                >
                  {depositLoading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={styles.modalActionBtnText}>Confirm Deposit</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.modalActionBtn, styles.modalWithdrawBtn]} 
                  onPress={() => setDepositModalVisible(false)}
                  disabled={depositLoading}
                >
                  <Text style={styles.modalActionBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenBackground>
  );
};

const ActionButton = ({ icon, label, onPress, size = 56 }) => {
  const iconSize = size * 0.75; // The inner circle size
  return (
    <TouchableOpacity style={styles.actionButtonContainer} activeOpacity={0.8} onPress={onPress}>
      <LinearGradient
        colors={['#6A52FC', '#429BFB']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.actionButtonIconWrap, { width: iconSize, height: iconSize, borderRadius: iconSize / 2 }]}
      >
        <Ionicons name={icon} size={iconSize * 0.55} color="#FFFFFF" />
      </LinearGradient>
      <Text style={styles.actionButtonLabel}>{label}</Text>
    </TouchableOpacity>
  );
};

const ServiceTile = ({ icon, label, iconType = "ionicon", onPress }) => (
  <TouchableOpacity style={styles.serviceTile} activeOpacity={0.8} onPress={onPress}>
    <LinearGradient
      colors={['#6A52FC', '#429BFB']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.serviceIconWrap}
    >
      {iconType === 'material' ? (
        <MaterialCommunityIcons name={icon} size={22} color="#FFFFFF" />
      ) : (
        <Ionicons name={icon} size={22} color="#FFFFFF" />
      )}
    </LinearGradient>
    <Text style={styles.serviceLabel}>{label}</Text>
  </TouchableOpacity>
);

const ActivityItem = ({ icon, initial, title, subtitle, amount, amountColor, iconColor, bgColor }) => (
  <TouchableOpacity style={styles.activityItem} activeOpacity={0.8}>
    <View style={[styles.activityIconWrap, { backgroundColor: bgColor }]}>
      {initial ? (
        <Text style={[styles.activityInitial, { color: iconColor }]}>{initial}</Text>
      ) : (
        <Ionicons name={icon} size={20} color={iconColor} />
      )}
    </View>
    <View style={styles.activityInfo}>
      <Text style={styles.activityTitle}>{title}</Text>
      <Text style={styles.activitySubtitle}>{subtitle}</Text>
    </View>
    <View style={styles.activityRight}>
      <Text style={[styles.activityAmount, { color: amountColor }]}>{amount}</Text>
      <Text style={styles.activityTime}>{subtitle.split('. ')[1]?.split(', ')[0] || "10:20AM"}</Text>
    </View>
    <Ionicons name="chevron-forward" size={16} color="#8892A6" style={{ marginLeft: 8 }} />
  </TouchableOpacity>
);


const getStyles = () => StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 120, // Extra padding for bottom nav
    minWidth: '100%',
  },
  currencySymbolInr: {
    fontFamily: Platform.select({
      ios: 'System',
      android: 'sans-serif',
      web: 'system-ui',
      default: undefined,
    }),
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 10,
    zIndex: 100,
    elevation: 100,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: '#429BFB', // slight blue border matches design
  },
  headerText: {
    marginLeft: spacing.md,
    flex: 1,
  },
  greeting: {
    fontSize: 14,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
  },
  headerSubtitle: {
    fontSize: 15,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
    marginTop: 2,
  },
  headerAction: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    position: 'relative',
    alignItems: 'flex-end',
    zIndex: 200,
    elevation: 200,
  },
  dropdownMenu: {
    position: 'absolute',
    top: 50,
    right: 0,
    zIndex: 300,
    backgroundColor: colors.surface,
    borderRadius: 10,
    width: 150,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 300,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dropdownItem: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  dropdownItemText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    fontSize: 14,
  },

  // Balance Card
  balanceCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface, // theme-dependent background
    borderRadius: 24,
    padding: 20,
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.medium,
  },
  balanceCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceCardLabel: {
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
  },
  hideBalanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: global.isDarkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  hideBalanceText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginLeft: 4,
    fontFamily: 'Poppins',
  },
  balanceCardAmount: {
    fontSize: 32,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
    marginTop: 8,
    marginBottom: 20,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actionButtonContainer: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    marginHorizontal: 4,
  },
  actionButtonIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  actionButtonLabel: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins',
  },

  // Sections
  section: {
    marginTop: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
    paddingHorizontal: spacing.lg,
    marginBottom: 12,
  },
  seeAllText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
  },
  horizontalScrollPadding: {
    paddingHorizontal: spacing.lg,
  },

  // Bank Cards
  bankCard: {
    height: 180,
    borderRadius: 20,
    padding: 20,
    overflow: 'hidden',
  },
  creditTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  creditTitle: {
    fontSize: 15,
    color: colors.textPrimary,
    fontFamily: 'Poppins',
  },
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.borderLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  primaryIcon: {
    width: 14,
    height: 14,
    marginRight: 4,
  },
  primaryPillText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  setPrimaryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  setPrimaryText: {
    color: '#000',
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    marginLeft: 4,
  },
  creditAmount: {
    fontSize: 28,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
    marginTop: 16,
    textShadowColor: 'rgba(0, 0, 0, 0.15)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  creditSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    fontFamily: 'Poppins',
    marginTop: 4,
  },
  creditBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 'auto',
  },
  creditMasked: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    fontFamily: 'Poppins',
  },
  cardDots: {
    flexDirection: 'row',
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  cardEllipseBlue: {
    position: 'absolute',
    right: -100,
    bottom: -50,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: '#429BFB',
    opacity: 0.8,
  },
  cardEllipsePurple: {
    position: 'absolute',
    right: 20,
    bottom: -150,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: '#8F55FF',
    opacity: 0.5,
  },
  addCardButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginLeft: 8,
    marginRight: spacing.lg,
  },

  // Services Grid
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    justifyContent: 'space-between',
  },
  serviceTile: {
    width: '23%',
    alignItems: 'center',
    marginBottom: 20,
    paddingVertical: 4,
  },
  serviceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#429BFB', // Theme solid blue color
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  serviceLabel: {
    fontSize: 11,
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    textAlign: 'center',
  },

  // Offer Banner
  offerBanner: {
    paddingHorizontal: spacing.lg,
  },
  offerBannerGradient: {
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 140,
  },
  offerBannerContent: {
    flex: 1,
    paddingRight: 10,
  },
  offerBannerTitle: {
    fontSize: 14,
    fontFamily: 'Poppins-Bold',
    color: '#111827',
  },
  offerBannerSubtitle: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: '#111827',
    marginBottom: 6,
  },
  offerBannerDesc: {
    fontSize: 10,
    fontFamily: 'Poppins',
    color: '#4B5563',
    lineHeight: 14,
    marginBottom: 10,
  },
  offerBannerBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  offerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  offerBadgeText: {
    fontSize: 8,
    fontFamily: 'Poppins-Medium',
    color: '#374151',
    marginLeft: 2,
  },
  applyNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6A52FC',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  applyNowText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    marginRight: 4,
  },
  offerIllustrationContainer: {
    width: 90,
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paginationDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 12,
  },
  pageDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#3E3E5A',
    marginHorizontal: 4,
  },
  pageDotActive: {
    backgroundColor: '#8F55FF',
    width: 16,
  },

  // Voice CTA
  voiceCta: {
    marginTop: 24,
    paddingHorizontal: spacing.lg,
  },
  voiceCtaGradient: {
    position: 'relative',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#526685', // Base color behind noise
    minHeight: 110,
    // removed overflow: hidden so avatar can pop out
  },
  voiceNoiseBg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    opacity: 0.6,
    borderRadius: 20,
  },
  voiceTextWrap: {
    flex: 1,
    paddingRight: 100, // Space for illustration
  },
  voiceTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: '#FFF',
    lineHeight: 20,
  },
  startTalkingButton: {
    marginTop: 12,
    alignSelf: 'flex-start',
    backgroundColor: '#FFF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  startTalkingText: {
    color: '#000',
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
  },
  voiceIllustration: {
    position: 'absolute',
    right: -10,
    bottom: 0,
    width: 130,
    height: 145, // Taller than banner so she pops out top
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 10,
  },
  voiceIllustrationImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },

  // Savings Goals
  goalCard: {
    width: 160,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  goalIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalPercentage: {
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: '#429BFB',
  },
  goalTitle: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  goalAmounts: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    marginTop: 4,
    marginBottom: 12,
  },
  progressBarBg: {
    height: 4,
    backgroundColor: colors.border,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },

  // Recent Activities
  activitiesList: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 20,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  activityIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  activityInitial: {
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  activityInfo: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  activitySubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  activityRight: {
    alignItems: 'flex-end',
  },
  activityAmount: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  activityTime: {
    fontSize: 10,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    marginTop: 2,
  },

  // Savings Goals Actions Styles
  addGoalBtnText: {
    color: '#8F55FF',
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    paddingHorizontal: spacing.lg,
  },
  goalCardAdd: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: '#3E3E5A',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    width: 160,
    borderRadius: 16,
  },
  goalCardAddText: {
    color: '#8F55FF',
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    marginTop: 8,
  },

  // Modal Styling
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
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
  modalHeaderTitle: {
    fontSize: 18,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  goalDetailBody: {
    width: '100%',
  },
  goalDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  goalDetailIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalDetailTitle: {
    fontSize: 18,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  goalDetailAmounts: {
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: 'Poppins-Medium',
    marginTop: 4,
  },
  goalDetailProgressContainer: {
    marginBottom: 24,
  },
  goalDetailProgressBarBg: {
    height: 8,
    backgroundColor: colors.border,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  goalDetailProgressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  goalDetailPercentageText: {
    fontSize: 13,
    fontFamily: 'Poppins-Bold',
    textAlign: 'right',
  },
  transactionSection: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  modalInput: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.textPrimary,
    fontFamily: 'Poppins-Medium',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalBtnGroup: {
    flexDirection: 'row',
    gap: 12,
  },
  modalActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  modalActionBtnText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
  },
  modalWithdrawBtn: {
    backgroundColor: '#3E3E5A',
  },
  balanceHint: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    marginTop: 12,
    textAlign: 'center',
  },
  footerControlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingTop: 16,
  },
  editGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6F6CF2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  editGoalBtnText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    marginLeft: 6,
  },
  deleteGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  deleteGoalBtnText: {
    color: '#EF4444',
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    marginLeft: 6,
  },
  editGoalBody: {
    maxHeight: 400,
  },
  pillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  iconPill: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillSelected: {
    backgroundColor: global.isDarkMode ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)',
  },
  colorsContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },
  colorDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderColor: colors.textPrimary,
  },
  depositBalanceCard: {
    backgroundColor: colors.border,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
    marginTop: 10,
  },
  depositBalanceLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  depositBalanceValue: {
    color: colors.textPrimary,
    fontSize: 20,
    fontFamily: 'Poppins-Bold',
  },
  quickSelectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    marginBottom: 20,
    gap: 8,
    flexWrap: 'wrap',
  },
  quickAmtBadge: {
    backgroundColor: 'rgba(106, 82, 252, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(106, 82, 252, 0.2)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAmtText: {
    color: '#A582F7',
    fontSize: 12,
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
