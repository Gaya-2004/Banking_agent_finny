import React, { useState, useEffect } from 'react';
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
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { getUserAccounts } from '../api/backendClient';
import useScreenNarration from '../hooks/useScreenNarration';

const { width } = Dimensions.get('window');

const INITIAL_POLICIES = [
  { id: 'pol_1', name: 'HDFC Ergo Health Protection', type: 'Health', premium: 8450, dueDays: 12, policyId: 'HE-90812', cover: 1000000, status: 'Active' },
  { id: 'pol_2', name: 'ICICI Prudential Life Shield', type: 'Life', premium: 12000, dueDays: 28, policyId: 'IP-77312', cover: 1500000, status: 'Active' },
];

const EXPLORE_PRODUCTS = [
  { id: 'prod_1', name: 'Aditya Birla Wellness Plan', type: 'Health', cover: 1000000, startPrice: 350, description: 'Cashless treatments at 10,000+ network hospitals.' },
  { id: 'prod_2', name: 'Tata AIA Life Term Cover', type: 'Life', cover: 10000000, startPrice: 520, description: 'Secure your family\'s future with ₹1 Cr terminal benefit.' },
  { id: 'prod_3', name: 'Bajaj Allianz Motor Protect', type: 'Motor', cover: 500000, startPrice: 280, description: 'Zero depreciation bumper-to-bumper car protection.' },
];

