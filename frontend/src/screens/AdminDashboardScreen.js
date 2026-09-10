import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    TextInput,
    Linking,
    Alert,
    Platform,
    Dimensions,
    KeyboardAvoidingView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import {  colors as themeColors, gradients as themeGradients, spacing, borderRadius  } from '../theme/colors';

// Static dark theme colors for entry and admin screens (isolated from light theme)
const colors = {
  primary: '#5A40C3',
  primaryDark: '#3A2885',
  primaryLight: '#8F55FF',
  secondary: '#429BFB',
  secondaryLight: '#66B2FF',
  textPrimary: '#FFFFFF',
  textSecondary: '#8892A6',
  textMuted: '#5A6478',
  success: '#00D9A5',
  warning: '#FFB84D',
  error: '#FF6B6B',
  info: '#00B4D8',
  border: '#1E2D45',
  borderLight: '#2A3B56',
  surface: '#111D31',
  surfaceLight: '#1A2744',
  background: '#0A1628',
  overlay: 'rgba(10, 22, 40, 0.9)',
};

const gradients = {
  primary: ['#00D9A5', '#00B4D8'],
  secondary: ['#6A52FC', '#429BFB'],
  dark: ['#0A1628', '#111D31'],
  card: ['#1A2744', '#111D31'],
  gold: ['#FFD700', '#FFA500'],
  welcome: ['#6F3CFF', '#4B2BFF', '#0B0830'],
};

import { useUser } from '../context/UserContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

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

