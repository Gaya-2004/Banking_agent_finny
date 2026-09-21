// Finny Banking - Registration Screen
// A premium glassmorphic registration interface matching the typography, spacings, and theme of LoginScreen.js.
// Incorporates Name, Email, Password, and Confirm Password fields, SMTP-based OTP, and automatic Savings account opening.
import React, { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Image,
    ScrollView,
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


const SPARKLE_ICON = require('../../assets/Vector.png');

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

export default function RegisterScreen({ navigation }) {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [otp, setOtp] = useState('');

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    // Flow stages: 'form' | 'otp' | 'success'
    const [stage, setStage] = useState('form');
    const [loading, setLoading] = useState(false);
    const [otpLoading, setOtpLoading] = useState(false);
    const [error, setError] = useState('');
    const [countdown, setCountdown] = useState(0);
    const [createdUserId, setCreatedUserId] = useState(null);

    // Resend OTP timer countdown
    useEffect(() => {
        let timer;
        if (countdown > 0) {
            timer = setInterval(() => {
                setCountdown(prev => prev - 1);
            }, 1000);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [countdown]);

    // Stage 1: Send registration OTP
    const handleSendRegisterOTP = async () => {
        const cleanName = name.trim();
        const cleanEmail = email.trim();

        if (!cleanName || !cleanEmail || !password || !confirmPassword) {
            setError('Please fill in all the fields');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(cleanEmail)) {
            setError('Please enter a valid email address');
            return;
        }

        const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
        if (!strongPasswordRegex.test(password)) {
            setError('Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one digit, and one special character (@$!%*?&).');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setError('');
        setLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/register/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: cleanName,
                    email: cleanEmail,
                    password
                })
            });

            const data = await response.json();
            if (!response.ok) {
                setError(data.error || 'Failed to send verification OTP.');
                return;
            }

            setCountdown(60);
            setStage('otp');
        } catch (err) {
            setError('Unable to connect. Verify your server connection.');
        } finally {
            setLoading(false);
        }
    };

    // Stage 2: Verify registration OTP
    const handleVerifyRegisterOTP = async () => {
        const cleanOtp = otp.trim();
        if (!cleanOtp || cleanOtp.length !== 6) {
            setError('Please enter the 6-digit verification code');
            return;
        }

        setError('');
        setLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/register/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: email.trim(),
                    otp: cleanOtp
                })
            });

            const data = await response.json();
            if (!response.ok) {
                setError(data.error || 'Verification failed. Please try again.');
                return;
            }

            if (data.userId) {
                setCreatedUserId(data.userId);
                setStage('success');
                AsyncStorage.setItem('hasAccountCreated', 'true').catch(() => {});
                AsyncStorage.setItem('hasOpenedBefore', 'true').catch(() => {});
            } else {
                setError('Registration response did not return a valid User ID.');
            }
        } catch (err) {
            setError('Authentication verification failed.');
        } finally {
            setLoading(false);
        }
    };

    // Handle back button from OTP screen
    const handleGoBackToForm = () => {
        setError('');
        setStage('form');
    };

    // Navigate back to Login screen and pre-fill newly generated User ID
    const handleGoToLogin = () => {
        navigation.navigate('Login', { prefilledId: String(createdUserId) });
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            {/* Dark background gradient */}
            <LinearGradient
                colors={['#0B0830', '#0D0F3C', '#131060']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFillObject}
            />
            {/* Glow accent sphere */}
            <View style={styles.glowAccent} pointerEvents="none" />

            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">

                    {/* Centered Brand Row */}
                    <View style={styles.brandRow}>
                        <LinearGradient colors={gradients.primary} style={styles.logoCircle}>
                            <Image source={SPARKLE_ICON} style={styles.logoIcon} />
                        </LinearGradient>
                        <Text style={styles.brandName}>Finny</Text>
                    </View>

                    {stage !== 'success' ? (
                        <>
                            {/* Centered Titles */}
                            <Text style={styles.headline}>Create Account</Text>
                            <Text style={styles.subtitle}>Open Bank account in minutes</Text>

                            {/* Large centered glassmorphic card */}
                            <View style={styles.card}>
                                {stage === 'form' ? (
                                    <>
                                        <Text style={styles.cardTitle}>Register</Text>

                                        {/* Name Field */}
                                        <View style={styles.inputWrapper}>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Enter Full Name"
                                                placeholderTextColor={colors.textMuted}
                                                value={name}
                                                onChangeText={(v) => { setName(v); setError(''); }}
                                                returnKeyType="next"
                                            />
                                            <Ionicons name="person-outline" size={18} color={colors.primary} style={styles.inputIcon} />
                                        </View>

                                        {/* Email Field */}
                                        <View style={styles.inputWrapper}>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Enter Email Address"
                                                placeholderTextColor={colors.textMuted}
                                                value={email}
                                                onChangeText={(v) => { setEmail(v); setError(''); }}
                                                keyboardType="email-address"
                                                autoCapitalize="none"
                                                returnKeyType="next"
                                            />
                                            <Ionicons name="mail-outline" size={18} color={colors.primary} style={styles.inputIcon} />
                                        </View>

                                        {/* Password Field */}
                                        <View style={styles.inputWrapper}>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Create Password"
                                                placeholderTextColor={colors.textMuted}
                                                secureTextEntry={!showPassword}
                                                value={password}
                                                onChangeText={(v) => { setPassword(v); setError(''); }}
                                                returnKeyType="next"
                                            />
                                            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.inputIcon}>
                                                <Ionicons
                                                    name={showPassword ? "eye-outline" : "eye-off-outline"}
                                                    size={18}
                                                    color={colors.primary}
                                                />
                                            </TouchableOpacity>
                                        </View>

                                        {/* Confirm Password Field */}
                                        <View style={styles.inputWrapper}>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Confirm Password"
                                                placeholderTextColor={colors.textMuted}
                                                secureTextEntry={!showConfirmPassword}
                                                value={confirmPassword}
                                                onChangeText={(v) => { setConfirmPassword(v); setError(''); }}
                                                returnKeyType="done"
                                                onSubmitEditing={handleSendRegisterOTP}
                                            />
                                            <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.inputIcon}>
                                                <Ionicons
                                                    name={showConfirmPassword ? "eye-outline" : "eye-off-outline"}
                                                    size={18}
                                                    color={colors.primary}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    </>
                                ) : (
                                    <>
                                        <Text style={styles.cardTitle}>Verify Email</Text>
                                        <Text style={styles.cardInfo}>
                                            A secure 6-digit registration OTP has been sent to your email address (Check your Spam folder also): {'\n'}
                                            <Text style={styles.cardInfoHighlight}>{email.toLowerCase()}</Text>
                                        </Text>

                                        {/* OTP Verification Input */}
                                        <View style={styles.inputWrapper}>
                                            <TextInput
                                                style={styles.input}
                                                placeholder="Enter 6-Digit OTP"
                                                placeholderTextColor={colors.textMuted}
                                                keyboardType="number-pad"
                                                maxLength={6}
                                                value={otp}
                                                onChangeText={(v) => { setOtp(v); setError(''); }}
                                                onSubmitEditing={handleVerifyRegisterOTP}
                                            />
                                            <Ionicons name="key-outline" size={18} color={colors.primary} style={styles.inputIcon} />
                                        </View>

                                        {/* Resend OTP Option */}
                                        <View style={styles.resendRow}>
                                            <Text style={styles.resendText}>Didn't receive the OTP? </Text>
                                            <TouchableOpacity
                                                onPress={handleSendRegisterOTP}
                                                disabled={countdown > 0}
                                            >
                                                <Text style={[
                                                    styles.resendLink,
                                                    countdown > 0 ? styles.resendLinkDisabled : null
                                                ]}>
                                                    {countdown > 0 ? `Resend in ${countdown}s` : "Resend OTP"}
                                                </Text>
                                            </TouchableOpacity>
                                        </View>

                                        {/* Back to Edit Form */}
                                        <TouchableOpacity onPress={handleGoBackToForm} style={styles.backButton}>
                                            <Ionicons name="arrow-back-outline" size={14} color={colors.textSecondary} />
                                            <Text style={styles.backButtonText}>Edit details</Text>
                                        </TouchableOpacity>
                                    </>
                                )}

                                {/* Error Row */}
                                {!!error && (
                                    <View style={styles.errorRow}>
                                        <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                        <Text style={styles.errorText}>{error}</Text>
                                    </View>
                                )}

                                {/* Submit Button */}
                                <TouchableOpacity
                                    activeOpacity={0.88}
                                    onPress={stage === 'form' ? handleSendRegisterOTP : handleVerifyRegisterOTP}
                                    disabled={loading}
                                    style={styles.ctaOuter}
                                >
                                    <LinearGradient
                                        colors={['#0A43FF', '#0B2BCB']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.cta}
                                    >
                                        {loading ? (
                                            <ActivityIndicator color="#FFFFFF" />
                                        ) : (
                                            <>
                                                <Text style={styles.ctaText}>Continue</Text>
                                                <View style={styles.ctaArrow}>
                                                    <Ionicons name="arrow-forward" size={18} color="#0B2BCB" />
                                                </View>
                                            </>
                                        )}
                                    </LinearGradient>
                                </TouchableOpacity>

                                {/* Go Back to Login link */}
                                <View style={styles.registerContainer}>
                                    <Text style={styles.registerText}>Already have an account? </Text>
                                    <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                                        <Text style={styles.registerBoldText}>Login</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </>
                    ) : (
                        /* Stage 3: Dynamic Success Registration ID Display */
                        <View style={styles.card}>
                            <View style={styles.successIconContainer}>
                                <Ionicons name="checkmark-circle" size={80} color={colors.primary} />
                            </View>

                            <Text style={styles.successTitle}>Registration Successful!</Text>
                            <Text style={styles.successSubtitle}>
                                Welcome to Finny corporate banking. A default bank account has been opened and pre-loaded with ₹10,000 balance!
                            </Text>

                            {/* User ID Highlight Badge Box */}
                            <View style={styles.badgeContainer}>
                                <Text style={styles.badgeLabel}>YOUR LOG-IN USER ID</Text>
                                <View style={styles.badgePill}>
                                    <Text style={styles.badgeValue}>{createdUserId}</Text>
                                </View>
                            </View>

                            <Text style={styles.warningAlert}>
                                <Ionicons name="warning-outline" size={14} color={colors.warning} />
                                {" "}Please write down or copy this numeric User ID. You will need it to login to your dashboard.
                            </Text>

                            {/* Go back to login with auto pre-fill */}
                            <TouchableOpacity
                                activeOpacity={0.88}
                                onPress={handleGoToLogin}
                                style={styles.ctaOuter}
                            >
                                <LinearGradient
                                    colors={['#00D9A5', '#00B4D8']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.cta}
                                >
                                    <Text style={[styles.ctaText, { color: '#0B0830' }]}>Go to Login</Text>
                                    <View style={[styles.ctaArrow, { backgroundColor: '#0B0830' }]}>
                                        <Ionicons name="log-in-outline" size={18} color="#00D9A5" />
                                    </View>
                                </LinearGradient>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Hint text */}
                    <Text style={styles.hint}>
                        Your User ID is a secure, unique system-generated integer used exclusively for login security.
                    </Text>

                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0830' },
    flex: { flex: 1 },
    scrollContainer: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
        paddingTop: 40,
        paddingBottom: 40,
    },
    glowAccent: {
        position: 'absolute',
        top: -60,
        left: '50%',
        marginLeft: -160,
        width: 320,
        height: 320,
        borderRadius: 160,
        backgroundColor: 'rgba(99,62,248,0.22)',
        ...Platform.select({ web: { filter: 'blur(80px)' } }),
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 24,
        gap: 12
    },
    logoCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    logoIcon: { width: 20, height: 20, tintColor: '#fff' },
    brandName: { fontSize: 24, fontWeight: '700', color: colors.textPrimary, letterSpacing: 0.5 },

    headline: {
        fontSize: 34,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 32,
        letterSpacing: -0.5,
        textAlign: 'center'
    },
    subtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
        marginBottom: spacing.xl,
        textAlign: 'center',
        paddingHorizontal: 16
    },

    // Large glassmorphic card (maxWidth 480, padding 32)
    card: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: borderRadius.xl,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        padding: spacing.xl,
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        ...Platform.select({ web: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } }),
    },
    cardTitle: {
        fontSize: 28,
        fontWeight: '700',
        color: colors.textPrimary,
        textAlign: 'center',
        marginBottom: 24,
    },
    cardInfo: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 22,
        textAlign: 'center',
        marginBottom: 20,
        paddingHorizontal: 10,
    },
    cardInfoHighlight: {
        color: colors.primary,
        fontWeight: '700',
    },

    // Pill inputs (Right-side icon)
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 30,
        borderWidth: 1.5,
        borderColor: colors.primary + '35',
        paddingHorizontal: 20,
        height: 52,
        marginBottom: 20,
    },
    inputIcon: { marginLeft: 12 },
    input: {
        flex: 1,
        fontSize: 16,
        color: colors.textPrimary,
        outlineStyle: 'none'
    },

    // Inline OTP resend timer
    otpLinkContainer: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 15,
        backgroundColor: 'rgba(0, 217, 165, 0.15)',
        marginLeft: 8,
    },
    otpLinkText: {
        color: colors.primary,
        fontSize: 12,
        fontWeight: '700',
    },

    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: -6,
        marginBottom: 20,
    },
    backButtonText: {
        fontSize: 13,
        color: colors.textSecondary,
        fontWeight: '500',
    },

    // Blue Gradient Continue Button
    ctaOuter: { borderRadius: 32, overflow: 'hidden', marginBottom: 16, marginTop: 12 },
    cta: { height: 52, borderRadius: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
    ctaText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', flex: 1, textAlign: 'center', marginLeft: 32 },
    ctaArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },

    // Go to Login link
    registerContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 8,
    },
    registerText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    registerBoldText: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 14,
    },

    // Success flow elements
    successIconContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    successTitle: {
        fontSize: 26,
        fontWeight: '700',
        color: colors.textPrimary,
        textAlign: 'center',
        marginBottom: 12,
    },
    successSubtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
        textAlign: 'center',
        marginBottom: 24,
        paddingHorizontal: 8,
    },

    // User ID Badge elements
    badgeContainer: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        padding: 20,
        alignItems: 'center',
        marginBottom: 20,
    },
    badgeLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
        letterSpacing: 1,
        marginBottom: 10,
    },
    badgePill: {
        backgroundColor: 'rgba(0, 217, 165, 0.15)',
        borderRadius: 30,
        borderWidth: 2,
        borderColor: colors.primary,
        paddingHorizontal: 40,
        paddingVertical: 12,
    },
    badgeValue: {
        fontSize: 36,
        fontWeight: '800',
        color: colors.primary,
        letterSpacing: 1.5,
        textAlign: 'center',
    },

    warningAlert: {
        fontSize: 12,
        color: colors.warning,
        lineHeight: 18,
        textAlign: 'center',
        marginBottom: 20,
        paddingHorizontal: 12,
    },

    errorRow: { flexDirection: 'row', alignItems: 'center', marginTop: -6, marginBottom: 12, gap: 6, paddingHorizontal: 6 },
    errorText: { fontSize: 12, color: colors.error, flex: 1 },
    hint: { marginTop: 36, fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 18, paddingHorizontal: 20 },

    // Resend OTP element styles
    resendRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    resendText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    resendLink: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 14,
    },
    resendLinkDisabled: {
        color: colors.textMuted,
        fontWeight: '500',
    },
});