export default function InsuranceScreen() {
  const navigation = useNavigation();
  const { userId, token, userProfile, setUserProfile } = useUser();

  // State variables
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [policies, setPolicies] = useState(INITIAL_POLICIES);

  // Pay Modal States
  const [payModalVisible, setPayModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null); // policy or product
  const [payAmount, setPayAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Screen audio narration
  useScreenNarration("Welcome to the Insurance Hub! Here you can easily manage your active policies, track upcoming premium payments, and explore new coverage options.");

  // Fetch user accounts
  useEffect(() => {
    const loadAccounts = async () => {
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
        console.log('Failed to fetch accounts in insurance:', err);
        const mockAccounts = [
          { id: 'acc_1', name: 'PRIMARY SAVINGS - 6788', balance: 623074, accountId: 'ACC000001' },
          { id: 'acc_1_2', name: 'CURRENT ACCOUNT - 1234', balance: 120000, accountId: 'ACC000002' }
        ];
        setAccounts(mockAccounts);
        setSelectedAccount(mockAccounts[0]);
      } finally {
        setLoading(false);
      }
    };
    loadAccounts();
  }, [userId, token]);

  const handleOpenPayModal = (item, isRenewal) => {
    setSelectedItem({ ...item, isRenewal });
    setPayAmount(String(isRenewal ? item.premium : item.startPrice));
    setErrorMsg('');
    setSuccessMsg('');
    setPayModalVisible(true);
  };

  const handleConfirmPayment = async () => {
    if (!selectedItem) return;
    setErrorMsg('');
    setSuccessMsg('');

    const amt = Number(payAmount);
    if (isNaN(amt) || amt <= 0) {
      setErrorMsg('Please enter a valid payment amount.');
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

      // Call premium payment / pay-bill backend
      const response = await fetch(`${BASE_URL}/api/pay-bill`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          accountId: selectedAccount.accountId || selectedAccount.id,
          billerName: 'INSURANCE',
          consumerId: selectedItem.policyId || selectedItem.name,
          amount: amt
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to process payment.');
      }

      setSuccessMsg(`Successfully paid ₹${amt.toLocaleString('en-IN')} for ${selectedItem.name}!`);

      // Update user context profile balance
      if (userProfile) {
        setUserProfile(prev => ({
          ...prev,
          balance: prev.balance - amt
        }));
      }

      // Update local state policies / renewal list
      if (selectedItem.isRenewal) {
        setPolicies(prevPolicies => prevPolicies.map(p => {
          if (p.id === selectedItem.id) {
            return { ...p, status: 'Paid', dueDays: 0 };
          }
          return p;
        }));
      } else {
        // Add new policy to active policies list
        const newPolicy = {
          id: `pol_${Date.now()}`,
          name: selectedItem.name,
          type: selectedItem.type,
          premium: amt,
          dueDays: 365,
          policyId: `POL-${Math.floor(10000 + Math.random() * 90000)}`,
          cover: selectedItem.cover,
          status: 'Active'
        };
        setPolicies(prevPolicies => [...prevPolicies, newPolicy]);
      }

      // Re-fetch accounts to update balances
      const accRes = await getUserAccounts(userId, token);
      if (accRes && accRes.accounts) {
        setAccounts(accRes.accounts);
        const updated = accRes.accounts.find(a => a.id === selectedAccount.id);
        if (updated) setSelectedAccount(updated);
      }

      setTimeout(() => {
        setPayModalVisible(false);
        setSuccessMsg('');
      }, 2000);

    } catch (err) {
      setErrorMsg(err.message || 'Payment failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalSumAssured = policies.reduce((sum, p) => sum + p.cover, 0);

  return (
    <ScreenBackground>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Insurance Hub</Text>
          <Text style={styles.headerSubtitle}>Manage coverages and renew premiums</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* Coverage Overview Card */}
        <View style={styles.overviewCard}>
          <View style={styles.overviewTextCol}>
            <Text style={styles.overviewLabel}>Total Coverage (Sum Assured)</Text>
            <Text style={styles.overviewAmount}>₹{totalSumAssured.toLocaleString('en-IN')}</Text>
            <View style={styles.policyCountRow}>
              <Ionicons name="shield-checkmark" size={14} color="#00D9A5" style={{ marginRight: 6 }} />
              <Text style={styles.policyCountText}>{policies.length} Active Policies</Text>
            </View>
          </View>
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            style={styles.shieldGradientCircle}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="shield-outline" size={32} color="#FFF" />
          </LinearGradient>
        </View>

        {/* ACTIVE POLICIES & RENEWALS */}
        <Text style={styles.sectionTitle}>ACTIVE POLICIES & RENEWALS</Text>
        <View style={styles.listCard}>
          {policies.map((pol) => {
            const isPaid = pol.status === 'Paid';
            return (
              <View key={pol.id} style={styles.policyItem}>
                <View style={styles.policyMainRow}>
                  <View style={styles.policyHeaderWrap}>
                    <Text style={styles.policyName}>{pol.name}</Text>
                    <Text style={styles.policySub}>ID: {pol.policyId} • Cover: ₹{pol.cover.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={[styles.badge, isPaid ? styles.badgePaid : styles.badgeActive]}>
                    <Text style={[styles.badgeText, { color: isPaid ? '#00D9A5' : '#FF9F43' }]}>{pol.status}</Text>
                  </View>
                </View>

                <View style={styles.policyDetailsRow}>
                  <View style={styles.detailCol}>
                    <Text style={styles.detailLabel}>Annual Premium</Text>
                    <Text style={styles.detailValue}>₹{pol.premium.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={styles.detailCol}>
                    <Text style={styles.detailLabel}>Due Date</Text>
                    <Text style={[styles.detailValue, { color: isPaid ? '#00D9A5' : '#FF6B6B' }]}>
                      {isPaid ? 'Paid & Renewed' : `In ${pol.dueDays} Days`}
                    </Text>
                  </View>
                  
                  {!isPaid && (
                    <TouchableOpacity
                      style={styles.payBtn}
                      activeOpacity={0.8}
                      onPress={() => handleOpenPayModal(pol, true)}
                    >
                      <Text style={styles.payBtnText}>Pay Renewal</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {/* EXPLORE PROTECTION PLANS */}
        <Text style={styles.sectionTitle}>EXPLORE PROTECTION PLANS</Text>
        <View style={styles.exploreContainer}>
          {EXPLORE_PRODUCTS.map((prod) => (
            <View key={prod.id} style={styles.exploreCard}>
              <View style={styles.exploreHeader}>
                <View style={styles.exploreIconBox}>
                  <Ionicons
                    name={prod.type === 'Health' ? 'medical' : prod.type === 'Life' ? 'heart' : 'car'}
                    size={20}
                    color="#8875FF"
                  />
                </View>
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={styles.exploreName}>{prod.name}</Text>
                  <Text style={styles.exploreCover}>Cover: ₹{(prod.cover / 100000).toFixed(0)} Lakhs</Text>
                </View>
              </View>
              
              <Text style={styles.exploreDesc}>{prod.description}</Text>
              
              <View style={styles.exploreBottomRow}>
                <View>
                  <Text style={styles.explorePriceLabel}>Premium starts at</Text>
                  <Text style={styles.explorePrice}>₹{prod.startPrice}/month</Text>
                </View>
                <TouchableOpacity
                  style={styles.buyBtn}
                  activeOpacity={0.8}
                  onPress={() => handleOpenPayModal(prod, false)}
                >
                  <Text style={styles.buyBtnText}>Buy Plan</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>

      </ScrollView>

      {/* PREMIUM PAYMENT MODAL */}
      {payModalVisible && selectedItem && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Confirm Payment</Text>
              <TouchableOpacity onPress={() => setPayModalVisible(false)}>
                <Ionicons name="close" size={24} color="#8892A6" />
              </TouchableOpacity>
            </View>

            <View style={styles.assetHeader}>
              <View style={styles.assetAvatarCircle}>
                <Ionicons name="shield-checkmark" size={22} color="#8875FF" />
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.assetNameText}>{selectedItem.name}</Text>
                <Text style={styles.assetSubText}>
                  {selectedItem.isRenewal ? `Renewal Policy: ${selectedItem.policyId}` : `New Policy Plan: ${selectedItem.type}`}
                </Text>
              </View>
            </View>

            {/* Amount input */}
            <View style={styles.modalInputWrapper}>
              <Text style={styles.modalInputLabel}>PAYMENT AMOUNT (INR)</Text>
              <TextInput
                style={styles.modalTextInput}
                keyboardType="numeric"
                value={payAmount}
                onChangeText={(val) => setPayAmount(val.replace(/[^0-9]/g, ''))}
                placeholder="e.g. 5000"
                placeholderTextColor="#556080"
                editable={!selectedItem.isRenewal} // Lock renewal amounts
              />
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
              onPress={handleConfirmPayment}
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
                    Confirm Payment of ₹{Number(payAmount || 0).toLocaleString('en-IN')}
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
    paddingBottom: 120,
  },
  overviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 22,
    marginBottom: 24,
  },
  overviewTextCol: {
    flex: 1,
  },
  overviewLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  overviewAmount: {
    color: colors.textPrimary,
    fontSize: 24,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 6,
  },
  policyCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  policyCountText: {
    color: '#00D9A5',
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  shieldGradientCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 16,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  listCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  policyItem: {
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  policyMainRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  policyHeaderWrap: {
    flex: 1,
    paddingRight: 10,
  },
  policyName: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 3,
  },
  policySub: {
    color: '#556080',
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeActive: {
    backgroundColor: 'rgba(255,159,67,0.1)',
  },
  badgePaid: {
    backgroundColor: 'rgba(0,217,165,0.1)',
  },
  badgeText: {
    fontSize: 10,
    fontFamily: 'Poppins-SemiBold',
  },
  policyDetailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailCol: {
    flex: 1,
  },
  detailLabel: {
    color: colors.textSecondary,
    fontSize: 9,
    fontFamily: 'Poppins',
    marginBottom: 3,
  },
  detailValue: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  payBtn: {
    backgroundColor: '#8875FF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  payBtnText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  exploreContainer: {
    marginBottom: 24,
  },
  exploreCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 16,
  },
  exploreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  exploreIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(136,117,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-SemiBold',
  },
  exploreCover: {
    color: '#00D9A5',
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  exploreDesc: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    lineHeight: 16,
    marginBottom: 14,
  },
  exploreBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    paddingTop: 12,
  },
  explorePriceLabel: {
    color: '#556080',
    fontSize: 9,
    fontFamily: 'Poppins',
  },
  explorePrice: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-SemiBold',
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