export default function AdminDashboardScreen({ navigation }) {
    const { logout, setToken, setUserId, setUserProfile } = useUser();
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
    
    // UI state for reject inputs
    const [rejectingAppId, setRejectingAppId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [actionLoadingId, setActionLoadingId] = useState(null);

    const fetchApplications = async () => {
        setLoading(true);
        setError('');
        try {
            const token = await AsyncStorage.getItem('userToken');
            if (!token) {
                setError('Session expired. Please log in again.');
                handleLogout();
                return;
            }

            const response = await fetch(`${BASE_URL}/api/admin/loans/applications`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                const errData = await response.json();
                setError(errData.error || 'Failed to fetch loan applications.');
                return;
            }

            const data = await response.json();
            setApplications(data.applications || []);
        } catch (err) {
            setError('Could not establish connection to the admin server.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchApplications();
    }, []);

    const handleLogout = async () => {
        try {
            await AsyncStorage.removeItem('userToken');
            await AsyncStorage.removeItem('userId');
            await AsyncStorage.removeItem('isAdmin');
            if (setToken) setToken(null);
            setUserId(null);
            setUserProfile(null);
            navigation.replace('Login');
        } catch (e) {
            console.error('Logout error:', e);
        }
    };

    const handleApprove = async (appId) => {
        setActionLoadingId(appId);
        try {
            const token = await AsyncStorage.getItem('userToken');
            const response = await fetch(`${BASE_URL}/api/admin/loans/approve`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ applicationId: appId })
            });

            const data = await response.json();
            if (!response.ok) {
                showAlert('Approval Failed', data.error || 'Error approving application.');
                return;
            }

            showAlert('Success', 'Loan application approved and active account created.');
            fetchApplications();
        } catch (err) {
            showAlert('Error', 'Unable to complete approval request.');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleRejectSubmit = async (appId) => {
        if (!rejectReason.trim()) {
            showAlert('Validation Error', 'Please supply a rejection reason.');
            return;
        }

        setActionLoadingId(appId);
        try {
            const token = await AsyncStorage.getItem('userToken');
            const response = await fetch(`${BASE_URL}/api/admin/loans/reject`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    applicationId: appId,
                    reason: rejectReason.trim()
                })
            });

            const data = await response.json();
            if (!response.ok) {
                showAlert('Rejection Failed', data.error || 'Error rejecting application.');
                return;
            }

            showAlert('Success', 'Loan application successfully rejected.');
            setRejectingAppId(null);
            setRejectReason('');
            fetchApplications();
        } catch (err) {
            showAlert('Error', 'Unable to complete rejection request.');
        } finally {
            setActionLoadingId(null);
        }
    };

    const openDocumentLink = (url) => {
        if (url) {
            Linking.openURL(url).catch(() => {
                showAlert('Error', 'Unable to open file link.');
            });
        } else {
            showAlert('Missing Document', 'No document file uploaded.');
        }
    };

    // Calculate Summary Stats
    const stats = {
        total: applications.length,
        pending: applications.filter(a => a.status === 'pending').length,
        approved: applications.filter(a => a.status === 'approved').length,
        rejected: applications.filter(a => a.status === 'rejected').length,
    };

    // Filter and Search logic
    const filteredApps = applications.filter(app => {
        const matchesStatus = statusFilter === 'all' || app.status === statusFilter;
        
        const fullName = app.details?.fullName || '';
        const appId = app.applicationId || '';
        const loanType = app.type || '';
        const cleanQuery = searchQuery.toLowerCase();

        const matchesQuery = 
            fullName.toLowerCase().includes(cleanQuery) ||
            appId.toLowerCase().includes(cleanQuery) ||
            loanType.toLowerCase().includes(cleanQuery);

        return matchesStatus && matchesQuery;
    });

    const formatCurrency = (num) => {
        if (isNaN(num)) return '₹0';
        return '₹' + Number(num).toLocaleString('en-IN');
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <LinearGradient
                colors={['#070520', '#0A122C', '#0E0D45']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFillObject}
            />

            {/* Dashboard Header */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <Text style={styles.headerTitle}>Finny Bank Admin</Text>
                    <Text style={styles.headerSubtitle}>Loan Management Operations</Text>
                </View>
                <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} activeOpacity={0.8}>
                    <Ionicons name="log-out-outline" size={20} color="#FF6B6B" />
                    <Text style={styles.logoutText}>Log Out</Text>
                </TouchableOpacity>
            </View>

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
            <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                {/* Stats Section */}
                <View style={styles.statsRow}>
                    <View style={styles.statCard}>
                        <Ionicons name="documents-outline" size={24} color="#00B4D8" />
                        <Text style={styles.statNumber}>{stats.total}</Text>
                        <Text style={styles.statLabel}>Total Apps</Text>
                    </View>
                    <View style={[styles.statCard, { borderColor: colors.warning + '40' }]}>
                        <Ionicons name="time-outline" size={24} color={colors.warning} />
                        <Text style={[styles.statNumber, { color: colors.warning }]}>{stats.pending}</Text>
                        <Text style={styles.statLabel}>Pending</Text>
                    </View>
                    <View style={[styles.statCard, { borderColor: colors.success + '40' }]}>
                        <Ionicons name="checkmark-circle-outline" size={24} color={colors.success} />
                        <Text style={[styles.statNumber, { color: colors.success }]}>{stats.approved}</Text>
                        <Text style={styles.statLabel}>Approved</Text>
                    </View>
                    <View style={[styles.statCard, { borderColor: colors.error + '40' }]}>
                        <Ionicons name="close-circle-outline" size={24} color={colors.error} />
                        <Text style={[styles.statNumber, { color: colors.error }]}>{stats.rejected}</Text>
                        <Text style={styles.statLabel}>Rejected</Text>
                    </View>
                </View>

                {/* Filters & Search section */}
                <View style={styles.filterCard}>
                    {/* Search Input */}
                    <View style={styles.searchWrapper}>
                        <TextInput
                            style={styles.searchInput}
                            placeholder="Search by Name, App ID, or Loan Type..."
                            placeholderTextColor={colors.textMuted}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                        <Ionicons name="search" size={18} color={colors.textSecondary} />
                    </View>

                    {/* Filter Tabs */}
                    <View style={styles.tabRow}>
                        {['all', 'pending', 'approved', 'rejected'].map(tab => (
                            <TouchableOpacity
                                key={tab}
                                style={[styles.tabButton, statusFilter === tab && styles.activeTabButton]}
                                onPress={() => setStatusFilter(tab)}
                            >
                                <Text style={[styles.tabText, statusFilter === tab && styles.activeTabText]}>
                                    {tab.toUpperCase()}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Applications list view */}
                {loading ? (
                    <View style={styles.centerContainer}>
                        <ActivityIndicator size="large" color={colors.primary} />
                        <Text style={styles.loadingText}>Fetching applications...</Text>
                    </View>
                ) : error ? (
                    <View style={styles.centerContainer}>
                        <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
                        <Text style={styles.errorText}>{error}</Text>
                        <TouchableOpacity style={styles.retryButton} onPress={fetchApplications}>
                            <Text style={styles.retryButtonText}>Retry Fetch</Text>
                        </TouchableOpacity>
                    </View>
                ) : filteredApps.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Ionicons name="folder-open-outline" size={48} color={colors.textSecondary} />
                        <Text style={styles.emptyText}>No matching applications found.</Text>
                    </View>
                ) : (
                    filteredApps.map(app => (
                        <View key={app.id || app.applicationId} style={styles.appCard}>
                            {/* Card Header */}
                            <View style={styles.appCardHeader}>
                                <View>
                                    <Text style={styles.appLoanType}>{app.type} Loan</Text>
                                    <Text style={styles.appId}>ID: {app.applicationId}</Text>
                                </View>
                                <View style={[
                                    styles.statusBadge,
                                    app.status === 'approved' ? styles.statusApproved :
                                    app.status === 'rejected' ? styles.statusRejected : styles.statusPending
                                ]}>
                                    <Text style={[
                                        styles.statusText,
                                        app.status === 'approved' ? { color: colors.success } :
                                        app.status === 'rejected' ? { color: colors.error } : { color: colors.warning }
                                    ]}>
                                        {app.status.toUpperCase()}
                                    </Text>
                                </View>
                            </View>

                            {/* Card Body */}
                            <View style={styles.appCardBody}>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>Applicant:</Text>
                                    <Text style={styles.infoVal}>{app.details?.fullName || 'N/A'}</Text>
                                </View>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>Requested Amount:</Text>
                                    <Text style={[styles.infoVal, styles.amountHighlight]}>{formatCurrency(app.amount)}</Text>
                                </View>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>Interest Rate:</Text>
                                    <Text style={styles.infoVal}>{app.interestRate}% p.a.</Text>
                                </View>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>Tenure Months:</Text>
                                    <Text style={styles.infoVal}>{app.tenureMonths || 60} months</Text>
                                </View>

                                <View style={styles.divider} />

                                {/* Verification Section */}
                                <Text style={styles.subHeading}>Verification Credentials</Text>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>PAN Card:</Text>
                                    <Text style={[styles.infoVal, styles.decryptedVal]}>{app.details?.pan || 'Not Supplied'}</Text>
                                </View>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>Aadhaar Card:</Text>
                                    <Text style={[styles.infoVal, styles.decryptedVal]}>{app.details?.aadhaar || 'Not Supplied'}</Text>
                                </View>
                                {!!app.details?.passport && (
                                    <View style={styles.infoRow}>
                                        <Text style={styles.infoLabel}>Passport Number:</Text>
                                        <Text style={[styles.infoVal, styles.decryptedVal]}>{app.details.passport}</Text>
                                    </View>
                                )}
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>Employment Profile:</Text>
                                    <Text style={styles.infoVal}>{app.details?.employmentType || 'N/A'} at {app.details?.company || 'N/A'}</Text>
                                </View>
                                <View style={styles.infoRow}>
                                    <Text style={styles.infoLabel}>CIBIL Rating Score:</Text>
                                    <Text style={[
                                        styles.infoVal,
                                        Number(app.details?.cibilScore) >= 750 ? { color: colors.success, fontWeight: '700' } :
                                        Number(app.details?.cibilScore) >= 650 ? { color: colors.warning, fontWeight: '700' } : { color: colors.error, fontWeight: '700' }
                                    ]}>
                                        {app.details?.cibilScore || 'N/A'}
                                    </Text>
                                </View>

                                {/* Documents Section */}
                                {app.documents && Object.keys(app.documents).length > 0 && (
                                    <>
                                        <View style={styles.divider} />
                                        <Text style={styles.subHeading}>Uploaded Verification Files</Text>
                                        <View style={styles.docsList}>
                                            {Object.entries(app.documents).map(([docType, docUrl]) => (
                                                <TouchableOpacity
                                                    key={docType}
                                                    style={styles.docPill}
                                                    onPress={() => openDocumentLink(docUrl)}
                                                    activeOpacity={0.8}
                                                >
                                                    <Ionicons name="document-text-outline" size={14} color={colors.primary} />
                                                    <Text style={styles.docPillText}>{docType.replace(/([A-Z])/g, ' $1').trim()}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    </>
                                )}

                                {/* Audit logs for rejected/approved actions */}
                                {app.status === 'rejected' && app.rejectionReason && (
                                    <>
                                        <View style={styles.divider} />
                                        <View style={styles.reasonBox}>
                                            <Text style={styles.reasonTitle}>Rejection Reason:</Text>
                                            <Text style={styles.reasonContent}>{app.rejectionReason}</Text>
                                        </View>
                                    </>
                                )}
                            </View>

                            {/* Actions block for Pending states */}
                            {app.status === 'pending' && (
                                <View style={styles.actionsBlock}>
                                    {rejectingAppId === app.applicationId ? (
                                        <View style={styles.rejectInputBox}>
                                            <TextInput
                                                style={styles.rejectInput}
                                                placeholder="Provide reason for loan rejection..."
                                                placeholderTextColor={colors.textMuted}
                                                value={rejectReason}
                                                onChangeText={setRejectReason}
                                            />
                                            <View style={styles.rejectButtonRow}>
                                                <TouchableOpacity
                                                    style={styles.rejectCancelBtn}
                                                    onPress={() => { setRejectingAppId(null); setRejectReason(''); }}
                                                    disabled={actionLoadingId === app.applicationId}
                                                >
                                                    <Text style={styles.rejectCancelText}>Cancel</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    style={styles.rejectSubmitBtn}
                                                    onPress={() => handleRejectSubmit(app.applicationId)}
                                                    disabled={actionLoadingId === app.applicationId}
                                                >
                                                    {actionLoadingId === app.applicationId ? (
                                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                                    ) : (
                                                        <Text style={styles.rejectSubmitText}>Submit Reject</Text>
                                                    )}
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    ) : (
                                        <View style={styles.actionBtnRow}>
                                            <TouchableOpacity
                                                style={[styles.actionBtn, styles.btnReject]}
                                                onPress={() => setRejectingAppId(app.applicationId)}
                                                disabled={actionLoadingId !== null}
                                                activeOpacity={0.8}
                                            >
                                                <Ionicons name="close" size={18} color="#FF6B6B" />
                                                <Text style={styles.btnRejectText}>Reject</Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[styles.actionBtn, styles.btnApprove]}
                                                onPress={() => handleApprove(app.applicationId)}
                                                disabled={actionLoadingId !== null}
                                                activeOpacity={0.8}
                                            >
                                                {actionLoadingId === app.applicationId ? (
                                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                                ) : (
                                                    <>
                                                        <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                                                        <Text style={styles.btnApproveText}>Approve</Text>
                                                    </>
                                                )}
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </View>
                            )}
                        </View>
                    ))
                )}
            </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#070520' },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.08)',
    },
    headerLeft: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 0.5,
    },
    headerSubtitle: {
        fontSize: 12,
        color: colors.textSecondary,
        marginTop: 2,
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 16,
        backgroundColor: 'rgba(255, 107, 107, 0.12)',
        gap: 6,
    },
    logoutText: {
        color: '#FF6B6B',
        fontSize: 13,
        fontWeight: '600',
    },
    scrollContainer: {
        padding: 20,
        paddingBottom: 40,
    },
    
    // Stats Summary Grid
    statsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: 20,
        gap: 10,
    },
    statCard: {
        flex: 1,
        minWidth: (width - 60) / 2,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: borderRadius.md,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.06)',
        padding: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    statNumber: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        marginTop: 6,
    },
    statLabel: {
        fontSize: 11,
        color: colors.textSecondary,
        marginTop: 2,
        fontWeight: '500',
    },

    // Search and filters styling
    filterCard: {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderRadius: borderRadius.lg,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        padding: 16,
        marginBottom: 24,
        gap: 16,
        ...Platform.select({ web: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } }),
    },
    searchWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.2)',
        borderRadius: 24,
        paddingHorizontal: 16,
        height: 44,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        color: '#FFFFFF',
        ...Platform.select({ web: { outlineStyle: 'none' } }),
    },
    tabRow: {
        flexDirection: 'row',
        backgroundColor: 'rgba(0,0,0,0.25)',
        borderRadius: 20,
        padding: 4,
        justifyContent: 'space-between',
    },
    tabButton: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 16,
    },
    activeTabButton: {
        backgroundColor: 'rgba(255, 255, 255, 0.1)',
    },
    tabText: {
        fontSize: 10,
        fontWeight: '600',
        color: colors.textSecondary,
        letterSpacing: 0.5,
    },
    activeTabText: {
        color: colors.primary,
        fontWeight: '700',
    },

    // Loan Application cards
    appCard: {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderRadius: borderRadius.lg,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        marginBottom: 20,
        overflow: 'hidden',
        ...Platform.select({ web: { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } }),
    },
    appCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        backgroundColor: 'rgba(255,255,255,0.02)',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.06)',
    },
    appLoanType: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    appId: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    statusBadge: {
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 12,
        borderWidth: 1,
    },
    statusPending: {
        backgroundColor: 'rgba(255, 184, 77, 0.12)',
        borderColor: colors.warning + '40',
    },
    statusApproved: {
        backgroundColor: 'rgba(0, 217, 165, 0.12)',
        borderColor: colors.success + '40',
    },
    statusRejected: {
        backgroundColor: 'rgba(255, 107, 107, 0.12)',
        borderColor: colors.error + '40',
    },
    statusText: {
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    appCardBody: {
        padding: 16,
    },
    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginVertical: 4,
    },
    infoLabel: {
        fontSize: 13,
        color: colors.textSecondary,
    },
    infoVal: {
        fontSize: 13,
        color: '#FFFFFF',
        fontWeight: '500',
    },
    amountHighlight: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 14,
    },
    decryptedVal: {
        color: '#33E3B8',
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    subHeading: {
        fontSize: 13,
        fontWeight: '700',
        color: '#FFFFFF',
        marginTop: 10,
        marginBottom: 8,
        letterSpacing: 0.2,
    },
    divider: {
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.06)',
        marginVertical: 12,
    },

    // Verification Docs lists
    docsList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    docPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 217, 165, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(0, 217, 165, 0.2)',
        borderRadius: 16,
        paddingVertical: 5,
        paddingHorizontal: 12,
        gap: 6,
    },
    docPillText: {
        color: colors.primary,
        fontSize: 11,
        fontWeight: '600',
    },

    // Reason code block
    reasonBox: {
        backgroundColor: 'rgba(255, 107, 107, 0.08)',
        borderRadius: borderRadius.sm,
        padding: 10,
        borderWidth: 1,
        borderColor: 'rgba(255, 107, 107, 0.15)',
        marginTop: 6,
    },
    reasonTitle: {
        fontSize: 12,
        color: colors.error,
        fontWeight: '700',
    },
    reasonContent: {
        fontSize: 12,
        color: '#E2E8F0',
        marginTop: 2,
        lineHeight: 16,
    },

    // Actions block
    actionsBlock: {
        backgroundColor: 'rgba(0,0,0,0.15)',
        padding: 16,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
    },
    actionBtnRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
    },
    actionBtn: {
        flex: 1,
        height: 40,
        borderRadius: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    btnReject: {
        borderWidth: 1.5,
        borderColor: colors.error + '99',
        backgroundColor: 'transparent',
    },
    btnRejectText: {
        color: '#FF6B6B',
        fontSize: 14,
        fontWeight: '700',
    },
    btnApprove: {
        backgroundColor: colors.primary,
    },
    btnApproveText: {
        color: '#070520',
        fontSize: 14,
        fontWeight: '700',
    },

    // Inline Reject Box
    rejectInputBox: {
        gap: 10,
    },
    rejectInput: {
        height: 40,
        backgroundColor: 'rgba(0,0,0,0.2)',
        borderRadius: 20,
        paddingHorizontal: 16,
        fontSize: 13,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: 'rgba(255, 107, 107, 0.3)',
        ...Platform.select({ web: { outlineStyle: 'none' } }),
    },
    rejectButtonRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 12,
    },
    rejectCancelBtn: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.05)',
    },
    rejectCancelText: {
        color: colors.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    rejectSubmitBtn: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 16,
        backgroundColor: '#FF6B6B',
    },
    rejectSubmitText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
    },

    // Center state configurations
    centerContainer: {
        paddingVertical: 80,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    loadingText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    errorText: {
        color: colors.error,
        fontSize: 14,
        textAlign: 'center',
        paddingHorizontal: 30,
    },
    retryButton: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        backgroundColor: colors.primary + '15',
        borderWidth: 1,
        borderColor: colors.primary,
        marginTop: 8,
    },
    retryButtonText: {
        color: colors.primary,
        fontSize: 13,
        fontWeight: '700',
    },
    emptyContainer: {
        paddingVertical: 80,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    emptyText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
});
