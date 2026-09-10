import React, { useState, useEffect } from 'react';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  SafeAreaView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { colors, spacing, shadows, borderRadius, gradients } from '../theme/colors';
import AsyncStorage from '@react-native-async-storage/async-storage';

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

const showAlert = (title, message) => {
  if (Platform.OS === 'web') {
    alert(`${title}: ${message}`);
  } else {
    Alert.alert(title, message);
  }
};

export default function RequestMoneyScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('received'); // 'received' | 'sent'
  const [requestMode, setRequestMode] = useState(null); // null | 'upi' | 'bank'
  
  // Form states
  const [targetVal, setTargetVal] = useState('');
  const [amountVal, setAmountVal] = useState('');
  const [notesVal, setNotesVal] = useState('');
  
  // API states
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [error, setError] = useState('');

  const fetchRequests = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${BASE_URL}/api/requests/list`, {
        method: 'GET',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to retrieve request history.');
      }
      const data = await response.json();
      setRequests(data.requests || []);
    } catch (err) {
      setError(err.message || 'Error fetching requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleSubmitRequest = async () => {
    const target = targetVal.trim();
    const amount = amountVal.trim();

    if (!target || !amount) {
      showAlert('Validation Error', 'Please satisfy all input fields.');
      return;
    }

    if (isNaN(amount) || Number(amount) <= 0) {
      showAlert('Validation Error', 'Amount must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${BASE_URL}/api/requests/create`, {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          type: requestMode,
          target,
          amount: Number(amount),
          notes: notesVal.trim()
        })
      });

      const data = await response.json();
      if (!response.ok) {
        showAlert('Request Failed', data.error || 'Failed to file payment request.');
        return;
      }

      showAlert('Success', 'Payment request sent successfully.');
      setTargetVal('');
      setAmountVal('');
      setNotesVal('');
      setRequestMode(null);
      fetchRequests();
    } catch (err) {
      showAlert('Error', 'Unable to reach the request server.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (requestId, action) => {
    setActionLoadingId(requestId);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${BASE_URL}/api/requests/respond`, {
        method: 'POST',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requestId, action })
      });

      const data = await response.json();
      if (!response.ok) {
        showAlert('Action Failed', data.error || `Failed to ${action} request.`);
        return;
      }

      showAlert('Success', action === 'pay' ? 'Payment processed and ledger updated.' : 'Request declined.');
      fetchRequests();
    } catch (err) {
      showAlert('Error', 'Connection failed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatCurrency = (num) => {
    if (isNaN(num)) return '₹0';
    return '₹' + Number(num).toLocaleString('en-IN');
  };

  // Filter requests lists
  const receivedReqs = requests.filter(r => r.requesteeId !== r.requesterId && r.requesteeId === Number(AsyncStorage.getItem('userId') || r.requesteeId));
  // Note: if user is requestee, they received it
  // Wait, let's look up using local stored userId or check in listRequests API where requesterId is not current user
  const incomingRequests = requests.filter(r => r.otherName && r.requesteeId !== r.requesterId && r.status === 'pending');
  // Wait! In the controller, we return:
  // "incoming" means requesteeId === current_user
  // "outgoing" means requesterId === current_user
  // Let's check which is which in the list of returned requests.
  // In the controller, `otherUserId` was resolved correctly.
  // So:
  // - Incoming: `requesteeId === current_user`
  // - Outgoing: `requesterId === current_user`
  // Since we don't have the current user ID easily available synchronously during filter,
  // let's parse JWT or check which type based on the requesteeId.
  // Wait, we can fetch user profile or retrieve from async storage!
  const [currentUserId, setCurrentUserId] = useState(null);

  useEffect(() => {
    const fetchId = async () => {
      const uid = await AsyncStorage.getItem('userId');
      setCurrentUserId(Number(uid) || 1);
    };
    fetchId();
  }, []);

  const incoming = requests.filter(r => r.requesteeId === currentUserId);
  const outgoing = requests.filter(r => r.requesterId === currentUserId);

  return (
    <ScreenBackground edges={['top', 'bottom']}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Request Money</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {requestMode === null ? (
            <>
              {/* Option Selector Cards */}
              <Text style={styles.sectionHeading}>Send a Payment Request</Text>
              <View style={styles.optionsRow}>
                <TouchableOpacity 
                  style={styles.optionCard}
                  onPress={() => setRequestMode('upi')}
                  activeOpacity={0.8}
                >
                  <LinearGradient colors={gradients.secondary} style={styles.optionIconContainer}>
                    <Ionicons name="logo-whatsapp" size={28} color="#FFFFFF" />
                  </LinearGradient>
                  <Text style={styles.optionTitle}>via UPI</Text>
                  <Text style={styles.optionDesc}>Request using target UPI ID</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={styles.optionCard}
                  onPress={() => setRequestMode('bank')}
                  activeOpacity={0.8}
                >
                  <LinearGradient colors={gradients.primary} style={styles.optionIconContainer}>
                    <Ionicons name="business" size={28} color={colors.surface} />
                  </LinearGradient>
                  <Text style={styles.optionTitle}>via Bank Account</Text>
                  <Text style={styles.optionDesc}>Request using Account Number</Text>
                </TouchableOpacity>
              </View>

              {/* Tabs for History */}
              <View style={styles.tabsContainer}>
                <TouchableOpacity
                  style={[styles.tabButton, activeTab === 'received' && styles.activeTabButton]}
                  onPress={() => setActiveTab('received')}
                >
                  <Text style={[styles.tabText, activeTab === 'received' && styles.activeTabText]}>Received (Incoming)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.tabButton, activeTab === 'sent' && styles.activeTabButton]}
                  onPress={() => setActiveTab('sent')}
                >
                  <Text style={[styles.tabText, activeTab === 'sent' && styles.activeTabText]}>Sent (Outgoing)</Text>
                </TouchableOpacity>
              </View>

              {/* Lists content */}
              {loading ? (
                <View style={styles.centerContainer}>
                  <ActivityIndicator size="large" color={colors.primary} />
                </View>
              ) : activeTab === 'received' ? (
                incoming.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Ionicons name="mail-open-outline" size={44} color={colors.textSecondary} />
                    <Text style={styles.emptyText}>No incoming payment requests.</Text>
                  </View>
                ) : (
                  incoming.map(req => (
                    <View key={req.id} style={styles.requestCard}>
                      <View style={styles.requestCardHeader}>
                        <View>
                          <Text style={styles.requestFrom}>{req.otherName}</Text>
                          <Text style={styles.requestDate}>Received: {req.createdAt ? req.createdAt.split('T')[0] : 'N/A'}</Text>
                        </View>
                        <Text style={styles.requestAmount}>{formatCurrency(req.amount)}</Text>
                      </View>
                      
                      {!!req.notes && (
                        <View style={styles.notesBox}>
                          <Text style={styles.notesText}>"{req.notes}"</Text>
                        </View>
                      )}

                      <View style={styles.requestCardFooter}>
                        <View style={[styles.statusBadge, 
                          req.status === 'paid' ? styles.badgePaid :
                          req.status === 'declined' ? styles.badgeDeclined : styles.badgePending
                        ]}>
                          <Text style={[styles.statusText, 
                            req.status === 'paid' ? { color: colors.success } :
                            req.status === 'declined' ? { color: colors.error } : { color: colors.warning }
                          ]}>
                            {req.status?.toUpperCase()}
                          </Text>
                        </View>

                        {req.status === 'pending' && (
                          <View style={styles.actionButtons}>
                            <TouchableOpacity 
                              style={styles.declineBtn}
                              onPress={() => handleRespond(req.id, 'decline')}
                              disabled={actionLoadingId !== null}
                            >
                              <Text style={styles.declineBtnText}>Decline</Text>
                            </TouchableOpacity>

                            <TouchableOpacity 
                              style={styles.payBtn}
                              onPress={() => handleRespond(req.id, 'pay')}
                              disabled={actionLoadingId !== null}
                            >
                              {actionLoadingId === req.id ? (
                                <ActivityIndicator size="small" color={colors.surface} />
                              ) : (
                                <Text style={styles.payBtnText}>Pay</Text>
                              )}
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </View>
                  ))
                )
              ) : (
                outgoing.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Ionicons name="paper-plane-outline" size={44} color={colors.textSecondary} />
                    <Text style={styles.emptyText}>No outgoing requests sent yet.</Text>
                  </View>
                ) : (
                  outgoing.map(req => (
                    <View key={req.id} style={styles.requestCard}>
                      <View style={styles.requestCardHeader}>
                        <View>
                          <Text style={styles.requestFrom}>{req.otherName}</Text>
                          <Text style={styles.requestDate}>Requested: {req.createdAt ? req.createdAt.split('T')[0] : 'N/A'}</Text>
                          <Text style={styles.requestTarget}>Target: {req.target}</Text>
                        </View>
                        <Text style={styles.requestAmount}>{formatCurrency(req.amount)}</Text>
                      </View>
                      
                      {!!req.notes && (
                        <View style={styles.notesBox}>
                          <Text style={styles.notesText}>"{req.notes}"</Text>
                        </View>
                      )}

                      <View style={styles.requestCardFooter}>
                        <View style={[styles.statusBadge, 
                          req.status === 'paid' ? styles.badgePaid :
                          req.status === 'declined' ? styles.badgeDeclined : styles.badgePending
                        ]}>
                          <Text style={[styles.statusText, 
                            req.status === 'paid' ? { color: colors.success } :
                            req.status === 'declined' ? { color: colors.error } : { color: colors.warning }
                          ]}>
                            {req.status?.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))
                )
              )}
            </>
          ) : (
            /* Request Entry Forms */
            <View style={styles.formCard}>
              <View style={styles.formHeader}>
                <Ionicons name={requestMode === 'upi' ? "logo-whatsapp" : "business"} size={22} color={colors.primary} />
                <Text style={styles.formTitle}>Request via {requestMode === 'upi' ? 'UPI' : 'Bank Account'}</Text>
              </View>

              <Text style={styles.inputLabel}>{requestMode === 'upi' ? 'UPI ID' : 'Bank Account Number'}</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.input}
                  placeholder={requestMode === 'upi' ? 'e.g. name@finny' : 'Enter target Account Number'}
                  placeholderTextColor={colors.textMuted}
                  value={targetVal}
                  onChangeText={setTargetVal}
                  autoCapitalize="none"
                />
              </View>

              <Text style={styles.inputLabel}>Requested Amount</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.input}
                  placeholder="Enter Amount (₹)"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={amountVal}
                  onChangeText={setAmountVal}
                />
              </View>

              <Text style={styles.inputLabel}>Add a Note (Optional)</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Dinner share, Rent split..."
                  placeholderTextColor={colors.textMuted}
                  value={notesVal}
                  onChangeText={setNotesVal}
                />
              </View>

              <View style={styles.formActions}>
                <TouchableOpacity 
                  style={styles.cancelBtn}
                  onPress={() => {
                    setRequestMode(null);
                    setTargetVal('');
                    setAmountVal('');
                    setNotesVal('');
                  }}
                  disabled={submitting}
                >
                  <Text style={styles.cancelBtnText}>Back</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={styles.submitBtn}
                  onPress={handleSubmitRequest}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={colors.surface} />
                  ) : (
                    <Text style={styles.submitBtnText}>Request Money</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingTop: spacing.xl,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 40,
    paddingTop: spacing.md,
  },
  sectionHeading: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  optionCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    ...shadows.small,
  },
  optionIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: {
    fontSize: 14,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  optionDesc: {
    fontSize: 10,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    textAlign: 'center',
  },

  // Tabs
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: borderRadius.md,
  },
  activeTabButton: {
    backgroundColor: colors.border,
  },
  tabText: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
  },
  activeTabText: {
    color: colors.primary,
    fontFamily: 'Poppins-Bold',
  },

  // Request Cards
  requestCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.small,
  },
  requestCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  requestFrom: {
    fontSize: 15,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  requestDate: {
    fontSize: 11,
    fontFamily: 'Poppins',
    color: colors.textMuted,
    marginTop: 2,
  },
  requestTarget: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    color: colors.primary,
    marginTop: 2,
  },
  requestAmount: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
  },
  notesBox: {
    backgroundColor: colors.border,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  notesText: {
    fontSize: 12,
    fontFamily: 'Poppins',
    fontStyle: 'italic',
    color: colors.textSecondary,
  },
  requestCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    paddingTop: spacing.sm,
  },
  statusBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  badgePending: {
    backgroundColor: 'rgba(255, 184, 77, 0.12)',
    borderColor: colors.warning + '40',
  },
  badgePaid: {
    backgroundColor: 'rgba(0, 217, 165, 0.12)',
    borderColor: colors.success + '40',
  },
  badgeDeclined: {
    backgroundColor: 'rgba(255, 107, 107, 0.12)',
    borderColor: colors.error + '40',
  },
  statusText: {
    fontSize: 9,
    fontFamily: 'Poppins-Bold',
    letterSpacing: 0.5,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  declineBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.error + 'bb',
  },
  declineBtnText: {
    color: colors.error,
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
  },
  payBtn: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  payBtnText: {
    color: colors.surface,
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
  },

  // Form Cards
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...shadows.small,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
  },
  formTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    borderRadius: borderRadius.md,
    borderWidth: 1.5,
    borderColor: 'rgba(0, 217, 165, 0.15)',
    paddingHorizontal: spacing.sm,
    height: 48,
    marginBottom: spacing.lg,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    ...Platform.select({ web: { outlineStyle: 'none' } }),
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: colors.textSecondary,
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
  },
  submitBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: colors.surface,
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
  },

  centerContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    paddingVertical: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    fontSize: 13,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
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
