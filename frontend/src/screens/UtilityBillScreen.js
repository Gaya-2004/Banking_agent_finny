import React, { useState, useEffect, useRef } from 'react';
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
import { getUserAccounts, payUtilityBill, fetchUtilityBill } from '../api/backendClient';
import useScreenNarration from '../hooks/useScreenNarration';
import { useVoice } from '../context/VoiceContext';

const { width } = Dimensions.get('window');

const SUPPLIERS_MAP = {
  electricity: [
    { id: 'bescom', name: 'BESCOM (Bangalore Electricity Supply Co.)', code: 'BESCOM', region: 'Karnataka' },
    { id: 'mseb', name: 'MSEB (Maharashtra State Electricity Board)', code: 'MSEB', region: 'Maharashtra' },
    { id: 'tneb', name: 'TNEB (Tamil Nadu Electricity Board)', code: 'TNEB', region: 'Tamil Nadu' },
    { id: 'uppcl', name: 'UPPCL (Uttar Pradesh Power Corp. Ltd.)', code: 'UPPCL', region: 'Uttar Pradesh' },
    { id: 'tata', name: 'Tata Power (Mumbai & Delhi)', code: 'TATA', region: 'Delhi/Mumbai' },
    { id: 'adani', name: 'Adani Electricity', code: 'ADANI', region: 'Mumbai' },
    { id: 'cesc', name: 'CESC (Calcutta Electric Supply Corp.)', code: 'CESC', region: 'West Bengal' },
    { id: 'pspcl', name: 'PSPCL (Punjab State Power Corp. Ltd.)', code: 'PSPCL', region: 'Punjab' },
  ],
  water: [
    { id: 'bwssb', name: 'BWSSB (Bangalore Water Supply & Sewerage Board)', code: 'BWSSB', region: 'Karnataka' },
    { id: 'djb', name: 'Delhi Jal Board', code: 'DJB', region: 'Delhi' },
    { id: 'mcgm', name: 'MCGM (Municipal Corp. of Greater Mumbai)', code: 'MCGM', region: 'Maharashtra' },
    { id: 'hmws', name: 'HMWS&SB (Hyderabad Water Supply Board)', code: 'HMWS', region: 'Telangana' },
  ],
  broadband: [
    { id: 'act', name: 'ACT Fibernet', code: 'ACT', region: 'Multiple Regions' },
    { id: 'airtel_fiber', name: 'Airtel Xstream Fiber', code: 'AIRTEL_FIBER', region: 'All India' },
    { id: 'jio_fiber', name: 'JioFiber', code: 'JIO_FIBER', region: 'All India' },
    { id: 'hathway', name: 'Hathway Broadband', code: 'HATHWAY', region: 'Multiple Regions' },
  ],
  dth: [
    { id: 'tata_play', name: 'Tata Play', code: 'TATA_PLAY', region: 'All India' },
    { id: 'dish_tv', name: 'Dish TV', code: 'DISH_TV', region: 'All India' },
    { id: 'airtel_dth', name: 'Airtel Digital TV', code: 'AIRTEL_DTH', region: 'All India' },
    { id: 'sun_direct', name: 'Sun Direct', code: 'SUN_DIRECT', region: 'South India' },
  ],
  gas: [
    { id: 'igl', name: 'Indraprastha Gas Limited (IGL)', code: 'IGL', region: 'Delhi NCR' },
    { id: 'mgl', name: 'Mahanagar Gas Limited (MGL)', code: 'MGL', region: 'Mumbai' },
    { id: 'adani_gas', name: 'Adani Gas', code: 'ADANI_GAS', region: 'Multiple Regions' },
    { id: 'hp_gas', name: 'HP Gas (LPG)', code: 'HP_GAS', region: 'All India' },
  ]
};

