import React, { useState, useEffect } from 'react';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  Platform,
  Modal
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenBackground from '../components/ScreenBackground';
import { colors, spacing, shadows, borderRadius } from '../theme/colors';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LOAN_TYPES = [
  { id: 'personal', title: 'Personal Loan', icon: 'person-outline', description: 'Quick funds for personal needs' },
  { id: 'home', title: 'Home Loan', icon: 'home-outline', description: 'Buy or build your dream home' },
  { id: 'education', title: 'Education Loan', icon: 'school-outline', description: 'Invest in your future' },
  { id: 'vehicle', title: 'Vehicle Loan', icon: 'car-outline', description: 'Finance your new or used vehicle' },
  { id: 'gold', title: 'Gold Loan', icon: 'cash-outline', description: 'Get instant cash against gold' },
  { id: 'business', title: 'Business Loan', icon: 'briefcase-outline', description: 'Grow your business' },
  { id: 'lap', title: 'Loan Against Property (LAP)', icon: 'business-outline', description: 'Leverage your property value' },
];

const LOAN_CHECKLISTS = {
  personal: {
    title: 'Personal Loan Eligibility',
    eligibility: [
      'Age: 21–60 years',
      'Stable monthly income (₹15k–₹25k+ monthly)',
      'CIBIL score: 650+ (700+ preferred)',
      'Employment: Salaried / Self-employed'
    ],
    keyFactors: [
      'Monthly salary & stable income streams',
      'Credit score & payment history',
      'Existing EMIs & ongoing liabilities'
    ],
    note: null
  },
  home: {
    title: 'Home Loan Eligibility',
    eligibility: [
      'Age: 21–65 years',
      'CIBIL score: 700+',
      'Stable monthly income (higher income preferred)',
      'Property details must be legally verified & approved'
    ],
    keyFactors: [
      'Income stability and job security',
      'Overall market property value',
      'Requested loan repayment tenure'
    ],
    note: null
  },
  education: {
    title: 'Education Loan Eligibility',
    eligibility: [
      'Confirmed admission to a recognized college/institution',
      'Co-applicant (parent or guardian) is required',
      'Student age: 18+ years',
      'Past academic performance record'
    ],
    keyFactors: [
      'Category of selected course',
      'Institution reputation & ranking',
      'Co-applicant verified monthly income'
    ],
    note: null
  },
  vehicle: {
    title: 'Vehicle Loan Eligibility',
    eligibility: [
      'Age: 21–65 years',
      'CIBIL score: 650+',
      'Minimum monthly income criteria satisfied',
      'Employment & job profile stability'
    ],
    keyFactors: [
      'On-road vehicle cost & brand',
      'Offered down payment amount',
      'Household verified income level'
    ],
    note: null
  },
  gold: {
    title: 'Gold Loan Eligibility',
    eligibility: [
      'Age: 18+ years',
      'Must own gold assets / jewellery'
    ],
    keyFactors: [
      'Gold purity verification (usually 18–22K)',
      'Total net weight of the gold',
      'Live market gold evaluation rates'
    ],
    note: '👉 Quick verification & easy approval (no high credit score required).'
  },
  business: {
    title: 'Business Loan Eligibility',
    eligibility: [
      'Business active vintage: 1–3 years',
      'CIBIL score: 650+',
      'Stable business net profit margins',
      'Clean financial records & files'
    ],
    keyFactors: [
      'Annual business profitability',
      'Overall turnover & cash flow sheets',
      'Business sector growth & stability'
    ],
    note: null
  },
  lap: {
    title: 'Loan Against Property Eligibility',
    eligibility: [
      'Age: 21–65 years',
      'Must own clean residential or commercial property title',
      'CIBIL score: 650+'
    ],
    keyFactors: [
      'Appraised market property valuation',
      'Verified regular monthly income',
      'Repayment capacity & liabilities check'
    ],
    note: null
  }
};

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

