import React, { useState } from 'react';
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

import { useUser } from '../context/UserContext';
import { encode as base64Encode } from 'base-64';

const SPARKLE_ICON = require('../../assets/Vector.png');

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

export default function AdminLoginScreen({ navigation }) {
    const { setUserId, setUserProfile, setToken } = useUser();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleAdminLogin = async () => {
        const adminUser = username.trim();
        const adminPass = password.trim();

        if (!adminUser || !adminPass) {
            setError('Please enter both username and password.');
            return;
        }

        setError('');
        setLoading(true);

        try {
            const response = await fetch(`${BASE_URL}/api/admin/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    payload: base64Encode(`${adminUser}:${adminPass}`)
                })
            });

            if (!response.ok) {
                const errData = await response.json();
                setError(errData.error || 'Authentication failed. Please check credentials.');
                return;
            }

            const data = await response.json();
            const token = data.token;

            // Store credentials securely for session verification
            const AsyncStorage = require('@react-native-async-storage/async-storage').default;
            await AsyncStorage.setItem('userToken', token);
            await AsyncStorage.setItem('userId', 'admin_99999');
            await AsyncStorage.setItem('isAdmin', 'true');

            if (setToken) {
                setToken(token);
            }
            setUserId(99999);
            setUserProfile({
                first_name: 'System',
                last_name: 'Admin',
                email: 'admin@finnybank.com',
                role: 'admin',
                balance: 0,
            });

            navigation.replace('AdminDashboard');
        } catch (err) {
            setError('Unable to connect. Please check your network connection.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
            <LinearGradient
                colors={['#0B0830', '#0D0F3C', '#131060']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.glowAccent} pointerEvents="none" />

            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">
                    <View style={styles.brandRow}>
                        <LinearGradient colors={gradients.primary} style={styles.logoCircle}>
                            <Image source={SPARKLE_ICON} style={styles.logoIcon} />
                        </LinearGradient>
                        <Text style={styles.brandName}>Finny Admin</Text>
                    </View>

                    <Text style={styles.headline}>Corporate Portal</Text>
                    <Text style={styles.subtitle}>Secure Administrative Access Only</Text>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Sign In</Text>

                        {/* Admin Username Input */}
                        <View style={[styles.inputWrapper, error && !username ? styles.inputError : null]}>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter Admin Username"
                                placeholderTextColor={colors.textMuted}
                                value={username}
                                onChangeText={(v) => { setUsername(v); setError(''); }}
                                autoCapitalize="none"
                                returnKeyType="next"
                            />
                            <Ionicons name="shield-checkmark" size={18} color={colors.primary} style={styles.inputIcon} />
                        </View>

                        {/* Admin Password Input */}
                        <View style={[styles.inputWrapper, error && !password ? styles.inputError : null]}>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter Admin Password"
                                placeholderTextColor={colors.textMuted}
                                secureTextEntry={!showPassword}
                                value={password}
                                onChangeText={(v) => { setPassword(v); setError(''); }}
                                returnKeyType="go"
                                onSubmitEditing={handleAdminLogin}
                            />
                            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.inputIcon}>
                                <Ionicons 
                                    name={showPassword ? "eye-outline" : "eye-off-outline"} 
                                    size={18} 
                                    color={colors.primary} 
                                />
                            </TouchableOpacity>
                        </View>

                        {/* Error display */}
                        {!!error && (
                            <View style={styles.errorRow}>
                                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                                <Text style={styles.errorText}>{error}</Text>
                            </View>
                        )}

                        {/* Login Button */}
                        <TouchableOpacity
                            activeOpacity={0.88}
                            onPress={handleAdminLogin}
                            disabled={loading}
                            style={styles.ctaOuter}
                        >
                            <LinearGradient
                                colors={['#6A52FC', '#429BFB']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.cta}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Text style={styles.ctaText}>Authenticate</Text>
                                        <View style={styles.ctaArrow}>
                                            <Ionicons name="arrow-forward" size={18} color="#429BFB" />
                                        </View>
                                    </>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>

                        {/* Return to Customer Portal Link */}
                        <View style={styles.returnContainer}>
                            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                                <Text style={styles.returnLink}>Return to Customer Portal</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <Text style={styles.hint}>
                        Authorized access only. All actions on this portal{'\n'}are logged and audited for security compliance.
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
        backgroundColor: 'rgba(143,85,255,0.18)',
        ...Platform.select({ web: { filter: 'blur(80px)' } }),
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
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
        fontSize: 32,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 8,
        letterSpacing: -0.5,
        textAlign: 'center'
    },
    subtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 28,
        textAlign: 'center',
    },
    card: {
        backgroundColor: 'rgba(255, 255, 255, 0.05)',
        borderRadius: borderRadius.xl,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        padding: 32,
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
        fontSize: 24,
        fontWeight: '700',
        color: colors.textPrimary,
        textAlign: 'center',
        marginBottom: 24,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 30,
        borderWidth: 1.5,
        borderColor: 'rgba(143, 85, 255, 0.35)',
        paddingHorizontal: 20,
        height: 52,
        marginBottom: 20,
    },
    inputError: { borderColor: colors.error },
    inputIcon: { marginLeft: 12 },
    input: {
        flex: 1,
        fontSize: 16,
        color: colors.textPrimary,
        ...Platform.select({ web: { outlineStyle: 'none' } })
    },
    errorRow: { flexDirection: 'row', alignItems: 'center', marginTop: -6, marginBottom: 12, gap: 6, paddingHorizontal: 6 },
    errorText: { fontSize: 12, color: colors.error, flex: 1 },
    ctaOuter: { borderRadius: 32, overflow: 'hidden', marginTop: 8, marginBottom: 16 },
    cta: { height: 52, borderRadius: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
    ctaText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', flex: 1, textAlign: 'center', marginLeft: 32 },
    ctaArrow: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
    returnContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 8,
    },
    returnLink: {
        color: colors.textSecondary,
        fontSize: 14,
        textDecorationLine: 'underline',
    },
    hint: { marginTop: 36, fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 18, paddingHorizontal: 20 },
});
