import React, { useState, useEffect, useRef, useCallback } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useUser } from '../context/UserContext';
import { useVoice } from '../context/VoiceContext';
import useSpeechRecognition from '../hooks/useSpeechRecognition';
import { speakOnce, stopSpeaking } from '../utils/finnyVoice';
import {
    parseVoiceAuthCommand,
    normalizeIndianPhone,
    isValidTenDigitPhone,
    formatSpokenDigitsForReadback,
} from '../utils/voiceAuthParser';

const SPARKLE_ICON = require('../../assets/Vector.png');

const THEME = {
    primary: '#6344F5',
    primaryLight: '#8B6EFF',
    secondary: '#429BFB',
    cyan: '#00D9A5',
    warning: '#FFB84D',
    error: '#FF6B6B',
    textPrimary: '#FFFFFF',
    textSecondary: '#B3BBD1',
    textMuted: '#7A86A8',
    cardBg: 'rgba(19, 25, 62, 0.90)',
    inputBg: 'rgba(28, 36, 82, 0.85)',
    border: 'rgba(130, 145, 220, 0.28)',
    borderActive: '#429BFB',
};

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3001' : 'http://localhost:3001';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

function getVoiceStateLabel(voiceStatus, stage, mode) {
    switch (voiceStatus) {
        case 'listening':
            return 'Listening...';
        case 'processing':
            return 'Processing your response...';
        case 'captured':
            return 'Information captured';
        case 'confirm':
            return 'Is this information correct?';
        case 'otp':
            return 'Waiting for OTP verification';
        case 'success':
            return 'Authentication successful!';
        case 'error':
            return 'Action needed';
        default:
            if (stage === 'name') return 'Tap microphone and tell me your name';
            if (stage === 'phone') return 'Tap microphone and tell me your phone number';
            return mode === 'login'
                ? 'Tap the microphone or say Login.'
                : 'Tap the microphone or say your name.';
    }
}

