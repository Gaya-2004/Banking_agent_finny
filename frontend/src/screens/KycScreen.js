// Finny Banking - KYC Verification Screen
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors, gradients, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import useScreenNarration from '../hooks/useScreenNarration';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KYC_ILLUSTRATION = require('../../assets/kyc_illustration.png');

const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

export default function KycScreen({ navigation }) {
  const { userProfile, setUserProfile } = useUser();
  const isKycVerified = userProfile?.kyc_status?.toLowerCase() === 'approved' || userProfile?.kyc_status?.toLowerCase() === 'verified';
  const wasAlreadyVerified = useRef(isKycVerified);
  const [step, setStep] = useState(isKycVerified ? 4 : 1); // 1: Landing, 2: Form, 3: OTP, 4: Success

  // Form Fields State
  const [kycType, setKycType] = useState('aadhaar'); // 'aadhaar' | 'pan' | 'passport'
  const [nameOnDocument, setNameOnDocument] = useState('');
  const [kycNumber, setKycNumber] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaCode, setCaptchaCode] = useState('');

  // OTP State
  const [otpInput, setOtpInput] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [countdown, setCountdown] = useState(0);

  // Status State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Voice Narration
  useScreenNarration(
    step === 1 ? "KYC Landing. Tap Verify Now to start your identity verification." :
      step === 2 ? "KYC Details Form. Please enter your identification type, name on document, document number, upload document, and solve the captcha." :
        step === 3 ? "KYC OTP Verification. Please enter the six digit code sent to your registered mobile number." :
          wasAlreadyVerified.current ? "KYC is already verified." : "KYC Verified. Your identity has been successfully verified."
  );

  // OTP Timer
  useEffect(() => {
    let timer;
    if (countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [countdown]);

  // Generate random Captcha on step 2 load
  useEffect(() => {
    if (step === 2) {
      generateNewCaptcha();
    }
  }, [step]);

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

  const handleDocumentPick = () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/gif,image/webp,application/pdf';
      input.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
          const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf'];
          const fileExtension = file.name.split('.').pop().toLowerCase();
          if (!allowedExtensions.includes(fileExtension)) {
            setError('Only image files (jpg, jpeg, png, gif, webp) or PDF files are allowed.');
            return;
          }
          if (file.size > 10 * 1024 * 1024) {
            setError('Document file size must be less than 10MB.');
            return;
          }
          setUploadedFileName(file.name);
          setError('');
        }
      };
      input.click();
    } else {
      // Simulation for Mobile Native
      setUploadedFileName(`doc_${kycType}_${Math.floor(Math.random() * 100000)}.jpg`);
      setError('');
    }
  };

  const handleSendOTP = async () => {
    if (!nameOnDocument.trim()) {
      setError('Name as per document is required');
      return;
    }
    if (!kycNumber.trim()) {
      setError('Document number is required');
      return;
    }
    if (!uploadedFileName) {
      setError('Please upload a copy of your document');
      return;
    }
    if (!captchaInput.trim()) {
      setError('Please solve the captcha');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userId = await AsyncStorage.getItem('userId');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) }),
      };

      const res = await fetch(`${BASE_URL}/api/user/kyc/send-otp`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          kycType,
          kycNumber: kycNumber.trim(),
          nameOnDocument: nameOnDocument.trim(),
          captchaInput: captchaInput.trim(),
          captchaExpected: captchaCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to request verification.');
        // Regenerate captcha on failure without clearing the error
        generateNewCaptcha(false);
        return;
      }

      setMaskedPhone(data.phone || 'XXXXXX0000');
      setCountdown(60);
      setStep(3);
    } catch (err) {
      setError('Network error sending OTP. Verify server is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitOTP = async () => {
    const cleanOtp = otpInput.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      setError('Please enter a 6-digit OTP code');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userId = await AsyncStorage.getItem('userId');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) }),
      };

      const res = await fetch(`${BASE_URL}/api/user/kyc/verify-otp`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ otp: cleanOtp }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'OTP verification failed.');
        return;
      }

      setUserProfile((prev) => ({
        ...prev,
        kyc_status: 'Approved',
      }));
      setStep(4);
    } catch (err) {
      setError('Network error verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Background gradients */}
      <LinearGradient
        colors={['#0B0830', '#0D0F3C', '#131060']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Screen Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              if (step > 1 && step < 4) {
                setStep(step - 1);
                setError('');
              } else {
                navigation.goBack();
              }
            }}
          >
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>KYC Verification</Text>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">

          {/* STEP 1: LANDING SCREEN */}
          {step === 1 && (
            <View style={styles.stepContainer}>
              <Image source={KYC_ILLUSTRATION} style={styles.illustration} resizeMode="contain" />

              <Text style={styles.title}>Verify your KYC</Text>
              <Text style={styles.description}>
                As per rules, Verify your KYC via Aadhar/PAN to continue the banking.
              </Text>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => setStep(2)}
                style={styles.landingCtaOuter}
              >
                <LinearGradient
                  colors={['#00D9A5', '#00B88F']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.landingCta}
                >
                  <Text style={styles.landingCtaText}>VERIFY NOW</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 2: DETAILS FORM */}
          {step === 2 && (
            <View style={styles.stepContainer}>
              <Text style={styles.subtitle}>Enter Identity Details</Text>
              <Text style={styles.subtext}>
                Please fill in document information exactly as it appears on your identity documents.
              </Text>

              {/* Document Type Selector */}
              <View style={styles.inputWrapper}>
                <Text style={styles.inputLabel}>Identification Type</Text>
                <View style={styles.typeSelectorRow}>
                  {[
                    { id: 'aadhaar', label: 'Aadhaar' },
                    { id: 'pan', label: 'PAN Card' },
                    { id: 'passport', label: 'Passport' }
                  ].map((doc) => (
                    <TouchableOpacity
                      key={doc.id}
                      style={[
                        styles.typePill,
                        kycType === doc.id && styles.typePillActive
                      ]}
                      onPress={() => {
                        setKycType(doc.id);
                        setKycNumber('');
                        setError('');
                      }}
                    >
                      <Text
                        style={[
                          styles.typePillText,
                          kycType === doc.id && styles.typePillTextActive
                        ]}
                      >
                        {doc.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Name field */}
              <View style={styles.inputWrapper}>
                <Text style={styles.inputLabel}>Name as per Document</Text>
                <View style={styles.fieldContainer}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Full Name as printed on card"
                    placeholderTextColor={colors.textMuted}
                    value={nameOnDocument}
                    onChangeText={(v) => { setNameOnDocument(v); setError(''); }}
                  />
                  <Ionicons name="person-outline" size={18} color={colors.secondary} style={styles.fieldIcon} />
                </View>
              </View>

              {/* Document Number */}
              <View style={styles.inputWrapper}>
                <Text style={styles.inputLabel}>Document Number</Text>
                <View style={styles.fieldContainer}>
                  <TextInput
                    style={styles.textInput}
                    placeholder={
                      kycType === 'aadhaar' ? 'Enter 12-digit number' :
                        kycType === 'pan' ? 'Enter 10-character code' :
                          'Enter passport number'
                    }
                    placeholderTextColor={colors.textMuted}
                    value={kycNumber}
                    onChangeText={(v) => { setKycNumber(v); setError(''); }}
                    keyboardType={kycType === 'aadhaar' ? 'numeric' : 'default'}
                  />
                  <Ionicons name="card-outline" size={18} color={colors.secondary} style={styles.fieldIcon} />
                </View>
              </View>

              {/* Document File Upload */}
              <View style={styles.inputWrapper}>
                <Text style={styles.inputLabel}>Upload Document Image/PDF</Text>
                <TouchableOpacity
                  style={[
                    styles.uploadContainer,
                    uploadedFileName ? styles.uploadContainerSuccess : null
                  ]}
                  onPress={handleDocumentPick}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={uploadedFileName ? "checkbox" : "cloud-upload-outline"}
                    size={26}
                    color={uploadedFileName ? '#00D9A5' : colors.secondary}
                  />
                  <Text style={[styles.uploadText, uploadedFileName ? styles.uploadTextSuccess : null]}>
                    {uploadedFileName ? uploadedFileName : "Select KYC File to Upload"}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Captcha Block */}
              <View style={styles.inputWrapper}>
                <Text style={styles.inputLabel}>Verification Captcha</Text>
                <View style={styles.captchaRow}>
                  {/* Styled Captcha Display */}
                  <View style={styles.captchaCodeBox}>
                    <Text style={styles.captchaTextDisplay}>{captchaCode}</Text>
                    {/* Simulated distortion line */}
                    <View style={styles.captchaLine} />
                  </View>
                  <TouchableOpacity
                    style={styles.captchaReloadBtn}
                    onPress={generateNewCaptcha}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="reload-outline" size={20} color={colors.secondary} />
                  </TouchableOpacity>

                  {/* Captcha Input */}
                  <View style={styles.captchaInputContainer}>
                    <TextInput
                      style={styles.captchaTextInput}
                      placeholder="Code"
                      placeholderTextColor={colors.textMuted}
                      value={captchaInput}
                      onChangeText={(v) => { setCaptchaInput(v); setError(''); }}
                      maxLength={5}
                      autoCapitalize="characters"
                    />
                  </View>
                </View>
              </View>

              {!!error && (
                <View style={styles.errorRow}>
                  <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* Verify & Send OTP Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleSendOTP}
                disabled={loading}
                style={styles.ctaOuter}
              >
                <LinearGradient
                  colors={gradients.secondary}
                  style={styles.cta}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.background} />
                  ) : (
                    <Text style={styles.ctaText}>Verify & Send OTP</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 3: OTP VERIFICATION */}
          {step === 3 && (
            <View style={styles.stepContainer}>
              <Text style={styles.subtitle}>Enter OTP Code</Text>
              <Text style={styles.subtext}>
                We have sent a secure 6-digit verification code to your registered mobile ending in <Text style={{ color: colors.secondary, fontWeight: '700' }}>{maskedPhone.slice(-4)}</Text> (check your spam folder also).
              </Text>

              {/* OTP Field */}
              <View style={styles.inputWrapper}>
                <Text style={styles.inputLabel}>Verification OTP</Text>
                <View style={styles.fieldContainer}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Enter 6-Digit OTP"
                    placeholderTextColor={colors.textMuted}
                    value={otpInput}
                    onChangeText={(v) => { setOtpInput(v); setError(''); }}
                    keyboardType="numeric"
                    maxLength={6}
                  />
                  <Ionicons name="key-outline" size={18} color={colors.secondary} style={styles.fieldIcon} />
                </View>
              </View>

              {/* Resend OTP Row */}
              <View style={styles.resendRow}>
                <Text style={styles.resendLabel}>Didn't receive the code? </Text>
                <TouchableOpacity
                  onPress={handleSendOTP}
                  disabled={countdown > 0 || loading}
                >
                  <Text
                    style={[
                      styles.resendLink,
                      countdown > 0 ? styles.resendLinkDisabled : null
                    ]}
                  >
                    {countdown > 0 ? `Resend in ${countdown}s` : "Resend OTP"}
                  </Text>
                </TouchableOpacity>
              </View>

              {!!error && (
                <View style={styles.errorRow}>
                  <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* Submit OTP Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleSubmitOTP}
                disabled={loading}
                style={styles.ctaOuter}
              >
                <LinearGradient
                  colors={gradients.secondary}
                  style={styles.cta}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.background} />
                  ) : (
                    <Text style={styles.ctaText}>Submit & Verify KYC</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 4: SUCCESS PAGE */}
          {step === 4 && (
            <View style={styles.stepContainer}>
              <View style={styles.successShieldContainer}>
                <Ionicons name="shield-checkmark" size={64} color="#00D9A5" />
              </View>
              <Text style={styles.successTitle}>
                {wasAlreadyVerified.current ? 'KYC is already verified' : 'KYC Verified Successfully'}
              </Text>
              <Text style={styles.successDescription}>
                Thank you! Your identity details have been validated and recorded. You now have full operational access to invest in mutual funds and perform trades.
              </Text>

              {/* Summary card */}
              <View style={styles.successCard}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>KYC STATUS</Text>
                  <Text style={styles.summaryValSuccess}>APPROVED</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>VERIFIED ON</Text>
                  <Text style={styles.summaryVal}>
                    {new Date().toLocaleDateString('en-IN', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('Profile')}
                style={styles.ctaOuter}
              >
                <LinearGradient
                  colors={gradients.secondary}
                  style={styles.cta}
                >
                  <Text style={styles.ctaText}>Go to Profile</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const getStyles = () => StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#0B0830',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: 40,
    justifyContent: 'center',
  },
  stepContainer: {
    backgroundColor: colors.border,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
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
  illustration: {
    width: '100%',
    height: 200,
    marginBottom: 24,
    alignSelf: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 12,
  },
  description: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
    paddingHorizontal: 10,
  },
  landingCtaOuter: {
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    width: '100%',
  },
  landingCta: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  landingCtaText: {
    color: '#0B0830', // contrast matching mockup
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 20,
    fontWeight: '750',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  subtext: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 24,
  },
  inputWrapper: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typePill: {
    flex: 1,
    height: 38,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  typePillActive: {
    backgroundColor: colors.secondary + '15',
    borderColor: colors.secondary,
  },
  typePillText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  typePillTextActive: {
    color: colors.secondary,
  },
  fieldContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    height: 48,
    paddingHorizontal: 12,
  },
  textInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    height: '100%',
    ...Platform.select({ web: { outlineStyle: 'none' } }),
  },
  fieldIcon: {
    marginLeft: 8,
  },
  uploadContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.border,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    height: 54,
    paddingHorizontal: 16,
    gap: 12,
  },
  uploadContainerSuccess: {
    borderColor: '#00D9A5',
    backgroundColor: 'rgba(0, 217, 165, 0.05)',
  },
  uploadText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  uploadTextSuccess: {
    color: '#00D9A5',
    fontWeight: '600',
  },
  captchaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  captchaCodeBox: {
    width: 100,
    height: 44,
    backgroundColor: colors.border,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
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
    width: 44,
    height: 44,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  captchaInputContainer: {
    flex: 1,
    height: 44,
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: 12,
  },
  captchaTextInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '700',
    height: '100%',
    ...Platform.select({ web: { outlineStyle: 'none' } }),
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    flex: 1,
  },
  ctaOuter: {
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    marginTop: 12,
  },
  cta: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    color: colors.background,
    fontSize: 15,
    fontWeight: '700',
  },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  resendLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  resendLink: {
    color: colors.secondary,
    fontWeight: '700',
    fontSize: 13,
  },
  resendLinkDisabled: {
    color: colors.textMuted,
    fontWeight: '500',
  },
  successShieldContainer: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(0, 217, 165, 0.12)',
    borderWidth: 2,
    borderColor: '#00D9A5',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 12,
  },
  successDescription: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  successCard: {
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    padding: 16,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: 24,
  },
  summaryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  summaryValSuccess: {
    color: '#00D9A5',
    fontSize: 12,
    fontWeight: '700',
  },
  summaryVal: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 10,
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
