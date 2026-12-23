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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { getUserAccounts } from '../api/backendClient';
import useScreenNarration from '../hooks/useScreenNarration';
import { useVoice } from '../context/VoiceContext';
import { useRef } from 'react';

const { width } = Dimensions.get('window');

// Telecom operators setup
const OPERATORS = {
  AIRTEL: { name: 'Airtel', code: 'AIRTEL', color: '#FF3B30', region: 'Karnataka' },
  JIO: { name: 'Jio', code: 'JIO', color: '#007AFF', region: 'Delhi NCR' },
  VI: { name: 'Vi (Vodafone Idea)', code: 'VI', color: '#FF9500', region: 'Maharashtra & Goa' },
  BSNL: { name: 'BSNL', code: 'BSNL', color: '#4CD964', region: 'All India' }
};

// Operator specific plans setup
const PLANS = {
  JIO: [
    { id: 'jio_pop_1', price: 239, validity: '28 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Includes unlimited 5G data benefits and Jio apps subscription.' },
    { id: 'jio_pop_2', price: 666, validity: '84 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Trending pack. Free JioCinema, JioCloud access.' },
    { id: 'jio_unl_1', price: 299, validity: '28 Days', data: '2 GB/day', voice: 'Unlimited Call', type: 'Unlimited', description: 'Best value for high internet usage. Premium service.' },
    { id: 'jio_unl_2', price: 999, validity: '84 Days', data: '3 GB/day', voice: 'Unlimited Call', type: 'Unlimited', description: 'Hero pack. 3GB daily data with zero caps.' },
    { id: 'jio_data_1', price: 61, validity: 'Active Plan', data: '6 GB', voice: 'Data Only', type: 'Data booster', description: 'High-speed 5G data upgrade pack.' },
    { id: 'jio_data_2', price: 121, validity: 'Active Plan', data: '12 GB', voice: 'Data Only', type: 'Data booster', description: 'Standard data booster add-on pack.' }
  ],
  AIRTEL: [
    { id: 'air_pop_1', price: 299, validity: '28 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Airtel Xstream Play subscription and free Wynk Music.' },
    { id: 'air_pop_2', price: 479, validity: '56 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Standard value plan with HelloTunes.' },
    { id: 'air_unl_1', price: 349, validity: '28 Days', data: '2 GB/day', voice: 'Unlimited Call', type: 'Unlimited', description: 'Includes Apollo 24/7 Circle and free rewards.' },
    { id: 'air_unl_2', price: 719, validity: '84 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Unlimited', description: 'Best seller. Unlimited calling and SMS benefits.' },
    { id: 'air_data_1', price: 19, validity: '1 Day', data: '1 GB', voice: 'Data Only', type: 'Data booster', description: '24-hour instant data booster.' },
    { id: 'air_data_2', price: 65, validity: 'Active Plan', data: '4 GB', voice: 'Data Only', type: 'Data booster', description: 'Extra high-speed data top-up.' }
  ],
  VI: [
    { id: 'vi_pop_1', price: 299, validity: '28 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Binge All Night free data (12 AM to 6 AM).' },
    { id: 'vi_pop_2', price: 479, validity: '56 Days', data: '1.5 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Weekend data rollover feature included.' },
    { id: 'vi_unl_1', price: 359, validity: '28 Days', data: '2 GB/day', voice: 'Unlimited Call', type: 'Unlimited', description: 'Unlimited voice calls with Data Delight packs.' },
    { id: 'vi_data_1', price: 151, validity: '30 Days', data: '8 GB', voice: 'Data Only', type: 'Data booster', description: 'Disney+ Hotstar mobile subscription included.' }
  ],
  BSNL: [
    { id: 'bsnl_pop_1', price: 197, validity: '70 Days', data: '2 GB/day', voice: 'Unlimited Call', type: 'Popular', description: 'Long validity national calling cover.' },
    { id: 'bsnl_unl_1', price: 397, validity: '150 Days', data: '2 GB/day', voice: 'Unlimited Call', type: 'Unlimited', description: 'BSNL Tunes and high-speed data backup.' },
    { id: 'bsnl_data_1', price: 98, validity: '22 Days', data: '2 GB/day', voice: 'Data Only', type: 'Data booster', description: 'Daily data speed booster.' }
  ]
};