export default function VoiceAuthCard({ mode = 'login', navigation, route }) {
    const isLogin = mode === 'login';
    const isFocused = useIsFocused();
    const { setUserId, setUserProfile, setToken } = useUser();
    const {
        registerScreenHandler,
        unregisterScreenHandler,
        setIsVoiceSessionActive,
    } = useVoice();

    const prefillName = route?.params?.prefillName || '';
    const prefillPhone = route?.params?.prefillPhone || '';
    const hasPrefill = Boolean(prefillName && isValidTenDigitPhone(prefillPhone));

    const initialStage = hasPrefill ? 'confirm' : isLogin ? 'greeting' : 'name';
    const initialPrompt = hasPrefill
        ? `I have your name as ${prefillName} and phone number as ${formatSpokenDigitsForReadback(prefillPhone)}. Is that correct?`
        : isLogin
        ? 'Welcome back! Would you like to log in or register?'
        : "Welcome! Let's create your account. Please tell me your name.";

    const [stage, setStage] = useState(initialStage);
    const [voiceStatus, setVoiceStatus] = useState(hasPrefill ? 'confirm' : 'idle');
    const [assistantMessage, setAssistantMessage] = useState(initialPrompt);
    const [recognizedText, setRecognizedText] = useState('');

    const [name, setName] = useState(prefillName);
    const [phone, setPhone] = useState(prefillPhone ? normalizeIndianPhone(prefillPhone) : '');
    const [otp, setOtp] = useState('');
    const [loginUserId, setLoginUserId] = useState(null);
    const [maskedPhone, setMaskedPhone] = useState('');
    const [devOtp, setDevOtp] = useState('');
    const [countdown, setCountdown] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [micDenied, setMicDenied] = useState(false);

    // Refs to keep async speech/network callbacks free of stale closures
    const stageRef = useRef(stage);
    const nameRef = useRef(name);
    const phoneRef = useRef(phone);
    const otpRef = useRef(otp);
    const loginUserIdRef = useRef(loginUserId);
    const isFocusedRef = useRef(isFocused);
    const micDeniedRef = useRef(micDenied);
    const voiceAutoRef = useRef(true);
    const listenTimerRef = useRef(null);
    const redirectTimerRef = useRef(null);
    const hasGreetedRef = useRef(false);
    const isBotSpeakingRef = useRef(false);

    useEffect(() => { stageRef.current = stage; }, [stage]);
    useEffect(() => { nameRef.current = name; }, [name]);
    useEffect(() => { phoneRef.current = phone; }, [phone]);
    useEffect(() => { otpRef.current = otp; }, [otp]);
    useEffect(() => { loginUserIdRef.current = loginUserId; }, [loginUserId]);
    useEffect(() => { isFocusedRef.current = isFocused; }, [isFocused]);
    useEffect(() => { micDeniedRef.current = micDenied; }, [micDenied]);

    const pulseAnim = useRef(new Animated.Value(1)).current;
    const ringOpacityAnim = useRef(new Animated.Value(0.25)).current;

    const handleTranscriptRef = useRef(null);
    const {
        isListening,
        transcript: liveTranscript,
        error: speechError,
        isSupported: speechSupported,
        startListening,
        pauseListening,
        stopListening,
        resetTranscript,
    } = useSpeechRecognition(
        'en-IN',
        (finalText) => {
            if (handleTranscriptRef.current) {
                handleTranscriptRef.current(finalText);
            }
        },
        {
            silenceDebounceMs: 1100,
            isSpeaking: () => isBotSpeakingRef.current,
        }
    );

    const startListeningRef = useRef(startListening);
    const pauseListeningRef = useRef(pauseListening);
    const stopListeningRef = useRef(stopListening);
    const resetTranscriptRef = useRef(resetTranscript);
    useEffect(() => { startListeningRef.current = startListening; }, [startListening]);
    useEffect(() => { pauseListeningRef.current = pauseListening; }, [pauseListening]);
    useEffect(() => { stopListeningRef.current = stopListening; }, [stopListening]);
    useEffect(() => { resetTranscriptRef.current = resetTranscript; }, [resetTranscript]);

    // Pulse animation for the animated microphone button
    useEffect(() => {
        if (isListening) {
            setVoiceStatus('listening');
            const loop = Animated.loop(
                Animated.parallel([
                    Animated.sequence([
                        Animated.timing(pulseAnim, {
                            toValue: 1.18,
                            duration: 750,
                            easing: Easing.inOut(Easing.ease),
                            useNativeDriver: true,
                        }),
                        Animated.timing(pulseAnim, {
                            toValue: 1,
                            duration: 750,
                            easing: Easing.inOut(Easing.ease),
                            useNativeDriver: true,
                        }),
                    ]),
                    Animated.sequence([
                        Animated.timing(ringOpacityAnim, {
                            toValue: 0.75,
                            duration: 750,
                            useNativeDriver: true,
                        }),
                        Animated.timing(ringOpacityAnim, {
                            toValue: 0.2,
                            duration: 750,
                            useNativeDriver: true,
                        }),
                    ]),
                ])
            );
            loop.start();
            return () => loop.stop();
        }
        pulseAnim.setValue(1);
        ringOpacityAnim.setValue(0.25);
        return undefined;
    }, [isListening, pulseAnim, ringOpacityAnim]);

    // Detect microphone denial / unavailability cleanly and fall back to manual input
    useEffect(() => {
        if (!speechError) return;
        const lowerErr = speechError.toLowerCase();
        if (
            lowerErr.includes('permission') ||
            lowerErr.includes('denied') ||
            lowerErr.includes('not-allowed') ||
            lowerErr.includes('unavailable')
        ) {
            setMicDenied(true);
            micDeniedRef.current = true;
            voiceAutoRef.current = false;
            setVoiceStatus('error');
            setError('Microphone permission is unavailable. Please type your name and phone number manually below.');
        } else {
            setVoiceStatus('error');
            setError(speechError);
        }
    }, [speechError]);

    // Resend OTP countdown timer
    useEffect(() => {
        if (countdown <= 0) return undefined;
        const id = setInterval(() => {
            setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => clearInterval(id);
    }, [countdown]);

    const clearPendingTimers = useCallback(() => {
        if (listenTimerRef.current) {
            clearTimeout(listenTimerRef.current);
            listenTimerRef.current = null;
        }
        if (redirectTimerRef.current) {
            clearTimeout(redirectTimerRef.current);
            redirectTimerRef.current = null;
        }
    }, []);

    const speakAndListen = useCallback(
        async (message, { listenAfter = true, statusAfter } = {}) => {
            clearPendingTimers();
            isBotSpeakingRef.current = true;
            stopSpeaking();
            await pauseListeningRef.current?.().catch(() => {});
            if (!isFocusedRef.current) {
                isBotSpeakingRef.current = false;
                return;
            }
            setAssistantMessage(message);

            speakOnce(message, {
                onDone: () => {
                    isBotSpeakingRef.current = false;
                    if (!isFocusedRef.current) return;
                    if (statusAfter) setVoiceStatus(statusAfter);
                    if (
                        listenAfter &&
                        voiceAutoRef.current &&
                        !micDeniedRef.current &&
                        speechSupported
                    ) {
                        listenTimerRef.current = setTimeout(() => {
                            if (isFocusedRef.current && voiceAutoRef.current && !micDeniedRef.current) {
                                resetTranscriptRef.current?.();
                                startListeningRef.current?.();
                            }
                        }, 220);
                    }
                },
            });
        },
        [clearPendingTimers, speechSupported]
    );

    const speakAndListenRef = useRef(speakAndListen);
    useEffect(() => { speakAndListenRef.current = speakAndListen; }, [speakAndListen]);

    // Sync route params when navigating back between Login and Register with prefill
    useEffect(() => {
        if (!isFocused) return;
        const pName = route?.params?.prefillName;
        const pPhone = route?.params?.prefillPhone;
        if (pName && pPhone && isValidTenDigitPhone(pPhone)) {
            const norm = normalizeIndianPhone(pPhone);
            setName(pName);
            setPhone(norm);
            nameRef.current = pName;
            phoneRef.current = norm;
            setStage('confirm');
            stageRef.current = 'confirm';
            setVoiceStatus('confirm');
            setError('');
            speakAndListenRef.current?.(
                `I have your name as ${pName} and your phone number as ${formatSpokenDigitsForReadback(norm)}. Would you like me to proceed?`,
                { listenAfter: true, statusAfter: 'confirm' }
            );
            hasGreetedRef.current = true;
        }
    }, [isFocused, route?.params?.prefillName, route?.params?.prefillPhone]);

    // Pause TopInteractionBar while Auth Screen owns the mic (only depends on isFocused so timers are never prematurely cleared!)
    useEffect(() => {
        if (isFocused) {
            setIsVoiceSessionActive(false);
            if (!hasGreetedRef.current) {
                hasGreetedRef.current = true;
                const timer = setTimeout(() => {
                    if (isFocusedRef.current) {
                        speakAndListenRef.current?.(initialPrompt, {
                            listenAfter: true,
                            statusAfter: hasPrefill ? 'confirm' : 'idle',
                        });
                    }
                }, 550);
                return () => clearTimeout(timer);
            }
        } else {
            hasGreetedRef.current = false;
            isBotSpeakingRef.current = false;
            clearPendingTimers();
            stopListeningRef.current?.();
            stopSpeaking();
        }
        return undefined;
    }, [isFocused]);

    useEffect(() => {
        return () => {
            isBotSpeakingRef.current = false;
            clearPendingTimers();
            stopListeningRef.current?.();
            stopSpeaking();
        };
    }, [clearPendingTimers]);

    const completeSuccessfulAuth = useCallback(
        async (user, token, uid, welcomeSpeech) => {
            clearPendingTimers();
            stopListening();
            setVoiceStatus('success');
            setStage('success');
            stageRef.current = 'success';
            setError('');

            try {
                await AsyncStorage.setItem('hasAccountCreated', 'true');
                await AsyncStorage.setItem('hasOpenedBefore', 'true');
                if (token) {
                    await AsyncStorage.setItem('userToken', token);
                    await AsyncStorage.setItem('userId', String(uid));
                    await AsyncStorage.setItem('lastActiveTimestamp', String(Date.now()));
                    await AsyncStorage.setItem('lastRoute', 'Main');
                }
            } catch (_) { }

            let balance = user?.balance || 0;
            try {
                const headers = token
                    ? { Authorization: `Bearer ${token}` }
                    : { 'x-demo-user': String(uid) };
                const accRes = await fetch(`${BASE_URL}/api/accounts`, { headers });
                if (accRes.ok) {
                    const accData = await accRes.json();
                    const accounts = accData.accounts || [];
                    balance = accounts.reduce(
                        (sum, acc) => (acc.type !== 'credit' ? sum + (acc.balance || 0) : sum),
                        0
                    );
                }
            } catch (_) { }

            if (token && setToken) setToken(token);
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

            setAssistantMessage(welcomeSpeech);
            speakOnce(welcomeSpeech, {
                onDone: () => {
                    if (isFocusedRef.current) {
                        navigation.replace('Main');
                    }
                },
            });
        },
        [clearPendingTimers, navigation, setToken, setUserId, setUserProfile, stopListening]
    );

    const initiateAuthRequest = useCallback(
        async (rawName, rawPhone) => {
            const cleanName = String(rawName || '').trim();
            const normalized = normalizeIndianPhone(rawPhone);

            if (cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) {
                const msg = 'Please provide your valid customer name first.';
                setError(msg);
                setVoiceStatus('error');
                setStage('name');
                stageRef.current = 'name';
                speakAndListen(msg, { listenAfter: true, statusAfter: 'error' });
                return;
            }
            if (!isValidTenDigitPhone(normalized)) {
                const msg = 'Please enter or say a valid 10-digit phone number.';
                setError(msg);
                setVoiceStatus('error');
                setStage('phone');
                stageRef.current = 'phone';
                speakAndListen(msg, { listenAfter: true, statusAfter: 'error' });
                return;
            }

            setPhone(normalized);
            phoneRef.current = normalized;
            setError('');
            setLoading(true);
            setVoiceStatus('processing');

            const endpoint = isLogin
                ? `${BASE_URL}/api/voice-login/initiate`
                : `${BASE_URL}/api/voice-register/initiate`;

            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: cleanName, phone: normalized }),
                });
                const data = await res.json().catch(() => ({}));

                if (!res.ok) {
                    if (isLogin && (res.status === 404 || data.code === 'ACCOUNT_NOT_FOUND')) {
                        const msg = "We couldn't find an account with these details. Would you like to register?";
                        setError(msg);
                        setStage('not_found');
                        stageRef.current = 'not_found';
                        setVoiceStatus('error');
                        speakAndListen(msg, { listenAfter: true, statusAfter: 'error' });
                        return;
                    }

                    if (isLogin && (res.status === 401 || data.code === 'NAME_MISMATCH')) {
                        const msg = data.error || 'The name did not match this registered phone number. Please confirm your name.';
                        setError(msg);
                        setStage('name');
                        stageRef.current = 'name';
                        setVoiceStatus('error');
                        speakAndListen(msg, { listenAfter: true, statusAfter: 'error' });
                        return;
                    }

                    if (!isLogin && (res.status === 409 || data.code === 'PHONE_ALREADY_REGISTERED')) {
                        const msg = 'This phone number is already registered. Redirecting you to login.';
                        setError(msg);
                        setStage('already_registered');
                        stageRef.current = 'already_registered';
                        setVoiceStatus('error');
                        speakAndListen(msg, { listenAfter: true, statusAfter: 'error' });
                        redirectTimerRef.current = setTimeout(() => {
                            if (isFocusedRef.current) {
                                navigation.navigate('Login', {
                                    prefillName: cleanName,
                                    prefillPhone: normalized,
                                });
                            }
                        }, 2400);
                        return;
                    }

                    const fallbackErr = data.error || 'Could not process request. Please check your details.';
                    setError(fallbackErr);
                    setVoiceStatus('error');
                    speakAndListen(fallbackErr, { listenAfter: true, statusAfter: 'error' });
                    return;
                }

                if (data.userId) {
                    setLoginUserId(data.userId);
                    loginUserIdRef.current = data.userId;
                }
                setMaskedPhone(data.phone || `XXXXXX${normalized.slice(-4)}`);
                setDevOtp(data.devOtp || '');
                setOtp('');
                otpRef.current = '';
                setCountdown(60);
                setStage('otp');
                stageRef.current = 'otp';
                setVoiceStatus('otp');

                const otpPrompt = `We sent a 6-digit verification OTP to ${data.phone || 'your phone'}. Please say or type the 6-digit OTP code.`;
                speakAndListen(otpPrompt, { listenAfter: true, statusAfter: 'otp' });
            } catch (err) {
                const netMsg = 'Cannot reach the banking server right now. Please check your connection and try again.';
                setError(netMsg);
                setVoiceStatus('error');
                speakAndListen(netMsg, { listenAfter: false, statusAfter: 'error' });
            } finally {
                setLoading(false);
            }
        },
        [isLogin, navigation, speakAndListen]
    );

    const verifyOtpRequest = useCallback(
        async (submittedOtp) => {
            const cleanOtp = String(submittedOtp || otpRef.current || '').replace(/[^0-9]/g, '').trim();
            if (!/^[0-9]{6}$/.test(cleanOtp)) {
                const msg = 'Please provide the full 6-digit OTP code.';
                setError(msg);
                setVoiceStatus('error');
                speakAndListen(msg, { listenAfter: true, statusAfter: 'otp' });
                return;
            }

            setError('');
            setLoading(true);
            setVoiceStatus('processing');

            const endpoint = isLogin
                ? `${BASE_URL}/api/voice-login/verify`
                : `${BASE_URL}/api/voice-register/verify`;

            const payload = isLogin
                ? { userId: loginUserIdRef.current, otp: cleanOtp }
                : { phone: phoneRef.current, otp: cleanOtp };

            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));

                if (!res.ok) {
                    const msg = data.error || 'OTP verification failed. Please check the code and try again.';
                    setError(msg);
                    setVoiceStatus('error');
                    speakAndListen(msg, { listenAfter: true, statusAfter: 'otp' });
                    return;
                }

                const user = data.user;
                const uid = user?.user_id || loginUserIdRef.current;
                const firstName = user?.first_name || nameRef.current.trim().split(/\s+/)[0] || 'Customer';
                const welcomeSpeech = isLogin
                    ? `Welcome back, ${firstName}!`
                    : 'Your registration was successful! Welcome to the application.';

                await completeSuccessfulAuth(user, data.token, uid, welcomeSpeech);
            } catch (err) {
                const netMsg = 'Verification failed due to a connection error. Please try again.';
                setError(netMsg);
                setVoiceStatus('error');
                speakAndListen(netMsg, { listenAfter: false, statusAfter: 'otp' });
            } finally {
                setLoading(false);
            }
        },
        [completeSuccessfulAuth, isLogin, speakAndListen]
    );

    const handleTranscriptComplete = useCallback(
        (rawText) => {
            const text = String(rawText || '').trim();
            if (!text) return;

            setRecognizedText(text);
            setError('');
            setVoiceStatus('processing');

            const currentStage = stageRef.current;
            const cmd = parseVoiceAuthCommand(text, currentStage);

            switch (cmd.type) {
                case 'GO_TO_LOGIN':
                case 'LOGIN_INTENT': {
                    if (!isLogin) {
                        stopListening();
                        speakOnce('Switching to login.', {
                            onDone: () =>
                                navigation.navigate('Login', {
                                    prefillName: nameRef.current,
                                    prefillPhone: phoneRef.current,
                                }),
                        });
                        return;
                    }
                    setStage('name');
                    stageRef.current = 'name';
                    speakAndListen('Sure! Please tell me your name.', {
                        listenAfter: true,
                        statusAfter: 'listening',
                    });
                    return;
                }

                case 'GO_TO_REGISTER':
                case 'REGISTER_INTENT': {
                    if (isLogin) {
                        stopListening();
                        speakOnce('Taking you to registration.', {
                            onDone: () =>
                                navigation.navigate('Register', {
                                    prefillName: nameRef.current,
                                    prefillPhone: phoneRef.current,
                                }),
                        });
                        return;
                    }
                    setStage('name');
                    stageRef.current = 'name';
                    speakAndListen("Welcome! Let's create your account. Please tell me your name.", {
                        listenAfter: true,
                        statusAfter: 'listening',
                    });
                    return;
                }

                case 'CANCEL': {
                    if (currentStage === 'otp') {
                        setOtp('');
                        otpRef.current = '';
                        setStage('confirm');
                        stageRef.current = 'confirm';
                        speakAndListen('OTP cancelled. Let us review your name and phone number.', {
                            listenAfter: true,
                            statusAfter: 'confirm',
                        });
                        return;
                    }
                    if (!isLogin) {
                        stopListening();
                        speakOnce('Returning to login.', {
                            onDone: () => navigation.navigate('Login'),
                        });
                        return;
                    }
                    setName('');
                    setPhone('');
                    setOtp('');
                    nameRef.current = '';
                    phoneRef.current = '';
                    otpRef.current = '';
                    setStage('greeting');
                    stageRef.current = 'greeting';
                    speakAndListen('Cancelled. Say Login or Register whenever you are ready.', {
                        listenAfter: true,
                        statusAfter: 'idle',
                    });
                    return;
                }

                case 'GO_BACK': {
                    if (currentStage === 'otp' || currentStage === 'not_found' || currentStage === 'already_registered') {
                        setStage('confirm');
                        stageRef.current = 'confirm';
                        speakAndListen(
                            `Going back. I have your name as ${nameRef.current || 'not set'} and phone number as ${formatSpokenDigitsForReadback(phoneRef.current) || 'not set'}. Say Yes to submit or correct a field.`,
                            { listenAfter: true, statusAfter: 'confirm' }
                        );
                    } else if (currentStage === 'confirm') {
                        setStage('phone');
                        stageRef.current = 'phone';
                        speakAndListen('Going back to phone number. Please tell me your 10-digit phone number.', {
                            listenAfter: true,
                            statusAfter: 'listening',
                        });
                    } else if (currentStage === 'phone') {
                        setStage('name');
                        stageRef.current = 'name';
                        speakAndListen('Going back to name. Please tell me your name.', {
                            listenAfter: true,
                            statusAfter: 'listening',
                        });
                    } else if (!isLogin) {
                        stopListening();
                        navigation.navigate('Login');
                    } else {
                        setStage('greeting');
                        stageRef.current = 'greeting';
                        speakAndListen('Welcome back! Would you like to log in or register?', {
                            listenAfter: true,
                            statusAfter: 'idle',
                        });
                    }
                    return;
                }

                case 'CORRECT_NAME': {
                    setStage('name');
                    stageRef.current = 'name';
                    speakAndListen('Sure! Please tell me your correct customer name.', {
                        listenAfter: true,
                        statusAfter: 'listening',
                    });
                    return;
                }

                case 'CORRECT_PHONE': {
                    setStage('phone');
                    stageRef.current = 'phone';
                    speakAndListen('Sure! Please tell me your 10-digit phone number.', {
                        listenAfter: true,
                        statusAfter: 'listening',
                    });
                    return;
                }

                case 'NAME_CAPTURED': {
                    setName(cmd.name);
                    nameRef.current = cmd.name;
                    setVoiceStatus('captured');

                    if (cmd.inlineCorrection && isValidTenDigitPhone(phoneRef.current)) {
                        setStage('confirm');
                        stageRef.current = 'confirm';
                        const spaced = formatSpokenDigitsForReadback(phoneRef.current);
                        speakAndListen(
                            `I updated your name to ${cmd.name}, and your phone number is ${spaced}. Is that correct?`,
                            { listenAfter: true, statusAfter: 'confirm' }
                        );
                        return;
                    }

                    setStage('phone');
                    stageRef.current = 'phone';
                    const askPhone = isLogin
                        ? `Thank you, ${cmd.name}! Please tell me your registered phone number.`
                        : `Nice to meet you, ${cmd.name}! Please tell me your phone number.`;
                    speakAndListen(askPhone, { listenAfter: true, statusAfter: 'captured' });
                    return;
                }

                case 'PHONE_CAPTURED': {
                    setPhone(cmd.phone);
                    phoneRef.current = cmd.phone;
                    setVoiceStatus('captured');

                    if (!nameRef.current.trim()) {
                        setStage('name');
                        stageRef.current = 'name';
                        speakAndListen('I captured your phone number. Please also tell me your customer name.', {
                            listenAfter: true,
                            statusAfter: 'captured',
                        });
                        return;
                    }

                    setStage('confirm');
                    stageRef.current = 'confirm';
                    const spaced = formatSpokenDigitsForReadback(cmd.phone);
                    speakAndListen(
                        `I heard your name as ${nameRef.current.trim()} and your phone number as ${spaced}. Is that correct?`,
                        { listenAfter: true, statusAfter: 'confirm' }
                    );
                    return;
                }

                case 'INVALID_PHONE': {
                    const count = cmd.partialDigits ? cmd.partialDigits.length : 0;
                    const errText = `I captured ${count} digits (${cmd.partialDigits}). Please say all 10 digits of your phone number clearly, or type it below.`;
                    setError(errText);
                    setVoiceStatus('error');
                    speakAndListen(errText, { listenAfter: true, statusAfter: 'error' });
                    return;
                }

                case 'CONFIRM_YES':
                case 'SUBMIT': {
                    if (currentStage === 'otp') {
                        verifyOtpRequest(otpRef.current);
                        return;
                    }
                    if (currentStage === 'confirm' || (nameRef.current.trim() && isValidTenDigitPhone(phoneRef.current))) {
                        initiateAuthRequest(nameRef.current, phoneRef.current);
                        return;
                    }
                    speakAndListen('Please provide both your name and 10-digit phone number first.', {
                        listenAfter: true,
                    });
                    return;
                }

                case 'CONFIRM_NO': {
                    speakAndListen(
                        'No problem. Say correct my name, change my phone number, or update the fields below.',
                        { listenAfter: true, statusAfter: 'confirm' }
                    );
                    return;
                }

                case 'OTP_CAPTURED': {
                    setOtp(cmd.otp);
                    otpRef.current = cmd.otp;
                    verifyOtpRequest(cmd.otp);
                    return;
                }

                case 'INVALID_OTP': {
                    if (cmd.partialDigits) {
                        setOtp(cmd.partialDigits.slice(0, 6));
                    }
                    const msg = 'Please say all 6 digits of your OTP clearly, or type them in the code box.';
                    setError(msg);
                    setVoiceStatus('error');
                    speakAndListen(msg, { listenAfter: true, statusAfter: 'otp' });
                    return;
                }

                case 'RESEND_OTP': {
                    if (countdown > 0) {
                        speakAndListen(`Please wait ${countdown} seconds before requesting a new OTP.`, {
                            listenAfter: true,
                            statusAfter: 'otp',
                        });
                    } else {
                        initiateAuthRequest(nameRef.current, phoneRef.current);
                    }
                    return;
                }

                case 'OUT_OF_STAGE': {
                    setError(cmd.message);
                    setVoiceStatus('error');
                    speakAndListen(cmd.message, { listenAfter: true, statusAfter: 'error' });
                    return;
                }

                default: {
                    let retryPrompt = "I didn't catch that clearly. Please repeat.";
                    if (currentStage === 'greeting') {
                        retryPrompt = "I didn't catch that. Please say Login to sign in or Register to create an account.";
                    } else if (currentStage === 'name') {
                        retryPrompt = 'I could not hear your name clearly. Please say, my name is, followed by your name.';
                    } else if (currentStage === 'phone') {
                        retryPrompt = 'Please say your 10-digit phone number slowly, or type it in the phone box.';
                    } else if (currentStage === 'confirm') {
                        retryPrompt = 'Please say Yes to continue, or say correct my name or change my phone number.';
                    } else if (currentStage === 'otp') {
                        retryPrompt = 'Please say your 6-digit OTP code or type it in the verification field.';
                    }
                    setError(retryPrompt);
                    setVoiceStatus('error');
                    speakAndListen(retryPrompt, { listenAfter: true, statusAfter: 'error' });
                }
            }
        },
        [countdown, initiateAuthRequest, isLogin, navigation, speakAndListen, stopListening, verifyOtpRequest]
    );

    useEffect(() => {
        handleTranscriptRef.current = handleTranscriptComplete;
    }, [handleTranscriptComplete]);

    // Register with VoiceContext so global command routing respects the screen
    useEffect(() => {
        const screenKey = isLogin ? 'Login' : 'Register';
        if (isFocused) {
            registerScreenHandler(screenKey, (transcript) => {
                if (handleTranscriptRef.current) {
                    handleTranscriptRef.current(transcript);
                }
                return { handled: true };
            });
            return () => unregisterScreenHandler(screenKey);
        }
        return undefined;
    }, [isFocused, isLogin, registerScreenHandler, unregisterScreenHandler]);

    const handleMicButtonPress = () => {
        setError('');
        if (isListening) {
            voiceAutoRef.current = false;
            clearPendingTimers();
            stopListening();
            setVoiceStatus('idle');
        } else {
            isBotSpeakingRef.current = false;
            stopSpeaking();
            clearPendingTimers();
            setMicDenied(false);
            micDeniedRef.current = false;
            voiceAutoRef.current = true;
            resetTranscript();
            setVoiceStatus('listening');
            startListening();
        }
    };

    const handleManualPrimaryPress = () => {
        if (stage === 'otp') {
            verifyOtpRequest(otp);
            return;
        }
        initiateAuthRequest(name, phone);
    };

    const statusLabel = getVoiceStateLabel(voiceStatus, stage, mode);
    const displayRecognized = liveTranscript || recognizedText;

    return (
        <View style={styles.root}>
            <LinearGradient
                colors={['#2C1470', '#181149', '#080D26']}
                start={{ x: 0.15, y: 0 }}
                end={{ x: 0.85, y: 1 }}
                style={StyleSheet.absoluteFill}
            />
            <View style={[styles.orb, styles.orbTop]} />
            <View style={[styles.orb, styles.orbBottom]} />

            <SafeAreaView style={styles.safeArea}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={styles.keyboardView}
                >
                    <ScrollView
                        contentContainerStyle={styles.scrollContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* Brand Header */}
                        <View style={styles.brandHeader}>
                            <View style={styles.logoBadge}>
                                <Image source={SPARKLE_ICON} style={styles.logoImage} resizeMode="contain" />
                            </View>
                            <Text style={styles.brandName}>FINNY BANKING</Text>
                            <Text style={styles.welcomeTitle}>
                                {isLogin ? 'Welcome Back!' : 'Create Account'}
                            </Text>
                            <Text style={styles.welcomeSub}>
                                {isLogin
                                    ? 'Voice-First Secure Authentication'
                                    : 'Speak your details to open your verified profile'}
                            </Text>
                        </View>

                        {/* Centered Glassmorphic Card */}
                        <View style={styles.card}>
                            {/* Voice Assistant Console & Mic Button */}
                            <View style={styles.voiceBox}>
                                <View style={styles.voiceStatusRow}>
                                    <View
                                        style={[
                                            styles.statusDot,
                                            isListening && styles.statusDotListening,
                                            voiceStatus === 'success' && styles.statusDotSuccess,
                                            voiceStatus === 'error' && styles.statusDotError,
                                        ]}
                                    />
                                    <Text style={styles.voiceStateText}>{statusLabel}</Text>
                                </View>

                                <Text style={styles.assistantPrompt}>{assistantMessage}</Text>

                                <View style={styles.micRow}>
                                    <TouchableOpacity
                                        testID="voice-mic-button"
                                        accessibilityLabel={isListening ? 'Stop listening' : 'Start voice input'}
                                        onPress={handleMicButtonPress}
                                        activeOpacity={0.85}
                                        style={styles.micTouchWrap}
                                    >
                                        <Animated.View
                                            style={[
                                                styles.micPulseRing,
                                                isListening && styles.micPulseRingActive,
                                                {
                                                    transform: [{ scale: pulseAnim }],
                                                    opacity: isListening ? ringOpacityAnim : 0.35,
                                                },
                                            ]}
                                        />
                                        <LinearGradient
                                            colors={
                                                isListening
                                                    ? ['#00D9A5', '#429BFB']
                                                    : ['#6F3CFF', '#429BFB']
                                            }
                                            style={styles.micCoreButton}
                                        >
                                            <Ionicons
                                                name={
                                                    micDenied
                                                        ? 'mic-off'
                                                        : isListening
                                                        ? 'radio'
                                                        : 'mic'
                                                }
                                                size={28}
                                                color="#FFFFFF"
                                            />
                                        </LinearGradient>
                                    </TouchableOpacity>
                                </View>

                                <Text style={styles.micHint}>
                                    {isListening
                                        ? 'Listening — speak naturally or tap mic to pause'
                                        : micDenied
                                        ? 'Mic unavailable — type your details below'
                                        : 'Tap microphone to speak or type manually below'}
                                </Text>

                                {displayRecognized ? (
                                    <View style={styles.transcriptPill}>
                                        <Ionicons name="chatbubble-ellipses-outline" size={14} color={THEME.secondary} />
                                        <Text style={styles.transcriptText} numberOfLines={2}>
                                            Heard: "{displayRecognized}"
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            {/* Quick Command Chips */}
                            {stage !== 'otp' && stage !== 'success' ? (
                                <View style={styles.chipRow}>
                                    <TouchableOpacity
                                        style={styles.chip}
                                        onPress={() => {
                                            setStage('name');
                                            stageRef.current = 'name';
                                            speakAndListen('Please tell me your customer name.', { listenAfter: true });
                                        }}
                                    >
                                        <Text style={styles.chipText}>Speak Name</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.chip}
                                        onPress={() => {
                                            setStage('phone');
                                            stageRef.current = 'phone';
                                            speakAndListen('Please tell me your 10-digit phone number.', { listenAfter: true });
                                        }}
                                    >
                                        <Text style={styles.chipText}>Speak Phone</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            {/* Error Banner */}
                            {error ? (
                                <View style={styles.errorBanner}>
                                    <Ionicons name="alert-circle" size={18} color={THEME.error} />
                                    <Text style={styles.errorText}>{error}</Text>
                                </View>
                            ) : null}

                            {/* Customer Name Input */}
                            <Text style={styles.fieldLabel}>Customer Name</Text>
                            <View style={[styles.inputWrap, stage === 'name' && styles.inputWrapActive]}>
                                <TextInput
                                    testID="customer-name-input"
                                    style={styles.input}
                                    placeholder="e.g., Gayathri"
                                    placeholderTextColor={THEME.textMuted}
                                    value={name}
                                    onChangeText={(txt) => {
                                        setName(txt);
                                        nameRef.current = txt;
                                        if (error) setError('');
                                    }}
                                    editable={stage !== 'otp' && stage !== 'success' && !loading}
                                    autoCapitalize="words"
                                />
                                <Ionicons name="person-outline" size={20} color={THEME.primaryLight} />
                            </View>

                            {/* Phone Number Input */}
                            <Text style={styles.fieldLabel}>Phone Number</Text>
                            <View style={[styles.inputWrap, stage === 'phone' && styles.inputWrapActive]}>
                                <TextInput
                                    testID="phone-number-input"
                                    style={styles.input}
                                    placeholder="10-digit mobile number"
                                    placeholderTextColor={THEME.textMuted}
                                    keyboardType="phone-pad"
                                    value={phone}
                                    maxLength={14}
                                    onChangeText={(txt) => {
                                        const cleaned = txt.replace(/[^0-9+]/g, '');
                                        setPhone(cleaned);
                                        phoneRef.current = cleaned;
                                        if (error) setError('');
                                    }}
                                    editable={stage !== 'otp' && stage !== 'success' && !loading}
                                />
                                <Ionicons name="call-outline" size={20} color={THEME.primaryLight} />
                            </View>

                            {/* Confirmation Quick Actions */}
                            {stage === 'confirm' ? (
                                <View style={styles.confirmBox}>
                                    <Text style={styles.confirmTitle}>
                                        Confirm: {name} • {phone}
                                    </Text>
                                    <View style={styles.confirmActions}>
                                        <TouchableOpacity
                                            style={styles.confirmSecondaryBtn}
                                            onPress={() => {
                                                setStage('name');
                                                stageRef.current = 'name';
                                                speakAndListen('Please tell me your corrected name.', { listenAfter: true });
                                            }}
                                        >
                                            <Text style={styles.confirmSecondaryText}>Edit Name</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.confirmSecondaryBtn}
                                            onPress={() => {
                                                setStage('phone');
                                                stageRef.current = 'phone';
                                                speakAndListen('Please tell me your corrected phone number.', { listenAfter: true });
                                            }}
                                        >
                                            <Text style={styles.confirmSecondaryText}>Edit Phone</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : null}

                            {/* Account Not Found -> Register CTA */}
                            {isLogin && stage === 'not_found' ? (
                                <TouchableOpacity
                                    style={styles.switchHighlightBtn}
                                    onPress={() =>
                                        navigation.navigate('Register', {
                                            prefillName: name,
                                            prefillPhone: phone,
                                        })
                                    }
                                >
                                    <Ionicons name="person-add-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.switchHighlightText}>
                                        Register with this Name & Phone
                                    </Text>
                                </TouchableOpacity>
                            ) : null}

                            {/* Already Registered -> Login CTA */}
                            {!isLogin && stage === 'already_registered' ? (
                                <TouchableOpacity
                                    style={styles.switchHighlightBtn}
                                    onPress={() =>
                                        navigation.navigate('Login', {
                                            prefillName: name,
                                            prefillPhone: phone,
                                        })
                                    }
                                >
                                    <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
                                    <Text style={styles.switchHighlightText}>Go to Login</Text>
                                </TouchableOpacity>
                            ) : null}

                            {/* 6-Digit OTP Verification Section */}
                            {stage === 'otp' ? (
                                <View style={styles.otpContainer}>
                                    <Text style={styles.fieldLabel}>
                                        Enter 6-Digit OTP ({maskedPhone || phone})
                                    </Text>
                                    <View style={[styles.inputWrap, styles.inputWrapActive]}>
                                        <TextInput
                                            testID="otp-input"
                                            style={[styles.input, styles.otpInputText]}
                                            placeholder="••••••"
                                            placeholderTextColor={THEME.textMuted}
                                            keyboardType="number-pad"
                                            maxLength={6}
                                            value={otp}
                                            onChangeText={(txt) => {
                                                const digits = txt.replace(/[^0-9]/g, '').slice(0, 6);
                                                setOtp(digits);
                                                otpRef.current = digits;
                                                if (error) setError('');
                                            }}
                                        />
                                        <Ionicons name="shield-checkmark-outline" size={20} color={THEME.cyan} />
                                    </View>

                                    {devOtp ? (
                                        <View style={styles.devOtpHint}>
                                            <Text style={styles.devOtpText}>
                                                Verification OTP (Dev Mode): {devOtp}
                                            </Text>
                                        </View>
                                    ) : null}

                                    <View style={styles.otpFooterRow}>
                                        <TouchableOpacity
                                            onPress={() => {
                                                setStage('confirm');
                                                stageRef.current = 'confirm';
                                                setOtp('');
                                                setError('');
                                            }}
                                        >
                                            <Text style={styles.linkMuted}>Change Details</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            disabled={countdown > 0 || loading}
                                            onPress={() => initiateAuthRequest(name, phone)}
                                        >
                                            <Text style={[styles.linkAccent, countdown > 0 && { opacity: 0.5 }]}>
                                                {countdown > 0 ? `Resend in ${countdown}s` : 'Resend OTP'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            ) : null}

                            {/* Primary Action Button */}
                            <TouchableOpacity
                                testID="primary-auth-button"
                                onPress={handleManualPrimaryPress}
                                disabled={loading || stage === 'success'}
                                activeOpacity={0.85}
                                style={styles.primaryBtnWrap}
                            >
                                <LinearGradient
                                    colors={['#5D3DF6', '#3388FF']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.primaryBtn}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#FFFFFF" />
                                    ) : (
                                        <View style={styles.primaryBtnContent}>
                                            <Text style={styles.primaryBtnText}>
                                                {stage === 'otp'
                                                    ? 'Verify OTP & Enter'
                                                    : isLogin
                                                    ? 'Login'
                                                    : 'Register'}
                                            </Text>
                                            <View style={styles.arrowBadge}>
                                                <Ionicons name="arrow-forward" size={16} color="#3388FF" />
                                            </View>
                                        </View>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>

                            {/* Footer Switch & Legacy Links */}
                            <View style={styles.footerLinks}>
                                {isLogin ? (
                                    <TouchableOpacity
                                        onPress={() =>
                                            navigation.navigate('Register', {
                                                prefillName: name,
                                                prefillPhone: phone,
                                            })
                                        }
                                    >
                                        <Text style={styles.footerSwitchText}>
                                            Don&apos;t have an account?{' '}
                                            <Text style={styles.footerSwitchAccent}>Register</Text>
                                        </Text>
                                    </TouchableOpacity>
                                ) : (
                                    <TouchableOpacity
                                        onPress={() =>
                                            navigation.navigate('Login', {
                                                prefillName: name,
                                                prefillPhone: phone,
                                            })
                                        }
                                    >
                                        <Text style={styles.footerSwitchText}>
                                            Already have an account?{' '}
                                            <Text style={styles.footerSwitchAccent}>Login</Text>
                                        </Text>
                                    </TouchableOpacity>
                                )}

                                <View style={styles.secondaryLinksRow}>
                                    <TouchableOpacity
                                        onPress={() =>
                                            navigation.navigate(isLogin ? 'LegacyLogin' : 'LegacyRegister')
                                        }
                                    >
                                        <Text style={styles.secondaryLinkText}>
                                            {isLogin ? 'Classic User ID Login' : 'Classic Email Register'}
                                        </Text>
                                    </TouchableOpacity>

                                    {isLogin ? (
                                        <>
                                            <Text style={styles.linkDivider}>•</Text>
                                            <TouchableOpacity onPress={() => navigation.navigate('AdminLogin')}>
                                                <Text style={styles.secondaryLinkText}>Admin Portal</Text>
                                            </TouchableOpacity>
                                        </>
                                    ) : null}
                                </View>
                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#080D26',
    },
    orb: {
        position: 'absolute',
        borderRadius: 999,
        opacity: 0.28,
    },
    orbTop: {
        width: 320,
        height: 320,
        backgroundColor: '#7B42F6',
        top: -90,
        right: -80,
    },
    orbBottom: {
        width: 280,
        height: 280,
        backgroundColor: '#2575FC',
        bottom: -70,
        left: -90,
    },
    safeArea: {
        flex: 1,
    },
    keyboardView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 28,
        paddingHorizontal: 18,
    },
    brandHeader: {
        alignItems: 'center',
        marginBottom: 20,
    },
    logoBadge: {
        width: 56,
        height: 56,
        borderRadius: 18,
        backgroundColor: 'rgba(111, 60, 255, 0.25)',
        borderWidth: 1,
        borderColor: 'rgba(139, 110, 255, 0.45)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
    },
    logoImage: {
        width: 30,
        height: 30,
    },
    brandName: {
        color: '#9BA6FF',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 2.2,
        marginBottom: 4,
    },
    welcomeTitle: {
        color: '#FFFFFF',
        fontSize: 30,
        fontWeight: '800',
        textAlign: 'center',
    },
    welcomeSub: {
        color: THEME.textSecondary,
        fontSize: 13,
        marginTop: 4,
        textAlign: 'center',
    },
    card: {
        width: '100%',
        maxWidth: 460,
        backgroundColor: THEME.cardBg,
        borderRadius: 24,
        padding: 24,
        borderWidth: 1,
        borderColor: THEME.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.4,
        shadowRadius: 26,
        elevation: 12,
    },
    voiceBox: {
        backgroundColor: 'rgba(40, 29, 92, 0.55)',
        borderRadius: 18,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(118, 92, 255, 0.35)',
        alignItems: 'center',
        marginBottom: 14,
    },
    voiceStatusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: THEME.textMuted,
        marginRight: 8,
    },
    statusDotListening: {
        backgroundColor: THEME.cyan,
    },
    statusDotSuccess: {
        backgroundColor: THEME.cyan,
    },
    statusDotError: {
        backgroundColor: THEME.error,
    },
    voiceStateText: {
        color: '#D5DCFF',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    assistantPrompt: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '500',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 14,
    },
    micRow: {
        alignItems: 'center',
        justifyContent: 'center',
        marginVertical: 4,
    },
    micTouchWrap: {
        width: 78,
        height: 78,
        justifyContent: 'center',
        alignItems: 'center',
    },
    micPulseRing: {
        position: 'absolute',
        width: 76,
        height: 76,
        borderRadius: 38,
        borderWidth: 2,
        borderColor: '#6E56FF',
        backgroundColor: 'rgba(99, 68, 245, 0.18)',
    },
    micPulseRingActive: {
        borderColor: '#00D9A5',
        backgroundColor: 'rgba(0, 217, 165, 0.18)',
    },
    micCoreButton: {
        width: 60,
        height: 60,
        borderRadius: 30,
        justifyContent: 'center',
        alignItems: 'center',
    },
    micHint: {
        color: THEME.textSecondary,
        fontSize: 12,
        marginTop: 8,
        textAlign: 'center',
    },
    transcriptPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(66, 155, 251, 0.14)',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
        marginTop: 10,
        gap: 6,
        maxWidth: '100%',
    },
    transcriptText: {
        color: '#CBE4FF',
        fontSize: 12,
        flexShrink: 1,
    },
    chipRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 10,
        marginBottom: 14,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(99, 68, 245, 0.22)',
        borderWidth: 1,
        borderColor: 'rgba(139, 110, 255, 0.4)',
    },
    chipText: {
        color: '#D8CCFF',
        fontSize: 12,
        fontWeight: '600',
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 107, 107, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255, 107, 107, 0.45)',
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
        gap: 8,
    },
    errorText: {
        color: '#FFB4B4',
        fontSize: 13,
        flex: 1,
        lineHeight: 18,
    },
    fieldLabel: {
        color: THEME.textSecondary,
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 6,
        marginLeft: 4,
    },
    inputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: THEME.inputBg,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: THEME.border,
        paddingHorizontal: 14,
        height: 50,
        marginBottom: 14,
    },
    inputWrapActive: {
        borderColor: THEME.borderActive,
    },
    input: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 15,
        paddingVertical: 8,
    },
    otpInputText: {
        letterSpacing: 6,
        fontSize: 18,
        fontWeight: '700',
    },
    confirmBox: {
        backgroundColor: 'rgba(0, 217, 165, 0.10)',
        borderColor: 'rgba(0, 217, 165, 0.35)',
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
    },
    confirmTitle: {
        color: '#A6FFE7',
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 8,
    },
    confirmActions: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 10,
    },
    confirmSecondaryBtn: {
        backgroundColor: 'rgba(255,255,255,0.08)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    confirmSecondaryText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '600',
    },
    switchHighlightBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#5A40C3',
        borderRadius: 12,
        paddingVertical: 11,
        marginBottom: 14,
    },
    switchHighlightText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 14,
    },
    otpContainer: {
        marginTop: 2,
        marginBottom: 4,
    },
    devOtpHint: {
        backgroundColor: 'rgba(66, 155, 251, 0.14)',
        borderRadius: 8,
        paddingVertical: 6,
        paddingHorizontal: 10,
        marginBottom: 10,
        alignItems: 'center',
    },
    devOtpText: {
        color: '#88C8FF',
        fontSize: 12,
        fontWeight: '600',
    },
    otpFooterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
        paddingHorizontal: 4,
    },
    linkMuted: {
        color: THEME.textSecondary,
        fontSize: 13,
    },
    linkAccent: {
        color: THEME.secondary,
        fontSize: 13,
        fontWeight: '600',
    },
    primaryBtnWrap: {
        marginTop: 4,
        borderRadius: 26,
        overflow: 'hidden',
    },
    primaryBtn: {
        height: 52,
        justifyContent: 'center',
        alignItems: 'center',
    },
    primaryBtnContent: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    arrowBadge: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerLinks: {
        alignItems: 'center',
        marginTop: 18,
        gap: 10,
    },
    footerSwitchText: {
        color: THEME.textSecondary,
        fontSize: 14,
    },
    footerSwitchAccent: {
        color: THEME.secondary,
        fontWeight: '700',
    },
    secondaryLinksRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        justifyContent: 'center',
    },
    secondaryLinkText: {
        color: '#9588FF',
        fontSize: 12,
        fontWeight: '600',
    },
    linkDivider: {
        color: THEME.textMuted,
        fontSize: 12,
    },
});