const BILL_CONFIGS = {
  electricity: {
    title: 'Electricity Bill',
    icon: 'flash',
    gradient: ['#6A52FC', '#429BFB'],
    placeholder: 'Enter 8 to 12 digit Consumer ID',
    helpText: 'You can locate the consumer number on the upper right corner of your physical electricity bill stub.',
    successMsg: 'Your utility bill has been paid to the electricity provider.',
    searchPlaceholder: 'Search supplier or state',
    sectionTitle: 'ALL ELECTRICITY BOARDS',
    noResultsText: 'No electricity boards found matching',
  },
  water: {
    title: 'Water Bill',
    icon: 'water',
    gradient: ['#00B4DB', '#0083B0'],
    placeholder: 'Enter Consumer Connection Number',
    helpText: 'Enter the unique connection number printed on your municipal water bill.',
    successMsg: 'Your water bill has been paid successfully to the board.',
    searchPlaceholder: 'Search water board or state',
    sectionTitle: 'ALL WATER BOARDS',
    noResultsText: 'No water boards found matching',
  },
  broadband: {
    title: 'Broadband Bill',
    icon: 'wifi',
    gradient: ['#8E2DE2', '#4A00E0'],
    placeholder: 'Enter Account / Landline Number',
    helpText: 'Enter your broadband account number or registered phone number with STD code.',
    successMsg: 'Your broadband bill has been paid successfully.',
    searchPlaceholder: 'Search broadband provider',
    sectionTitle: 'ALL BROADBAND PROVIDERS',
    noResultsText: 'No broadband providers found matching',
  },
  dth: {
    title: 'DTH Bill',
    icon: 'tv',
    gradient: ['#f857a6', '#ff5858'],
    placeholder: 'Enter Smart Card / Customer ID',
    helpText: 'Enter your DTH smart card number or subscriber ID (usually 10-12 digits).',
    successMsg: 'Your DTH recharge has been successfully processed.',
    searchPlaceholder: 'Search DTH operator',
    sectionTitle: 'ALL DTH OPERATORS',
    noResultsText: 'No DTH operators found matching',
  },
  gas: {
    title: 'Gas Bill',
    icon: 'flame',
    gradient: ['#f12711', '#f5af19'],
    placeholder: 'Enter Customer Connection Number',
    helpText: 'Enter your gas consumer number or customer ID from your gas card/bill.',
    successMsg: 'Your gas bill has been paid successfully.',
    searchPlaceholder: 'Search gas provider',
    sectionTitle: 'ALL GAS PROVIDERS',
    noResultsText: 'No gas providers found matching',
  }
};

