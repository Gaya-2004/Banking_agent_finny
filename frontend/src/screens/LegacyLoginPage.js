// Finny Banking - Login Screen
// Restores original corporate banking wordings, headlines, and placeholders.
// Expands card size (maxWidth 480, padding 32) to sit larger and more balanced on the screen.
// Integrates premium glassmorphism, right-aligned icons, and the new OTP login function centered perfectly.
import React, { useState, useEffect, useRef } from 'react';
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
    Animated,
    Easing,
    Modal,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors as themeColors, gradients as themeGradients, spacing, borderRadius } from '../theme/colors';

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
import useSpeechRecognition from '../hooks/useSpeechRecognition';
import useScreenNarration from '../hooks/useScreenNarration';
import { useIsFocused } from '@react-navigation/native';
import * as LocalAuthentication from 'expo-local-authentication';
import { encode as base64Encode } from 'base-64';
import { getSecureItem } from '../utils/secureCredentials';
import { useVoice } from '../context/VoiceContext';
import { speakOnce } from '../utils/finnyVoice';

const SPARKLE_ICON = require('../../assets/Vector.png');

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

export default function LoginScreen({ navigation, route }) {
    const { setUserId, setUserProfile, interactionMode, setToken } = useUser();

    // ── Top Interaction Bar voice integration ──────────────────────────────────
    const { registerScreenHandler, unregisterScreenHandler, isVoiceSessionActive, setIsVoiceSessionActive } = useVoice();

    // Ref so stale-closure callbacks always read the latest TIB active state
    const isVoiceSessionActiveRef = useRef(false);
    useEffect(() => { isVoiceSessionActiveRef.current = isVoiceSessionActive; }, [isVoiceSessionActive]);
    // Holds the latest login-state snapshot for the registered handler callback
    const loginHandlerRef = useRef(null);
    // ─────────────────────────────────────────────────────────────────────
    const [inputId, setInputId] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [voiceStage, setVoiceStage] = useState('id'); // 'id' | 'password'
    // Voice guided flow stage: welcome -> id -> password -> otp -> idle
    const [voiceFlowStage, setVoiceFlowStage] = useState('welcome');
    const isFocused = useIsFocused();

    // Automatically disable the microphone when on the login screen for safety
    useEffect(() => {
        if (isFocused && isVoiceSessionActive) {
            setIsVoiceSessionActive(false);
        }
    }, [isFocused, isVoiceSessionActive]);

    // Auto-fill newly created User ID if redirected from Register page
    useEffect(() => {
        if (route.params?.prefilledId) {
            setInputId(route.params.prefilledId);
            setError('');
            navigation.setParams({ prefilledId: null });
        }
    }, [route.params?.prefilledId]);

    // OTP related state
    const [loginMode, setLoginMode] = useState('password'); // 'password' | 'otp' | 'faceid'
    const [otp, setOtp] = useState('');

    // Captcha related state
    const [captchaInput, setCaptchaInput] = useState('');
    const [captchaCode, setCaptchaCode] = useState('');

    const generateNewCaptcha = (clearError = true) => {
        const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // exclude confusing chars like 0, 1, I, O, l
        let code = '';
        for (let i = 0; i < 5; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        setCaptchaCode(code);
        setCaptchaInput('');
        if (clearError) {
            setError('');
        }
    };

    // Generate captcha on mount
    useEffect(() => {
        generateNewCaptcha();
    }, []);
    const [otpSent, setOtpSent] = useState(false);
    const [otpLoading, setOtpLoading] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const [rememberMe, setRememberMe] = useState(false);
    const [twoFactorPending, setTwoFactorPending] = useState(false);
    const [maskedEmail, setMaskedEmail] = useState('');

    // Biometric related state
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const [savedUserId, setSavedUserId] = useState('');
    const [savedPassword, setSavedPassword] = useState('');
    const [biometricModalVisible, setBiometricModalVisible] = useState(false);
    const [biometricStatus, setBiometricStatus] = useState('');
    const scanLineAnim = useRef(new Animated.Value(0)).current;
    const pulseAnim = useRef(new Animated.Value(1)).current;

    // Fingerprint popup related state
    const [fingerprintModalVisible, setFingerprintModalVisible] = useState(false);
    const [fingerprintStatus, setFingerprintStatus] = useState('');
    const fingerprintPulseAnim = useRef(new Animated.Value(1)).current;

    // Unlock Account related state
    const [unlockModalVisible, setUnlockModalVisible] = useState(false);
    const [unlockIdentifier, setUnlockIdentifier] = useState('');
    const [unlockOtp, setUnlockOtp] = useState('');
    const [unlockOtpSent, setUnlockOtpSent] = useState(false);
    const [unlockLoading, setUnlockLoading] = useState(false);
    const [unlockError, setUnlockError] = useState('');
    const [unlockSuccess, setUnlockSuccess] = useState('');
    const [unlockUserId, setUnlockUserId] = useState(null);
    const [unlockCountdown, setUnlockCountdown] = useState(0);

    // Forgot Password Modal States
    const [forgotModalVisible, setForgotModalVisible] = useState(false);
    const [forgotIdentifier, setForgotIdentifier] = useState('');
    const [forgotOtpSent, setForgotOtpSent] = useState(false);
    const [forgotOtp, setForgotOtp] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [forgotUserId, setForgotUserId] = useState(null);
    const [forgotMaskedPhone, setForgotMaskedPhone] = useState('');
    const [forgotMaskedEmail, setForgotMaskedEmail] = useState('');
    const [forgotLoading, setForgotLoading] = useState(false);
    const [forgotError, setForgotError] = useState('');
    const [forgotStep, setForgotStep] = useState(1); // 1: Send OTP, 2: Verify OTP, 3: Reset Password
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    // Load persisted biometric config on mount/focus
    useEffect(() => {
        const checkBiometrics = async () => {
            try {
                const storedEnabled = await getSecureItem('biometricEnabled');
                const storedUid = await getSecureItem('savedUserId');
                const storedPwd = await getSecureItem('savedPassword');

                if (storedEnabled === 'true' && storedUid && storedPwd) {
                    setBiometricAvailable(true);
                    setSavedUserId(storedUid);
                    setSavedPassword(storedPwd);
                    if (Platform.OS !== 'web') {
                        setLoginMode('faceid');
                    }
                } else {
                    setBiometricAvailable(false);
                }
            } catch (err) {
                console.warn('Failed to read biometric config:', err);
            }
        };
        checkBiometrics();
    }, [isFocused]);

    const startScanAnimations = () => {
        scanLineAnim.setValue(0);
        pulseAnim.setValue(1);

        Animated.loop(
            Animated.sequence([
                Animated.timing(scanLineAnim, {
                    toValue: 1,
                    duration: 1500,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(scanLineAnim, {
                    toValue: 0,
                    duration: 1500,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                })
            ])
        ).start();

        Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1.15,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 1.0,
                    duration: 800,
                    useNativeDriver: true,
                })
            ])
        ).start();
    };

    const startFingerprintAnimation = () => {
        fingerprintPulseAnim.setValue(1);
        Animated.loop(
            Animated.sequence([
                Animated.timing(fingerprintPulseAnim, {
                    toValue: 1.15,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(fingerprintPulseAnim, {
                    toValue: 1.0,
                    duration: 800,
                    useNativeDriver: true,
                })
            ])
        ).start();
    };

    const handleFingerprintScan = async () => {
        setError('');
        const storedUid = await getSecureItem('savedUserId') || savedUserId;
        const storedPwd = await getSecureItem('savedPassword') || savedPassword;

        if (!storedUid || !storedPwd) {
            setError('No Fingerprint credentials found. Please login using your password first, then enable Fingerprint in Profile settings.');
            return;
        }

        if (Platform.OS === 'web') {
            setFingerprintModalVisible(true);
            setFingerprintStatus('Authenticate using biometrics');
            startFingerprintAnimation();

            // Simulate fingerprint scan verification
            setTimeout(() => {
                setFingerprintStatus('Authenticating...');
            }, 1000);

            setTimeout(() => {
                setFingerprintStatus('Identity verified!');
                setTimeout(async () => {
                    setFingerprintModalVisible(false);
                    await handleLoginDirect(storedUid, false, storedPwd, true);
                }, 600);
            }, 2200);
        } else {
            // Real native biometrics for Android & iOS
            try {
                const hasHardware = await LocalAuthentication.hasHardwareAsync();
                const isEnrolled = await LocalAuthentication.isEnrolledAsync();

                if (!hasHardware) {
                    setError('Fingerprint authentication is not supported on this device.');
                    return;
                }

                if (!isEnrolled) {
                    setError('No biometrics enrolled. Please register Fingerprint in device settings.');
                    return;
                }

                setFingerprintModalVisible(true);
                startFingerprintAnimation();

                const result = await LocalAuthentication.authenticateAsync({
                    promptMessage: 'Verify identity to login',
                    fallbackLabel: 'Use Password',
                    disableDeviceFallback: false,
                });

                if (result.success) {
                    setFingerprintModalVisible(false);
                    await handleLoginDirect(storedUid, false, storedPwd, true);
                } else {
                    setFingerprintModalVisible(false);
                    setError('Biometric authentication failed or was canceled.');
                }
            } catch (err) {
                console.error('Biometric authentication error:', err);
                setFingerprintModalVisible(false);
                setError('Fingerprint authentication encountered an error.');
            }
        }
    };

    // Auto-trigger fingerprint pop-up on focus if biometric is enabled and we are on Password tab
    // useEffect(() => {
    //     if (loginMode === 'password' && isFocused && biometricAvailable) {
    //         const timer = setTimeout(() => {
    //             handleFingerprintScan();
    //         }, 600);
    //         return () => clearTimeout(timer);
    //     }
    // }, [loginMode, isFocused, biometricAvailable]);

    const handleBiometricScan = async () => {
        setError('');
        const storedUid = await getSecureItem('savedUserId') || savedUserId;
        const storedPwd = await getSecureItem('savedPassword') || savedPassword;

        if (!storedUid || !storedPwd) {
            setError('No Face ID credentials found. Please login using your password first, then enable Face ID in Profile settings.');
            return;
        }

        if (Platform.OS === 'web') {
            // Fallback glassmorphic simulation for Web
            setBiometricModalVisible(true);
            startScanAnimations();

            setBiometricStatus('Initializing camera...');
            setTimeout(() => setBiometricStatus('Scanning facial structure...'), 800);
            setTimeout(() => setBiometricStatus('Verifying secure signatures...'), 1800);
            setTimeout(async () => {
                setBiometricStatus('Access Granted!');
                setTimeout(async () => {
                    setBiometricModalVisible(false);
                    await handleLoginDirect(storedUid, false, storedPwd, true);
                }, 600);
            }, 2800);
        } else {
            // Real native biometrics for Android & iOS
            try {
                const hasHardware = await LocalAuthentication.hasHardwareAsync();
                const isEnrolled = await LocalAuthentication.isEnrolledAsync();

                if (!hasHardware) {
                    setError('Biometric authentication is not supported on this device.');
                    return;
                }

                if (!isEnrolled) {
                    setError('No biometrics enrolled. Please register Face ID or Fingerprint in device settings.');
                    return;
                }

                const result = await LocalAuthentication.authenticateAsync({
                    promptMessage: 'Authenticate with Face ID to login',
                    fallbackLabel: 'Use Password',
                    disableDeviceFallback: false,
                });

                if (result.success) {
                    await handleLoginDirect(storedUid, false, storedPwd, true);
                } else {
                    setError('Biometric authentication failed or was canceled.');
                }
            } catch (err) {
                console.error('Biometric authentication error:', err);
                setError('Face ID authentication encountered an error.');
            }
        }
    };

    // Auto-trigger biometric scan when entering faceid tab disabled per user request
    // useEffect(() => {
    //     if (loginMode === 'faceid' && isFocused && biometricAvailable) {
    //         const timer = setTimeout(() => {
    //             handleBiometricScan();
    //         }, 600);
    //         return () => clearTimeout(timer);
    //     }
    // }, [loginMode, isFocused, biometricAvailable]);

    useScreenNarration("Welcome to Finny! Please enter your user ID to log in securely.");

    // Handle standard countdown timer for OTP resend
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

    // Handle unlock countdown timer for OTP resend
    useEffect(() => {
        let timer;
        if (unlockCountdown > 0) {
            timer = setInterval(() => {
                setUnlockCountdown(prev => prev - 1);
            }, 1000);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [unlockCountdown]);

    // Send OTP handler
    const handleSendOTP = async () => {
        const idToUse = inputId.trim();
        if (!idToUse) {
            setError('Please enter your User ID or phone number');
            return;
        }

        setError('');
        setOtpLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/login/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userIdOrPhone: idToUse })
            });

            if (!response.ok) {
                const errData = await response.json();
                setError(errData.error || 'Failed to send OTP.');
                return;
            }

            const data = await response.json();
            setOtpSent(true);

            // Sync User ID if a phone number was used
            if (data.userId) {
                setInputId(String(data.userId));
            }

            if (data.devOtp) {
                setOtp(data.devOtp);
                console.log("[DEV] Login OTP:", data.devOtp);
            }

            setCountdown(60);

            let speakMsg = '';
            if (data.email) {
                speakMsg = `OTP sent to your registered email`;
                if (data.phone && data.phone !== 'XXXXXX0000') {
                    speakMsg += ` and mobile ending in ${data.phone.slice(-4)}`;
                }
            } else if (data.phone && data.phone !== 'XXXXXX0000') {
                speakMsg = `OTP sent to mobile ending in ${data.phone.slice(-4)}`;
            } else {
                speakMsg = `OTP sent successfully`;
            }
            speak(`${speakMsg}. Enter it to login.`);
        } catch (err) {
            setError('Unable to connect to the authentication server.');
        } finally {
            setOtpLoading(false);
        }
    };

    // Verify OTP and complete login
    const handleVerifyOTP = async () => {
        if (!otpSent) {
            await handleSendOTP();
            return;
        }

        const idToUse = inputId.trim();
        const otpToUse = otp.trim();

        if (!idToUse) {
            setError('Please enter your User ID');
            return;
        }

        if (!otpToUse || otpToUse.length !== 6) {
            setError('Please enter the 6-digit OTP code');
            return;
        }

        setError('');
        setLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/login/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: parseInt(idToUse, 10),
                    otp: otpToUse
                })
            });

            if (!response.ok) {
                const errData = await response.json();
                setError(errData.error || 'Verification failed. Please try again.');
                return;
            }

            const data = await response.json();
            const user = data.user;
            const token = data.token;

            if (!user) {
                setError('Authentication details not found.');
                return;
            }

            await completeSuccessfulLogin(user, token, parseInt(idToUse, 10));
        } catch (err) {
            setError('Authentication failed. Please verify connection.');
        } finally {
            setLoading(false);
        }
    };

    /**
     * Voice-triggered OTP verification — accepts the OTP value directly so we
     * are never dependent on the (possibly stale) `otp` state closure.
     */
    const verifyOTPDirect = async (otpValue) => {
        const idToUse = inputId.trim() || String(savedUserId || '') || '50010';
        const otpToUse = String(otpValue || '').trim();

        if (!idToUse || !otpToUse || otpToUse.length !== 6) {
            setError('Please enter the 6-digit OTP code');
            return;
        }

        setError('');
        setLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/login/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: parseInt(idToUse, 10),
                    otp: otpToUse
                })
            });

            if (!response.ok) {
                const errData = await response.json();
                setError(errData.error || 'Verification failed. Please try again.');
                return;
            }

            const data = await response.json();
            const user = data.user;
            const token = data.token;

            if (!user) {
                setError('Authentication details not found.');
                return;
            }

            await completeSuccessfulLogin(user, token, parseInt(idToUse, 10));
        } catch (err) {
            setError('Authentication failed. Please verify connection.');
        } finally {
            setLoading(false);
        }
    };

    // Helper to store session and update global user context
    const completeSuccessfulLogin = async (user, token, uid) => {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        await AsyncStorage.setItem('hasAccountCreated', 'true').catch(() => {});
        await AsyncStorage.setItem('hasOpenedBefore', 'true').catch(() => {});
        if (token) {
            await AsyncStorage.setItem('userToken', token);
            await AsyncStorage.setItem('userId', String(uid));
            await AsyncStorage.setItem('lastActiveTimestamp', String(Date.now()));
            await AsyncStorage.setItem('lastRoute', 'Main');
        }

        let balance = 0;
        try {
            const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(uid) };
            const accRes = await fetch(`${BASE_URL}/api/accounts`, { headers });
            if (accRes.ok) {
                const accData = await accRes.json();
                const accounts = accData.accounts || [];
                balance = accounts.reduce((sum, acc) => {
                    if (acc.type !== 'credit') return sum + (acc.balance || 0);
                    return sum;
                }, 0);
            }
        } catch (_) { }

        if (token && setToken) {
            setToken(token);
        }
        setUserId(uid);
        setUserProfile({
            first_name: user.first_name,
            last_name: user.last_name,
            email: user.email,
            annual_income: user.annual_income,
            city: user.city,
            state: user.state,
            kyc_status: user.kyc_status,
            phone: user.phone,
            risk_profile: user.risk_profile,
            loans: user.loans,
            type_of_loan: user.type_of_loan,
            loan_expiry_date: user.loan_expiry_date,
            rate_of_interest_for_loans: user.rate_of_interest_for_loans,
            electricity_provider: user.electricity_provider,
            electricity_consumer_id: user.electricity_consumer_id,
            gas_provider: user.gas_provider,
            gas_consumer_id: user.gas_consumer_id,
            balance,
        });

        if (Platform.OS !== 'web' && !biometricAvailable) {
            try {
                const hasHardware = await LocalAuthentication.hasHardwareAsync();
                const isEnrolled = await LocalAuthentication.isEnrolledAsync();

                if (hasHardware && isEnrolled) {
                    Alert.alert(
                        "Enable Biometric Login",
                        "Would you like to securely log in with Fingerprint or Face ID next time?",
                        [
                            { text: "Not Now", style: "cancel", onPress: () => navigation.replace('Main') },
                            {
                                text: "Enable",
                                style: "default",
                                onPress: async () => {
                                    const { setSecureItem } = require('../utils/secureCredentials');
                                    await setSecureItem('biometricEnabled', 'true');
                                    await setSecureItem('savedUserId', String(uid));
                                    await setSecureItem('savedPassword', password);
                                    navigation.replace('Main');
                                }
                            }
                        ]
                    );
                    return;
                }
            } catch (err) {
                console.warn('Biometric setup prompt failed', err);
            }
        }

        navigation.replace('Main');
    };

    const handleSendUnlockOTP = async () => {
        const idToUse = unlockIdentifier.trim();
        if (!idToUse) {
            setUnlockError('Please enter your User ID, email, or phone number');
            return;
        }

        setUnlockError('');
        setUnlockSuccess('');
        setUnlockLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/login/unlock/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identifier: idToUse })
            });

            if (!response.ok) {
                const errData = await response.json();
                setUnlockError(errData.error || 'Failed to send unlock OTP.');
                return;
            }

            const data = await response.json();
            setUnlockOtpSent(true);
            setUnlockUserId(data.userId);
            setUnlockCountdown(60);

            let msg = 'Unlock OTP sent successfully';
            if (data.email && data.phone) {
                msg = `Unlock OTP sent to email ${data.email} and phone ${data.phone}`;
            } else if (data.email) {
                msg = `Unlock OTP sent to email ${data.email}`;
            } else if (data.phone) {
                msg = `Unlock OTP sent to phone ${data.phone}`;
            }
            setUnlockSuccess(msg);
            speak('Unlock verification code sent. Please check your email or phone.');
            console.log("[DEV] Unlock OTP:", data.devOtp);
        } catch (err) {
            setUnlockError('Unable to connect to the authentication server.');
        } finally {
            setUnlockLoading(false);
        }
    };

    const handleVerifyUnlockOTP = async () => {
        const otpToUse = unlockOtp.trim();
        if (!otpToUse || otpToUse.length !== 6) {
            setUnlockError('Please enter the 6-digit OTP code');
            return;
        }

        if (!unlockUserId) {
            setUnlockError('Invalid unlock context. Please request a new OTP.');
            return;
        }

        setUnlockError('');
        setUnlockSuccess('');
        setUnlockLoading(true);
        try {
            const response = await fetch(`${BASE_URL}/api/login/unlock/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: unlockUserId,
                    otp: otpToUse
                })
            });

            if (!response.ok) {
                const errData = await response.json();
                setUnlockError(errData.error || 'Verification failed. Please try again.');
                return;
            }

            const data = await response.json();

            // Clean up states
            setUnlockModalVisible(false);
            setUnlockOtp('');
            setUnlockOtpSent(false);
            setUnlockIdentifier('');
            setUnlockUserId(null);

            // Set success status on main screen
            setError('');
            alert(data.message || 'Account successfully unlocked. You can now log in.');
            speak('Account successfully unlocked. You can now log in.');
        } catch (err) {
            setUnlockError('Verification failed. Please check connection.');
        } finally {
            setUnlockLoading(false);
        }
    };

    const handleSendForgotOtp = async () => {
        if (!forgotIdentifier.trim()) {
            setForgotError('Please enter your User ID, email, or phone.');
            return;
        }

        setForgotLoading(true);
        setForgotError('');
        try {
            const response = await fetch(`${BASE_URL}/api/forgot-password/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
            });

            const data = await response.json();
            if (response.ok) {
                setForgotOtpSent(true);
                setForgotUserId(data.userId);
                setForgotMaskedPhone(data.phone || '');
                setForgotMaskedEmail(data.email || '');
                setForgotStep(2); // Move to Step 2
            } else {
                setForgotError(data.error || 'Failed to send OTP for password reset.');
            }
        } catch (err) {
            console.error('Send Forgot OTP Error:', err);
            setForgotError('Network error. Please try again.');
        } finally {
            setForgotLoading(false);
        }
    };

    const handleVerifyForgotOtp = async () => {
        if (!forgotOtp.trim()) {
            setForgotError('Please enter the OTP.');
            return;
        }

        setForgotLoading(true);
        setForgotError('');
        try {
            const response = await fetch(`${BASE_URL}/api/forgot-password/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: forgotUserId,
                    otp: forgotOtp.trim()
                }),
            });

            const data = await response.json();
            if (response.ok) {
                setForgotStep(3); // Move to Step 3
            } else {
                setForgotError(data.error || 'Incorrect OTP code.');
            }
        } catch (err) {
            console.error('Verify Forgot OTP Error:', err);
            setForgotError('Network error. Please try again.');
        } finally {
            setForgotLoading(false);
        }
    };

    const handleResetPassword = async () => {
        if (!newPassword.trim()) {
            setForgotError('Please enter a new password.');
            return;
        }
        if (newPassword.trim() !== confirmNewPassword.trim()) {
            setForgotError('Passwords do not match.');
            return;
        }

        setForgotLoading(true);
        setForgotError('');
        try {
            const response = await fetch(`${BASE_URL}/api/forgot-password/verify-and-reset`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: forgotUserId,
                    otp: forgotOtp.trim(),
                    newPassword: newPassword.trim(),
                }),
            });

            const data = await response.json();
            if (response.ok) {
                setForgotModalVisible(false);
                setForgotIdentifier('');
                setForgotOtpSent(false);
                setForgotOtp('');
                setNewPassword('');
                setConfirmNewPassword('');
                setForgotUserId(null);
                setForgotStep(1);
                Alert.alert('Success', 'Your password has been reset successfully. You can now login with your new password.');
            } else {
                setForgotError(data.error || 'Failed to reset password.');
            }
        } catch (err) {
            console.error('Reset Password Error:', err);
            setForgotError('Network error. Please try again.');
        } finally {
            setForgotLoading(false);
        }
    };

    // Preserved original Direct Login method (for Password login flow)
    const handleLoginDirect = async (overrideId, isVoiceMode = false, overridePass, overrideIsBiometric) => {
        const idToUse = overrideId !== undefined ? overrideId : inputId;
        const passToUse = overridePass !== undefined ? overridePass : password;
        const isBiometric = overrideIsBiometric !== undefined ? overrideIsBiometric : (loginMode === 'faceid');

        const uid = parseInt(String(idToUse).trim(), 10);
        if (!String(idToUse).trim() || isNaN(uid) || uid < 1) {
            setError('Please enter a valid numeric User ID (e.g. 1, 2, 3...)');
            setVoiceStage('id');
            return;
        }

        if (!isVoiceMode && !passToUse.trim()) {
            setError('Please enter your password');
            return;
        }

        if (!isBiometric && !isVoiceMode && !twoFactorPending) {
            if (!captchaInput.trim()) {
                setError('Please solve the captcha');
                return;
            }
        }

        setError('');
        setLoading(true);
        try {
            const bodyPayload = {
                payload: base64Encode(`${uid}:${passToUse || "123456"}`),
                isBiometric: isBiometric,
                isVoice: isVoiceMode
            };

            if (!isBiometric && !isVoiceMode && !twoFactorPending) {
                bodyPayload.captchaInput = captchaInput.trim();
                bodyPayload.captchaExpected = captchaCode;
            }

            const response = await fetch(`${BASE_URL}/api/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload)
            });

            if (!response.ok) {
                const errData = await response.json();
                setError(errData.error || 'Login failed. Please check your credentials.');
                if (loginMode === 'password' && !twoFactorPending) {
                    generateNewCaptcha(false);
                }
                return;
            }
            const data = await response.json();
            if (data.twoFactorRequired) {
                setTwoFactorPending(true);
                setOtpSent(true);
                setCountdown(60);
                if (data.email) {
                    setMaskedEmail(data.email);
                }
                if (data.devOtp) {
                    console.log("[DEV] 2FA Login OTP:", data.devOtp);
                }

                let speakMsg = '';
                if (data.email) {
                    speakMsg = `Verification code sent to your registered email`;
                } else {
                    speakMsg = `Verification code sent successfully`;
                }
                speak(`${speakMsg}. Enter it to log in.`);
                return;
            }
            const user = data.user;
            const token = data.token;
            if (!user) {
                setError('User not found. Please check your User ID and try again.');
                return;
            }

            await completeSuccessfulLogin(user, token, uid);
        } catch (err) {
            setError('Unable to connect. Please ensure the server is running.');
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = () => handleLoginDirect();

    // Login prompts (OTP sent, account unlocked...) use Finny's voice like everything else.
    const speak = (text) => speakOnce(text, { locale: 'en-IN' });

    // parseVoicePassword: converts spoken transcript into typed password characters.
    // Maps spoken words ("at", "hash", "dollar", "capital A", "one", etc.) to symbols.
    const parseVoicePassword = (transcript) => {
        if (!transcript) return '';
        let result = '';
        const text = transcript.toLowerCase().trim();
        const tokens = text.split(/\s+/);
        let i = 0;
        while (i < tokens.length) {
            const tok = tokens[i];
            const next = tokens[i + 1] || '';
            // Capital letter: "capital a" -> "A"
            if ((tok === 'capital' || tok === 'upper' || tok === 'uppercase') && /^[a-z]$/.test(next)) {
                result += next.toUpperCase(); i += 2; continue;
            }
            // Symbol words
            if (tok === 'at') { result += '@'; i++; continue; }
            if (tok === 'hash' || tok === 'hashtag' || tok === 'pound') { result += '#'; i++; continue; }
            if (tok === 'dollar' || tok === 'dollars') { result += '$'; i++; continue; }
            if (tok === 'ampersand') { result += '&'; i++; continue; }
            if (tok === 'star' || tok === 'asterisk') { result += '*'; i++; continue; }
            if (tok === 'exclamation' || tok === 'bang') { result += '!'; i++; continue; }
            if (tok === 'percent') { result += '%'; i++; continue; }
            if (tok === 'plus') { result += '+'; i++; continue; }
            if (tok === 'minus' || tok === 'dash' || tok === 'hyphen') { result += '-'; i++; continue; }
            if (tok === 'underscore') { result += '_'; i++; continue; }
            if (tok === 'dot' || tok === 'period') { result += '.'; i++; continue; }
            if (tok === 'slash') { result += '/'; i++; continue; }
            if (tok === 'colon') { result += ':'; i++; continue; }
            if (tok === 'semicolon') { result += ';'; i++; continue; }
            if (tok === 'question' && next === 'mark') { result += '?'; i += 2; continue; }
            if (tok === 'caret' || tok === 'hat') { result += '^'; i++; continue; }
            if (tok === 'tilde') { result += '~'; i++; continue; }
            // Digit words
            const digitMap = { zero:'0', one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8', nine:'9' };
            if (digitMap[tok] !== undefined) { result += digitMap[tok]; i++; continue; }
            // Single letter -> keep as-is
            if (/^[a-z]$/.test(tok)) { result += tok; i++; continue; }
            // Filler words to skip
            const fillers = ['and', 'the', 'my', 'is', 'password', 'with'];
            if (!fillers.includes(tok)) result += tok;
            i++;
        }
        return result;
    };

    // ── Voice handler registration (TopInteractionBar ↔ LoginScreen) ──────────
    // Re-register whenever focus changes so the handler is only active on screen.
    useEffect(() => {
        if (!isFocused || !registerScreenHandler) return;

        registerScreenHandler('Login', (data) => {
            const h = loginHandlerRef.current;
            if (!h) return { handled: false };

            const { userId: uid, password: pwd, captcha: cap, otp: voiceOtp } = data;

            // 2FA / OTP verification flow — call verifyOTPDirect so the value
            // is passed directly (avoids stale otp state closure)
            if (h.twoFactorPending && voiceOtp) {
                h.setOtp(voiceOtp);
                // verifyOTPDirect accepts otp as a parameter — no stale-closure issue
                setTimeout(() => h.verifyOTPDirect(voiceOtp), 400);
                return { handled: true };
            }

            // Credential autofill
            let anyFilled = false;
            if (uid) { h.setInputId(uid); anyFilled = true; }
            if (pwd) { h.setPassword(pwd); anyFilled = true; }
            if (cap) { h.setCaptchaInput(cap.toUpperCase()); anyFilled = true; }

            // Auto-submit when we have a complete credential set.
            // Pass isVoiceMode=true to skip captcha validation in handleLoginDirect
            // (voice identity is confirmed by the mic session itself).
            if (uid && pwd) {
                setTimeout(() => h.handleLoginDirect(uid, true, pwd), 500);
            }

            return { handled: anyFilled };
        });

        return () => { unregisterScreenHandler?.('Login'); };
    }, [isFocused, registerScreenHandler, unregisterScreenHandler]);

    // Always-fresh snapshot so the handler callback never closes over stale state
    loginHandlerRef.current = {
        twoFactorPending,
        setInputId,
        setPassword,
        setCaptchaInput,
        setOtp,
        handleVerifyOTP,
        verifyOTPDirect,
        handleLoginDirect,
    };
    // ---------------------------------------------------------------------------

    // Refs to avoid stale closures in the voice callback
    const voiceFlowStageRef = useRef('welcome');
    useEffect(() => { voiceFlowStageRef.current = voiceFlowStage; }, [voiceFlowStage]);
    const inputIdRef = useRef('');
    useEffect(() => { inputIdRef.current = inputId; }, [inputId]);

    // Voice-guided login flow (welcome -> id -> password -> otp)
    const { startListening, stopListening, isListening, isSupported: speechSupported } = useSpeechRecognition('en-IN', async (transcript) => {
        if (!transcript) return;
        // Let the TopInteractionBar own the mic when its session is active
        if (isVoiceSessionActiveRef.current) return;

        const stage = voiceFlowStageRef.current;
        const lower = transcript.toLowerCase().trim();

        // Stage 1: Welcome — detect 'login' or 'register'
        if (stage === 'welcome') {
            if (/register|sign up|new account|create account|new user/.test(lower)) {
                speak('Sure! Taking you to registration now.');
                setTimeout(() => { setError(''); navigation.navigate('Register'); }, 1800);
                return;
            }
            if (/login|log in|sign in|existing|continue/.test(lower)) {
                setVoiceFlowStage('id');
                voiceFlowStageRef.current = 'id';
                speak('Please say your User ID. It is the numeric ID on your banking profile.');
                stopListening();
                setTimeout(() => { if (isFocused) startListening(); }, 3500);
                return;
            }
            speak("I didn't catch that. Please say login to sign in, or register to create a new account.");
            return;
        }

        // Stage 2: User ID — extract digits
        if (stage === 'id') {
            const digits = transcript.replace(/\D/g, '');
            if (digits.length > 0) {
                setInputId(digits);
                inputIdRef.current = digits;
                setVoiceStage('password');
                setVoiceFlowStage('password');
                voiceFlowStageRef.current = 'password';
                speak('User ID received. Now please say your password. You can say at for the at symbol, hash, dollar, star, capital A, and so on.');
                stopListening();
                setTimeout(() => { if (isFocused) startListening(); }, 5500);
            } else {
                speak('I could not hear your User ID. Please say the digits clearly.');
            }
            return;
        }

        // Stage 3: Password — parse spoken words into characters
        if (stage === 'password') {
            const parsed = parseVoicePassword(transcript);
            if (parsed) {
                setPassword(parsed);
                setVoiceFlowStage('idle');
                voiceFlowStageRef.current = 'idle';
                speak('Password received. Authenticating now, please wait.');
                stopListening();
                // isVoiceMode=true skips captcha verification
                setTimeout(async () => {
                    await handleLoginDirect(inputIdRef.current, true, parsed);
                }, 1200);
            } else {
                speak('I could not understand the password. Please say it again.');
            }
            return;
        }

        // Stage 4: OTP — 6 digits
        if (stage === 'otp') {
            const otpDigits = transcript.replace(/\D/g, '').slice(0, 6);
            if (otpDigits.length === 6) {
                setOtp(otpDigits);
                setVoiceFlowStage('idle');
                voiceFlowStageRef.current = 'idle';
                speak('OTP received. Verifying now.');
                stopListening();
                setTimeout(() => verifyOTPDirect(otpDigits), 600);
            } else {
                speak('Please say the full 6-digit OTP code.');
            }
            return;
        }
    });

    // Auto-listen for OTP when 2FA kicks in
    useEffect(() => {
        if (twoFactorPending && isFocused && speechSupported) {
            setVoiceFlowStage('otp');
            voiceFlowStageRef.current = 'otp';
            stopListening();
            const t = setTimeout(() => {
                if (!isVoiceSessionActiveRef.current && isFocused) {
                    speak('A verification code has been sent. Please say your 6-digit OTP.');
                    setTimeout(() => startListening(), 3000);
                }
            }, 700);
            return () => clearTimeout(t);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [twoFactorPending, isFocused]);

    useEffect(() => {
        if (!isFocused) {
            stopListening();
            return;
        }

        // Don't auto-start the mic if speech recognition isn't available on this
        // device — calling into an unsupported native module can crash the screen.
        if (!speechSupported) return;

        let timer;
        const startVoicePrompt = () => {
            // Don't compete with the TopInteractionBar mic session
            if (isVoiceSessionActiveRef.current) return;
            try {
                // Reset to welcome stage on every focus
                setVoiceFlowStage('welcome');
                voiceFlowStageRef.current = 'welcome';
                speak('Welcome to Finny! Say login to sign in, or say register to create a new account.');
                setTimeout(() => {
                    if (isFocused && !isVoiceSessionActiveRef.current) startListening();
                }, 3200);
            } catch (e) {
                console.warn('Voice auto-start failed:', e);
            }
        };

        timer = setTimeout(startVoicePrompt, 1000); // Short delay then speak welcome

        return () => {
            if (timer) clearTimeout(timer);
            stopListening();
        };
    }, [isFocused, speechSupported]);

    const handlePrimarySubmit = () => {
        if (loginMode === 'password') {
            if (twoFactorPending) {
                handleVerifyOTP();
            } else {
                handleLogin();
            }
        } else if (loginMode === 'faceid') {
            handleFingerprintScan();
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            {/* Standard gradient background */}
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

                    {/* Restored Centered Brand Row */}
                    <View style={styles.brandRow}>
                        <LinearGradient colors={gradients.primary} style={styles.logoCircle}>
                            <Image source={SPARKLE_ICON} style={styles.logoIcon} />
                        </LinearGradient>
                        <Text style={styles.brandName}>Finny</Text>
                    </View>

                    {/* Restored Centered Wordings Headlines */}
                    <Text style={styles.headline}>Welcome Back</Text>

                    {/* Larger centered glassmorphic card (maxWidth 480, padding 32) */}
                    <View style={styles.card}>

                        {/* Voice Status Bubble */}
                        {speechSupported && (
                            <View style={styles.voiceBubble}>
                                <View style={[
                                    styles.voiceBubbleDot,
                                    isListening && styles.voiceBubbleDotActive
                                ]} />
                                <Text style={styles.voiceBubbleText}>
                                    {isListening
                                        ? voiceFlowStage === 'welcome'
                                            ? '🎙️ Listening... say "login" or "register"'
                                            : voiceFlowStage === 'id'
                                            ? '🎙️ Say your User ID (digits)'
                                            : voiceFlowStage === 'password'
                                            ? '🎙️ Say your password'
                                            : voiceFlowStage === 'otp'
                                            ? '🎙️ Say your 6-digit OTP'
                                            : '🎙️ Listening...'
                                        : voiceFlowStage === 'welcome'
                                        ? '🔊 Say "login" or "register"'
                                        : voiceFlowStage === 'id'
                                        ? '🔊 Say your User ID'
                                        : voiceFlowStage === 'password'
                                        ? '🔊 Say your password'
                                        : voiceFlowStage === 'otp'
                                        ? '🔊 Say your 6-digit OTP'
                                        : '🔊 Voice mode'
                                    }
                                </Text>
                                <TouchableOpacity
                                    onPress={isListening ? stopListening : startListening}
                                    style={[styles.voiceMicBtn, isListening && styles.voiceMicBtnActive]}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons
                                        name={isListening ? 'mic' : 'mic-outline'}
                                        size={18}
                                        color={isListening ? '#FFFFFF' : colors.primary}
                                    />
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Theme Matched Tabs Selector */}
                        <View style={styles.tabsContainer}>
                            <TouchableOpacity
                                style={[styles.tabButton, loginMode === 'password' && styles.activeTabButton]}
                                onPress={() => {
                                    setLoginMode('password');
                                    setError('');
                                    setTwoFactorPending(false);
                                    setOtpSent(false);
                                    setOtp('');
                                    generateNewCaptcha();
                                }}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.tabText, loginMode === 'password' && styles.activeTabText]}>
                                    Password
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.tabButton, loginMode === 'faceid' && styles.activeTabButton]}
                                onPress={() => {
                                    setLoginMode('faceid');
                                    setError('');
                                    setTwoFactorPending(false);
                                    setOtpSent(false);
                                    setOtp('');
                                    handleFingerprintScan();
                                }}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.tabText, loginMode === 'faceid' && styles.activeTabText]}>
                                    Fingerprint
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {/* User ID / Username Input (Pill container, right-side mint-green icon, restored wording placeholder) */}
                        {loginMode !== 'faceid' && !twoFactorPending && (
                            <View style={[
                                styles.inputWrapper,
                                error && !inputId ? styles.inputError : null,
                                voiceStage === 'id' && isListening ? styles.inputVoiceActive : null
                            ]}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter your User ID"
                                    placeholderTextColor={colors.textMuted}
                                    value={inputId}
                                    onChangeText={(v) => { setInputId(v); setError(''); }}
                                    keyboardType="numeric"
                                    onSubmitEditing={handlePrimarySubmit}
                                    returnKeyType="done"
                                    maxLength={6}
                                />
                                <Ionicons name="person" size={18} color={colors.primary} style={styles.inputIcon} />
                            </View>
                        )}

                        {/* Password input / OTP input (Pill container, right-side mint-green icon, restored wording placeholder) */}
                        {loginMode === 'password' && twoFactorPending && (
                            <View style={styles.twoFactorInfoContainer}>
                                <Text style={styles.twoFactorInfoText}>
                                    A 6-digit verification code has been sent to your registered email (check your spam folder also):
                                </Text>
                                <Text style={styles.twoFactorEmailText}>
                                    {maskedEmail}
                                </Text>
                            </View>
                        )}

                        {loginMode === 'password' ? (
                            twoFactorPending ? (
                                <View style={[
                                    styles.inputWrapper,
                                    error && !otp ? styles.inputError : null
                                ]}>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Enter 6-Digit 2FA OTP"
                                        placeholderTextColor={colors.textMuted}
                                        keyboardType="number-pad"
                                        maxLength={6}
                                        value={otp}
                                        onChangeText={(v) => { setOtp(v); setError(''); }}
                                        onSubmitEditing={handlePrimarySubmit}
                                        returnKeyType="go"
                                    />
                                    <TouchableOpacity
                                        onPress={() => handleLoginDirect()}
                                        disabled={loading || countdown > 0}
                                        style={styles.otpLinkContainer}
                                    >
                                        <Text style={styles.otpLinkText}>
                                            {countdown > 0 ? `${countdown}s` : "Resend"}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <>
                                    <View style={[
                                        styles.inputWrapper,
                                        error && !password ? styles.inputError : null,
                                        voiceStage === 'password' && isListening ? styles.inputVoiceActive : null
                                    ]}>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Enter your password"
                                            placeholderTextColor={colors.textMuted}
                                            secureTextEntry={!showPassword}
                                            value={password}
                                            onChangeText={(v) => { setPassword(v); setError(''); }}
                                            onSubmitEditing={handlePrimarySubmit}
                                            returnKeyType="go"
                                        />
                                        <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.inputIcon}>
                                            <Ionicons
                                                name={showPassword ? "eye-outline" : "eye-off-outline"}
                                                size={18}
                                                color={colors.primary}
                                            />
                                        </TouchableOpacity>
                                    </View>
                                    <View style={styles.captchaRow}>
                                        <View style={styles.captchaCodeBox}>
                                            <Text style={styles.captchaTextDisplay}>{captchaCode}</Text>
                                            <View style={styles.captchaLine} />
                                        </View>

                                        <TouchableOpacity
                                            style={styles.captchaReloadBtn}
                                            onPress={() => generateNewCaptcha(true)}
                                        >
                                            <Ionicons name="refresh" size={18} color={colors.primary} />
                                        </TouchableOpacity>

                                        <View style={[
                                            styles.captchaInputWrapper,
                                            error && !captchaInput ? styles.inputError : null
                                        ]}>
                                            <TextInput
                                                style={styles.captchaTextInput}
                                                placeholder="Captcha"
                                                placeholderTextColor={colors.textMuted}
                                                value={captchaInput}
                                                onChangeText={(v) => { setCaptchaInput(v); setError(''); }}
                                                autoCapitalize="characters"
                                                autoCorrect={false}
                                                maxLength={5}
                                                onSubmitEditing={handlePrimarySubmit}
                                                returnKeyType="go"
                                            />
                                        </View>
                                    </View>
                                </>
                            )
                        ) : (
                            /* Fingerprint specific biometric interface container */
                            <View style={styles.faceIdContainer}>
                                <TouchableOpacity
                                    style={styles.faceIdCircle}
                                    onPress={handleFingerprintScan}
                                    activeOpacity={0.8}
                                >
                                    <LinearGradient
                                        colors={gradients.secondary}
                                        style={styles.faceIdCircleGradient}
                                    >
                                        <Ionicons name="finger-print" size={48} color="#FFFFFF" />
                                    </LinearGradient>
                                </TouchableOpacity>
                                <Text style={styles.faceIdTitle}>
                                    {biometricAvailable ? "Fingerprint Login Ready" : "Fingerprint Setup Required"}
                                </Text>
                                <Text style={styles.faceIdSub}>
                                    {biometricAvailable
                                        ? "Place your finger on the scanner and tap to scan, or switch tabs."
                                        : "To enable Fingerprint login, sign in with your password first and toggle Biometric Login in Profile Settings."}
                                </Text>
                            </View>
                        )}

                        {loginMode === 'password' && twoFactorPending && (
                            <TouchableOpacity
                                style={styles.backToPasswordButton}
                                onPress={() => {
                                    setTwoFactorPending(false);
                                    setError('');
                                    setOtp('');
                                    setOtpSent(false);
                                }}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.backToPasswordButtonText}>Back to Password Login</Text>
                            </TouchableOpacity>
                        )}

                        {/* Error Row */}
                        {!!error && (
                            <View style={styles.errorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.errorText}>{error}</Text>
                            </View>
                        )}

                        {!!error && error.toLowerCase().includes('locked') && (
                            <TouchableOpacity
                                style={styles.unlockButton}
                                onPress={() => {
                                    setUnlockIdentifier(inputId);
                                    setUnlockError('');
                                    setUnlockSuccess('');
                                    setUnlockOtpSent(false);
                                    setUnlockOtp('');
                                    setUnlockModalVisible(true);
                                }}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.unlockButtonText}>Verify Identity to Unlock</Text>
                            </TouchableOpacity>
                        )}

                        {/* Remember me & Forgot Password */}
                        {!twoFactorPending && (
                            <View style={styles.rowBetween}>
                                <TouchableOpacity
                                    style={styles.checkboxRow}
                                    onPress={() => setRememberMe(!rememberMe)}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons
                                        name={rememberMe ? "checkbox" : "square-outline"}
                                        size={18}
                                        color={colors.primary}
                                    />
                                    <Text style={styles.checkboxLabel}>Remember me</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => {
                                        setForgotError('');
                                        setForgotIdentifier('');
                                        setForgotOtpSent(false);
                                        setForgotOtp('');
                                        setNewPassword('');
                                        setConfirmNewPassword('');
                                        setForgotUserId(null);
                                        setForgotStep(1);
                                        setForgotModalVisible(true);
                                    }}
                                >
                                    <Text style={styles.forgotText}>Forgot password?</Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Restored Custom Blue Gradient Action Button - Keeps exactly "Continue" wording */}
                        <TouchableOpacity
                            activeOpacity={0.88}
                            onPress={handlePrimarySubmit}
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

                        {/* Don't have an account? Register */}
                        {!twoFactorPending && (
                            <View style={styles.registerContainer}>
                                <Text style={styles.registerText}>Don't have an account? </Text>
                                <TouchableOpacity onPress={() => { setError(''); navigation.navigate('Register'); }}>
                                    <Text style={styles.registerBoldText}>Register</Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        {/* Admin Portal Switch */}
                        {!twoFactorPending && (
                            <View style={{ marginTop: 16, alignItems: 'center' }}>
                                <TouchableOpacity onPress={() => { setError(''); navigation.navigate('AdminLogin'); }}>
                                    <Text style={{ color: '#8F55FF', fontWeight: '700', fontSize: 14 }}>Access Admin Portal</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {/* Restored Original Bottom Wordings Hint */}
                    <Text style={styles.hint}>
                        Your User ID is the numeric identifier{'\n'}assigned to your banking profile.
                    </Text>

                </ScrollView>
            </KeyboardAvoidingView>

            {/* Biometric Simulation Modal */}
            <Modal
                transparent
                animationType="fade"
                visible={biometricModalVisible}
                onRequestClose={() => setBiometricModalVisible(false)}
            >
                <View style={styles.simOverlay}>
                    <View style={styles.simCard}>
                        {/* Frosted Glass background */}
                        <LinearGradient
                            colors={['rgba(30, 45, 69, 0.95)', 'rgba(10, 22, 40, 0.98)']}
                            style={StyleSheet.absoluteFillObject}
                        />
                        <View style={styles.simHeader}>
                            <Text style={styles.simTitle}>Finny Secure Scan</Text>
                            <TouchableOpacity
                                onPress={() => setBiometricModalVisible(false)}
                                style={styles.simCloseBtn}
                            >
                                <Ionicons name="close" size={24} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        {/* Scanner Ring container */}
                        <View style={styles.simScannerContainer}>
                            <Animated.View style={[
                                styles.simScannerRing,
                                {
                                    transform: [{ scale: pulseAnim }]
                                }
                            ]}>
                                <Ionicons name="scan-outline" size={80} color={colors.primary} />

                                {/* Animated scan beam */}
                                <Animated.View style={[
                                    styles.simScanBeam,
                                    {
                                        transform: [{
                                            translateY: scanLineAnim.interpolate({
                                                inputRange: [0, 1],
                                                outputRange: [0, 140]
                                            })
                                        }]
                                    }
                                ]} />
                            </Animated.View>
                        </View>

                        <Text style={styles.simStatusText}>{biometricStatus}</Text>
                        <Text style={styles.simSubText}>Keep your face in full view of the front camera.</Text>

                        <TouchableOpacity
                            style={styles.simCancelBtn}
                            onPress={() => setBiometricModalVisible(false)}
                        >
                            <Text style={styles.simCancelText}>Cancel Scan</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Fingerprint Simulation Modal */}
            <Modal
                transparent
                animationType="fade"
                visible={fingerprintModalVisible}
                onRequestClose={() => setFingerprintModalVisible(false)}
            >
                <View style={styles.fingerprintOverlay}>
                    <View style={styles.fingerprintCard}>
                        <Text style={styles.fingerprintTitle}>Biometric authentication required!</Text>
                        <Text style={styles.fingerprintSub1}>Verify identity</Text>
                        <Text style={styles.fingerprintSub2}>{fingerprintStatus}</Text>

                        <View style={styles.fingerprintIconContainer}>
                            <Animated.View style={[
                                styles.fingerprintIconRing,
                                {
                                    transform: [{ scale: fingerprintPulseAnim }]
                                }
                            ]}>
                                <Ionicons name="finger-print" size={54} color="#E2E8F0" />
                            </Animated.View>
                        </View>

                        <TouchableOpacity
                            style={styles.fingerprintCancelBtn}
                            onPress={() => setFingerprintModalVisible(false)}
                        >
                            <Text style={styles.fingerprintCancelText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Account Unlock Modal */}
            <Modal
                transparent
                animationType="fade"
                visible={unlockModalVisible}
                onRequestClose={() => setUnlockModalVisible(false)}
            >
                <KeyboardAvoidingView
                    style={styles.flex}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                >
                <View style={styles.unlockModalOverlay}>
                    <View style={styles.unlockModalCard}>
                        {/* Frosted Glass background */}
                        <LinearGradient
                            colors={['rgba(30, 45, 69, 0.98)', 'rgba(10, 22, 40, 0.99)']}
                            style={StyleSheet.absoluteFillObject}
                        />

                        <View style={styles.unlockModalHeader}>
                            <Text style={styles.unlockModalTitle}>Unlock Account</Text>
                            <TouchableOpacity
                                onPress={() => setUnlockModalVisible(false)}
                                style={styles.unlockModalCloseBtn}
                            >
                                <Ionicons name="close" size={24} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.unlockModalText}>
                            {!unlockOtpSent
                                ? "To unlock your account, please enter your User ID, email, or phone number. We will send a secure verification OTP to your registered contacts."
                                : "Please enter the 6-digit verification code sent to your email/phone to verify your identity and unlock your account (check your spam folder also)."}
                        </Text>

                        {/* Identifier Input */}
                        {!unlockOtpSent ? (
                            <View style={styles.unlockInputWrapper}>
                                <TextInput
                                    style={styles.unlockInput}
                                    placeholder="User ID, Email, or Phone"
                                    placeholderTextColor={colors.textMuted}
                                    value={unlockIdentifier}
                                    onChangeText={(v) => { setUnlockIdentifier(v); setUnlockError(''); setUnlockSuccess(''); }}
                                    keyboardType="default"
                                    onSubmitEditing={handleSendUnlockOTP}
                                    returnKeyType="next"
                                />
                                <Ionicons name="person" size={18} color={colors.primary} style={styles.unlockInputIcon} />
                            </View>
                        ) : (
                            /* OTP Code Input */
                            <View style={styles.unlockInputWrapper}>
                                <TextInput
                                    style={styles.unlockInput}
                                    placeholder="Enter 6-Digit OTP"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="number-pad"
                                    maxLength={6}
                                    value={unlockOtp}
                                    onChangeText={(v) => { setUnlockOtp(v); setUnlockError(''); setUnlockSuccess(''); }}
                                    onSubmitEditing={handleVerifyUnlockOTP}
                                    returnKeyType="go"
                                />
                                <Ionicons name="key" size={18} color={colors.primary} style={styles.unlockInputIcon} />
                            </View>
                        )}

                        {/* Error display */}
                        {!!unlockError && (
                            <View style={styles.unlockErrorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.unlockErrorText}>{unlockError}</Text>
                            </View>
                        )}

                        {/* Success display */}
                        {!!unlockSuccess && (
                            <View style={styles.unlockSuccessRow}>
                                <Ionicons name="checkmark-circle-outline" size={14} color={colors.primary} />
                                <Text style={styles.unlockSuccessText}>{unlockSuccess}</Text>
                            </View>
                        )}

                        {/* Continue/Submit Button */}
                        <TouchableOpacity
                            activeOpacity={0.88}
                            onPress={!unlockOtpSent ? handleSendUnlockOTP : handleVerifyUnlockOTP}
                            disabled={unlockLoading}
                            style={styles.unlockCtaBtn}
                        >
                            <LinearGradient
                                colors={['#0A43FF', '#0B2BCB']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.unlockCtaGradient}
                            >
                                {unlockLoading ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.unlockCtaText}>
                                        {!unlockOtpSent ? "Send Verification OTP" : "Verify & Unlock"}
                                    </Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>

                        {/* Back / Resend action */}
                        {unlockOtpSent && (
                            <TouchableOpacity
                                onPress={handleSendUnlockOTP}
                                disabled={unlockLoading || unlockCountdown > 0}
                                style={{ alignSelf: 'center', marginTop: 8 }}
                            >
                                <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
                                    {unlockCountdown > 0 ? `Resend OTP in ${unlockCountdown}s` : "Resend OTP Code"}
                                </Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Forgot Password Modal */}
            <Modal
                transparent
                animationType="fade"
                visible={forgotModalVisible}
                onRequestClose={() => setForgotModalVisible(false)}
            >
                <KeyboardAvoidingView
                    style={styles.flex}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                >
                <View style={styles.unlockModalOverlay}>
                    <View style={styles.unlockModalCard}>
                        {/* Frosted Glass background */}
                        <LinearGradient
                            colors={['rgba(30, 45, 69, 0.98)', 'rgba(10, 22, 40, 0.99)']}
                            style={StyleSheet.absoluteFillObject}
                        />

                        <View style={styles.unlockModalHeader}>
                            <Text style={styles.unlockModalTitle}>Reset Password</Text>
                            <TouchableOpacity
                                onPress={() => setForgotModalVisible(false)}
                                style={styles.unlockModalCloseBtn}
                            >
                                <Ionicons name="close" size={24} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.unlockModalText}>
                            {forgotStep === 1
                                ? "To reset your password, please enter your User ID, email, or phone number. We will send a secure verification OTP to your registered email."
                                : forgotStep === 2
                                    ? `We have sent a secure 6-digit OTP code to your registered email (check your spam folder also). Please enter it below to verify your identity.`
                                    : "OTP verified successfully. Please enter and confirm your new password below."}
                        </Text>

                        {/* Step 1: Identifier Input */}
                        {forgotStep === 1 && (
                            <View style={styles.unlockInputWrapper}>
                                <TextInput
                                    style={styles.unlockInput}
                                    placeholder="User ID, Email, or Phone"
                                    placeholderTextColor={colors.textMuted}
                                    value={forgotIdentifier}
                                    onChangeText={(v) => { setForgotIdentifier(v); setForgotError(''); }}
                                    keyboardType="default"
                                    onSubmitEditing={handleSendForgotOtp}
                                    returnKeyType="next"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                />
                                <Ionicons name="person" size={18} color={colors.primary} style={styles.unlockInputIcon} />
                            </View>
                        )}

                        {/* Step 2: OTP Code Input */}
                        {forgotStep === 2 && (
                            <View style={styles.unlockInputWrapper}>
                                <TextInput
                                    style={styles.unlockInput}
                                    placeholder="Enter 6-Digit OTP"
                                    placeholderTextColor={colors.textMuted}
                                    keyboardType="number-pad"
                                    maxLength={6}
                                    value={forgotOtp}
                                    onChangeText={(v) => { setForgotOtp(v); setForgotError(''); }}
                                    onSubmitEditing={handleVerifyForgotOtp}
                                    returnKeyType="go"
                                />
                                <Ionicons name="key" size={18} color={colors.primary} style={styles.unlockInputIcon} />
                            </View>
                        )}

                        {/* Step 3: Password Inputs */}
                        {forgotStep === 3 && (
                            <>
                                <View style={styles.unlockInputWrapper}>
                                    <TextInput
                                        style={styles.unlockInput}
                                        placeholder="Enter New Password"
                                        placeholderTextColor={colors.textMuted}
                                        secureTextEntry={!showNewPassword}
                                        value={newPassword}
                                        onChangeText={(v) => { setNewPassword(v); setForgotError(''); }}
                                        returnKeyType="next"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                    />
                                    <TouchableOpacity
                                        onPress={() => setShowNewPassword(!showNewPassword)}
                                        style={styles.unlockInputIcon}
                                    >
                                        <Ionicons
                                            name={showNewPassword ? "eye-off-outline" : "eye-outline"}
                                            size={18}
                                            color={colors.primary}
                                        />
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.unlockInputWrapper}>
                                    <TextInput
                                        style={styles.unlockInput}
                                        placeholder="Confirm New Password"
                                        placeholderTextColor={colors.textMuted}
                                        secureTextEntry={!showConfirmPassword}
                                        value={confirmNewPassword}
                                        onChangeText={(v) => { setConfirmNewPassword(v); setForgotError(''); }}
                                        onSubmitEditing={handleResetPassword}
                                        returnKeyType="go"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                    />
                                    <TouchableOpacity
                                        onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                                        style={styles.unlockInputIcon}
                                    >
                                        <Ionicons
                                            name={showConfirmPassword ? "eye-off-outline" : "eye-outline"}
                                            size={18}
                                            color={colors.primary}
                                        />
                                    </TouchableOpacity>
                                </View>
                            </>
                        )}

                        {/* Error display */}
                        {!!forgotError && (
                            <View style={styles.unlockErrorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.unlockErrorText}>{forgotError}</Text>
                            </View>
                        )}

                        {/* Continue/Submit Button */}
                        <TouchableOpacity
                            activeOpacity={0.88}
                            onPress={forgotStep === 1 ? handleSendForgotOtp : forgotStep === 2 ? handleVerifyForgotOtp : handleResetPassword}
                            disabled={forgotLoading}
                            style={styles.unlockCtaBtn}
                        >
                            <LinearGradient
                                colors={['#0A43FF', '#0B2BCB']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.unlockCtaGradient}
                            >
                                {forgotLoading ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.unlockCtaText}>
                                        {forgotStep === 1 ? "Send Verification OTP" : forgotStep === 2 ? "Verify OTP" : "Reset Password"}
                                    </Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                </View>
                </KeyboardAvoidingView>
            </Modal>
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

    // Glassmorphic Card (Expanded layout width/padding)
    card: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: borderRadius.xl,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        padding: spacing.xl, // Expanded padding from 24 to 32
        width: '100%',
        maxWidth: 480, // Expanded maxWidth from 400 to 480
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
        marginBottom: 20,
    },

    // Sliding Tab Bar Selector
    tabsContainer: {
        flexDirection: 'row',
        backgroundColor: 'rgba(0, 0, 0, 0.25)',
        borderRadius: 20,
        padding: 4,
        marginBottom: 28,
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
        fontSize: 14,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    activeTabText: {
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
    inputError: { borderColor: colors.error },
    inputVoiceActive: { borderColor: colors.secondaryLight, backgroundColor: 'rgba(66, 155, 251, 0.15)', borderWidth: 2 },
    inputIcon: { marginLeft: 12 },
    input: {
        flex: 1,
        fontSize: 16,
        color: colors.textPrimary,
        outlineStyle: 'none'
    },

    // Inline OTP Send trigger inside text container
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

    // Remember me & Forgot Password styling
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginVertical: 4,
        marginBottom: 28,
        paddingHorizontal: 4,
    },
    checkboxRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    checkboxLabel: {
        color: colors.textSecondary,
        fontSize: 13,
        marginLeft: 8,
    },
    forgotText: {
        color: colors.primary,
        fontSize: 13,
        fontWeight: '500',
    },

    // Original Blue Gradient Button
    ctaOuter: { borderRadius: 32, overflow: 'hidden', marginBottom: 16 },
    cta: { height: 52, borderRadius: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
    ctaText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', flex: 1, textAlign: 'center', marginLeft: 32 },
    ctaArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },

    // Register link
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

    errorRow: { flexDirection: 'row', alignItems: 'center', marginTop: -6, marginBottom: 12, gap: 6, paddingHorizontal: 6 },
    errorText: { fontSize: 12, color: colors.error, flex: 1 },
    hint: { marginTop: 36, fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 18, paddingHorizontal: 20 },

    // Face ID Styles
    faceIdContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 20,
    },
    faceIdCircle: {
        width: 100,
        height: 100,
        borderRadius: 50,
        marginBottom: 20,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        ...Platform.select({
            ios: {
                shadowColor: colors.primary,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 10,
            },
            android: { elevation: 6 },
            web: { boxShadow: '0 4px 10px rgba(0, 217, 165, 0.3)' }
        })
    },
    faceIdCircleGradient: {
        flex: 1,
        borderRadius: 50,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
    },
    faceIdTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    faceIdSub: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        lineHeight: 18,
        paddingHorizontal: 20,
        marginBottom: 16,
    },
    scanButton: {
        backgroundColor: colors.primary + '20',
        borderWidth: 1.5,
        borderColor: colors.primary,
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 24,
    },
    scanButtonText: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '700',
    },

    // Simulation Styles
    simOverlay: {
        flex: 1,
        backgroundColor: 'rgba(11, 8, 48, 0.85)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    simCard: {
        width: '100%',
        maxWidth: 360,
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.3,
                shadowRadius: 20,
            },
            android: { elevation: 10 },
            web: { boxShadow: '0 10px 20px rgba(0, 0, 0, 0.3)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }
        })
    },
    simHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginBottom: 20,
        zIndex: 10,
    },
    simTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    simCloseBtn: {
        padding: 4,
    },
    simScannerContainer: {
        width: 160,
        height: 160,
        justifyContent: 'center',
        alignItems: 'center',
        marginVertical: 20,
        zIndex: 10,
    },
    simScannerRing: {
        width: 140,
        height: 140,
        borderRadius: 70,
        borderWidth: 2,
        borderColor: colors.primary + '50',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: 'rgba(0, 217, 165, 0.05)',
    },
    simScanBeam: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        backgroundColor: colors.primary,
        ...Platform.select({
            ios: {
                shadowColor: colors.primary,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.8,
                shadowRadius: 6,
            },
            android: { elevation: 4 },
            web: { boxShadow: '0 0 6px #00D9A5' }
        })
    },
    simStatusText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.primary,
        marginTop: 10,
        marginBottom: 6,
        textAlign: 'center',
        zIndex: 10,
    },
    simSubText: {
        fontSize: 12,
        color: colors.textSecondary,
        marginBottom: 24,
        textAlign: 'center',
        zIndex: 10,
    },
    simCancelBtn: {
        paddingVertical: 10,
        paddingHorizontal: 20,
        zIndex: 10,
    },
    simCancelText: {
        fontSize: 14,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    fingerprintOverlay: {
        flex: 1,
        backgroundColor: 'rgba(11, 8, 48, 0.88)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    fingerprintCard: {
        width: '100%',
        maxWidth: 340,
        backgroundColor: 'rgba(23, 34, 59, 0.98)',
        borderRadius: 18,
        paddingVertical: 32,
        paddingHorizontal: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.3,
                shadowRadius: 16,
            },
            android: { elevation: 8 },
            web: { boxShadow: '0 8px 30px rgba(0,0,0,0.5)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }
        })
    },
    fingerprintTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        textAlign: 'center',
        marginBottom: 12,
    },
    fingerprintSub1: {
        fontSize: 14,
        fontWeight: '600',
        color: '#E2E8F0',
        textAlign: 'center',
        marginBottom: 6,
    },
    fingerprintSub2: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        marginBottom: 28,
        paddingHorizontal: 16,
    },
    fingerprintIconContainer: {
        width: 100,
        height: 100,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 28,
    },
    fingerprintIconRing: {
        width: 90,
        height: 90,
        borderRadius: 45,
        borderWidth: 1.5,
        borderColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
    },
    fingerprintCancelBtn: {
        paddingVertical: 8,
        paddingHorizontal: 20,
        marginTop: 10,
    },
    fingerprintCancelText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
    },
    unlockButton: {
        marginTop: 10,
        backgroundColor: colors.primary + '15',
        borderWidth: 1.5,
        borderColor: colors.primary,
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 20,
        alignSelf: 'center',
    },
    unlockButtonText: {
        color: colors.primary,
        fontSize: 13,
        fontWeight: '700',
    },
    unlockModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(11, 8, 48, 0.88)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    unlockModalCard: {
        width: '100%',
        maxWidth: 360,
        backgroundColor: 'rgba(23, 34, 59, 0.98)',
        borderRadius: 20,
        padding: 24,
        alignItems: 'stretch',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.3,
                shadowRadius: 16,
            },
            android: { elevation: 8 },
            web: { boxShadow: '0 8px 30px rgba(0,0,0,0.5)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }
        })
    },
    unlockModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    unlockModalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    unlockModalCloseBtn: {
        padding: 4,
    },
    unlockModalText: {
        fontSize: 14,
        color: colors.textSecondary,
        lineHeight: 20,
        marginBottom: 20,
    },
    unlockInputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 25,
        borderWidth: 1.5,
        borderColor: colors.primary + '35',
        paddingHorizontal: 16,
        height: 48,
        marginBottom: 20,
    },
    unlockInput: {
        flex: 1,
        fontSize: 15,
        color: '#FFFFFF',
        outlineStyle: 'none'
    },
    unlockInputIcon: {
        marginLeft: 10,
    },
    unlockCtaBtn: {
        borderRadius: 24,
        overflow: 'hidden',
        marginBottom: 12,
    },
    unlockCtaGradient: {
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    unlockCtaText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    unlockErrorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
        gap: 6,
    },
    unlockErrorText: {
        fontSize: 12,
        color: colors.error,
        flex: 1,
    },
    unlockSuccessRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
        gap: 6,
    },
    unlockSuccessText: {
        fontSize: 12,
        color: colors.primary,
        flex: 1,
    },
    twoFactorInfoContainer: {
        marginBottom: 16,
        alignItems: 'center',
        paddingHorizontal: 8,
    },
    twoFactorInfoText: {
        color: colors.textSecondary,
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
    twoFactorEmailText: {
        color: colors.primary,
        fontSize: 15,
        fontWeight: '700',
        marginTop: 4,
        textAlign: 'center',
    },
    backToPasswordButton: {
        alignSelf: 'center',
        paddingVertical: 8,
        marginBottom: 16,
    },
    backToPasswordButtonText: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '600',
        textDecorationLine: 'underline',
    },
    captchaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 20,
    },
    captchaCodeBox: {
        width: 100,
        height: 52,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 26,
        borderWidth: 1.5,
        borderColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        overflow: 'hidden',
    },
    captchaTextDisplay: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '900',
        fontStyle: 'italic',
        letterSpacing: 3,
        textTransform: 'uppercase',
    },
    captchaLine: {
        position: 'absolute',
        left: 10,
        right: 10,
        height: 1.5,
        backgroundColor: 'rgba(255, 255, 255, 0.4)',
        transform: [{ rotate: '5deg' }],
    },
    captchaReloadBtn: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1.5,
        borderColor: colors.primary + '35',
        justifyContent: 'center',
        alignItems: 'center',
    },
    captchaInputWrapper: {
        flex: 1,
        height: 52,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderWidth: 1.5,
        borderColor: colors.primary + '35',
        borderRadius: 26,
        paddingHorizontal: 16,
    },
    captchaTextInput: {
        flex: 1,
        color: colors.textPrimary,
        fontSize: 16,
        textAlign: 'center',
        fontWeight: '700',
        height: '100%',
        ...Platform.select({ web: { outlineStyle: 'none' } }),
    },

    // Voice Status Bubble
    voiceBubble: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(90, 64, 195, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(143, 85, 255, 0.3)',
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 14,
        marginBottom: 18,
        gap: 8,
    },
    voiceBubbleDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.textMuted,
    },
    voiceBubbleDotActive: {
        backgroundColor: '#00D9A5',
    },
    voiceBubbleText: {
        flex: 1,
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    voiceMicBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(90, 64, 195, 0.2)',
        borderWidth: 1,
        borderColor: colors.primary + '60',
        alignItems: 'center',
        justifyContent: 'center',
    },
    voiceMicBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
});