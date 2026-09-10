import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Image,
  Dimensions,
  Platform,
  Vibration,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { colors, gradients, shadows, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';

const { width } = Dimensions.get('window');

// Backend base URL logic
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

const PayeeCard = ({ title, subtitle, iconText, imageUri, onPress }) => (
  <TouchableOpacity style={styles.payeeCard} activeOpacity={0.8} onPress={onPress}>
    {imageUri ? (
      <Image source={{ uri: imageUri }} style={styles.iconWrap} />
    ) : (
      <LinearGradient
        colors={['#6A52FC', '#429BFB']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.iconWrap}
      >
        <Text style={styles.iconText}>{iconText}</Text>
      </LinearGradient>
    )}
    
    <View style={styles.payeeContent}>
      <Text style={styles.payeeTitle}>{title}</Text>
      <Text style={styles.payeeSubtitle}>{subtitle}</Text>
    </View>
  </TouchableOpacity>
);

export default function UPITransferScreen() {
  const navigation = useNavigation();
  const { userId, token, refreshUserProfile } = useUser();

  // Accounts state
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [selectedAccount, setSelectedAccount] = useState(null);

  // Form states
  const [upiId, setUpiId] = useState('');
  const [amount, setAmount] = useState('');

  // PIN modal states
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinDigits, setPinDigits] = useState('');
  const [pinError, setPinError] = useState('');

  // Processing & Success states
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successDetails, setSuccessDetails] = useState(null);

  // Fetch funding accounts
  const fetchAccounts = useCallback(async () => {
    if (!userId) return;
    try {
      setLoadingAccounts(true);
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      const response = await fetch(`${BASE_URL}/api/accounts`, { headers });
      if (response.ok) {
        const data = await response.json();
        const userAccts = data.accounts || [];
        setAccounts(userAccts);
        if (userAccts.length > 0) {
          setSelectedAccount(userAccts[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching accounts in UPI transfer:', err);
    } finally {
      setLoadingAccounts(false);
    }
  }, [userId, token]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts, userId]);

  // Handle transfer trigger
  const handleTransferPress = () => {
    const cleanUpi = upiId.trim();
    const cleanAmt = parseFloat(amount.trim());

    if (!cleanUpi) {
      alert('Please enter a recipient UPI ID.');
      return;
    }
    if (!cleanUpi.includes('@')) {
      alert('Please enter a valid UPI ID (e.g. name@finny).');
      return;
    }
    if (isNaN(cleanAmt) || cleanAmt <= 0) {
      alert('Please enter a valid transfer amount.');
      return;
    }
    if (!selectedAccount) {
      alert('Please select a funding account.');
      return;
    }
    const currentBalance = Number(selectedAccount.balance);
    if (currentBalance < cleanAmt) {
      alert('Insufficient funds in the selected account.');
      return;
    }

    setPinDigits('');
    setPinError('');
    setShowPinModal(true);
  };

  // Secure PIN press handler
  const handlePinKeyPress = async (val) => {
    if (pinError) setPinError('');

    if (val === 'delete') {
      if (pinDigits.length > 0) {
        setPinDigits(pinDigits.slice(0, -1));
      }
      return;
    }

    if (pinDigits.length >= 4) return;
    const newPin = pinDigits + val;
    setPinDigits(newPin);

    if (newPin.length === 4) {
      if (newPin === '1234') {
        setIsProcessing(true);
        try {
          const headers = {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
          };
          const response = await fetch(`${BASE_URL}/api/send-money`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              fromAccountId: selectedAccount.accountId || selectedAccount.id,
              toUserPhoneOrName: upiId.trim(),
              amount: parseFloat(amount)
            })
          });

          if (response.ok) {
            const data = await response.json();
            setSuccessDetails(data);
            setIsSuccess(true);
            setShowPinModal(false);
            if (Platform.OS !== 'web') {
              Vibration.vibrate([0, 100, 50, 100]);
            }
            refreshUserProfile?.();
          } else {
            const errData = await response.json();
            setPinError(errData.error || 'Transaction failed. Please try again.');
            setPinDigits('');
          }
        } catch (err) {
          setPinError('Unable to connect to the server.');
          setPinDigits('');
        } finally {
          setIsProcessing(false);
        }
      } else {
        if (Platform.OS !== 'web') {
          Vibration.vibrate(200);
        }
        setPinError('Incorrect UPI PIN. Please try again.');
        setPinDigits('');
      }
    }
  };

  return (
    <ScreenBackground>
      {isSuccess ? (
        // Premium GPay-style Success Screen
        <View style={styles.successContainer}>
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={styles.successBox}>
            <View style={styles.checkCircle}>
              <Ionicons name="checkmark" size={60} color="#FFFFFF" />
            </View>
            <Text style={styles.successTitle}>Transfer Successful!</Text>
            <Text style={styles.successSubtitle}>Sent to {successDetails?.recipientName || upiId}</Text>
            <Text style={styles.successAmount}>₹{parseFloat(amount).toLocaleString()}</Text>
            
            <View style={styles.successCard}>
              <View style={styles.successRow}>
                <Text style={styles.successLabel}>From Account:</Text>
                <Text style={styles.successValue}>{selectedAccount?.name || 'My Account'}</Text>
              </View>
              <View style={styles.successRow}>
                <Text style={styles.successLabel}>Transaction ID:</Text>
                <Text style={styles.successValue}>TXN{Date.now().toString().slice(-6)}</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={styles.doneButton}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.doneButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.headerTextWrap}>
              <Text style={styles.headerTitle}>UPI Transfer</Text>
              <Text style={styles.headerSubtitle}>Pay by UPI ID or number</Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Direct UPI Transfer Interactive Card */}
            <View style={styles.transferCardStacked}>
              <Text style={styles.cardHeaderTitle}>DIRECT UPI TRANSFER</Text>
              
              {/* Field 1: UPI ID Input */}
              <View style={styles.inputFieldContainer}>
                <Text style={styles.inputFieldLabel}>RECIPIENT UPI ID</Text>
                <View style={styles.inputFieldRow}>
                  <Ionicons name="at" size={16} color={colors.primary} style={styles.inputFieldIcon} />
                  <TextInput
                    style={styles.recipientTextInput}
                    placeholder="Enter UPI ID (e.g. mano@finny)"
                    placeholderTextColor={colors.textMuted}
                    value={upiId}
                    onChangeText={(val) => setUpiId(val)}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              {/* Field 2: Amount Input */}
              <View style={styles.inputFieldContainer}>
                <Text style={styles.inputFieldLabel}>AMOUNT (₹)</Text>
                <View style={styles.inputFieldRow}>
                  <Ionicons name="cash-outline" size={16} color={colors.primary} style={styles.inputFieldIcon} />
                  <TextInput
                    style={styles.recipientTextInput}
                    keyboardType="numeric"
                    placeholder="Enter amount (e.g. 500)"
                    placeholderTextColor={colors.textMuted}
                    value={amount}
                    onChangeText={(val) => setAmount(val.replace(/[^0-9.]/g, ''))}
                  />
                </View>
              </View>

              {/* Choose Funding Account */}
              <Text style={styles.fundingLabel}>PAY FROM</Text>
              {loadingAccounts ? (
                <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 8 }} />
              ) : accounts.length === 0 ? (
                <Text style={styles.emptyAccounts}>No funding accounts available.</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fundingScroll}>
                  {accounts.map(acct => {
                    const isSelected = selectedAccount?.id === acct.id;
                    return (
                      <TouchableOpacity
                        key={acct.id}
                        style={[
                          styles.fundingCard,
                          isSelected && styles.fundingCardSelected
                        ]}
                        activeOpacity={0.85}
                        onPress={() => setSelectedAccount(acct)}
                      >
                        <Ionicons 
                          name={isSelected ? "checkmark-circle" : "ellipse-outline"} 
                          size={16} 
                          color={isSelected ? colors.success : colors.textMuted} 
                          style={styles.fundingIcon} 
                        />
                        <Text style={styles.fundingCardName} numberOfLines={1}>{acct.name || acct.account_type}</Text>
                        <Text style={styles.fundingCardBalance}>Bal: ₹{acct.balance.toLocaleString()}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {/* Pay Button */}
              <TouchableOpacity
                style={styles.sendBtn}
                activeOpacity={0.9}
                onPress={handleTransferPress}
              >
                <LinearGradient
                  colors={['#6A52FC', '#429BFB']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.sendBtnGradient}
                >
                  <Text style={styles.sendBtnText}>
                    Pay & Transfer {amount ? `₹${parseFloat(amount).toLocaleString()}` : ''}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {/* Existing payee list */}
            <Text style={styles.sectionTitle}>RECENT PAYEES</Text>

            <PayeeCard 
              title="Rohan Gupta"
              subtitle="HDFC Bank • 5021••••8841"
              iconText="RG"
              onPress={() => {
                setUpiId('rohan@finny');
                setAmount('500');
              }}
            />

            <PayeeCard 
              title="Anita Desai"
              subtitle="ICICI Bank • 0029••••1190"
              imageUri="https://i.pravatar.cc/150?img=47"
              onPress={() => {
                setUpiId('anita@finny');
                setAmount('1000');
              }}
            />

            <PayeeCard 
              title="Data Udipi"
              subtitle="Axis Bank • 9110••••5523"
              imageUri="https://i.pravatar.cc/150?img=68"
              onPress={() => {
                setUpiId('udipi@finny');
                setAmount('250');
              }}
            />

            <PayeeCard 
              title="Sneha Iyer"
              subtitle="SBI • 3344••••7766"
              imageUri="https://i.pravatar.cc/150?img=44"
              onPress={() => {
                setUpiId('sneha@finny');
                setAmount('1500');
              }}
            />
          </ScrollView>

          {/* Secure UPI PIN Modal */}
          <Modal
            visible={showPinModal}
            transparent={true}
            animationType="slide"
          >
            <View style={styles.modalOverlay}>
              <View style={styles.pinBox}>
                {isProcessing ? (
                  <View style={styles.loadingBox}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={styles.loadingText}>Processing Secure Transaction...</Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.pinHeader}>
                      <Text style={styles.pinTitle}>ENTER UPI PIN</Text>
                      <TouchableOpacity 
                        style={styles.closeModal}
                        onPress={() => setShowPinModal(false)}
                      >
                        <Ionicons name="close" size={24} color={colors.textPrimary} />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.pinDescription}>
                      Sending ₹{parseFloat(amount).toLocaleString()} to {upiId}
                    </Text>

                    {/* Numeric PIN Dots */}
                    <View style={styles.dotsRow}>
                      {Array.from({ length: 4 }).map((_, idx) => {
                        const filled = pinDigits.length > idx;
                        return (
                          <View 
                            key={idx} 
                            style={[
                              styles.pinDot, 
                              filled && styles.pinDotFilled,
                              pinError ? { borderColor: colors.error } : null
                            ]} 
                          />
                        );
                      })}
                    </View>

                    {pinError ? (
                      <Text style={styles.pinErrorText}>{pinError}</Text>
                    ) : (
                      <Text style={styles.pinHint}>Enter 4-digit Transaction PIN</Text>
                    )}

                    {/* Secure Pad */}
                    <View style={styles.pinKeyboard}>
                      {[
                        ['1', '2', '3'],
                        ['4', '5', '6'],
                        ['7', '8', '9'],
                        ['', '0', 'delete']
                      ].map((row, rIdx) => (
                        <View key={rIdx} style={styles.keyboardRow}>
                          {row.map((btn) => (
                            <TouchableOpacity
                              key={btn}
                              disabled={btn === ''}
                              style={styles.keyboardBtn}
                              activeOpacity={0.7}
                              onPress={() => handlePinKeyPress(btn)}
                            >
                              {btn === 'delete' ? (
                                <Ionicons name="backspace" size={20} color={colors.textPrimary} />
                              ) : (
                                <Text style={styles.keyboardText}>{btn}</Text>
                              )}
                            </TouchableOpacity>
                          ))}
                        </View>
                      ))}
                    </View>
                  </>
                )}
              </View>
            </View>
          </Modal>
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
    paddingBottom: 40,
  },
  transferCardStacked: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: 24,
    gap: 8,
    ...shadows.medium,
  },
  cardHeaderTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: 11,
    color: colors.primary,
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  inputFieldContainer: {
    marginBottom: 8,
  },
  inputFieldLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 10,
    color: colors.textSecondary,
    letterSpacing: 1,
    marginBottom: 4,
  },
  inputFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    height: 44,
    paddingHorizontal: spacing.sm,
  },
  inputFieldIcon: {
    marginRight: 8,
  },
  recipientTextInput: {
    flex: 1,
    fontFamily: 'Poppins',
    fontSize: 14,
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  fundingLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 10,
    color: colors.textSecondary,
    letterSpacing: 1,
    marginTop: 8,
    marginBottom: 6,
  },
  fundingScroll: {
    paddingRight: 8,
    marginBottom: 8,
  },
  fundingCard: {
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: 10,
    marginRight: 10,
    minWidth: 120,
  },
  fundingCardSelected: {
    borderColor: colors.success,
    backgroundColor: 'rgba(0, 217, 165, 0.04)',
  },
  fundingIcon: {
    position: 'absolute',
    right: 6,
    top: 6,
  },
  fundingCardName: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: colors.textPrimary,
  },
  fundingCardBalance: {
    fontFamily: 'Poppins',
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyAccounts: {
    fontFamily: 'Poppins',
    fontSize: 12,
    color: colors.textMuted,
    marginVertical: 4,
  },
  sendBtn: {
    marginTop: 12,
    borderRadius: borderRadius.md,
    height: 46,
    overflow: 'hidden',
    ...shadows.medium,
  },
  sendBtnGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnText: {
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
    color: colors.textPrimary,
    letterSpacing: 0.5,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
    marginLeft: 4,
  },
  payeeCard: {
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
  iconText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 16,
  },
  payeeContent: {
    flex: 1,
  },
  payeeTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  payeeSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  
  // Success Screen
  successContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  successBox: {
    width: width * 0.85,
    backgroundColor: 'rgba(21, 25, 43, 0.95)',
    borderRadius: 32,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
    ...shadows.large,
  },
  checkCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    ...shadows.medium,
  },
  successTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 20,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  successSubtitle: {
    fontFamily: 'Poppins',
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 16,
    textAlign: 'center',
  },
  successAmount: {
    fontFamily: 'Poppins-Bold',
    fontSize: 40,
    color: colors.textPrimary,
    marginBottom: 24,
  },
  successCard: {
    width: '100%',
    backgroundColor: colors.border,
    borderRadius: borderRadius.md,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  successRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 4,
  },
  successLabel: {
    fontFamily: 'Poppins',
    fontSize: 12,
    color: colors.textSecondary,
  },
  successValue: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: colors.textPrimary,
  },
  doneButton: {
    width: '100%',
    height: 48,
    borderRadius: 24,
    backgroundColor: '#8875FF',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.medium,
  },
  doneButtonText: {
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  
  // PIN Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'flex-end',
  },
  pinBox: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    padding: spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loadingBox: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  loadingText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 16,
  },
  pinHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  pinTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
    color: colors.textPrimary,
    letterSpacing: 1,
  },
  closeModal: {
    padding: 4,
  },
  pinDescription: {
    fontFamily: 'Poppins',
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginVertical: 12,
  },
  pinDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.textMuted,
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pinHint: {
    fontFamily: 'Poppins',
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  pinErrorText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    color: colors.error,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  pinKeyboard: {
    marginTop: 8,
  },
  keyboardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 4,
  },
  keyboardBtn: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyboardText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 22,
    color: colors.textPrimary,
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
