// Finny Banking - Send Money Screen (GPay-style)
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { colors, gradients, shadows, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { useVoice } from '../context/VoiceContext';
import useScreenNarration from '../hooks/useScreenNarration';

const SCREEN_HEIGHT = Dimensions.get('window').height;

// Backend base URL logic
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');



export default function SendMoneyScreen({ navigation, route }) {
  const { userId, token, refreshUserProfile } = useUser();
  const { registerScreenHandler, unregisterScreenHandler } = useVoice();
  const sendHandlerRef = useRef(null);
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [selectedAccount, setSelectedAccount] = useState(null);
  
  // Recipient state
  const [recipientName, setRecipientName] = useState('');
  const [recipientAccount, setRecipientAccount] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');

  // Amount state
  const [amount, setAmount] = useState('0');

  // PIN Overlay state
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinDigits, setPinDigits] = useState('');
  const [pinError, setPinError] = useState('');

  // Processing & Success state
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successDetails, setSuccessDetails] = useState(null);

  useEffect(() => {
    if (route.params?.recipientName) {
      setRecipientName(route.params.recipientName);
    }
    if (route.params?.recipientAccount) {
      setRecipientAccount(route.params.recipientAccount);
    }
    if (route.params?.recipientPhone) {
      setRecipientPhone(route.params.recipientPhone);
    }
    if (route.params?.amount) {
      setAmount(String(route.params.amount));
    }
  }, [route.params]);

  useEffect(() => {
    sendHandlerRef.current = {
      setRecipientName,
      setAmount,
      recipientName,
      amount,
      selectedAccount,
      setShowPinModal,
      setPinDigits,
      setPinError,
    };
  });

  useEffect(() => {
    if (!registerScreenHandler) return;
    const handler = async (data) => {
      const h = sendHandlerRef.current;
      if (!h) return { handled: false };

      let updated = false;
      if (data.recipientName) {
        h.setRecipientName(String(data.recipientName));
        updated = true;
      }
      if (data.amount && Number(data.amount) > 0) {
        h.setAmount(String(data.amount));
        updated = true;
      }
      if (data.action === 'sync_from_agent') {
        return { handled: true };
      }
      if (data.isPayIntent && (data.recipientName || h.recipientName) && Number(data.amount || h.amount) > 0) {
        h.setPinDigits('');
        h.setPinError('');
        h.setShowPinModal(true);
        return { handled: true, speech: 'Please enter your UPI PIN to authorize the transfer.' };
      }
      if (updated) {
        const who = data.recipientName || h.recipientName;
        const amt = data.amount || h.amount;
        return {
          handled: true,
          speech: who && Number(amt) > 0
            ? `Entered ₹${amt} to ${who}. Say confirm or tap Send to proceed.`
            : who
            ? `Entered recipient ${who}. How much would you like to send?`
            : `Entered amount ₹${amt}. Who would you like to send it to?`,
        };
      }
      return { handled: false };
    };
    registerScreenHandler('SendMoney', handler);
    return () => unregisterScreenHandler?.('SendMoney');
  }, [registerScreenHandler, unregisterScreenHandler]);

  // Voice Navigation
  useScreenNarration("To send money, just type the recipient's details, enter the amount in the center, choose your funding account, and securely enter your UPI PIN.");

  // Fetch sender accounts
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
      console.error('Error fetching accounts for send money:', err);
    } finally {
      setLoadingAccounts(false);
    }
  }, [userId, token]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts, userId]);

  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', () => {
      fetchAccounts();
    });
    return unsubscribe;
  }, [navigation, fetchAccounts]);

  // Handle virtual numerical keyboard clicks for GPay central amount
  const handleKeyboardPress = (val) => {
    if (val === 'delete') {
      if (amount.length <= 1) {
        setAmount('0');
      } else {
        setAmount(amount.slice(0, -1));
      }
    } else if (val === '.') {
      if (!amount.includes('.')) {
        setAmount(amount + '.');
      }
    } else {
      if (amount === '0') {
        setAmount(val);
      } else {
        // Limit to 8 digits
        if (amount.length < 8) {
          setAmount(amount + val);
        }
      }
    }
  };

  // Trigger PIN Modal
  const handleSendPress = () => {
    const numAmt = parseFloat(amount);
    if (!recipientName.trim()) {
      alert('Please enter a recipient name.');
      return;
    }
    if (!recipientPhone.trim() && !recipientAccount.trim()) {
      alert('Please enter either a phone number or an account number.');
      return;
    }
    if (isNaN(numAmt) || numAmt <= 0) {
      alert('Please enter a valid transfer amount.');
      return;
    }
    if (!selectedAccount) {
      alert('Please select a source bank account.');
      return;
    }
    if (selectedAccount.balance < numAmt) {
      alert('Insufficient funds in the selected account.');
      return;
    }

    setPinDigits('');
    setPinError('');
    setShowPinModal(true);
  };

  // Virtual secure keyboard inside PIN Prompt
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

    // If 4 digits entered, verify
    if (newPin.length === 4) {
      if (newPin === '1234') {
        // Correct PIN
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
              toUserPhoneOrName: recipientPhone.trim() || recipientAccount.trim() || recipientName.trim(),
              amount: parseFloat(amount)
            })
          });

          if (response.ok) {
            const data = await response.json();
            setSuccessDetails(data);
            setIsSuccess(true);
            setShowPinModal(false);
            if (Platform.OS !== 'web') {
              Vibration.vibrate([0, 100, 50, 100]); // double buzz on success!
            }
            refreshUserProfile?.(); // Refresh context profile balance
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
        // Wrong PIN
        if (Platform.OS !== 'web') {
          Vibration.vibrate(200); // short buzz on error
        }
        setPinError('Incorrect UPI PIN. Please try again.');
        setPinDigits('');
      }
    }
  };

  return (
    <ScreenBackground edges={['top']}>
      {isSuccess ? (
        // Stunning GPay-style Success Screen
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
            <Text style={styles.successSubtitle}>Sent to {successDetails?.recipientName || recipientName}</Text>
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
        // Standard GPay-style Payment Page
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.headerRow}>
            <TouchableOpacity 
              style={styles.backBtn}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Send Money</Text>
            <View style={{ width: 44 }} />
          </View>

          {/* Top Recipient Info with Three Stacked Fields */}
          <View style={styles.recipientSection}>
            <View style={styles.recipientCardStacked}>
              {/* Field 1: Recipient Name */}
              <View style={styles.inputFieldContainer}>
                <Text style={styles.inputFieldLabel}>RECIPIENT NAME</Text>
                <View style={styles.inputFieldRow}>
                  <Ionicons name="person-outline" size={16} color={colors.primary} style={styles.inputFieldIcon} />
                  <TextInput
                    style={styles.recipientTextInput}
                    placeholder="Enter recipient's name"
                    placeholderTextColor={colors.textMuted}
                    value={recipientName}
                    onChangeText={(val) => setRecipientName(val)}
                  />
                </View>
              </View>

              {/* Field 2: Account Number */}
              <View style={styles.inputFieldContainer}>
                <Text style={styles.inputFieldLabel}>ACCOUNT NUMBER</Text>
                <View style={styles.inputFieldRow}>
                  <Ionicons name="card-outline" size={16} color={colors.primary} style={styles.inputFieldIcon} />
                  <TextInput
                    style={styles.recipientTextInput}
                    placeholder="Enter account number (e.g. ACC0000002)"
                    placeholderTextColor={colors.textMuted}
                    value={recipientAccount}
                    onChangeText={(val) => setRecipientAccount(val)}
                  />
                </View>
              </View>

              {/* Field 3: Phone Number / UPI ID */}
              <View style={styles.inputFieldContainer}>
                <Text style={styles.inputFieldLabel}>PHONE NUMBER / UPI ID</Text>
                <View style={styles.inputFieldRow}>
                  <Ionicons name="call-outline" size={16} color={colors.primary} style={styles.inputFieldIcon} />
                  <TextInput
                    style={styles.recipientTextInput}
                    keyboardType="default"
                    placeholder="Enter phone number or UPI ID (e.g. mano@finny)"
                    placeholderTextColor={colors.textMuted}
                    value={recipientPhone}
                    onChangeText={(val) => setRecipientPhone(val)}
                  />
                </View>
              </View>
            </View>
          </View>

          {/* Center Large Amount display */}
          <View style={styles.amountSection}>
            <View style={styles.amountWrap}>
              <Text style={styles.currencySymbol}>₹</Text>
              <Text style={styles.amountVal}>
                {parseFloat(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                {amount.endsWith('.') && '.'}
              </Text>
            </View>
            <Text style={styles.inputSubtitle}>Enter amount to transfer</Text>
          </View>

          {/* Bottom Funding Accounts list */}
          <View style={styles.bottomPanel}>
            <Text style={styles.panelTitle}>Choose Account to Pay From</Text>
            
            {loadingAccounts ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: spacing.md }} />
            ) : accounts.length === 0 ? (
              <Text style={styles.emptyAccounts}>No funding accounts available.</Text>
            ) : (
              <View style={styles.accountsRow}>
                {accounts.map(acct => {
                  const isSelected = selectedAccount?.id === acct.id;
                  return (
                    <TouchableOpacity
                      key={acct.id}
                      style={[
                        styles.accountCard,
                        isSelected && styles.accountCardSelected
                      ]}
                      activeOpacity={0.85}
                      onPress={() => setSelectedAccount(acct)}
                    >
                      <Ionicons 
                        name={isSelected ? "checkmark-circle" : "ellipse-outline"} 
                        size={20} 
                        color={isSelected ? colors.success : colors.textMuted} 
                        style={styles.accountIcon} 
                      />
                      <Text style={styles.accountName} numberOfLines={1}>{acct.name}</Text>
                      <Text style={styles.accountBalance}>Balance: ₹{acct.balance.toLocaleString()}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Glowing Send Button */}
            <TouchableOpacity
              style={styles.sendBtn}
              activeOpacity={0.9}
              onPress={handleSendPress}
            >
              <LinearGradient
                colors={['#6A52FC', '#429BFB']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.sendBtnGradient}
              >
                <Text style={styles.sendBtnText}>Pay & Send Money</Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Numerical Keyboard */}
            <View style={styles.keyboard}>
              {[
                ['1', '2', '3'],
                ['4', '5', '6'],
                ['7', '8', '9'],
                ['.', '0', 'delete']
              ].map((row, rIdx) => (
                <View key={rIdx} style={styles.keyboardRow}>
                  {row.map((btn) => (
                    <TouchableOpacity
                      key={btn}
                      style={styles.keyboardBtn}
                      activeOpacity={0.7}
                      onPress={() => handleKeyboardPress(btn)}
                    >
                      {btn === 'delete' ? (
                        <Ionicons name="backspace-outline" size={22} color={colors.textPrimary} />
                      ) : (
                        <Text style={styles.keyboardText}>{btn}</Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>
          </View>

          {/* Secure UPI PIN Prompt Modal Overlay */}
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
                      Sending ₹{parseFloat(amount).toLocaleString()} to {recipientName}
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
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLight,
  },
  headerTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 18,
    color: colors.textPrimary,
  },
  recipientSection: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    zIndex: 999, // Ensure suggestions float above amount display
  },
  recipientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...shadows.medium,
  },
  recipientCardStacked: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: 8,
  },
  inputFieldContainer: {
    marginBottom: 6,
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
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    height: 38,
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
  recipientAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 20,
    color: colors.textPrimary,
  },
  recipientDetails: {
    marginLeft: 14,
    flex: 1,
  },
  recipientInput: {
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    color: colors.textPrimary,
    paddingVertical: 2,
  },
  recipientMeta: {
    fontFamily: 'Poppins',
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  dropdownContainer: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    top: 205,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.md,
    ...shadows.large,
    maxHeight: 180,
    zIndex: 9999,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  dropdownAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(111, 80, 248, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarTextMin: {
    fontFamily: 'Poppins',
    fontSize: 14,
    color: colors.primary,
  },
  dropdownName: {
    fontFamily: 'Poppins',
    fontSize: 14,
    color: colors.textPrimary,
  },
  dropdownPhone: {
    fontFamily: 'Poppins',
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  amountSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
  },
  amountWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currencySymbol: {
    fontFamily: 'Poppins-Bold',
    fontSize: 32,
    color: colors.textPrimary,
    marginRight: 8,
    marginTop: -8,
  },
  amountVal: {
    fontFamily: 'Poppins-Bold',
    fontSize: 56,
    color: colors.textPrimary,
    letterSpacing: -1,
  },
  inputSubtitle: {
    fontFamily: 'Poppins',
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  bottomPanel: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  panelTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.md,
  },
  emptyAccounts: {
    fontFamily: 'Poppins',
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    marginVertical: 12,
  },
  accountsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  accountCard: {
    flex: 1,
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: 12,
  },
  accountCardSelected: {
    borderColor: colors.success,
    backgroundColor: 'rgba(0, 217, 165, 0.04)',
  },
  accountIcon: {
    position: 'absolute',
    right: 8,
    top: 8,
  },
  accountName: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: colors.textPrimary,
    paddingRight: 16,
  },
  accountBalance: {
    fontFamily: 'Poppins',
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
  },
  sendBtn: {
    marginTop: spacing.md,
    borderRadius: 24,
    height: 48,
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
    fontSize: 15,
    color: colors.textPrimary,
    letterSpacing: 0.5,
  },
  keyboard: {
    marginTop: spacing.md,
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
    justifyContent: 'center',
  },
  loadingText: {
    fontFamily: 'Poppins',
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 18,
  },
  pinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pinTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 16,
    color: colors.textPrimary,
    letterSpacing: 2,
  },
  closeModal: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDescription: {
    fontFamily: 'Poppins',
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
    marginVertical: spacing.lg,
  },
  pinDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pinHint: {
    fontFamily: 'Poppins',
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  pinErrorText: {
    fontFamily: 'Poppins-Medium',
    fontSize: 12,
    color: colors.error,
    textAlign: 'center',
  },
  pinKeyboard: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  successContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  successBox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  checkCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.large,
    marginBottom: spacing.xl,
  },
  successTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 26,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  successSubtitle: {
    fontFamily: 'Poppins',
    fontSize: 16,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 6,
    textAlign: 'center',
  },
  successAmount: {
    fontFamily: 'Poppins-Bold',
    fontSize: 48,
    color: colors.textPrimary,
    marginTop: spacing.md,
    letterSpacing: -1,
  },
  successCard: {
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginTop: spacing.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  successRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 6,
  },
  successLabel: {
    fontFamily: 'Poppins',
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
  },
  successValue: {
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
    color: colors.textPrimary,
  },
  doneButton: {
    marginTop: spacing.xl * 1.5,
    backgroundColor: '#FFFFFF',
    height: 50,
    width: 180,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.medium,
  },
  doneButtonText: {
    fontFamily: 'Poppins-Bold',
    fontSize: 16,
    color: '#0F1F40',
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