export default function ApplyLoanScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('apply'); // 'apply' | 'active' | 'status'
  const [activeLoans, setActiveLoans] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Checklist modal states
  const [selectedLoanId, setSelectedLoanId] = useState(null);
  const [showChecklist, setShowChecklist] = useState(false);
  const [checkboxAccepted, setCheckboxAccepted] = useState(false);

  const fetchActiveLoans = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${BASE_URL}/api/user`, {
        method: 'GET',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        }
      });
      if (!response.ok) {
        throw new Error('Failed to retrieve active loans.');
      }
      const data = await response.json();
      setActiveLoans(data.user?.all_loans || []);
    } catch (err) {
      setError(err.message || 'Error fetching active loans.');
    } finally {
      setLoading(false);
    }
  };

  const fetchApplications = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const response = await fetch(`${BASE_URL}/api/loans/applications`, {
        method: 'GET',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'Content-Type': 'application/json'
        }
      });
      if (!response.ok) {
        throw new Error('Failed to retrieve applications.');
      }
      const data = await response.json();
      setApplications(data.applications || []);
    } catch (err) {
      setError(err.message || 'Error fetching applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'active') {
      fetchActiveLoans();
    } else if (activeTab === 'status') {
      fetchApplications();
    }
  }, [activeTab]);

  const handleCardClick = (loanId) => {
    setSelectedLoanId(loanId);
    setCheckboxAccepted(false);
    setShowChecklist(true);
  };

  const handleProceedToForm = () => {
    if (checkboxAccepted && selectedLoanId) {
      setShowChecklist(false);
      navigation.navigate('LoanForm', { loanType: selectedLoanId });
    }
  };

  const formatCurrency = (num) => {
    if (isNaN(num)) return '₹0';
    return '₹' + Number(num).toLocaleString('en-IN');
  };

  const renderActiveLoans = () => {
    if (loading) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Fetching active loans...</Text>
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.centerContainer}>
          <Ionicons name="alert-circle-outline" size={40} color={colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchActiveLoans}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (activeLoans.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Ionicons name="shield-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>No active loan accounts found.</Text>
          <TouchableOpacity style={styles.ctaButton} onPress={() => setActiveTab('apply')}>
            <Text style={styles.ctaButtonText}>Apply for a Loan</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return activeLoans.map((loan) => (
      <View key={loan.loanId || loan.id} style={styles.loanDisplayCard}>
        <View style={styles.loanCardHeader}>
          <View>
            <Text style={styles.loanCardType}>{loan.type} Loan</Text>
            <Text style={styles.loanCardAcc}>Acc Number: {loan.accountNumber || 'LNXXXXXX'}</Text>
          </View>
          <View style={styles.activeBadge}>
            <Text style={styles.activeBadgeText}>ACTIVE</Text>
          </View>
        </View>
        <View style={styles.loanCardBody}>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>Sanctioned Amount</Text>
            <Text style={styles.detailValHighlight}>{formatCurrency(loan.amount)}</Text>
          </View>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>Interest Rate</Text>
            <Text style={styles.detailVal}>{loan.interestRate}% p.a.</Text>
          </View>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>Tenure Months</Text>
            <Text style={styles.detailVal}>{loan.tenure?.months || 60} months</Text>
          </View>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>End Date</Text>
            <Text style={styles.detailVal}>{loan.tenure?.endDate || 'N/A'}</Text>
          </View>
        </View>
      </View>
    ));
  };

  const renderApplications = () => {
    if (loading) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Fetching submitted applications...</Text>
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.centerContainer}>
          <Ionicons name="alert-circle-outline" size={40} color={colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchApplications}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (applications.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.emptyText}>No submitted applications found.</Text>
          <TouchableOpacity style={styles.ctaButton} onPress={() => setActiveTab('apply')}>
            <Text style={styles.ctaButtonText}>Apply Now</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return applications.map((app) => (
      <View key={app.applicationId || app.id} style={styles.loanDisplayCard}>
        <View style={styles.loanCardHeader}>
          <View>
            <Text style={styles.loanCardType}>{app.type} Loan</Text>
            <Text style={styles.loanCardAcc}>App ID: {app.applicationId || 'N/A'}</Text>
          </View>
          <View style={[
            styles.statusBadge,
            app.status === 'approved' ? styles.badgeApproved :
            app.status === 'rejected' ? styles.badgeRejected : styles.badgePending
          ]}>
            <Text style={[
              styles.statusBadgeText,
              app.status === 'approved' ? { color: colors.success } :
              app.status === 'rejected' ? { color: colors.error } : { color: colors.warning }
            ]}>
              {app.status?.toUpperCase() || 'PENDING'}
            </Text>
          </View>
        </View>
        <View style={styles.loanCardBody}>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>Requested Amount</Text>
            <Text style={styles.detailValHighlight}>{formatCurrency(app.amount)}</Text>
          </View>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>Interest Rate (Estimated)</Text>
            <Text style={styles.detailVal}>{app.interestRate}% p.a.</Text>
          </View>
          <View style={styles.loanDetailRow}>
            <Text style={styles.detailLabel}>Date Applied</Text>
            <Text style={styles.detailVal}>{app.createdAt ? app.createdAt.split('T')[0] : 'N/A'}</Text>
          </View>

          {app.status === 'rejected' && app.rejectionReason && (
            <View style={styles.rejectionBox}>
              <Text style={styles.rejectionTitle}>Reason for Rejection:</Text>
              <Text style={styles.rejectionText}>{app.rejectionReason}</Text>
            </View>
          )}
        </View>
      </View>
    ));
  };

  const selectedChecklist = selectedLoanId ? LOAN_CHECKLISTS[selectedLoanId] : null;

  return (
    <ScreenBackground edges={['top', 'bottom']}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Loans Dashboard</Text>
          <View style={{ width: 40 }} /> {/* Spacer */}
        </View>

        {/* Tab Buttons bar */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'apply' && styles.activeTabButton]}
            onPress={() => setActiveTab('apply')}
          >
            <Text style={[styles.tabText, activeTab === 'apply' && styles.activeTabText]}>Apply Loan</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'active' && styles.activeTabButton]}
            onPress={() => setActiveTab('active')}
          >
            <Text style={[styles.tabText, activeTab === 'active' && styles.activeTabText]}>Active Loans</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'status' && styles.activeTabButton]}
            onPress={() => setActiveTab('status')}
          >
            <Text style={[styles.tabText, activeTab === 'status' && styles.activeTabText]}>Loan Status</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'apply' && (
            <>
              <Text style={styles.subtitle}>Select the type of loan you would like to apply for:</Text>
              {LOAN_TYPES.map((loan) => (
                <TouchableOpacity 
                  key={loan.id} 
                  style={styles.loanCard}
                  activeOpacity={0.8}
                  onPress={() => handleCardClick(loan.id)}
                >
                  <View style={styles.iconContainer}>
                    <Ionicons name={loan.icon} size={24} color={colors.primary} />
                  </View>
                  <View style={styles.loanInfo}>
                    <Text style={styles.loanTitle}>{loan.title}</Text>
                    <Text style={styles.loanDescription}>{loan.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              ))}
            </>
          )}

          {activeTab === 'active' && renderActiveLoans()}

          {activeTab === 'status' && renderApplications()}
        </ScrollView>

        {/* Eligibility Checklist Modal */}
        <Modal
          visible={showChecklist}
          transparent
          animationType="fade"
          onRequestClose={() => setShowChecklist(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{selectedChecklist?.title}</Text>
                <TouchableOpacity 
                  onPress={() => setShowChecklist(false)}
                  style={styles.modalCloseBtn}
                >
                  <Ionicons name="close" size={24} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
                {/* Eligibility requirements checklist */}
                <Text style={styles.modalSubheading}>Eligibility Checklist</Text>
                <View style={styles.checklistSection}>
                  {selectedChecklist?.eligibility.map((item, index) => (
                    <View key={index} style={styles.checklistItem}>
                      <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
                      <Text style={styles.checklistText}>{item}</Text>
                    </View>
                  ))}
                </View>

                {/* Key Factors */}
                <Text style={styles.modalSubheading}>Key Evaluation Factors</Text>
                <View style={styles.checklistSection}>
                  {selectedChecklist?.keyFactors.map((item, index) => (
                    <View key={index} style={styles.checklistItem}>
                      <Ionicons name="information-circle-outline" size={18} color="#429BFB" />
                      <Text style={styles.checklistText}>{item}</Text>
                    </View>
                  ))}
                </View>

                {/* Promotional Note */}
                {selectedChecklist?.note && (
                  <View style={styles.noteBox}>
                    <Text style={styles.noteText}>{selectedChecklist.note}</Text>
                  </View>
                )}
              </ScrollView>

              {/* Checkbox confirmation */}
              <TouchableOpacity 
                style={styles.checkboxRow} 
                onPress={() => setCheckboxAccepted(!checkboxAccepted)}
                activeOpacity={0.8}
              >
                <Ionicons 
                  name={checkboxAccepted ? "checkbox" : "square-outline"} 
                  size={20} 
                  color={colors.primary} 
                />
                <Text style={styles.checkboxText}>I verify that I meet the eligibility criteria.</Text>
              </TouchableOpacity>

              {/* Action buttons */}
              <View style={styles.modalActions}>
                <TouchableOpacity 
                  style={styles.modalCancelBtn}
                  onPress={() => setShowChecklist(false)}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.modalProceedBtn,
                    !checkboxAccepted && styles.modalProceedBtnDisabled
                  ]}
                  onPress={handleProceedToForm}
                  disabled={!checkboxAccepted}
                  activeOpacity={0.88}
                >
                  <Text style={styles.modalProceedText}>Proceed to Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  safeArea: {
    flex: 1,
  },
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 40,
    paddingTop: spacing.xs,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  
  // Tabs styling
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xs,
    marginHorizontal: spacing.lg,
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
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
  },
  activeTabText: {
    color: colors.primary,
    fontFamily: 'Poppins-Bold',
  },

  // Apply cards
  loanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.small,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(90, 64, 195, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  loanInfo: {
    flex: 1,
  },
  loanTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  loanDescription: {
    fontSize: 12,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Loan Display Cards (Active/Applications)
  loanDisplayCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.small,
  },
  loanCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
    marginBottom: spacing.sm,
  },
  loanCardType: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  loanCardAcc: {
    fontSize: 11,
    fontFamily: 'Poppins',
    color: colors.textMuted,
    marginTop: 2,
  },
  activeBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(90, 64, 195, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(90, 64, 195, 0.4)',
  },
  activeBadgeText: {
    color: colors.primary,
    fontSize: 10,
    fontFamily: 'Poppins-Bold',
  },
  statusBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  badgePending: {
    backgroundColor: 'rgba(255, 184, 77, 0.15)',
    borderColor: colors.warning + '40',
  },
  badgeApproved: {
    backgroundColor: 'rgba(90, 64, 195, 0.15)',
    borderColor: 'rgba(90, 64, 195, 0.4)',
  },
  badgeRejected: {
    backgroundColor: 'rgba(255, 107, 107, 0.15)',
    borderColor: colors.error + '40',
  },
  statusBadgeText: {
    fontSize: 10,
    fontFamily: 'Poppins-Bold',
    letterSpacing: 0.5,
  },
  loanCardBody: {
    gap: spacing.xs,
  },
  loanDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 2,
  },
  detailLabel: {
    fontSize: 13,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
  },
  detailVal: {
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  detailValHighlight: {
    fontSize: 14,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
  },
  rejectionBox: {
    backgroundColor: 'rgba(255, 107, 107, 0.08)',
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.2)',
    marginTop: spacing.sm,
  },
  rejectionTitle: {
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
    color: colors.error,
  },
  rejectionText: {
    fontSize: 12,
    fontFamily: 'Poppins',
    color: '#E2E8F0',
    marginTop: 2,
    lineHeight: 16,
  },

  // Loading/empty containers
  centerContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
  },
  errorText: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.error,
    textAlign: 'center',
  },
  retryButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.sm,
  },
  retryButtonText: {
    color: colors.primary,
    fontFamily: 'Poppins-Bold',
  },
  emptyContainer: {
    paddingVertical: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
  },
  ctaButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary,
  },
  ctaButtonText: {
    color: colors.surface,
    fontFamily: 'Poppins-Bold',
    fontSize: 13,
  },

  // Checklist Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 8, 48, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
      },
      android: { elevation: 8 },
      web: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }
    })
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.sm,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
    flex: 1,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalScroll: {
    flex: 1,
    marginBottom: spacing.md,
  },
  modalSubheading: {
    fontSize: 14,
    fontFamily: 'Poppins-SemiBold',
    color: colors.primary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  checklistSection: {
    gap: spacing.sm,
    paddingLeft: spacing.xs,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checklistText: {
    fontSize: 13,
    fontFamily: 'Poppins',
    color: '#E2E8F0',
    flex: 1,
    lineHeight: 18,
  },
  noteBox: {
    backgroundColor: 'rgba(90, 64, 195, 0.08)',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(90, 64, 195, 0.2)',
    marginTop: spacing.lg,
  },
  noteText: {
    fontSize: 12.5,
    fontFamily: 'Poppins-Medium',
    color: colors.primary,
    lineHeight: 18,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  checkboxText: {
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    color: colors.textSecondary,
    fontFamily: 'Poppins-Bold',
    fontSize: 14,
  },
  modalProceedBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalProceedBtnDisabled: {
    backgroundColor: 'rgba(0, 217, 165, 0.3)',
  },
  modalProceedText: {
    color: colors.surface,
    fontFamily: 'Poppins-Bold',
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