export default function MobileRechargeScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { userId, token, userProfile, setUserProfile } = useUser();
  const { registerScreenHandler, unregisterScreenHandler, setPendingTx } = useVoice();
  const rechargeHandlerRef = useRef(null);

  // Navigation states
  const [phoneNumber, setPhoneNumber] = useState('');
  const [carrierLoading, setCarrierLoading] = useState(false);
  const [detectedOperator, setDetectedOperator] = useState(null);
  const [activeTab, setActiveTab] = useState('Popular'); // 'Popular' | 'Unlimited' | 'Data booster'
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);

  // Pay Modal States
  const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Audio narration
  const narrationText = detectedOperator
    ? `Great, we are recharging ${phoneNumber} for ${detectedOperator.name}. Please select a recharge plan below.`
    : "Welcome to mobile recharge! Please type in your ten-digit mobile number to begin.";
  useScreenNarration(narrationText);

  // Sync latest state snapshot to ref for voice/payment handler
  useEffect(() => {
    rechargeHandlerRef.current = {
      phoneNumber,
      setPhoneNumber,
      detectedOperator,
      setDetectedOperator,
      setActiveTab,
      selectedPlan,
      setSelectedPlan,
      selectedAccount,
      setSuccessMsg,
      setErrorMsg,
      setCheckoutModalVisible,
      setSubmitting,
      setUserProfile,
      userProfile,
      accounts,
      setAccounts,
      setSelectedAccount,
      userId,
      token,
    };
  });

  useEffect(() => {
    if (!registerScreenHandler) return;

    const inferOperatorKey = (phone) => {
      const prefix = String(phone || '').substring(0, 2);
      if (['98', '99', '97', '96'].includes(prefix)) return 'AIRTEL';
      if (['90', '91', '92', '70', '77'].includes(prefix)) return 'JIO';
      if (['88', '89', '95', '78', '79'].includes(prefix)) return 'VI';
      return 'BSNL';
    };

    const handler = async (data) => {
      const h = rechargeHandlerRef.current;
      if (!h) return { handled: false };

      if (data.action === 'payment_success') {
        h.setSuccessMsg(`Successfully recharged ₹${h.selectedPlan?.price} on ${h.phoneNumber}!`);
        h.setCheckoutModalVisible(false);
        if (h.userProfile && h.setUserProfile) {
          h.setUserProfile(prev => ({
            ...prev,
            balance: prev.balance - data.data.amount
          }));
        }
        try {
          const accRes = await getUserAccounts(h.userId, h.token);
          if (accRes && accRes.accounts) {
            h.setAccounts(accRes.accounts);
            const updated = accRes.accounts.find(a => a.id === h.selectedAccount?.id);
            if (updated) h.setSelectedAccount(updated);
          }
        } catch (_) {}
        return { handled: true };
      }

      // Apply voice or agent-extracted mobile recharge fields directly into the UI
      const incomingPhone = data.prefilledPhone ||
        (typeof data.text === 'string' && data.text.replace(/(?<=\d)\s+(?=\d)/g, '').match(/\b([6-9]\d{9})\b/)?.[1]) ||
        null;
      const incomingOp = data.prefilledOperator && OPERATORS[data.prefilledOperator.toUpperCase()]
        ? data.prefilledOperator.toUpperCase()
        : null;
      const incomingAmount = data.prefilledAmount ? Number(data.prefilledAmount) : null;

      let activeOp = h.detectedOperator;
      let updatedAny = false;

      if (incomingPhone && /^\d{10}$/.test(incomingPhone)) {
        h.setPhoneNumber(incomingPhone);
        updatedAny = true;
        if (!incomingOp && !activeOp) {
          const inferred = inferOperatorKey(incomingPhone);
          activeOp = OPERATORS[inferred];
          h.setDetectedOperator(activeOp);
        }
      }

      if (incomingOp && OPERATORS[incomingOp]) {
        activeOp = OPERATORS[incomingOp];
        h.setDetectedOperator(activeOp);
        updatedAny = true;
      }

      if (incomingAmount && activeOp) {
        const opPlans = PLANS[activeOp.code] || [];
        const matchedPlan = opPlans.find(p => p.price === incomingAmount);
        if (matchedPlan) {
          h.setActiveTab(matchedPlan.type);
          h.setSelectedPlan(matchedPlan);
          h.setErrorMsg('');
          h.setSuccessMsg('');
          h.setCheckoutModalVisible(true);
          updatedAny = true;
        }
      }

      if (data.action === 'sync_from_agent') {
        return { handled: true };
      }

      const isPayIntent = /\b(?:pay|confirm|proceed|yes|recharge now|pay bill|pay now)\b/i.test(data.text || '');
      if (isPayIntent && h.selectedPlan) {
        return {
          handled: true,
          action: 'prompt_pin',
          pendingTx: {
            action: 'pay_utility_bill',
            args: {
              accountId: h.selectedAccount?.accountId || h.selectedAccount?.id,
              billerName: h.detectedOperator?.code,
              biller_name: h.detectedOperator?.code,
              consumerId: h.phoneNumber,
              consumer_id: h.phoneNumber,
              amount: h.selectedPlan?.price,
            }
          }
        };
      }

      if (updatedAny) {
        const currentPhone = incomingPhone || h.phoneNumber;
        const opLabel = activeOp?.name || '';
        const speech = h.selectedPlan || (incomingAmount && activeOp && PLANS[activeOp.code]?.some(p => p.price === incomingAmount))
          ? `Selected ${opLabel} ₹${incomingAmount} plan for ${currentPhone}. Say pay or confirm to proceed.`
          : currentPhone && opLabel
          ? `Entered ${currentPhone} for ${opLabel}. Please pick a recharge plan below or say the plan amount.`
          : currentPhone
          ? `Entered mobile number ${currentPhone}.`
          : `Selected ${opLabel} operator. Please say your 10-digit mobile number.`;
        return { handled: true, speech };
      }

      return { handled: false };
    };

    registerScreenHandler('MobileRecharge', handler);
    return () => unregisterScreenHandler?.('MobileRecharge');
  }, [registerScreenHandler, unregisterScreenHandler]);

  // Load user bank accounts
  useEffect(() => {
    const loadAccounts = async () => {
      try {
        const res = await getUserAccounts(userId, token);
        if (res && res.accounts) {
          setAccounts(res.accounts);
          if (res.accounts.length > 0) {
            setSelectedAccount(res.accounts[0]);
          }
        }
      } catch (err) {
        console.log('Failed to fetch accounts in mobile recharge:', err);
        const mockAccounts = [
          { id: 'acc_1', name: 'PRIMARY SAVINGS - 6788', balance: 623074, accountId: 'ACC000001' },
          { id: 'acc_1_2', name: 'CURRENT ACCOUNT - 1234', balance: 120000, accountId: 'ACC000002' }
        ];
        setAccounts(mockAccounts);
        setSelectedAccount(mockAccounts[0]);
      }
    };
    loadAccounts();
  }, [userId, token]);

  // Handle prefilled params from navigation or agent ui_action updates
  useEffect(() => {
    const prefilledPhone = route?.params?.prefilledPhone;
    const prefilledOperator = route?.params?.prefilledOperator;

    if (prefilledPhone) {
      setPhoneNumber(prefilledPhone);
    }

    if (prefilledOperator && OPERATORS[String(prefilledOperator).toUpperCase()]) {
      setDetectedOperator(OPERATORS[String(prefilledOperator).toUpperCase()]);
    } else if (prefilledPhone && !detectedOperator) {
      const prefix = prefilledPhone.substring(0, 2);
      let opKey = 'BSNL';
      if (['98', '99', '97', '96'].includes(prefix)) {
        opKey = 'AIRTEL';
      } else if (['90', '91', '92', '70', '77'].includes(prefix)) {
        opKey = 'JIO';
      } else if (['88', '89', '95', '78', '79'].includes(prefix)) {
        opKey = 'VI';
      }
      setDetectedOperator(OPERATORS[opKey]);
      setCarrierLoading(false);
    }
  }, [route?.params?.prefilledPhone, route?.params?.prefilledOperator]);

  useEffect(() => {
    const prefilledAmount = route?.params?.prefilledAmount;
    if (prefilledAmount && detectedOperator) {
      const price = Number(prefilledAmount);
      const operatorPlans = PLANS[detectedOperator.code] || [];
      const matchedPlan = operatorPlans.find(p => p.price === price);
      if (matchedPlan) {
        const timer = setTimeout(() => {
          openCheckoutModal(matchedPlan);
        }, 1000);
        return () => clearTimeout(timer);
      }
    }
  }, [detectedOperator, route?.params?.prefilledAmount]);

  // Handle phone number input with automatic carrier detection
  const handlePhoneChange = (val) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    if (cleaned.length > 10) return;
    setPhoneNumber(cleaned);

    if (cleaned.length === 10) {
      setCarrierLoading(true);
      // Simulate network carrier registry lookup
      setTimeout(() => {
        // Auto-assign based on prefix
        const prefix = cleaned.substring(0, 2);
        let opKey = 'BSNL';
        if (['98', '99', '97', '96'].includes(prefix)) {
          opKey = 'AIRTEL';
        } else if (['90', '91', '92', '70', '77'].includes(prefix)) {
          opKey = 'JIO';
        } else if (['88', '89', '95', '78', '79'].includes(prefix)) {
          opKey = 'VI';
        }
        setDetectedOperator(OPERATORS[opKey]);
        setCarrierLoading(false);
      }, 800);
    } else {
      setDetectedOperator(null);
    }
  };

  const openCheckoutModal = (plan) => {
    setSelectedPlan(plan);
    setErrorMsg('');
    setSuccessMsg('');
    setCheckoutModalVisible(true);
  };

  const handleExecuteRecharge = async () => {
    if (!selectedPlan || !detectedOperator) return;
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedAccount) {
      setErrorMsg('Please select a payment account.');
      return;
    }

    const availableBal = selectedAccount.balance?.available ?? selectedAccount.balance ?? 0;
    if (availableBal < selectedPlan.price) {
      setErrorMsg('Insufficient funds in the selected account.');
      return;
    }

    // Trigger UPI PIN keypad in TopInteractionBar
    setPendingTx({
      action: 'pay_utility_bill',
      args: {
        accountId: selectedAccount.accountId || selectedAccount.id,
        billerName: detectedOperator.code,
        biller_name: detectedOperator.code,
        consumerId: phoneNumber,
        consumer_id: phoneNumber,
        amount: selectedPlan.price,
      }
    });
  };

  const displayedPlans = detectedOperator ? (PLANS[detectedOperator.code] || []) : [];
  const filteredPlans = displayedPlans;

  return (
    <ScreenBackground>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Mobile Recharge</Text>
          <Text style={styles.headerSubtitle}>Instant telecom talktime and data top-up</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* PHONE NUMBER ENTRY CARD */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>ENTER 10-DIGIT MOBILE NUMBER</Text>
          <View style={styles.phoneInputWrap}>
            <Text style={styles.countryCode}>+91</Text>
            <TextInput
              style={styles.textInput}
              keyboardType="phone-pad"
              placeholder="00000 00000"
              placeholderTextColor="#556080"
              value={phoneNumber}
              onChangeText={handlePhoneChange}
              autoFocus
            />
            {carrierLoading && (
              <ActivityIndicator size="small" color="#8875FF" style={{ marginRight: 6 }} />
            )}
            {detectedOperator && !carrierLoading && (
              <View style={[styles.operatorPill, { backgroundColor: detectedOperator.color + '20' }]}>
                <Text style={[styles.operatorPillText, { color: detectedOperator.color }]}>{detectedOperator.name}</Text>
              </View>
            )}
          </View>
          {phoneNumber.length > 0 && phoneNumber.length < 10 && (
            <Text style={styles.inputHelpText}>Please type {10 - phoneNumber.length} more digits...</Text>
          )}
          {detectedOperator && (
            <Text style={styles.operatorRegionText}>Network Operator detected · {detectedOperator.region}</Text>
          )}
        </View>

        {/* PLAN DIRECTORY */}
        {detectedOperator && (
          <View style={styles.plansSection}>
            {/* Category Selector Tabs removed/commented out to display all plans */}

            {/* Plans List */}
            {filteredPlans.map((plan) => (
              <View key={plan.id} style={styles.planCard}>
                <View style={styles.planHeaderRow}>
                  <View style={styles.planValueWrap}>
                    <Text style={styles.planPrice}>₹{plan.price}</Text>
                    <Text style={styles.planData}>{plan.data} data</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.planBuyBtn}
                    activeOpacity={0.8}
                    onPress={() => openCheckoutModal(plan)}
                  >
                    <Text style={styles.planBuyBtnText}>Recharge</Text>
                  </TouchableOpacity>
                </View>
                
                <View style={styles.planSpecsRow}>
                  <View style={styles.specItem}>
                    <Text style={styles.specLabel}>Validity</Text>
                    <Text style={styles.specValue}>{plan.validity}</Text>
                  </View>
                  <View style={styles.specItem}>
                    <Text style={styles.specLabel}>Voice</Text>
                    <Text style={styles.specValue}>{plan.voice}</Text>
                  </View>
                </View>
                
                <Text style={styles.planDesc}>{plan.description}</Text>
              </View>
            ))}

            {filteredPlans.length === 0 && (
              <Text style={styles.noPlansText}>No plans available under "{activeTab}" category.</Text>
            )}
          </View>
        )}

      </ScrollView>

      {/* PLAN CHECKOUT MODAL */}
      {checkoutModalVisible && selectedPlan && detectedOperator && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Confirm Recharge</Text>
              <TouchableOpacity onPress={() => setCheckoutModalVisible(false)}>
                <Ionicons name="close" size={24} color="#8892A6" />
              </TouchableOpacity>
            </View>

            <View style={styles.rechargeHeader}>
              <View style={[styles.avatarCircle, { backgroundColor: detectedOperator.color + '20' }]}>
                <Ionicons name="phone-portrait" size={22} color={detectedOperator.color} />
              </View>
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.rechargeNumText}>+91 {phoneNumber.replace(/(\d{5})(\d{5})/, '$1 $2')}</Text>
                <Text style={styles.rechargeDetailsText}>{detectedOperator.name} • {selectedPlan.data} • {selectedPlan.validity}</Text>
              </View>
            </View>

            {/* Select account */}
            <View style={styles.accountWrapper}>
              <Text style={styles.modalInputLabel}>PAY FROM BANK ACCOUNT</Text>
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
              onPress={handleExecuteRecharge}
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
                    Pay ₹{selectedPlan.price} & Recharge
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      )}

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
  inputCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 24,
  },
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  phoneInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  countryCode: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    paddingVertical: 12,
    letterSpacing: 2,
  },
  operatorPill: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  operatorPillText: {
    fontSize: 10,
    fontFamily: 'Poppins-SemiBold',
  },
  inputHelpText: {
    color: '#556080',
    fontSize: 10,
    fontFamily: 'Poppins',
    marginTop: 8,
  },
  operatorRegionText: {
    color: '#00D9A5',
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    marginTop: 8,
  },
  plansSection: {
    marginTop: 10,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  tabButton: {
    flex: 1,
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
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
  },
  tabButtonTextActive: {
    color: colors.textPrimary,
  },
  planCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 16,
  },
  planHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  planValueWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  planPrice: {
    color: colors.textPrimary,
    fontSize: 22,
    fontFamily: 'Poppins-SemiBold',
    marginRight: 10,
  },
  planData: {
    color: '#8875FF',
    fontSize: 12,
    fontFamily: 'Poppins-SemiBold',
  },
  planBuyBtn: {
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  planBuyBtnText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  planSpecsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceLight,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  specItem: {
    width: '45%',
  },
  specLabel: {
    color: '#556080',
    fontSize: 9,
    fontFamily: 'Poppins',
    marginBottom: 2,
  },
  specValue: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  planDesc: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    lineHeight: 16,
  },
  noPlansText: {
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 30,
    fontFamily: 'Poppins',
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
  rechargeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    padding: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rechargeNumText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
  },
  rechargeDetailsText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  modalInputLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginLeft: 2,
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
