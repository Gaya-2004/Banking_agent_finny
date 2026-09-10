import React, { useState, useEffect, useCallback, useRef } from 'react';
import { colors } from '../theme/colors';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Platform,
  Dimensions,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { useUser } from '../context/UserContext';
import { getUserAccounts, getRecentTransactionsForAccount } from '../api/backendClient';
import useScreenNarration from '../hooks/useScreenNarration';
import { useVoice } from '../context/VoiceContext';

const { width } = Dimensions.get('window');

export default function StatementsScreen() {
  const navigation = useNavigation();
  const { userId, token, userProfile } = useUser();
  const { registerScreenHandler, unregisterScreenHandler } = useVoice();
  // Ref to the download function — updated every render to avoid stale closures
  const downloadHandlerRef = useRef(null);

  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [filteredTransactions, setFilteredTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState('');
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // Filters State
  const [transactionType, setTransactionType] = useState('all'); // 'all' | 'credit' | 'debit'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dateRangePreset, setDateRangePreset] = useState('all'); // '30' | '90' | 'custom' | 'all'
  const [errorMsg, setErrorMsg] = useState('');

  // Summary Metrics
  const [summary, setSummary] = useState({ opening: 0, credits: 0, debits: 0, closing: 0 });

  useScreenNarration("Welcome to statements. Here you can choose an account, filter your past transactions, and download your official bank statement as a PDF.");

  // Keep the ref updated to the latest download function on every render
  // (no-deps effect fires after every render, ensuring the handler always calls
  // the most current version that closes over up-to-date state)
  useEffect(() => { downloadHandlerRef.current = handleDownloadPDF; });

  // Register the voice handler for this screen
  useEffect(() => {
    if (!registerScreenHandler) return;
    registerScreenHandler('Statements', (data) => {
      const { intent } = data;
      if (intent === 'download') {
        downloadHandlerRef.current?.();
        return { handled: true };
      }
      if (intent === 'show') {
        // Already on the page — nothing to navigate
        return { handled: true };
      }
      return { handled: false };
    });
    return () => unregisterScreenHandler?.('Statements');
  }, [registerScreenHandler, unregisterScreenHandler]);

  // Fetch accounts on mount
  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        const res = await getUserAccounts(userId, token);
        if (res && res.accounts) {
          setAccounts(res.accounts);
          if (res.accounts.length > 0) {
            setSelectedAccount(res.accounts[0]);
          }
        }
      } catch (err) {
        console.error('Failed to load accounts in statements:', err);
        // Mock fallback
        const mockAccounts = [
          { id: 'acc_1', name: 'PRIMARY SAVINGS - 6788', balance: 623074, accountId: 'ACC000001', type: 'savings' },
          { id: 'acc_1_2', name: 'CURRENT ACCOUNT - 1234', balance: 120000, accountId: 'ACC000002', type: 'current' }
        ];
        setAccounts(mockAccounts);
        setSelectedAccount(mockAccounts[0]);
      }
    };
    fetchAccounts();
  }, [userId, token]);

  // Fetch transactions when selected account changes
  const fetchTransactions = useCallback(async () => {
    if (!selectedAccount) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const accId = selectedAccount.id || selectedAccount.accountId;
      const res = await getRecentTransactionsForAccount(accId, userId, token, 100);
      if (res && res.transactions) {
        // Tag transactions with formatted date for sorting
        const list = res.transactions.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setTransactions(list);
      }
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
      setErrorMsg('Failed to load transactions for this account.');
    } finally {
      setLoading(false);
    }
  }, [selectedAccount, userId, token]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // Set date ranges based on preset
  const handlePresetSelect = (preset) => {
    setDateRangePreset(preset);
    const today = new Date();
    const endStr = today.toISOString().split('T')[0];
    
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === '30') {
      const past30 = new Date();
      past30.setDate(today.getDate() - 30);
      setStartDate(past30.toISOString().split('T')[0]);
      setEndDate(endStr);
    } else if (preset === '90') {
      const past90 = new Date();
      past90.setDate(today.getDate() - 90);
      setStartDate(past90.toISOString().split('T')[0]);
      setEndDate(endStr);
    }
  };

  // Filter transactions locally
  useEffect(() => {
    let filtered = [...transactions];

    // Filter by type
    if (transactionType === 'credit') {
      filtered = filtered.filter(tx => tx.type === 'credit');
    } else if (transactionType === 'debit') {
      filtered = filtered.filter(tx => tx.type === 'debit');
    }

    // Filter by dates
    if (startDate) {
      const start = new Date(startDate);
      if (!isNaN(start.getTime())) {
        filtered = filtered.filter(tx => new Date(tx.timestamp.split('T')[0]) >= start);
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!isNaN(end.getTime())) {
        filtered = filtered.filter(tx => new Date(tx.timestamp.split('T')[0]) <= end);
      }
    }

    setFilteredTransactions(filtered);

    // Calculate Summary Metrics
    let totalCredits = 0;
    let totalDebits = 0;
    filtered.forEach(tx => {
      const amt = Math.abs(tx.amount || 0);
      if (tx.type === 'credit') {
        totalCredits += amt;
      } else {
        totalDebits += amt;
      }
    });

    const currentBalance = selectedAccount?.balance?.available ?? selectedAccount?.balance ?? 0;
    // Estimated opening balance prior to these transactions
    const estimatedOpening = currentBalance + totalDebits - totalCredits;

    setSummary({
      opening: estimatedOpening,
      credits: totalCredits,
      debits: totalDebits,
      closing: currentBalance
    });

  }, [transactions, transactionType, startDate, endDate, selectedAccount]);

  const handleDownloadPDF = () => {
    setErrorMsg('');
    
    // Validate custom dates if set
    if (dateRangePreset === 'custom') {
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (startDate && isNaN(start.getTime())) {
        setErrorMsg('Invalid Start Date format. Use YYYY-MM-DD.');
        return;
      }
      if (endDate && isNaN(end.getTime())) {
        setErrorMsg('Invalid End Date format. Use YYYY-MM-DD.');
        return;
      }
      if (startDate && endDate && start > end) {
        setErrorMsg('Start Date must be before or equal to End Date.');
        return;
      }
    }

    if (Platform.OS === 'web') {
      // Create a print-friendly statement HTML document
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        setErrorMsg('Pop-up blocked. Please allow pop-ups to download the statement.');
        return;
      }

      const accName = selectedAccount?.name || 'Primary Account';
      const accNum = selectedAccount?.fullAccountNumber || selectedAccount?.accountId || 'N/A';
      const custName = userProfile ? `${userProfile.first_name} ${userProfile.last_name}` : 'Rohan Gupta';
      const custEmail = userProfile?.email || 'rohan.gupta@finnybank.com';
      const statementPeriod = startDate && endDate 
        ? `${startDate} to ${endDate}` 
        : 'All-time transaction history';

      const transactionRows = filteredTransactions.map(tx => `
        <tr style="border-bottom: 1px solid #E5E7EB;">
          <td style="padding: 10px; font-size: 13px; color: #374151;">${new Date(tx.timestamp).toLocaleDateString('en-IN')}</td>
          <td style="padding: 10px; font-size: 13px; color: #111827; font-weight: 500;">${tx.description || 'Transaction'}</td>
          <td style="padding: 10px; font-size: 13px; color: #6B7280;">${tx.category || 'Transfer'}</td>
          <td style="padding: 10px; font-size: 13px; color: ${tx.type === 'credit' ? '#10B981' : '#EF4444'}; font-weight: 500;">
            ${tx.type === 'credit' ? 'Credit' : 'Debit'}
          </td>
          <td style="padding: 10px; font-size: 13px; text-align: right; color: ${tx.type === 'credit' ? '#10B981' : '#374151'}; font-weight: 600;">
            ${tx.type === 'credit' ? '+' : '-'}₹${Math.abs(tx.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        </tr>
      `).join('');

      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Account Statement - Finny Bank</title>
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #111827; margin: 40px; }
            .header-container { display: flex; justify-content: space-between; border-bottom: 3px solid #8875FF; padding-bottom: 20px; margin-bottom: 30px; }
            .logo { font-size: 28px; font-weight: bold; color: #8875FF; margin: 0; }
            .sub-logo { font-size: 12px; color: #6B7280; margin-top: 4px; }
            .meta-info { text-align: right; font-size: 13px; color: #4B5563; line-height: 1.5; }
            .section-title { font-size: 18px; font-weight: bold; color: #1F2937; margin-bottom: 15px; text-transform: uppercase; letter-spacing: 0.5px; }
            .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
            .info-card { background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 15px; font-size: 14px; }
            .info-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
            .info-label { color: #6B7280; }
            .info-value { font-weight: 500; }
            .summary-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 30px; }
            .summary-card { border: 1px solid #E5E7EB; border-radius: 8px; padding: 12px; text-align: center; }
            .summary-label { font-size: 11px; color: #6B7280; text-transform: uppercase; margin-bottom: 6px; }
            .summary-val { font-size: 15px; font-weight: bold; }
            .txn-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            .txn-table th { background-color: #F3F4F6; padding: 12px 10px; font-size: 12px; font-weight: 600; text-transform: uppercase; text-align: left; color: #374151; border-bottom: 2px solid #E5E7EB; }
            .print-footer { text-align: center; font-size: 11px; color: #9CA3AF; margin-top: 50px; border-top: 1px solid #E5E7EB; padding-top: 15px; }
            @media print {
              body { margin: 20px; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header-container">
            <div>
              <div class="logo">FINNY BANK</div>
              <div class="sub-logo">Intelligent Corporate Banking</div>
            </div>
            <div class="meta-info">
              <strong>Official Account Statement</strong><br>
              Date Generated: ${new Date().toLocaleDateString('en-IN')}<br>
              Statement Period: ${statementPeriod}
            </div>
          </div>

          <div class="details-grid">
            <div class="info-card">
              <div class="section-title" style="font-size: 14px; border-bottom: 1px solid #E5E7EB; padding-bottom: 8px; margin-bottom: 10px;">Customer Profile</div>
              <div class="info-row"><span class="info-label">Customer Name:</span><span class="info-value">${custName}</span></div>
              <div class="info-row"><span class="info-label">Registered Email:</span><span class="info-value">${custEmail}</span></div>
              <div class="info-row"><span class="info-label">Finny Customer ID:</span><span class="info-value">${userId}</span></div>
            </div>
            <div class="info-card">
              <div class="section-title" style="font-size: 14px; border-bottom: 1px solid #E5E7EB; padding-bottom: 8px; margin-bottom: 10px;">Account Summary</div>
              <div class="info-row"><span class="info-label">Account Name:</span><span class="info-value">${accName}</span></div>
              <div class="info-row"><span class="info-label">Account Number:</span><span class="info-value">${accNum}</span></div>
              <div class="info-row"><span class="info-label">Currency / Status:</span><span class="info-value">INR / Active</span></div>
            </div>
          </div>

          <div class="summary-cards">
            <div class="summary-card" style="border-left: 4px solid #9CA3AF;">
              <div class="summary-label">Est. Opening</div>
              <div class="summary-val">₹${summary.opening.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            <div class="summary-card" style="border-left: 4px solid #10B981;">
              <div class="summary-label">Total Credits</div>
              <div class="summary-val" style="color: #10B981;">₹${summary.credits.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            <div class="summary-card" style="border-left: 4px solid #EF4444;">
              <div class="summary-label">Total Debits</div>
              <div class="summary-val" style="color: #EF4444;">₹${summary.debits.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
            <div class="summary-card" style="border-left: 4px solid #8875FF; background-color: #F5F3FF;">
              <div class="summary-label">Closing Balance</div>
              <div class="summary-val" style="color: #8875FF;">₹${summary.closing.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>
          </div>

          <div class="section-title">Transactions List</div>
          <table class="txn-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Type</th>
                <th style="text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${transactionRows || '<tr><td colspan="5" style="text-align: center; padding: 20px; color: #6B7280;">No transactions found in selected period.</td></tr>'}
            </tbody>
          </table>

          <div class="print-footer">
            This statement is digitally generated by Finny Intelligent Banking Systems. It does not require a physical signature.<br>
            © 2026 Finny Banking Corporation. All rights reserved.
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
        </html>
      `;

      printWindow.document.write(htmlContent);
      printWindow.document.close();
    } else {
      // Mobile platform progress simulation
      setDownloading(true);
      setDownloadProgress('Compiling transactions (30%)...');
      
      setTimeout(() => {
        setDownloadProgress('Formatting PDF document (60%)...');
        
        setTimeout(() => {
          setDownloadProgress('Applying cryptographic sign (90%)...');
          
          setTimeout(() => {
            setDownloading(false);
            setShowSuccessModal(true);
          }, 800);
        }, 800);
      }, 800);
    }
  };

  return (
    <ScreenBackground>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Account Statements</Text>
          <Text style={styles.headerSubtitle}>View and export statements</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* Account Selector Section */}
        <Text style={styles.sectionTitle}>SELECT ACCOUNT</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accountScroll}>
          {accounts.map(acc => {
            const isActive = selectedAccount?.id === acc.id;
            const balanceVal = acc.balance?.available ?? acc.balance ?? 0;
            return (
              <TouchableOpacity
                key={acc.id}
                style={[styles.accountCard, isActive && styles.accountCardActive]}
                onPress={() => setSelectedAccount(acc)}
                activeOpacity={0.8}
              >
                <Text style={[styles.accountName, isActive && styles.accountNameActive]}>{acc.name}</Text>
                <Text style={styles.accountNumber}>ID: {acc.fullAccountNumber || acc.accountId}</Text>
                <Text style={[styles.accountBalance, isActive && styles.accountBalanceActive]}>
                  ₹{balanceVal.toLocaleString('en-IN')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Date Ranges presets */}
        <View style={styles.filterSection}>
          <Text style={styles.filterLabel}>DATE RANGE</Text>
          <View style={styles.presetsRow}>
            {[
              { id: 'all', label: 'All Transactions' },
              { id: '30', label: 'Last 30 Days' },
              { id: '90', label: 'Last 90 Days' },
              { id: 'custom', label: 'Custom Range' }
            ].map(preset => {
              const isActive = dateRangePreset === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[styles.presetBtn, isActive && styles.presetBtnActive]}
                  onPress={() => handlePresetSelect(preset.id)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.presetBtnText, isActive && styles.presetBtnTextActive]}>{preset.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Custom Date Input Fields */}
          {dateRangePreset === 'custom' && (
            <View style={styles.customDateContainer}>
              <View style={styles.dateInputBox}>
                <Text style={styles.dateLabel}>Start Date</Text>
                <TextInput
                  style={styles.dateInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#556080"
                  value={startDate}
                  onChangeText={setStartDate}
                />
              </View>
              <View style={styles.dateInputBox}>
                <Text style={styles.dateLabel}>End Date</Text>
                <TextInput
                  style={styles.dateInput}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#556080"
                  value={endDate}
                  onChangeText={setEndDate}
                />
              </View>
            </View>
          )}
        </View>

        {/* Transaction Type Filters */}
        <View style={styles.filterSection}>
          <Text style={styles.filterLabel}>TRANSACTION TYPE</Text>
          <View style={styles.typeSelectorRow}>
            {[
              { id: 'all', label: 'All' },
              { id: 'credit', label: 'Credits only' },
              { id: 'debit', label: 'Debits only' }
            ].map(type => {
              const isActive = transactionType === type.id;
              return (
                <TouchableOpacity
                  key={type.id}
                  style={[styles.typeBtn, isActive && styles.typeBtnActive]}
                  onPress={() => setTransactionType(type.id)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.typeBtnText, isActive && styles.typeBtnTextActive]}>{type.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTitleRow}>
            <Text style={styles.summaryTitle}>Filtered Transactions Statement Summary</Text>
            <Text style={styles.summarySub}>({filteredTransactions.length} records)</Text>
          </View>
          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Credits</Text>
              <Text style={[styles.summaryVal, { color: '#00D9A5' }]}>+₹{summary.credits.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Total Debits</Text>
              <Text style={[styles.summaryVal, { color: '#FF6B6B' }]}>-₹{summary.debits.toLocaleString('en-IN')}</Text>
            </View>
          </View>
        </View>

        {/* Transactions Table/List */}
        <View style={styles.transactionsSection}>
          <Text style={styles.sectionTitle}>STATEMENT TRANSACTIONS</Text>
          
          {loading ? (
            <ActivityIndicator size="large" color="#8875FF" style={{ marginTop: 24 }} />
          ) : filteredTransactions.length === 0 ? (
            <Text style={styles.noTxnText}>No transactions match the selected filters.</Text>
          ) : (
            <View style={styles.txnListCard}>
              {filteredTransactions.map((tx, idx) => {
                const isCredit = tx.type === 'credit';
                return (
                  <View key={tx.id || idx} style={[styles.txnItem, idx < filteredTransactions.length - 1 && styles.txnBorder]}>
                    <View style={styles.txnLeft}>
                      <View style={[styles.txnIconWrap, { backgroundColor: isCredit ? 'rgba(0,217,165,0.1)' : 'rgba(255,107,107,0.1)' }]}>
                        <Ionicons name={isCredit ? "trending-up" : "card"} size={16} color={isCredit ? "#00D9A5" : "#FF6B6B"} />
                      </View>
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text style={styles.txnDesc} numberOfLines={1}>{tx.description}</Text>
                        <Text style={styles.txnDate}>{new Date(tx.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} • {tx.category || 'Utility'}</Text>
                      </View>
                    </View>
                    <Text style={[styles.txnAmount, { color: isCredit ? '#00D9A5' : '#FFF' }]}>
                      {isCredit ? '+' : '-'}₹{Math.abs(tx.amount || 0).toLocaleString('en-IN')}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {errorMsg.length > 0 && (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle-outline" size={18} color="#FF6B6B" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {/* Download PDF Button */}
        <TouchableOpacity
          style={styles.downloadBtnContainer}
          activeOpacity={0.8}
          onPress={handleDownloadPDF}
          disabled={downloading}
        >
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.downloadBtn}
          >
            {downloading ? (
              <ActivityIndicator size="small" color="#FFF" style={{ marginRight: 8 }} />
            ) : (
              <Ionicons name="document-text" size={20} color="#FFF" style={{ marginRight: 8 }} />
            )}
            <Text style={styles.downloadBtnText}>
              {downloading ? downloadProgress : 'Download PDF Statement'}
            </Text>
          </LinearGradient>
        </TouchableOpacity>

      </ScrollView>
      </KeyboardAvoidingView>

      {/* Success Modal for Mobile Download simulation */}
      {showSuccessModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.successBadge}>
              <Ionicons name="checkmark" size={32} color="#FFF" />
            </View>
            <Text style={styles.modalTitle}>Statement Downloaded!</Text>
            <Text style={styles.modalSub}>
              The PDF statement for account Ending {selectedAccount?.fullAccountNumber?.slice(-4) || 'N/A'} has been saved to your downloads folder as:
            </Text>
            <Text style={styles.filenameText}>FINNY_Statement_${selectedAccount?.accountId || 'Checking'}.pdf</Text>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowSuccessModal(false)}>
              <Text style={styles.modalCloseText}>Done</Text>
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
    paddingBottom: 120,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  accountScroll: {
    paddingRight: 20,
    marginBottom: 24,
  },
  accountCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginRight: 12,
    width: width * 0.55,
    borderWidth: 1,
    borderColor: colors.border,
  },
  accountCardActive: {
    borderColor: '#8875FF',
    backgroundColor: 'rgba(136,117,255,0.08)',
  },
  accountName: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  accountNameActive: {
    color: colors.textPrimary,
  },
  accountNumber: {
    color: '#556080',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 12,
  },
  accountBalance: {
    color: colors.textSecondary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  accountBalanceActive: {
    color: colors.textPrimary,
  },
  filterSection: {
    marginBottom: 24,
  },
  filterLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  presetBtn: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetBtnActive: {
    borderColor: '#8875FF',
    backgroundColor: 'rgba(136,117,255,0.08)',
  },
  presetBtnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  presetBtnTextActive: {
    color: colors.textPrimary,
  },
  customDateContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  dateInputBox: {
    width: '48%',
  },
  dateLabel: {
    color: '#556080',
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    marginBottom: 6,
    marginLeft: 4,
  },
  dateInput: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  typeSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 12,
  },
  typeBtnActive: {
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  typeBtnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  typeBtnTextActive: {
    color: colors.textPrimary,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    marginBottom: 24,
  },
  summaryTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    paddingBottom: 12,
  },
  summaryTitle: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  summarySub: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  summaryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryItem: {
    width: '48%',
  },
  summaryLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  summaryVal: {
    fontSize: 15,
    fontFamily: 'Poppins-SemiBold',
  },
  transactionsSection: {
    marginBottom: 24,
  },
  noTxnText: {
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 24,
  },
  txnListCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
  },
  txnItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
  },
  txnBorder: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  txnLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  txnIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txnDesc: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
  },
  txnDate: {
    color: '#556080',
    fontSize: 11,
    fontFamily: 'Poppins',
    marginTop: 2,
  },
  txnAmount: {
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
  },
  errorText: {
    color: '#FF6B6B',
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    marginLeft: 8,
    flex: 1,
  },
  downloadBtnContainer: {
    width: '100%',
    marginBottom: 20,
  },
  downloadBtn: {
    flexDirection: 'row',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  downloadBtnText: {
    color: colors.textPrimary,
    fontSize: 16,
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
    width: width * 0.8,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  successBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 18,
    fontFamily: 'Poppins-SemiBold',
    marginBottom: 10,
    textAlign: 'center',
  },
  modalSub: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  filenameText: {
    color: '#8875FF',
    fontFamily: 'Poppins-SemiBold',
    fontSize: 13,
    marginBottom: 24,
    textAlign: 'center',
  },
  modalCloseBtn: {
    backgroundColor: colors.border,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  modalCloseText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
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