export default function UtilityBillScreen({ route }) {
  const navigation = useNavigation();
  const { userId, token, userProfile, setUserProfile } = useUser();

  const billType = route?.params?.billType || 'electricity';
  const config = BILL_CONFIGS[billType] || BILL_CONFIGS.electricity;
  const suppliers = SUPPLIERS_MAP[billType] || SUPPLIERS_MAP.electricity;

  const [step, setStep] = useState('select-provider'); // 'select-provider' | 'enter-id' | 'bill-preview' | 'receipt'
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [consumerId, setConsumerId] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [billDetails, setBillDetails] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successData, setSuccessData] = useState(null);

  // Screen narration based on active step
  let narrationText = `Welcome to the ${config.title} center. Please select your supplier from the list below.`;
  if (step === 'enter-id') {
    narrationText = `You have selected ${selectedSupplier?.name}. Please type in your identifier so we can fetch your bill.`;
  } else if (step === 'bill-preview') {
    narrationText = `Your bill is ready! The amount is ${billDetails?.amount} rupees. Please select a bank account to complete the payment.`;
  } else if (step === 'receipt') {
    // Finny already announces "Successfully paid ₹X to Y" when the PIN goes through
    // (VoiceContext.submitPin); a second announcement here just talked over it.
    narrationText = '';
  }
  useScreenNarration(narrationText);

  // Fetch user accounts when screen loads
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
        console.log('Failed to fetch accounts in bill payment screen:', err);
        // Fallback mock accounts if service fails
        const mockAccounts = [
          { id: 'savings_primary', name: 'PRIMARY SAVINGS - 6788', balance: 54898, accountId: 'savings_primary', fullAccountNumber: '100000000050001' },
          { id: 'salary_account', name: 'SALARY ACCOUNT - 1234', balance: 9021, accountId: 'salary_account', fullAccountNumber: '100000000050002' }
        ];
        setAccounts(mockAccounts);
        setSelectedAccount(mockAccounts[0]);
      }
    };
    loadAccounts();
  }, [userId, token]);
  const { registerScreenHandler, unregisterScreenHandler, setPendingTx } = useVoice();
  const billHandlerRef = useRef(null);

  // Sync latest state snapshot to ref for voice handler
  useEffect(() => {
    billHandlerRef.current = {
      step,
      suppliers,
      selectedSupplier,
      setSelectedSupplier,
      consumerId,
      setConsumerId,
      setStep,
      setLoading,
      setErrorMsg,
      setBillDetails,
      billDetails,
      // Without this the payment_success handler threw on `h.setSuccessData` before it
      // could switch to the receipt step: Finny said "paid", the screen stayed on preview.
      setSuccessData,
      handlePayBill,
      userId,
      token,
      userProfile,
      setUserProfile,
      selectedAccount,
      setSelectedAccount,
      setAccounts,
    };
  });

  // Handle voice commands registered to ElectricityBill / UtilityBill screens
  useEffect(() => {
    if (!registerScreenHandler) return;

    const handler = async (data) => {
      const h = billHandlerRef.current;
      if (!h) return { handled: false };

      // Ignore navigation commands so global navigation handler can process them
      if ((data.text || '').match(/\b(?:home|dashboard|return|back|go\s+to\s+dashboard|return\s+home)\b/i)) {
        return { handled: false };
      }

      if (data.action === 'payment_success') {
        h.setSuccessData(data.data);
        h.setStep('receipt');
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
        } catch (err) {
          console.log('Failed to refresh accounts after bill payment:', err);
        }
        return { handled: true };
      }

      const spokenSupplier = data.supplier || data.prefilledSupplier;
      const spokenId = data.consumerId || data.prefilledConsumerId;
      const isPayIntent = data.isPayIntent;

      // Handle pay execution if on bill-preview screen and pay intent is spoken
      if (h.step === 'bill-preview' && (isPayIntent || (data.text || '').match(/\b(?:pay|confirm|proceed|yes|pay bill|pay now|savings account)\b/i))) {
        return {
          handled: true,
          action: 'prompt_pin',
          pendingTx: {
            action: 'pay_utility_bill',
            args: {
              accountId: h.selectedAccount?.accountId || h.selectedAccount?.id,
              billerName: h.billDetails?.code,
              biller_name: h.billDetails?.code,
              consumerId: h.billDetails?.consumerId,
              consumer_id: h.billDetails?.consumerId,
              amount: h.billDetails?.amount,
            }
          }
        };
      }

      // Only act on something bill-related. Previously ANY phrase - "no", "thanks", small
      // talk - re-fetched the bill from the remembered supplier and ID, which dragged a
      // finished payment (receipt step) back to the "Pay Bill" preview.
      const asksToFetch = /\b(?:fetch|get|show|check|load|find|look\s*up|proceed|continue|next|pay)\b/i.test(data.text || '');
      if (!spokenSupplier && !spokenId && !(asksToFetch && h.step !== 'receipt')) {
        return { handled: false };
      }
      if (h.step === 'receipt') {
        // A new supplier/ID after a payment starts a fresh bill.
        h.setSuccessData(null);
        h.setBillDetails(null);
      }

      let supplierToUse = h.selectedSupplier;
      if (spokenSupplier) {
        const suppKey = (spokenSupplier.code || spokenSupplier.id || '').toLowerCase();
        const matched = h.suppliers.find(s =>
          s.code.toLowerCase() === suppKey ||
          s.id.toLowerCase() === suppKey ||
          s.name.toLowerCase().includes(suppKey)
        ) || spokenSupplier;
        supplierToUse = matched;
        h.setSelectedSupplier(matched);
      }

      let idToUse = h.consumerId;
      if (spokenId) {
        idToUse = spokenId;
        h.setConsumerId(spokenId);
      }

      if (supplierToUse && idToUse) {
        h.setStep('enter-id');
        h.setLoading(true);
        try {
          const billData = await fetchUtilityBill(supplierToUse.code, idToUse, h.userId, h.token);
          if (billData && billData.success) {
            h.setBillDetails({
              supplier: supplierToUse.name,
              code: supplierToUse.code,
              consumerId: billData.consumerId,
              customerName: billData.customerName,
              amount: billData.amount,
              dueDate: billData.dueDate,
              billDate: billData.billDate,
            });
            h.setStep('bill-preview');
          }
        } catch (err) {
          console.warn('Voice bill fetch error:', err);
        } finally {
          h.setLoading(false);
        }
        return { handled: true };
      } else if (supplierToUse) {
        h.setStep('enter-id');
        return { handled: true };
      }

      return { handled: false };
    };

    registerScreenHandler('ElectricityBill', handler);
    registerScreenHandler('UtilityBill', handler);

    return () => {
      unregisterScreenHandler?.('ElectricityBill');
      unregisterScreenHandler?.('UtilityBill');
    };
  }, [registerScreenHandler, unregisterScreenHandler]);

  // Handle prefilled route params from navigation
  useEffect(() => {
    const prefilledSupplier = route?.params?.prefilledSupplier;
    const prefilledId = route?.params?.prefilledConsumerId;

    if (prefilledSupplier || prefilledId) {
      let suppToUse = null;
      if (prefilledSupplier) {
        const suppKey = (prefilledSupplier.code || prefilledSupplier.id || '').toLowerCase();
        suppToUse = suppliers.find(s =>
          s.code.toLowerCase() === suppKey ||
          s.id.toLowerCase() === suppKey ||
          s.name.toLowerCase().includes(suppKey)
        ) || prefilledSupplier;
        setSelectedSupplier(suppToUse);
      }

      if (prefilledId) {
        setConsumerId(prefilledId);
      }

      if (suppToUse && prefilledId) {
        setStep('enter-id');
        setLoading(true);
        fetchUtilityBill(suppToUse.code, prefilledId, userId, token)
          .then(billData => {
            if (billData && billData.success) {
              setBillDetails({
                supplier: suppToUse.name,
                code: suppToUse.code,
                consumerId: billData.consumerId,
                customerName: billData.customerName,
                amount: billData.amount,
                dueDate: billData.dueDate,
                billDate: billData.billDate,
              });
              setStep('bill-preview');
            }
          })
          .catch(err => console.warn('Prefilled bill fetch error:', err))
          .finally(() => setLoading(false));
      } else if (suppToUse) {
        setStep('enter-id');
      }
    }
  }, [route?.params?.prefilledSupplier, route?.params?.prefilledConsumerId]);

  const filteredSuppliers = suppliers.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.region.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSupplierSelect = (supplier) => {
    setSelectedSupplier(supplier);
    setStep('enter-id');
    setErrorMsg('');
  };

  const handleFetchBill = async () => {
    if (!consumerId.trim()) {
      setErrorMsg('Please enter a valid Consumer ID.');
      return;
    }
    if (consumerId.length < 4 || consumerId.length > 15) {
      setErrorMsg('Consumer ID must be between 4 and 15 digits/characters.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      // Fetch live real-time bill data from the backend mock utility clearinghouse
      const billData = await fetchUtilityBill(selectedSupplier.code, consumerId, userId, token);
      if (billData && billData.success) {
        setBillDetails({
          supplier: selectedSupplier.name,
          code: selectedSupplier.code,
          consumerId: billData.consumerId,
          customerName: billData.customerName,
          amount: billData.amount,
          dueDate: billData.dueDate,
          billDate: billData.billDate,
        });
        setStep('bill-preview');
      } else {
        setErrorMsg('Failed to fetch bill details. Please check your Consumer ID.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to connect to supplier board in real-time. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePayBill = async () => {
    if (!selectedAccount) {
      setErrorMsg('Please select a payment account.');
      return;
    }

    const balanceVal = selectedAccount.balance?.available ?? selectedAccount.balance ?? 0;
    if (balanceVal < billDetails.amount) {
      setErrorMsg('Insufficient funds in the selected account.');
      return;
    }

    setErrorMsg('');

    // Trigger UPI PIN keypad in TopInteractionBar
    setPendingTx({
      action: 'pay_utility_bill',
      args: {
        accountId: selectedAccount.accountId || selectedAccount.id,
        billerName: billDetails.code,
        biller_name: billDetails.code,
        consumerId: billDetails.consumerId,
        consumer_id: billDetails.consumerId,
        amount: billDetails.amount,
      }
    });
  };

  const resetFlow = () => {
    setStep('select-provider');
    setSelectedSupplier(null);
    setSearchQuery('');
    setConsumerId('');
    setBillDetails(null);
    setErrorMsg('');
    setSuccessData(null);
  };

  return (
    <ScreenBackground>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (step === 'enter-id') setStep('select-provider');
            else if (step === 'bill-preview') setStep('enter-id');
            else if (step === 'receipt') resetFlow();
            else navigation.goBack();
          }}
        >
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>{config.title}</Text>
          <Text style={styles.headerSubtitle}>
            {step === 'select-provider' && 'Select your provider'}
            {step === 'enter-id' && 'Enter your connection details'}
            {step === 'bill-preview' && 'Review your bill details'}
            {step === 'receipt' && 'Transaction completed'}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* STEP 1: SELECT SUPPLIER */}
        {step === 'select-provider' && (
          <View style={{ flex: 1 }}>
            {/* Search input */}
            <View style={styles.searchBarWrap}>
              <Ionicons name="search" size={20} color="#8892A6" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder={config.searchPlaceholder}
                placeholderTextColor="#8892A6"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close" size={20} color="#8892A6" />
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.sectionTitle}>{config.sectionTitle}</Text>
            
            {filteredSuppliers.map((supplier) => (
              <TouchableOpacity
                key={supplier.id}
                style={styles.supplierCard}
                activeOpacity={0.8}
                onPress={() => handleSupplierSelect(supplier)}
              >
                <LinearGradient
                  colors={config.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.iconWrap}
                >
                  <Ionicons name={config.icon} size={20} color="#FFF" />
                </LinearGradient>
                <View style={styles.supplierTextContent}>
                  <Text style={styles.supplierTitle}>{supplier.name}</Text>
                  <Text style={styles.supplierSubtitle}>{supplier.region}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#8892A6" />
              </TouchableOpacity>
            ))}

            {filteredSuppliers.length === 0 && (
              <Text style={styles.noResultsText}>{config.noResultsText} "{searchQuery}"</Text>
            )}
          </View>
        )}

        {/* STEP 2: ENTER CONSUMER ID */}
        {step === 'enter-id' && selectedSupplier && (
          <View style={styles.formContainer}>
            <View style={styles.selectedBoardHeader}>
              <LinearGradient
                colors={config.gradient}
                style={styles.largeIconWrap}
              >
                <Ionicons name={config.icon} size={32} color="#FFF" />
              </LinearGradient>
              <Text style={styles.selectedBoardName}>{selectedSupplier.name}</Text>
              <Text style={styles.selectedBoardRegion}>{selectedSupplier.region}</Text>
            </View>

            <View style={styles.inputWrapper}>
              <Text style={styles.inputLabel}>CONSUMER ID / CONNECTION NUMBER</Text>
              <TextInput
                style={styles.textInput}
                placeholder={config.placeholder}
                placeholderTextColor="#556080"
                value={consumerId}
                onChangeText={setConsumerId}
                autoFocus
              />
              <Text style={styles.inputHelpText}>
                {config.helpText}
              </Text>
            </View>

            {errorMsg.length > 0 && (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle-outline" size={18} color="#FF6B6B" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.buttonContainer}
              activeOpacity={0.8}
              onPress={handleFetchBill}
              disabled={loading}
            >
              <LinearGradient
                colors={config.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.actionButton}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Text style={styles.buttonText}>Fetch Bill Details</Text>
                    <Ionicons name="arrow-forward" size={18} color="#FFF" style={{ marginLeft: 8 }} />
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 3: BILL PREVIEW & SELECT ACCOUNT */}
        {step === 'bill-preview' && billDetails && (
          <View style={styles.formContainer}>
            
            {/* Bill Info Card */}
            <View style={styles.billDetailsCard}>
              <View style={styles.billDetailRow}>
                <Text style={styles.billDetailLabel}>Biller</Text>
                <Text style={styles.billDetailVal}>{billDetails.supplier}</Text>
              </View>
              <View style={styles.billDetailRow}>
                <Text style={styles.billDetailLabel}>Consumer Name</Text>
                <Text style={styles.billDetailVal}>{billDetails.customerName}</Text>
              </View>
              <View style={styles.billDetailRow}>
                <Text style={styles.billDetailLabel}>Consumer ID</Text>
                <Text style={styles.billDetailVal}>{billDetails.consumerId}</Text>
              </View>
              <View style={styles.billDetailRow}>
                <Text style={styles.billDetailLabel}>Billing Date</Text>
                <Text style={styles.billDetailVal}>{billDetails.billDate}</Text>
              </View>
              <View style={styles.billDetailRow}>
                <Text style={styles.billDetailLabel}>Due Date</Text>
                <Text style={[styles.billDetailVal, { color: '#FFB84D' }]}>{billDetails.dueDate}</Text>
              </View>
              
              <View style={styles.divider} />
              
              <View style={styles.billAmountRow}>
                <Text style={styles.amountLabel}>Total Bill Amount</Text>
                <Text style={styles.amountVal}>₹{billDetails.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</Text>
              </View>
            </View>

            {/* Select Bank Account */}
            <View style={styles.accountSelectSection}>
              <Text style={styles.accountSelectTitle}>PAY FROM ACCOUNT</Text>
              {accounts.map((acc) => {
                const isActive = selectedAccount?.id === acc.id || selectedAccount?.accountId === acc.accountId;
                const balanceVal = acc.balance?.available ?? acc.balance ?? 0;
                return (
                  <TouchableOpacity
                    key={acc.id}
                    style={[styles.accountCard, isActive && styles.accountCardActive]}
                    onPress={() => setSelectedAccount(acc)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.accountInfoLeft}>
                      <Ionicons name="card-outline" size={24} color={isActive ? "#8875FF" : "#8892A6"} />
                      <View style={{ marginLeft: 16 }}>
                        <Text style={[styles.accountName, isActive && styles.accountNameActive]}>
                          {acc.name || 'Primary Savings Account'}
                        </Text>
                        <Text style={styles.accountNumberText}>
                          Account: {acc.fullAccountNumber || acc.accountId}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.accountBalance, isActive && styles.accountBalanceActive]}>
                      ₹{balanceVal.toLocaleString('en-IN')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {errorMsg.length > 0 && (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle-outline" size={18} color="#FF6B6B" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.buttonContainer}
              activeOpacity={0.8}
              onPress={handlePayBill}
              disabled={submitting}
            >
              <LinearGradient
                colors={config.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.actionButton}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
                    <Text style={styles.buttonText}>Pay Bill ₹{billDetails.amount.toLocaleString('en-IN')}</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        {/* STEP 4: PAYMENT SUCCESS RECEIPT */}
        {step === 'receipt' && successData && (
          <View style={styles.successContainer}>
            <View style={styles.successBadgeWrap}>
              <LinearGradient
                colors={['#10B981', '#059669']}
                style={styles.successBadge}
              >
                <Ionicons name="checkmark" size={48} color="#FFF" />
              </LinearGradient>
            </View>

            <Text style={styles.successTitle}>Payment Successful!</Text>
            <Text style={styles.successSubtitle}>{config.successMsg}</Text>

            <View style={styles.receiptCard}>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Transaction ID</Text>
                <Text style={styles.receiptVal}>{successData.transactionId}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Biller Board</Text>
                <Text style={styles.receiptVal}>{successData.billerName}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Consumer ID</Text>
                <Text style={styles.receiptVal}>{successData.consumerId}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Payment Amount</Text>
                <Text style={[styles.receiptVal, { color: '#10B981', fontFamily: 'Poppins-SemiBold' }]}>
                  ₹{successData.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Paid From Account</Text>
                <Text style={styles.receiptVal}>Account ending {successData.senderAccount?.slice(-4)}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Timestamp</Text>
                <Text style={styles.receiptVal}>{new Date(successData.timestamp).toLocaleString('en-IN')}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.buttonContainer, { marginTop: 40 }]}
              activeOpacity={0.8}
              onPress={() => {
                try {
                  navigation.navigate('Main', { screen: 'Home' });
                } catch (_) {
                  navigation.navigate('Home');
                }
              }}
            >
              <LinearGradient
                colors={config.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.actionButton}
              >
                <Text style={styles.buttonText}>Return Home</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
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
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    fontSize: 14,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  supplierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  supplierTextContent: {
    flex: 1,
  },
  supplierTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  supplierSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  noResultsText: {
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 40,
    fontFamily: 'Poppins',
    fontSize: 14,
  },
  formContainer: {
    marginTop: 20,
  },
  selectedBoardHeader: {
    alignItems: 'center',
    marginBottom: 32,
  },
  largeIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  selectedBoardName: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    textAlign: 'center',
    marginBottom: 4,
  },
  selectedBoardRegion: {
    color: colors.textSecondary,
    fontSize: 13,
    fontFamily: 'Poppins',
  },
  inputWrapper: {
    marginBottom: 24,
  },
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  textInput: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    paddingHorizontal: 20,
    paddingVertical: 16,
    fontSize: 16,
    fontFamily: 'Poppins-Medium',
  },
  inputHelpText: {
    color: '#5E6B80',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 10,
    lineHeight: 16,
  },
  buttonContainer: {
    width: '100%',
    marginTop: 24,
  },
  actionButton: {
    flexDirection: 'row',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  buttonText: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-Medium',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#FF6B6B',
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    marginLeft: 8,
    flex: 1,
  },
  billDetailsCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 30,
  },
  billDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  billDetailLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontFamily: 'Poppins',
  },
  billDetailVal: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    textAlign: 'right',
    maxWidth: '60%',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 16,
  },
  billAmountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  amountLabel: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  amountVal: {
    color: colors.textPrimary,
    fontSize: 24,
    fontFamily: 'Poppins-SemiBold',
  },
  accountSelectSection: {
    marginBottom: 24,
  },
  accountSelectTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  accountCardActive: {
    borderColor: '#8875FF',
    backgroundColor: 'rgba(136,117,255,0.08)',
  },
  accountInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  accountName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
  },
  accountNameActive: {
    color: colors.textPrimary,
  },
  accountNumberText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  accountBalance: {
    color: colors.textSecondary,
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
  },
  accountBalanceActive: {
    color: colors.textPrimary,
  },
  successContainer: {
    alignItems: 'center',
    marginTop: 40,
  },
  successBadgeWrap: {
    marginBottom: 24,
  },
  successBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    color: colors.textPrimary,
    fontSize: 22,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 8,
  },
  successSubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    fontFamily: 'Poppins',
    textAlign: 'center',
    paddingHorizontal: 20,
    lineHeight: 20,
    marginBottom: 32,
  },
  receiptCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    width: '100%',
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  receiptLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontFamily: 'Poppins',
  },
  receiptVal: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    textAlign: 'right',
    maxWidth: '65%',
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
