// Finny Banking - Account Management, Dummy Account Linking & Transfers
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Dimensions,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { useTranslation } from 'react-i18next';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  getLinkedBankAccounts,
  createDummyBankAccount,
  getBeneficiariesList,
  addDummyBeneficiary,
  executeDummyTransfer,
  getAllCustomerTransactions,
} from '../api/backendClient';

const { width } = Dimensions.get('window');

const AccountsScreen = ({ navigation, route }) => {
  const { t } = useTranslation();
  const { userId, userProfile, setUserProfile, token } = useUser();

  const [accounts, setAccounts] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [bannerMessage, setBannerMessage] = useState(null);
  const [showFullAccount, setShowFullAccount] = useState({});

  // Modals: Link Account, Account Details, Transfer Money, Add Beneficiary
  const [linkModalVisible, setLinkModalVisible] = useState(false);
  const [selectedAccountType, setSelectedAccountType] = useState('Savings');
  const [detailAccount, setDetailAccount] = useState(null);

  const [transferModalVisible, setTransferModalVisible] = useState(false);
  const [transferFromId, setTransferFromId] = useState('');
  const [selectedBeneficiary, setSelectedBeneficiary] = useState(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferConfirmStep, setTransferConfirmStep] = useState(false);
  const [transferError, setTransferError] = useState('');
  const [transferIdempotencyKey, setTransferIdempotencyKey] = useState('');

  const [showAddBenForm, setShowAddBenForm] = useState(false);
  const [newBenName, setNewBenName] = useState('');
  const [newBenAcct, setNewBenAcct] = useState('');

  const toggleAccountVisibility = (id) => {
    setShowFullAccount((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatINR = (amount) => {
    try {
      return Number(amount || 0).toLocaleString('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    } catch {
      return `₹${Number(amount || 0).toFixed(2)}`;
    }
  };

  const loadAccountManagementData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [accRes, benRes, txRes] = await Promise.all([
        getLinkedBankAccounts(userId, token),
        getBeneficiariesList(userId, token).catch(() => ({ beneficiaries: [] })),
        getAllCustomerTransactions({ limit: 5 }, userId, token).catch(() => ({ transactions: [] })),
      ]);

      const accList = accRes.accounts || [];
      setAccounts(accList);
      setBeneficiaries(benRes.beneficiaries || []);
      setRecentTransactions(txRes.transactions || []);

      const total = accList.reduce((sum, acc) => {
        if ((acc.account_type || acc.accountType || '').toLowerCase() === 'credit') return sum;
        return sum + Number(acc.availableBalance ?? acc.balance ?? 0);
      }, 0);
      if (setUserProfile) {
        setUserProfile((prev) => (prev ? { ...prev, balance: total } : prev));
      }
    } catch (e) {
      setError(e.message || 'Could not load accounts. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [userId, token, setUserProfile]);

  useEffect(() => {
    loadAccountManagementData();
  }, [loadAccountManagementData, route?.params?.refreshTimestamp]);

  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', () => {
      loadAccountManagementData();
    });
    return unsubscribe;
  }, [navigation, loadAccountManagementData]);

  const handleLinkDummyAccount = async (allowMultiple = false) => {
    setActionLoading(true);
    setBannerMessage(null);
    setError(null);
    try {
      const res = await createDummyBankAccount(
        { accountType: selectedAccountType, allowMultiple, initialBalance: 50000 },
        userId,
        token
      );
      setLinkModalVisible(false);
      setBannerMessage(
        res.message ||
          `Your Finny Demo Bank ${selectedAccountType} account has been created and linked with ₹50,000.`
      );
      await loadAccountManagementData();
    } catch (err) {
      setError(err.message || 'Could not create dummy bank account.');
    } finally {
      setActionLoading(false);
    }
  };

  const openTransferForAccount = (account = null) => {
    const defaultAcc = account || accounts[0] || null;
    setTransferFromId(defaultAcc ? defaultAcc.id : '');
    setSelectedBeneficiary(beneficiaries[0] || null);
    setTransferAmount('');
    setTransferConfirmStep(false);
    setTransferError('');
    setShowAddBenForm(false);
    setTransferIdempotencyKey(`ui_tx_${userId}_${Date.now()}`);
    setTransferModalVisible(true);
  };

  const handleAddBeneficiary = async () => {
    if (!newBenName.trim() || newBenName.trim().length < 2) {
      setTransferError('Please enter a beneficiary name (at least 2 characters).');
      return;
    }
    setActionLoading(true);
    setTransferError('');
    try {
      const res = await addDummyBeneficiary(
        { name: newBenName.trim(), accountNumber: newBenAcct.trim() },
        userId,
        token
      );
      setNewBenName('');
      setNewBenAcct('');
      setShowAddBenForm(false);
      const benRes = await getBeneficiariesList(userId, token);
      setBeneficiaries(benRes.beneficiaries || []);
      if (res.beneficiary) setSelectedBeneficiary(res.beneficiary);
    } catch (err) {
      setTransferError(err.message || 'Could not add dummy beneficiary.');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrepareTransferConfirmation = () => {
    setTransferError('');
    const amt = Number(transferAmount);
    if (!transferFromId) {
      setTransferError('Please select a source linked account.');
      return;
    }
    if (!selectedBeneficiary) {
      setTransferError('Please select a beneficiary.');
      return;
    }
    if (!isFinite(amt) || amt <= 0) {
      setTransferError('Please enter a valid positive transfer amount.');
      return;
    }
    const src = accounts.find((a) => a.id === transferFromId);
    if (src && Number(src.availableBalance ?? src.balance ?? 0) < amt) {
      setTransferError(`Insufficient balance in ${src.account_name}.`);
      return;
    }
    setTransferConfirmStep(true);
  };

  const handleConfirmTransfer = async () => {
    setActionLoading(true);
    setTransferError('');
    try {
      const res = await executeDummyTransfer(
        {
          fromAccountId: transferFromId,
          toBeneficiaryId: selectedBeneficiary.beneficiaryId || selectedBeneficiary.id,
          toRecipient: selectedBeneficiary.name,
          amount: Number(transferAmount),
          idempotencyKey: transferIdempotencyKey,
        },
        userId,
        token
      );
      setTransferModalVisible(false);
      setBannerMessage(
        `${res.message} Remaining balance: ${formatINR(res.newBalance)} (Ref: ${res.transaction?.transactionReference || 'SIMULATED'}).`
      );
      await loadAccountManagementData();
    } catch (err) {
      setTransferError(err.message || 'Transfer failed.');
      setTransferConfirmStep(false);
    } finally {
      setActionLoading(false);
    }
  };

  const totalBalance = accounts.reduce((sum, acc) => {
    if ((acc.account_type || acc.type) === 'credit') return sum;
    return sum + Number(acc.availableBalance ?? acc.balance ?? 0);
  }, 0);

  useScreenNarration(
    'Here is your Account Management page. You can link a Finny Demo Bank account, transfer funds to beneficiaries, and review your balances and recent transactions.'
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.headerIconButton}
            onPress={() => {
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.navigate('Main');
            }}
          >
            <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t('accounts.title') || 'Accounts'}</Text>
          <TouchableOpacity style={styles.headerIconButton} onPress={loadAccountManagementData}>
            <Ionicons name="refresh" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Total Net Worth */}
        <View style={styles.totalContainer}>
          <Text style={styles.totalLabel}>{t('accounts.totalNetWorth') || 'TOTAL SIMULATED BALANCE'}</Text>
          <Text style={styles.totalAmount}>{formatINR(totalBalance)}</Text>
          <View style={styles.changeBadge}>
            <Ionicons name="shield-checkmark" size={14} color={colors.success} />
            <Text style={styles.changeText}>
              Finny Demo Bank • {accounts.length} Linked {accounts.length === 1 ? 'Account' : 'Accounts'}
            </Text>
          </View>
        </View>

        {bannerMessage ? (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={styles.successBannerText}>{bannerMessage}</Text>
          </View>
        ) : null}

        {/* Account Actions Toolbar */}
        <View style={styles.actionsToolbar}>
          <TouchableOpacity
            style={styles.primaryActionBtn}
            onPress={() => setLinkModalVisible(true)}
            disabled={actionLoading}
          >
            <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryActionText}>
              {accounts.length === 0 ? 'Link Dummy Account' : 'Create Another Dummy Account'}
            </Text>
          </TouchableOpacity>

          {accounts.length > 0 ? (
            <TouchableOpacity
              style={styles.secondaryActionBtn}
              onPress={() => openTransferForAccount(accounts[0])}
            >
              <Ionicons name="send-outline" size={17} color={colors.primary} />
              <Text style={styles.secondaryActionText}>Transfer Money</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Linked Accounts List or Empty Linking CTA */}
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : error ? (
          <View style={styles.centered}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadAccountManagementData}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : accounts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="wallet-outline" size={40} color={colors.primary} />
            <Text style={styles.emptyTitle}>No Linked Bank Accounts</Text>
            <Text style={styles.emptySubtitle}>
              Create and link a simulated Finny Demo Bank account with ₹50,000 virtual funds to test voice and manual transfers.
            </Text>
            <TouchableOpacity
              style={styles.emptyCtaBtn}
              onPress={() => {
                setSelectedAccountType('Savings');
                setLinkModalVisible(true);
              }}
            >
              <Text style={styles.emptyCtaText}>Link Finny Demo Bank Account</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.accountsList}>
            {accounts.map((account) => {
              const type = (account.account_type || account.accountType || 'savings').toLowerCase();
              const isVisible = showFullAccount[account.id];
              const displayNumber = isVisible
                ? account.fullAccountNumber || account.account_number
                : account.account_number;
              const isCredit = type === 'credit';
              const availBal = account.availableBalance ?? account.balance ?? 0;

              return (
                <View key={account.id} style={styles.accountCardWrap}>
                  <LinearGradient
                    colors={['#6A52FC', '#429BFB']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0.6 }}
                    style={styles.accountCard}
                  >
                    <View style={styles.cardDecor1} />
                    <View style={styles.cardDecor2} />

                    <View style={styles.cardTopRow}>
                      <View style={styles.iconCircle}>
                        <Ionicons name={isCredit ? 'card' : 'wallet'} size={18} color="#FFFFFF" />
                      </View>
                      <View style={{ marginLeft: 10, flex: 1 }}>
                        <Text style={styles.accBankText}>{account.bankName || 'Finny Demo Bank'}</Text>
                        <Text style={styles.accTypeText}>
                          {type.charAt(0).toUpperCase() + type.slice(1)} Account • IFSC {account.ifscCode || 'FINY0001234'}
                        </Text>
                      </View>
                      <View style={styles.activeStatusPill}>
                        <Text style={styles.activeStatusText}>{account.accountStatus || account.status || 'Active'}</Text>
                      </View>
                    </View>

                    <View style={styles.acctNumberRow}>
                      <Text style={styles.accName}>{displayNumber}</Text>
                      <TouchableOpacity
                        onPress={() => toggleAccountVisibility(account.id)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons
                          name={isVisible ? 'eye-off-outline' : 'eye-outline'}
                          size={18}
                          color="#FFFFFF"
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.cardFooter}>
                      <View>
                        <Text style={styles.balLabel}>Available Balance (Simulated)</Text>
                        <Text style={styles.balAmount}>{formatINR(availBal)}</Text>
                      </View>
                      <View style={styles.currencyBadge}>
                        <Text style={styles.currencyLabel}>Currency</Text>
                        <Text style={styles.currencyValue}>{account.currency || 'INR'}</Text>
                      </View>
                    </View>
                  </LinearGradient>

                  {/* Per-Account Management Actions */}
                  <View style={styles.cardActionsRow}>
                    <TouchableOpacity
                      style={styles.cardActionBtn}
                      onPress={() => setDetailAccount(account)}
                    >
                      <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
                      <Text style={styles.cardActionText}>View Details</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.cardActionBtn}
                      onPress={() => openTransferForAccount(account)}
                    >
                      <Ionicons name="swap-horizontal-outline" size={16} color={colors.primary} />
                      <Text style={styles.cardActionText}>Transfer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.cardActionBtn}
                      onPress={() => navigation.navigate('Transactions', { accountId: account.id })}
                    >
                      <Ionicons name="receipt-outline" size={16} color={colors.primary} />
                      <Text style={styles.cardActionText}>History</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Recent Simulated Transactions */}
        <View style={styles.statsSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Transactions')}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          {recentTransactions.length === 0 ? (
            <View style={styles.emptyTxBox}>
              <Text style={styles.emptyTxText}>
                No transactions yet. Link a dummy account or transfer funds to Mano to get started.
              </Text>
            </View>
          ) : (
            <View style={styles.txListBox}>
              {recentTransactions.map((tx, idx) => {
                const isCredit = tx.type === 'credit';
                const statusColor =
                  tx.transactionStatus === 'Failed'
                    ? colors.error
                    : tx.transactionStatus === 'Pending'
                    ? '#FFB84D'
                    : colors.success;
                return (
                  <View
                    key={tx.transactionId || tx.id || idx}
                    style={[styles.txRow, idx < recentTransactions.length - 1 && styles.txRowBorder]}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {tx.receiverName ? `${tx.transactionType} • ${tx.receiverName}` : tx.description}
                      </Text>
                      <Text style={styles.txMeta} numberOfLines={1}>
                        {tx.transactionId || tx.id} • {tx.transactionType} •{' '}
                        {tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN') : ''}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.txAmt, { color: isCredit ? colors.success : colors.error }]}>
                        {isCredit ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </Text>
                      <Text style={[styles.txStatusText, { color: statusColor }]}>
                        {tx.transactionStatus || 'Successful'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Quick Stats Section */}
        <View style={styles.statsSection}>
          <Text style={styles.sectionTitle}>Account Holder Overview</Text>
          <View style={styles.statsGrid}>
            <StatCard
              icon="person"
              value={userProfile ? `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim() : '—'}
              label="Account Holder"
              color={colors.primary}
            />
            <StatCard
              icon="business"
              value="Finny Demo Bank"
              label="Simulated Bank"
              color={colors.success}
            />
          </View>
        </View>

        <View style={{ height: 50 }} />
      </ScrollView>

      {/* Modal 1: Link / Create Dummy Account */}
      <Modal visible={linkModalVisible} transparent animationType="fade" onRequestClose={() => setLinkModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {accounts.length === 0 ? 'Link Dummy Bank Account' : 'Create Another Dummy Account'}
            </Text>
            <Text style={styles.modalSubtitle}>
              Creates a simulated Finny Demo Bank account with ₹50,000.00 balance and demo IFSC FINY0001234.
            </Text>

            <View style={styles.typeToggleRow}>
              {['Savings', 'Current'].map((acctType) => (
                <TouchableOpacity
                  key={acctType}
                  style={[
                    styles.typeChip,
                    selectedAccountType === acctType && styles.typeChipSelected,
                  ]}
                  onPress={() => setSelectedAccountType(acctType)}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      selectedAccountType === acctType && styles.typeChipTextSelected,
                    ]}
                  >
                    {acctType}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setLinkModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                disabled={actionLoading}
                onPress={() => handleLinkDummyAccount(accounts.length > 0)}
              >
                {actionLoading ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.modalConfirmText}>Create & Link</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal 2: Account Details */}
      <Modal visible={Boolean(detailAccount)} transparent animationType="fade" onRequestClose={() => setDetailAccount(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Dummy Account Details</Text>
            {detailAccount ? (
              <View style={styles.detailsList}>
                <DetailRow label="Bank Name" value={detailAccount.bankName || 'Finny Demo Bank'} />
                <DetailRow label="Holder Name" value={detailAccount.accountHolderName || userProfile?.first_name || 'Customer'} />
                <DetailRow label="Account Number" value={detailAccount.fullAccountNumber || detailAccount.account_number} />
                <DetailRow label="IFSC Code" value={detailAccount.ifscCode || 'FINY0001234'} />
                <DetailRow label="Account Type" value={(detailAccount.accountType || 'savings').toUpperCase()} />
                <DetailRow label="Account ID" value={detailAccount.accountId || detailAccount.id} />
                <DetailRow label="Available Balance" value={formatINR(detailAccount.availableBalance ?? detailAccount.balance)} />
                <DetailRow label="Status" value={detailAccount.accountStatus || 'Active'} />
              </View>
            ) : null}
            <TouchableOpacity style={styles.modalConfirmBtn} onPress={() => setDetailAccount(null)}>
              <Text style={styles.modalConfirmText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal 3: Simulated Transfer & Beneficiary Manager */}
      <Modal visible={transferModalVisible} transparent animationType="fade" onRequestClose={() => setTransferModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Simulated Money Transfer</Text>
            {transferError ? <Text style={styles.modalErrorText}>{transferError}</Text> : null}

            {transferConfirmStep ? (
              <View>
                <Text style={styles.modalSubtitle}>
                  Confirm transferring {formatINR(Number(transferAmount))} to {selectedBeneficiary?.name} ({selectedBeneficiary?.bankName})?
                </Text>
                <View style={styles.modalButtons}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setTransferConfirmStep(false)}
                  >
                    <Text style={styles.modalCancelText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.modalConfirmBtn}
                    disabled={actionLoading}
                    onPress={handleConfirmTransfer}
                  >
                    {actionLoading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.modalConfirmText}>Confirm & Send</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View>
                <Text style={styles.inputLabel}>Select Beneficiary</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {beneficiaries.map((ben) => {
                      const active = selectedBeneficiary?.id === ben.id;
                      return (
                        <TouchableOpacity
                          key={ben.id}
                          style={[styles.typeChip, active && styles.typeChipSelected]}
                          onPress={() => setSelectedBeneficiary(ben)}
                        >
                          <Text style={[styles.typeChipText, active && styles.typeChipTextSelected]}>
                            {ben.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity
                      style={styles.typeChip}
                      onPress={() => setShowAddBenForm((v) => !v)}
                    >
                      <Text style={styles.typeChipText}>+ Add New</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>

                {showAddBenForm ? (
                  <View style={styles.addBenBox}>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="Beneficiary Name (e.g. Karthik)"
                      placeholderTextColor={colors.textMuted}
                      value={newBenName}
                      onChangeText={setNewBenName}
                    />
                    <TextInput
                      style={styles.modalInput}
                      placeholder="Dummy Account No. (optional)"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="number-pad"
                      value={newBenAcct}
                      onChangeText={setNewBenAcct}
                    />
                    <TouchableOpacity style={styles.saveBenBtn} onPress={handleAddBeneficiary} disabled={actionLoading}>
                      <Text style={styles.saveBenText}>Save Beneficiary</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                <Text style={styles.inputLabel}>Amount (INR)</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Enter amount (e.g. 100)"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="numeric"
                  value={transferAmount}
                  onChangeText={setTransferAmount}
                />

                <View style={styles.modalButtons}>
                  <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setTransferModalVisible(false)}>
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalConfirmBtn} onPress={handlePrepareTransferConfirmation}>
                    <Text style={styles.modalConfirmText}>Review Transfer</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const DetailRow = ({ label, value }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

const StatCard = ({ icon, value, label, color }) => (
  <View style={styles.statCard}>
    <View style={styles.statIconWrap}>
      <Ionicons name={icon} size={20} color={color} />
    </View>
    <View style={{ marginTop: 12 }}>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  </View>
);

const getStyles = () =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingBottom: spacing.xl },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    headerIconButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
      fontFamily: 'Poppins',
    },
    totalContainer: {
      alignItems: 'center',
      marginTop: spacing.sm,
      marginBottom: spacing.md,
    },
    totalLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontFamily: 'Poppins',
      marginBottom: 4,
    },
    totalAmount: {
      fontSize: 32,
      fontWeight: '700',
      color: colors.textPrimary,
      fontFamily: 'Poppins',
    },
    changeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(0, 217, 165, 0.15)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 20,
      marginTop: 8,
    },
    changeText: {
      fontSize: 12,
      color: colors.success,
      marginLeft: 6,
      fontWeight: '500',
      fontFamily: 'Poppins',
    },
    successBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(0, 217, 165, 0.14)',
      borderColor: 'rgba(0, 217, 165, 0.4)',
      borderWidth: 1,
      marginHorizontal: spacing.lg,
      marginBottom: spacing.md,
      padding: 12,
      borderRadius: 12,
      gap: 8,
    },
    successBannerText: {
      flex: 1,
      fontSize: 13,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    actionsToolbar: {
      flexDirection: 'row',
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
      gap: 10,
      flexWrap: 'wrap',
    },
    primaryActionBtn: {
      flex: 1,
      minWidth: 160,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primary,
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 6,
    },
    primaryActionText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 13,
    },
    secondaryActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primary,
      borderRadius: 14,
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 6,
    },
    secondaryActionText: {
      color: colors.primary,
      fontWeight: '700',
      fontSize: 13,
    },
    emptyCard: {
      marginHorizontal: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: 24,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: {
      marginTop: 12,
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    emptySubtitle: {
      marginTop: 6,
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 19,
    },
    emptyCtaBtn: {
      marginTop: 16,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    emptyCtaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    accountsList: { paddingHorizontal: spacing.lg, gap: spacing.lg },
    accountCardWrap: { gap: 8 },
    accountCard: {
      width: '100%',
      minHeight: 184,
      borderRadius: 24,
      padding: spacing.lg,
      overflow: 'hidden',
      position: 'relative',
      justifyContent: 'space-between',
    },
    cardDecor1: {
      position: 'absolute',
      top: -20,
      right: -20,
      width: 140,
      height: 140,
      borderRadius: 70,
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    cardDecor2: {
      position: 'absolute',
      bottom: -60,
      right: 20,
      width: 120,
      height: 120,
      borderRadius: 60,
      backgroundColor: 'rgba(255,255,255,0.1)',
    },
    cardTopRow: { flexDirection: 'row', alignItems: 'center' },
    iconCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: 'rgba(255,255,255,0.2)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    accBankText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
    accTypeText: { fontSize: 11, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
    activeStatusPill: {
      backgroundColor: 'rgba(0, 217, 165, 0.28)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    activeStatusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
    acctNumberRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 },
    accName: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10 },
    balLabel: { fontSize: 11, color: 'rgba(255,255,255,0.75)', marginBottom: 4 },
    balAmount: { fontSize: 24, fontWeight: '700', color: '#FFFFFF' },
    currencyBadge: { alignItems: 'flex-end' },
    currencyLabel: { fontSize: 10, color: 'rgba(255,255,255,0.7)' },
    currencyValue: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', marginTop: 2 },
    cardActionsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 10,
    },
    cardActionText: { color: colors.textPrimary, fontSize: 12, fontWeight: '600' },
    statsSection: { marginTop: spacing.xl, paddingHorizontal: spacing.lg },
    sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    viewAllText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
    emptyTxBox: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTxText: { color: colors.textSecondary, fontSize: 13 },
    txListBox: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
    txRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
    txTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    txMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 3 },
    txAmt: { fontSize: 14, fontWeight: '700' },
    txStatusText: { fontSize: 11, fontWeight: '600', marginTop: 2 },
    statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    statCard: {
      width: (width - spacing.lg * 2 - 12) / 2,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statIconWrap: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: colors.surfaceLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    statLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
    centered: { paddingVertical: 80, alignItems: 'center', justifyContent: 'center' },
    errorText: { color: colors.error, marginBottom: 16, textAlign: 'center', paddingHorizontal: 20 },
    retryBtn: { backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
    retryBtnText: { color: '#FFFFFF', fontWeight: '600' },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalCard: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, marginBottom: 8 },
    modalSubtitle: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginBottom: 14 },
    modalErrorText: { color: colors.error, fontSize: 13, marginBottom: 10 },
    typeToggleRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    typeChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceLight,
    },
    typeChipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    typeChipText: { color: colors.textPrimary, fontWeight: '600', fontSize: 13 },
    typeChipTextSelected: { color: '#FFFFFF' },
    modalButtons: { flexDirection: 'row', gap: 10, marginTop: 12 },
    modalCancelBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    modalCancelText: { color: colors.textPrimary, fontWeight: '600' },
    modalConfirmBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.primary,
      alignItems: 'center',
    },
    modalConfirmText: { color: '#FFFFFF', fontWeight: '700' },
    detailsList: { gap: 8, marginBottom: 16 },
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
    detailLabel: { color: colors.textSecondary, fontSize: 13 },
    detailValue: { color: colors.textPrimary, fontSize: 13, fontWeight: '600' },
    inputLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 6 },
    modalInput: {
      backgroundColor: colors.surfaceLight,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.textPrimary,
      marginBottom: 10,
    },
    addBenBox: {
      backgroundColor: colors.surfaceLight,
      padding: 10,
      borderRadius: 12,
      marginBottom: 10,
    },
    saveBenBtn: {
      backgroundColor: colors.success,
      paddingVertical: 9,
      borderRadius: 10,
      alignItems: 'center',
    },
    saveBenText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  });

export default AccountsScreen;

let _stylesCache = null;
let _stylesTheme = null;

const styles = new Proxy(
  {},
  {
    get(target, prop) {
      const theme = global.isDarkMode;
      if (_stylesCache && _stylesTheme === theme) {
        return _stylesCache[prop];
      }
      _stylesTheme = theme;
      _stylesCache = getStyles();
      return _stylesCache[prop];
    },
    ownKeys() {
      return Reflect.ownKeys(getStyles());
    },
    getOwnPropertyDescriptor(target, prop) {
      return Reflect.getOwnPropertyDescriptor(getStyles(), prop);
    },
  }
);
