// Finny Banking - Profile Screen
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  Platform,
  TextInput,
  ActivityIndicator,
  Image,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { useTranslation } from 'react-i18next';
import i18n, { SUPPORTED_LANGUAGES, setAppLanguage, getSpeechLocale } from '../i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { encode as base64Encode } from 'base-64';
import { setSecureItem, getSecureItem, deleteSecureItem } from '../utils/secureCredentials';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  loadNativeVoices,
  loadPreferredVoice,
  setPreferredVoice,
  rankVoices,
  voiceKey,
  voiceLang,
  isOfflineVoice,
  friendlyVoiceName,
  previewVoice as playVoicePreview,
} from '../utils/finnyVoice';

// Alert.alert is a no-op on react-native-web, so fall back to window.alert on web
const showAlert = (title, message) => {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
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

const ELECTRICITY_PROVIDERS = [
  { label: 'BESCOM (Bangalore)', value: 'BESCOM' },
  { label: 'MSEB (Maharashtra)', value: 'MSEB' },
  { label: 'TNEB (Tamil Nadu)', value: 'TNEB' },
  { label: 'UPPCL (Uttar Pradesh)', value: 'UPPCL' },
  { label: 'TATA Power', value: 'TATA' },
  { label: 'Adani Electricity', value: 'ADANI' },
  { label: 'CESC (Calcutta)', value: 'CESC' },
  { label: 'PSPCL (Punjab)', value: 'PSPCL' }
];

const GAS_PROVIDERS = [
  { label: 'IGL (Indraprastha Gas)', value: 'IGL' },
  { label: 'MGL (Mahanagar Gas)', value: 'MGL' },
  { label: 'Adani Gas', value: 'ADANI_GAS' },
  { label: 'HP Gas (LPG)', value: 'HP_GAS' }
];

const ProfileScreen = ({ navigation }) => {
  const { t } = useTranslation();
  const { userProfile, userId, setUserId, setUserProfile, isDarkMode, toggleDarkMode, logout } = useUser();
  const displayUserId = userProfile?.user_id || userProfile?.userId || userId;
  const [copiedId, setCopiedId] = React.useState(false);

  const handleCopyUserId = () => {
    if (!displayUserId) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(String(displayUserId));
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
    showAlert('User ID', `Your User ID is: ${displayUserId}\n\nThis ID uniquely identifies your account for secure login and banking transactions.`);
  };

  const isKycVerified = userProfile?.kyc_status?.toLowerCase() === 'approved' || userProfile?.kyc_status?.toLowerCase() === 'verified';

  useScreenNarration("Hi, this is your profile. Here you can easily view your personal information, or manage your security and payment settings below.");

  // Build display name from real user data
  const fullName = userProfile
    ? `${userProfile.first_name} ${userProfile.last_name}`
    : 'Guest User';
  const initials = userProfile
    ? `${userProfile.first_name[0]}${userProfile.last_name[0]}`
    : 'GU';
  const email = userProfile?.email ?? '';
  const annualIncome = userProfile?.annual_income ?? 0;
  const balance = userProfile?.balance ?? 0;

  const [biometricEnabled, setBiometricEnabled] = React.useState(false);
  const [biometricModalVisible, setBiometricModalVisible] = React.useState(false);
  const [biometricPassword, setBiometricPassword] = React.useState('');
  const [biometricError, setBiometricError] = React.useState('');
  const [biometricLoading, setBiometricLoading] = React.useState(false);

  // Captcha related states for biometric verification
  const [biometricCaptchaInput, setBiometricCaptchaInput] = React.useState('');
  const [biometricCaptchaCode, setBiometricCaptchaCode] = React.useState('');

  const generateBiometricCaptcha = (clearError = true) => {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // exclude confusing chars like 0, 1, I, O, l
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setBiometricCaptchaCode(code);
    setBiometricCaptchaInput('');
    if (clearError) {
      setBiometricError('');
    }
  };

  // Load persisted biometric setting on mount
  React.useEffect(() => {
    const loadBiometricSetting = async () => {
      try {
        const stored = await getSecureItem('biometricEnabled');
        if (stored !== null) {
          setBiometricEnabled(stored === 'true');
        }
      } catch (err) {
        console.warn('Failed to load biometric setting:', err);
      }
    };
    loadBiometricSetting();
  }, []);

  const handleBiometricToggle = async (value) => {
    if (!value) {
      // Disabling biometric login
      setBiometricEnabled(false);
      try {
        await setSecureItem('biometricEnabled', 'false');
        await deleteSecureItem('savedPassword');
        await deleteSecureItem('savedUserId');
      } catch (err) {
        console.warn('Failed to save biometric setting:', err);
      }
    } else {
      // Enabling biometric login requires password verification
      setBiometricPassword('');
      setBiometricError('');
      setBiometricLoading(false);
      generateBiometricCaptcha(true);
      setBiometricModalVisible(true);
    }
  };

  const handleBiometricConfirm = async () => {
    if (!userProfile) return;
    const pwd = biometricPassword.trim();
    if (!pwd) {
      setBiometricError('Password is required');
      return;
    }
    if (!biometricCaptchaInput.trim()) {
      setBiometricError('Please solve the captcha');
      return;
    }

    setBiometricLoading(true);
    setBiometricError('');
    try {
      const payload = base64Encode(`${userProfile.user_id}:${pwd}`);
      const res = await fetch(`${BASE_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payload,
          captchaInput: biometricCaptchaInput.trim(),
          captchaExpected: biometricCaptchaCode
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setBiometricError(data.error || 'Invalid password. Please try again.');
        generateBiometricCaptcha(false);
        return;
      }

      // Successfully verified! Enable biometrics
      await setSecureItem('biometricEnabled', 'true');
      await setSecureItem('savedPassword', pwd);
      await setSecureItem('savedUserId', String(userProfile.user_id));
      setBiometricEnabled(true);
      setBiometricModalVisible(false);
      alert('Fingerprint / Biometric login enabled successfully!');
    } catch (err) {
      setBiometricError('Failed to verify password. Check network connection.');
      generateBiometricCaptcha(false);
    } finally {
      setBiometricLoading(false);
    }
  };

  const [notificationsEnabled, setNotificationsEnabled] = React.useState(true);

  const handleDarkModeToggle = (value) => {
    toggleDarkMode(value);
  };

  const [languageModalVisible, setLanguageModalVisible] = React.useState(false);
  const [isChangingLanguage, setIsChangingLanguage] = React.useState(false);
  // targetSdk 36 forces edge-to-edge on Android, so a bottom-sheet modal draws underneath
  // the gesture/navigation bar. Its last rows are then unreachable without this padding.
  const insets = useSafeAreaInsets();
  const [personalInfoVisible, setPersonalInfoVisible] = React.useState(false);
  const [avatarUploading, setAvatarUploading] = React.useState(false);

  const handleAvatarSelect = async () => {
    if (Platform.OS === 'web') {
      // Web: use a hidden file input
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/gif,image/webp';
      input.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (file) {
          const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
          const fileExtension = file.name.split('.').pop().toLowerCase();
          if (!allowedExtensions.includes(fileExtension)) {
            showAlert('Invalid File', 'Only image files (jpg, jpeg, png, gif, webp) are allowed.');
            return;
          }
          if (file.size > 5 * 1024 * 1024) {
            showAlert('File Too Large', 'Avatar file size must be less than 5MB.');
            return;
          }
          uploadAvatar(file);
        }
      };
      input.click();
    } else {
      // Native (iOS / Android): use expo-image-picker
      const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
          const asset = result.assets[0];
          // Check size (~5MB limit)
          if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
            Alert.alert('File Too Large', 'Please choose an image smaller than 5MB.');
            return;
          }
          uploadAvatarFromUri(asset.uri, asset.mimeType || 'image/jpeg');
        }
      };

      const takePhoto = async () => {
        const cameraStatus = await ImagePicker.requestCameraPermissionsAsync();
        if (cameraStatus.status !== 'granted') {
          Alert.alert('Camera Access Denied', 'Please enable camera access in your device settings to take a photo.');
          return;
        }
        const result = await ImagePicker.launchCameraAsync({
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
          const asset = result.assets[0];
          uploadAvatarFromUri(asset.uri, asset.mimeType || 'image/jpeg');
        }
      };

      // Ask the user: Camera or Gallery?
      Alert.alert(
        'Update Profile Photo',
        'Choose a source',
        [
          { text: 'Camera', onPress: () => takePhoto() },
          { text: 'Photo Gallery', onPress: () => pickImage() },
          { text: 'Cancel', style: 'cancel' },
        ],
        { cancelable: true }
      );
    }
  };

  // For native: upload from a local URI
  const uploadAvatarFromUri = async (uri, mimeType) => {
    setAvatarUploading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userId = await AsyncStorage.getItem('userId');

      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      } else if (userId) {
        headers['x-demo-user'] = String(userId);
      }

      const filename = uri.split('/').pop() || 'avatar.jpg';
      const formData = new FormData();
      formData.append('avatar', { uri, name: filename, type: mimeType });

      const res = await fetch(`${BASE_URL}/api/user/avatar`, {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        showAlert('Upload Failed', data.error || 'Failed to upload avatar.');
        return;
      }

      if (data.user) {
        setUserProfile(data.user);
        showAlert('Success', 'Profile picture updated successfully!');
      }
    } catch (err) {
      console.error('Error uploading avatar:', err);
      showAlert('Network Error', 'Could not upload profile picture. Please check your connection.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const uploadAvatar = async (file) => {
    setAvatarUploading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userId = await AsyncStorage.getItem('userId');

      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      } else if (userId) {
        headers['x-demo-user'] = String(userId);
      }

      const formData = new FormData();
      formData.append('avatar', file);

      const res = await fetch(`${BASE_URL}/api/user/avatar`, {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        showAlert('Upload Failed', data.error || 'Failed to upload avatar.');
        return;
      }

      if (data.user) {
        setUserProfile(data.user);
        showAlert('Success', 'Profile picture updated successfully!');
      }
    } catch (err) {
      console.error('Error uploading avatar:', err);
      showAlert('Network Error', 'Could not upload profile picture. Please check your connection.');
    } finally {
      setAvatarUploading(false);
    }
  };

  // Profile Edit Modal States
  const [editModalVisible, setEditModalVisible] = React.useState(false);
  const [editPhone, setEditPhone] = React.useState('');
  const [editCity, setEditCity] = React.useState('');
  const [editState, setEditState] = React.useState('');
  const [editAnnualIncome, setEditAnnualIncome] = React.useState('');
  const [editElecProvider, setEditElecProvider] = React.useState('');
  const [editElecConsumerId, setEditElecConsumerId] = React.useState('');
  const [editGasProvider, setEditGasProvider] = React.useState('');
  const [editGasConsumerId, setEditGasConsumerId] = React.useState('');
  const [elecModalVisible, setElecModalVisible] = React.useState(false);
  const [gasModalVisible, setGasModalVisible] = React.useState(false);
  const [editStage, setEditStage] = React.useState('form'); // 'form' | 'otp'
  const [editOtp, setEditOtp] = React.useState('');
  const [editCountdown, setEditCountdown] = React.useState(0);
  const [editLoading, setEditLoading] = React.useState(false);
  const [editError, setEditError] = React.useState('');
  const [qrExpanded, setQrExpanded] = React.useState(false);
  const [rateModalVisible, setRateModalVisible] = React.useState(false);
  const [rating, setRating] = React.useState(0);
  const [ratingComment, setRatingComment] = React.useState('');

  // Profile Edit OTP Timer
  React.useEffect(() => {
    let timer;
    if (editCountdown > 0) {
      timer = setInterval(() => {
        setEditCountdown(prev => prev - 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [editCountdown]);

  // Voice selector state (Finny's voice; browser voices on web, expo-speech on a phone)
  const [voiceModalVisible, setVoiceModalVisible] = React.useState(false);
  const [availableVoices, setAvailableVoices] = React.useState([]);
  const [selectedVoice, setSelectedVoice] = React.useState(null);
  const [isLoadingVoices, setIsLoadingVoices] = React.useState(false);
  const [voicesReady, setVoicesReady] = React.useState(false);

  const currentLangCode = i18n?.language || 'en';
  const currentLangLabel =
    SUPPORTED_LANGUAGES.find(l => l.code === currentLangCode)?.label ||
    SUPPORTED_LANGUAGES.find(l => l.code === 'en')?.label ||
    'English';

  // Load the voices this device offers
  React.useEffect(() => {
    loadVoices();
    loadSelectedVoice();
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.speechSynthesis &&
      typeof window.speechSynthesis.addEventListener === 'function'
    ) {
      // Some browsers load voices asynchronously
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
    return undefined;
  }, []);

  const loadVoices = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          setAvailableVoices(voices);
          setVoicesReady(true);
        }
      }
      return;
    }
    loadNativeVoices().then((voices) => {
      if (voices.length > 0) {
        setAvailableVoices(voices);
        setVoicesReady(true);
      }
    });
  };

  // Reload voices when modal opens to ensure they're available
  React.useEffect(() => {
    if (voiceModalVisible) {
      loadVoices();
      // Set a small timeout to allow voices to load
      const timeout = setTimeout(() => {
        loadVoices();
      }, 100);
      return () => clearTimeout(timeout);
    }
    return undefined;
  }, [voiceModalVisible]);

  const loadSelectedVoice = async () => {
    const saved = await loadPreferredVoice();
    if (saved) setSelectedVoice(saved);
  };

  const selectVoice = async (key) => {
    setSelectedVoice(key);
    await setPreferredVoice(key);
    setVoiceModalVisible(false);
  };

  const previewVoice = (voice) => playVoicePreview(voice);

  // Voices for Finny's current language first, best (female) at the top; the rest after.
  // The first one is what Finny uses until the user picks another.
  const speechLocale = getSpeechLocale(currentLangCode);
  const recommendedVoices = rankVoices(availableVoices, speechLocale);
  const sortedVoices = [
    ...recommendedVoices,
    ...availableVoices.filter((v) => !recommendedVoices.includes(v)),
  ];

  const getVoiceLabel = () => {
    if (!selectedVoice) return 'Default';
    const voice = availableVoices.find(v => voiceKey(v) === selectedVoice);
    return voice ? friendlyVoiceName(voice).split(' ').slice(0, 2).join(' ') : 'Default';
  };

  // Build preferences items with the voice selector
  const preferencesItems = [
    { icon: 'notifications-outline', label: t('profile.items.notifications'), toggle: true, value: notificationsEnabled, onToggle: setNotificationsEnabled },
    { icon: 'finger-print-outline', label: t('profile.items.biometricLogin'), toggle: true, value: biometricEnabled, onToggle: handleBiometricToggle },
    { icon: 'moon-outline', label: t('profile.items.darkMode'), toggle: true, value: isDarkMode, onToggle: handleDarkModeToggle },
    { icon: 'language-outline', label: t('profile.items.language'), action: 'language', badge: currentLangLabel },
  ];

  preferencesItems.push({
    icon: 'mic-outline',
    label: 'Voice',
    action: 'voice',
    badge: getVoiceLabel(),
  });

  const menuSections = [
    {
      title: t('profile.sections.account'),
      items: [
        { icon: 'person-outline', label: t('profile.items.personalInfo'), action: 'personal' },
        { icon: 'shield-checkmark-outline', label: t('profile.items.security'), action: 'security' },
        { icon: 'card-outline', label: t('profile.items.paymentMethods'), action: 'payment' },
        { icon: 'document-text-outline', label: t('profile.items.statements'), action: 'statements' },
        {
          icon: isKycVerified ? 'shield-checkmark' : 'id-card-outline',
          label: t('profile.items.kyc'),
          action: 'kyc',
          badge: isKycVerified ? 'Verified' : null
        },
      ],
    },
    {
      title: t('profile.sections.preferences'),
      items: preferencesItems,
    },
    {
      title: t('profile.sections.support'),
      items: [
        { icon: 'help-circle-outline', label: t('profile.items.helpCenter'), action: 'help' },
        { icon: 'chatbubble-outline', label: t('profile.items.contactSupport'), action: 'support' },
        { icon: 'star-outline', label: t('profile.items.rateApp'), action: 'rate' },
        { icon: 'information-circle-outline', label: t('profile.items.about'), action: 'about' },
      ],
    },
  ];

  const handleLogout = async () => {
    try {
      await logout();
    } catch (err) {
      console.warn("Logout failed:", err);
    }
    navigation.reset({
      index: 0,
      routes: [{ name: 'Login' }],
    });
  };

  const openEditModal = () => {
    if (!userProfile) return;
    setEditPhone(userProfile.phone ? String(userProfile.phone) : '');
    setEditCity(userProfile.city ?? '');
    setEditState(userProfile.state ?? '');
    setEditAnnualIncome(userProfile.annual_income ? String(userProfile.annual_income) : '');
    setEditElecProvider(userProfile.electricity_provider ?? '');
    setEditElecConsumerId(userProfile.electricity_consumer_id ?? '');
    setEditGasProvider(userProfile.gas_provider ?? '');
    setEditGasConsumerId(userProfile.gas_consumer_id ?? '');
    setEditStage('form');
    setEditOtp('');
    setEditError('');
    setEditLoading(false);
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (editLoading) return;
    setEditError('');

    const cleanPhone = editPhone.trim();
    const cleanCity = editCity.trim();
    const cleanState = editState.trim();
    const cleanIncome = editAnnualIncome.trim();

    if (!cleanCity || !cleanState || !cleanIncome) {
      setEditError('Please fill in City, State, and Annual Income');
      return;
    }

    const parsedIncome = Number(cleanIncome);
    if (isNaN(parsedIncome) || parsedIncome < 0) {
      setEditError('Please enter a valid Annual Income');
      return;
    }

    setEditLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userId = await AsyncStorage.getItem('userId');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
      };

      const phoneChanged = cleanPhone !== (userProfile?.phone ? String(userProfile.phone) : '');

      if (phoneChanged) {
        // Change of phone number triggers SMTP-based email OTP verification
        const res = await fetch(`${BASE_URL}/api/user/update-profile/send-otp`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            phone: cleanPhone,
            city: cleanCity,
            state: cleanState,
            annualIncome: parsedIncome,
            electricity_provider: editElecProvider,
            electricity_consumer_id: editElecConsumerId,
            gas_provider: editGasProvider,
            gas_consumer_id: editGasConsumerId
          })
        });

        const data = await res.json();
        if (!res.ok) {
          setEditError(data.error || 'Failed to send verification code.');
          return;
        }

        setEditCountdown(60);
        setEditStage('otp');
      } else {
        // Direct save without phone number change
        const res = await fetch(`${BASE_URL}/api/user/update-profile`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            phone: cleanPhone,
            city: cleanCity,
            state: cleanState,
            annualIncome: parsedIncome,
            electricity_provider: editElecProvider,
            electricity_consumer_id: editElecConsumerId,
            gas_provider: editGasProvider,
            gas_consumer_id: editGasConsumerId
          })
        });

        const data = await res.json();
        if (!res.ok) {
          setEditError(data.error || 'Failed to save profile changes.');
          return;
        }

        setUserProfile(prev => ({
          ...prev,
          city: cleanCity,
          state: cleanState,
          annual_income: parsedIncome,
          electricity_provider: editElecProvider,
          electricity_consumer_id: editElecConsumerId,
          gas_provider: editGasProvider,
          gas_consumer_id: editGasConsumerId
        }));

        setEditModalVisible(false);
        alert('Profile details updated successfully!');
      }
    } catch (err) {
      setEditError('Network error. Verify server connection.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleVerifyProfileOtp = async () => {
    if (editLoading) return;
    setEditError('');

    const cleanOtp = editOtp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      setEditError('Please enter the 6-digit verification code.');
      return;
    }

    setEditLoading(true);
    try {
      const token = await AsyncStorage.getItem('userToken');
      const userId = await AsyncStorage.getItem('userId');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
      };

      const res = await fetch(`${BASE_URL}/api/user/update-profile/verify-otp`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          otp: cleanOtp,
          phone: editPhone.trim(),
          city: editCity.trim(),
          state: editState.trim(),
          annualIncome: Number(editAnnualIncome.trim()),
          electricity_provider: editElecProvider,
          electricity_consumer_id: editElecConsumerId,
          gas_provider: editGasProvider,
          gas_consumer_id: editGasConsumerId
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || 'Verification failed. Please try again.');
        return;
      }

      setUserProfile(prev => ({
        ...prev,
        phone: editPhone.trim(),
        city: editCity.trim(),
        state: editState.trim(),
        annual_income: Number(editAnnualIncome.trim()),
        electricity_provider: editElecProvider,
        electricity_consumer_id: editElecConsumerId,
        gas_provider: editGasProvider,
        gas_consumer_id: editGasConsumerId
      }));

      setEditModalVisible(false);
      alert('Profile details and phone number updated successfully!');
    } catch (err) {
      setEditError('Network error during verification.');
    } finally {
      setEditLoading(false);
    }
  };


  const handleAction = (action) => {
    if (action === 'language') {
      setLanguageModalVisible(true);
      return;
    }
    if (action === 'voice') {
      setVoiceModalVisible(true);
      return;
    }
    if (action === 'personal') {
      setPersonalInfoVisible(true);
      return;
    }
    if (action === 'kyc') {
      navigation.navigate('Kyc');
      return;
    }
    if (action === 'statements') {
      navigation.navigate('Statements');
      return;
    }
    if (action === 'help') {
      navigation.navigate('Help');
      return;
    }
    if (action === 'support') {
      navigation.navigate('Support');
      return;
    }
    if (action === 'rate') {
      setRateModalVisible(true);
      return;
    }
    if (action === 'about') {
      navigation.navigate('About');
      return;
    }
    if (action === 'payment') {
      navigation.navigate('SendOptions');
      return;
    }
    console.log(action);
  };

  const changeLanguage = async (code) => {
    if (isChangingLanguage) return;
    setIsChangingLanguage(true);
    try {
      await setAppLanguage(code);
      setLanguageModalVisible(false);
    } finally {
      setIsChangingLanguage(false);
    }
  };

  const MenuItem = ({ icon, label, action, toggle, value, onToggle, badge }) => (
    <TouchableOpacity
      style={styles.menuItem}
      activeOpacity={toggle ? 1 : 0.7}
      onPress={() => !toggle && handleAction(action)}
    >
      <View style={styles.menuItemLeft}>
        <View style={[styles.menuIconContainer, action === 'kyc' && isKycVerified ? { backgroundColor: colors.secondary + '20' } : null]}>
          <Ionicons
            name={icon}
            size={22}
            color={action === 'kyc' && isKycVerified ? colors.secondary : colors.secondary}
          />
        </View>
        <Text style={styles.menuItemLabel}>{label}</Text>
      </View>
      {toggle ? (
        <Switch
          value={value}
          onValueChange={onToggle}
          trackColor={{ false: colors.border, true: colors.secondary + '60' }}
          thumbColor={value ? colors.secondaryLight : colors.textMuted}
        />
      ) : (
        <View style={styles.menuItemRight}>
          {badge && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: spacing.sm }}>
              {action === 'kyc' && isKycVerified && (
                <Ionicons name="checkmark-circle" size={16} color={colors.secondary} style={{ marginRight: 4 }} />
              )}
              <Text style={[
                styles.menuBadge,
                action === 'kyc' && isKycVerified ? { color: colors.secondary, marginRight: 0 } : null
              ]}>
                {badge}
              </Text>
            </View>
          )}
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>{t('profile.title')}</Text>
          </View>
          <TouchableOpacity style={styles.settingsButton} onPress={() => navigation.navigate('Settings')}>
            <Ionicons name="settings-outline" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            {userProfile?.avatar_url ? (
              <Image
                source={{ uri: userProfile.avatar_url }}
                style={styles.avatarImage}
              />
            ) : (
              <LinearGradient
                colors={gradients.secondary}
                style={styles.avatarGradient}
              >
                <Text style={styles.avatarText}>
                  {initials}
                </Text>
              </LinearGradient>
            )}
            {avatarUploading ? (
              <View style={styles.avatarLoadingOverlay}>
                <ActivityIndicator size="small" color={colors.secondary} />
              </View>
            ) : (
              <TouchableOpacity
                style={styles.avatarEditBadge}
                onPress={handleAvatarSelect}
                activeOpacity={0.8}
              >
                <Ionicons name="pencil" size={12} color={colors.background} />
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{fullName}</Text>
            <Text style={styles.profileEmail}>{email}</Text>
            {displayUserId ? (
              <TouchableOpacity
                style={styles.userIdChip}
                onPress={handleCopyUserId}
                activeOpacity={0.75}
              >
                <Ionicons name="finger-print-outline" size={13} color={colors.secondary} />
                <Text style={styles.userIdChipLabel}>User ID: </Text>
                <Text style={styles.userIdChipValue}>{displayUserId}</Text>
                <Ionicons
                  name={copiedId ? "checkmark-circle" : "copy-outline"}
                  size={12}
                  color={copiedId ? colors.success : colors.textSecondary}
                  style={{ marginLeft: 5 }}
                />
              </TouchableOpacity>
            ) : null}
            <View style={styles.memberBadge}>
              <Ionicons name="diamond" size={14} color={colors.secondary} />
              <Text style={styles.memberText}>{t('profile.premiumMember')}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.editButton} onPress={openEditModal}>
            <Ionicons name="pencil" size={18} color={colors.secondary} />
          </TouchableOpacity>
        </View>

        {/* Quick Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {balance.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })}
            </Text>
            <Text style={styles.statLabel}>Balance</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {annualIncome.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })}
            </Text>
            <Text style={styles.statLabel}>Annual Income</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              {isKycVerified && (
                <Ionicons name="checkmark-circle" size={14} color={colors.secondary} style={{ marginRight: 4 }} />
              )}
              <Text style={styles.statValue}>{userProfile?.kyc_status ?? '—'}</Text>
            </View>
            <Text style={styles.statLabel}>KYC Status</Text>
          </View>
        </View>

        {/* QR Contact Card */}
        {userProfile && (
          <View style={styles.qrCard}>
            <TouchableOpacity
              style={styles.qrHeader}
              onPress={() => setQrExpanded(!qrExpanded)}
              activeOpacity={0.8}
            >
              <View style={styles.qrHeaderLeft}>
                <Ionicons name="qr-code-outline" size={20} color={colors.primary} />
                <Text style={styles.qrTitle}>My Contact QR Code</Text>
              </View>
              <Ionicons
                name={qrExpanded ? "chevron-up" : "chevron-down"}
                size={20}
                color={colors.textSecondary}
              />
            </TouchableOpacity>

            {!qrExpanded && (
              <Text style={styles.qrSubtitle}>
                Tap to view your scan-to-save contact card.
              </Text>
            )}

            {qrExpanded && (
              <View style={styles.qrContent}>
                <Text style={[styles.qrSubtitle, { marginBottom: spacing.md, textAlign: 'center', fontSize: 13 }]}>
                  Show this QR code to another person. They can scan it with their phone camera to instantly view your details and add you to their contacts.
                </Text>

                <View style={styles.qrImageWrapper}>
                  <Image
                    source={{
                      uri: `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
                        `${BASE_URL}/share-contact/${userProfile.user_id}`
                      )}`
                    }}
                    style={styles.qrImage}
                  />
                </View>

                <Text style={styles.qrInfoText}>
                  ✨ Opens secure contact page with Name, Phone, and Email
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Menu Sections */}
        {menuSections.map((section, sectionIndex) => (
          <View key={sectionIndex} style={styles.menuSection}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.menuCard}>
              {section.items.map((item, itemIndex) => (
                <View key={itemIndex}>
                  <MenuItem {...item} />
                  {itemIndex < section.items.length - 1 && (
                    <View style={styles.menuDivider} />
                  )}
                </View>
              ))}
            </View>
          </View>
        ))}

        {/* Logout Button */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={22} color={colors.error} />
          <Text style={styles.logoutText}>{t('profile.logout')}</Text>
        </TouchableOpacity>

        {/* App Version */}
        <Text style={styles.versionText}>{t('profile.version')}</Text>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Personal Information Modal */}
      <Modal
        transparent
        animationType="slide"
        visible={personalInfoVisible}
        onRequestClose={() => setPersonalInfoVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={() => setPersonalInfoVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.modalCard, styles.personalInfoCard]} onPress={() => { }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.modalTitle}>Personal Information</Text>
              <TouchableOpacity onPress={() => setPersonalInfoVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {[
                { icon: 'id-card-outline', label: 'User ID', value: displayUserId ? String(displayUserId) : '—', isUserId: true },
                { icon: 'person-outline', label: 'Full Name', value: userProfile ? `${userProfile.first_name} ${userProfile.last_name}` : '—' },
                { icon: 'mail-outline', label: 'Email', value: userProfile?.email ?? '—' },
                { icon: 'call-outline', label: 'Phone', value: userProfile?.phone ? String(userProfile.phone) : '—' },
                { icon: 'location-outline', label: 'City', value: userProfile?.city ?? '—' },
                { icon: 'map-outline', label: 'State', value: userProfile?.state ?? '—' },
                { icon: 'shield-checkmark-outline', label: 'KYC Status', value: userProfile?.kyc_status ?? '—' },
                { icon: 'trending-up-outline', label: 'Risk Profile', value: userProfile?.risk_profile ?? '—' },
                {
                  icon: 'cash-outline',
                  label: 'Annual Income',
                  value: userProfile?.annual_income
                    ? userProfile.annual_income.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
                    : '—',
                },
                {
                  icon: 'wallet-outline',
                  label: 'Account Balance',
                  value: userProfile?.balance != null
                    ? userProfile.balance.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
                    : '—',
                },
                { icon: 'flash-outline', label: 'Electricity Board', value: userProfile?.electricity_provider || '—' },
                { icon: 'card-outline', label: 'Electricity Consumer ID', value: userProfile?.electricity_consumer_id || '—' },
                { icon: 'flame-outline', label: 'Gas Provider', value: userProfile?.gas_provider || '—' },
                { icon: 'card-outline', label: 'Gas Consumer ID', value: userProfile?.gas_consumer_id || '—' },
              ].map((row, i) => (
                <View key={i} style={styles.infoRow}>
                  <View style={[styles.infoIconWrap, (row.label === 'KYC Status' && isKycVerified) || row.isUserId ? { backgroundColor: colors.secondary + '20' } : null]}>
                    <Ionicons
                      name={row.label === 'KYC Status' && isKycVerified ? 'shield-checkmark' : row.icon}
                      size={18}
                      color={colors.secondary}
                    />
                  </View>
                  <View style={styles.infoTextWrap}>
                    <Text style={styles.infoLabel}>{row.label}</Text>
                    {row.isUserId ? (
                      <TouchableOpacity
                        onPress={handleCopyUserId}
                        style={{ flexDirection: 'row', alignItems: 'center' }}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.infoValue, { color: colors.secondary, fontWeight: '700' }]}>{row.value}</Text>
                        <Ionicons
                          name={copiedId ? "checkmark-circle" : "copy-outline"}
                          size={13}
                          color={copiedId ? colors.success : colors.secondary}
                          style={{ marginLeft: 6 }}
                        />
                      </TouchableOpacity>
                    ) : (
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {row.label === 'KYC Status' && isKycVerified && (
                          <Ionicons name="checkmark-circle" size={14} color={colors.secondary} style={{ marginRight: 4 }} />
                        )}
                        <Text style={[styles.infoValue, row.label === 'KYC Status' && isKycVerified ? { color: colors.secondary, fontWeight: '700' } : null]}>{row.value}</Text>
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Edit Personal Information Modal */}
      <Modal
        transparent
        animationType="slide"
        visible={editModalVisible}
        onRequestClose={() => !editLoading && setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={() => !editLoading && setEditModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.modalCard, styles.personalInfoCard]} onPress={() => { }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.modalTitle}>
                {editStage === 'form' ? 'Edit Personal Information' : 'Verify Email OTP'}
              </Text>
              <TouchableOpacity onPress={() => !editLoading && setEditModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {editStage === 'form' ? (
              <>
                <ScrollView style={{ maxHeight: 380, marginBottom: spacing.md }} showsVerticalScrollIndicator={false}>
                  {/* Phone Field */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>Phone Number</Text>
                    <View style={styles.editInputFieldContainer}>
                      <TextInput
                        style={styles.editTextInput}
                        placeholder="Enter Phone Number"
                        placeholderTextColor={colors.textMuted}
                        value={editPhone}
                        onChangeText={(v) => { setEditPhone(v); setEditError(''); }}
                        keyboardType="phone-pad"
                      />
                      <Ionicons name="call-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </View>
                  </View>

                  {/* City Field */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>City</Text>
                    <View style={styles.editInputFieldContainer}>
                      <TextInput
                        style={styles.editTextInput}
                        placeholder="Enter City"
                        placeholderTextColor={colors.textMuted}
                        value={editCity}
                        onChangeText={(v) => { setEditCity(v); setEditError(''); }}
                      />
                      <Ionicons name="location-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </View>
                  </View>

                  {/* State Field */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>State</Text>
                    <View style={styles.editInputFieldContainer}>
                      <TextInput
                        style={styles.editTextInput}
                        placeholder="Enter State"
                        placeholderTextColor={colors.textMuted}
                        value={editState}
                        onChangeText={(v) => { setEditState(v); setEditError(''); }}
                      />
                      <Ionicons name="map-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </View>
                  </View>

                  {/* Annual Income Field */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>Annual Income (₹)</Text>
                    <View style={styles.editInputFieldContainer}>
                      <TextInput
                        style={styles.editTextInput}
                        placeholder="Enter Annual Income"
                        placeholderTextColor={colors.textMuted}
                        value={editAnnualIncome}
                        onChangeText={(v) => { setEditAnnualIncome(v); setEditError(''); }}
                        keyboardType="numeric"
                      />
                      <Ionicons name="cash-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </View>
                  </View>

                  {/* Electricity Board Picker */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>Electricity Board</Text>
                    <TouchableOpacity
                      style={styles.editInputFieldContainer}
                      onPress={() => setElecModalVisible(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={{ flex: 1, color: editElecProvider ? colors.textPrimary : colors.textMuted, fontSize: 15 }}>
                        {editElecProvider ? ELECTRICITY_PROVIDERS.find(p => p.value === editElecProvider)?.label || editElecProvider : "Select Electricity Board"}
                      </Text>
                      <Ionicons name="flash-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </TouchableOpacity>
                  </View>

                  {/* Electricity Consumer ID */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>Electricity Consumer ID</Text>
                    <View style={styles.editInputFieldContainer}>
                      <TextInput
                        style={styles.editTextInput}
                        placeholder="Enter Electricity Consumer ID"
                        placeholderTextColor={colors.textMuted}
                        value={editElecConsumerId}
                        onChangeText={(v) => { setEditElecConsumerId(v); setEditError(''); }}
                      />
                      <Ionicons name="card-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </View>
                  </View>

                  {/* Gas Provider Picker */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>Gas Provider</Text>
                    <TouchableOpacity
                      style={styles.editInputFieldContainer}
                      onPress={() => setGasModalVisible(true)}
                      activeOpacity={0.7}
                    >
                      <Text style={{ flex: 1, color: editGasProvider ? colors.textPrimary : colors.textMuted, fontSize: 15 }}>
                        {editGasProvider ? GAS_PROVIDERS.find(p => p.value === editGasProvider)?.label || editGasProvider : "Select Gas Provider"}
                      </Text>
                      <Ionicons name="flame-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </TouchableOpacity>
                  </View>

                  {/* Gas Consumer ID */}
                  <View style={styles.editInputWrapper}>
                    <Text style={styles.editInputLabel}>Gas Consumer ID</Text>
                    <View style={styles.editInputFieldContainer}>
                      <TextInput
                        style={styles.editTextInput}
                        placeholder="Enter Gas Consumer ID"
                        placeholderTextColor={colors.textMuted}
                        value={editGasConsumerId}
                        onChangeText={(v) => { setEditGasConsumerId(v); setEditError(''); }}
                      />
                      <Ionicons name="card-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                    </View>
                  </View>
                </ScrollView>

                {!!editError && (
                  <View style={styles.editErrorRow}>
                    <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                    <Text style={styles.editErrorText}>{editError}</Text>
                  </View>
                )}

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleSaveProfile}
                  disabled={editLoading}
                  style={styles.editCtaOuter}
                >
                  <LinearGradient
                    colors={gradients.secondary}
                    style={styles.editCta}
                  >
                    {editLoading ? (
                      <ActivityIndicator color={colors.background} />
                    ) : (
                      <Text style={styles.editCtaText}>Save Changes</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.editInfoText}>
                  Please enter the secure 6-digit verification code sent to your phone number (check your spam folder also): {'\n'}
                  <Text style={styles.editInfoEmail}>{editPhone}</Text>
                </Text>

                {/* OTP Field */}
                <View style={styles.editInputWrapper}>
                  <Text style={styles.editInputLabel}>Verification OTP</Text>
                  <View style={styles.editInputFieldContainer}>
                    <TextInput
                      style={styles.editTextInput}
                      placeholder="Enter 6-Digit OTP"
                      placeholderTextColor={colors.textMuted}
                      value={editOtp}
                      onChangeText={(v) => { setEditOtp(v); setEditError(''); }}
                      keyboardType="number-pad"
                      maxLength={6}
                      onSubmitEditing={handleVerifyProfileOtp}
                    />
                    <Ionicons name="key-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
                  </View>
                </View>

                {/* Resend OTP Row */}
                <View style={styles.editResendRow}>
                  <Text style={styles.editResendLabel}>Didn't receive the OTP? </Text>
                  <TouchableOpacity
                    onPress={handleSaveProfile}
                    disabled={editCountdown > 0 || editLoading}
                  >
                    <Text style={[
                      styles.editResendLink,
                      editCountdown > 0 ? styles.editResendLinkDisabled : null
                    ]}>
                      {editCountdown > 0 ? `Resend in ${editCountdown}s` : "Resend OTP"}
                    </Text>
                  </TouchableOpacity>
                </View>

                {!!editError && (
                  <View style={styles.editErrorRow}>
                    <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                    <Text style={styles.editErrorText}>{editError}</Text>
                  </View>
                )}

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleVerifyProfileOtp}
                  disabled={editLoading}
                  style={styles.editCtaOuter}
                >
                  <LinearGradient
                    colors={gradients.secondary}
                    style={styles.editCta}
                  >
                    {editLoading ? (
                      <ActivityIndicator color={colors.background} />
                    ) : (
                      <Text style={styles.editCtaText}>Verify & Save</Text>
                    )}
                  </LinearGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => !editLoading && setEditStage('form')}
                  style={styles.editBackBtn}
                >
                  <Ionicons name="arrow-back-outline" size={14} color={colors.textSecondary} />
                  <Text style={styles.editBackBtnText}>Back to details</Text>
                </TouchableOpacity>
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      {/* Biometric Verification Modal */}
      <Modal
        transparent
        animationType="slide"
        visible={biometricModalVisible}
        onRequestClose={() => !biometricLoading && setBiometricModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={() => !biometricLoading && setBiometricModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={[styles.modalCard, styles.personalInfoCard]} onPress={() => { }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.modalTitle}>Enable Fingerprint Login</Text>
              <TouchableOpacity onPress={() => !biometricLoading && setBiometricModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.editInfoText}>
              Please enter your password to authorize and enable secure Fingerprint / Biometric login on this device.
            </Text>

            {/* Password Field */}
            <View style={styles.editInputWrapper}>
              <Text style={styles.editInputLabel}>Your Password</Text>
              <View style={styles.editInputFieldContainer}>
                <TextInput
                  style={styles.editTextInput}
                  placeholder="Enter Password"
                  placeholderTextColor={colors.textMuted}
                  value={biometricPassword}
                  onChangeText={(v) => { setBiometricPassword(v); setBiometricError(''); }}
                  secureTextEntry
                  onSubmitEditing={handleBiometricConfirm}
                />
                <Ionicons name="lock-closed-outline" size={18} color={colors.secondary} style={styles.editInputIcon} />
              </View>
            </View>

            {/* Captcha Block */}
            <View style={styles.captchaRow}>
              <View style={styles.captchaCodeBox}>
                <Text style={styles.captchaTextDisplay}>{biometricCaptchaCode}</Text>
                <View style={styles.captchaLine} />
              </View>

              <TouchableOpacity
                style={styles.captchaReloadBtn}
                onPress={() => generateBiometricCaptcha(true)}
              >
                <Ionicons name="refresh" size={18} color={colors.primary} />
              </TouchableOpacity>

              <View style={[
                styles.captchaInputWrapper,
                biometricError && !biometricCaptchaInput ? styles.inputError : null
              ]}>
                <TextInput
                  style={styles.captchaTextInput}
                  placeholder="Captcha"
                  placeholderTextColor={colors.textMuted}
                  value={biometricCaptchaInput}
                  onChangeText={(v) => { setBiometricCaptchaInput(v); setBiometricError(''); }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={5}
                  onSubmitEditing={handleBiometricConfirm}
                  returnKeyType="go"
                />
              </View>
            </View>

            {/* Error message */}
            {!!biometricError && (
              <View style={styles.editErrorRow}>
                <Ionicons name="alert-circle-outline" size={14} color={colors.error} />
                <Text style={styles.editErrorText}>{biometricError}</Text>
              </View>
            )}

            {/* Confirm Button */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleBiometricConfirm}
              disabled={biometricLoading}
              style={styles.editCtaOuter}
            >
              <LinearGradient
                colors={gradients.secondary}
                style={styles.editCta}
              >
                {biometricLoading ? (
                  <ActivityIndicator color={colors.background} />
                ) : (
                  <Text style={styles.editCtaText}>Confirm & Enable</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>



      <Modal
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        visible={languageModalVisible}
        onRequestClose={() => setLanguageModalVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={() => setLanguageModalVisible(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
            onPress={() => { }}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>{t('profile.languageModalTitle')}</Text>
              <TouchableOpacity onPress={() => setLanguageModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {/* Scrolls so the list stays reachable on short screens and as languages are added. */}
            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              <View style={styles.modalList}>
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const selected = lang.code === currentLangCode;
                  return (
                    <TouchableOpacity
                      key={lang.code}
                      style={[styles.modalRow, selected && styles.modalRowSelected]}
                      onPress={() => changeLanguage(lang.code)}
                      disabled={isChangingLanguage}
                    >
                      <Text style={[styles.modalRowText, selected && styles.modalRowTextSelected]}>
                        {lang.label}
                      </Text>
                      {selected && (
                        <Ionicons name="checkmark" size={20} color={colors.secondary} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Electricity Provider Picker Modal */}
      <Modal
        transparent
        animationType="fade"
        visible={elecModalVisible}
        onRequestClose={() => setElecModalVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={() => setElecModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard} onPress={() => { }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.modalTitle}>Choose Electricity Board</Text>
              <TouchableOpacity onPress={() => setElecModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              <View style={styles.modalList}>
                {ELECTRICITY_PROVIDERS.map((prov) => {
                  const selected = prov.value === editElecProvider;
                  return (
                    <TouchableOpacity
                      key={prov.value}
                      style={[styles.modalRow, selected && styles.modalRowSelected]}
                      onPress={() => {
                        setEditElecProvider(prov.value);
                        setElecModalVisible(false);
                      }}
                    >
                      <Text style={[styles.modalRowText, selected && styles.modalRowTextSelected]}>
                        {prov.label}
                      </Text>
                      {selected && (
                        <Ionicons name="checkmark" size={20} color={colors.secondary} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Gas Provider Picker Modal */}
      <Modal
        transparent
        animationType="fade"
        visible={gasModalVisible}
        onRequestClose={() => setGasModalVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.modalOverlay}
          onPress={() => setGasModalVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard} onPress={() => { }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md }}>
              <Text style={styles.modalTitle}>Choose Gas Provider</Text>
              <TouchableOpacity onPress={() => setGasModalVisible(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
              <View style={styles.modalList}>
                {GAS_PROVIDERS.map((prov) => {
                  const selected = prov.value === editGasProvider;
                  return (
                    <TouchableOpacity
                      key={prov.value}
                      style={[styles.modalRow, selected && styles.modalRowSelected]}
                      onPress={() => {
                        setEditGasProvider(prov.value);
                        setGasModalVisible(false);
                      }}
                    >
                      <Text style={[styles.modalRowText, selected && styles.modalRowTextSelected]}>
                        {prov.label}
                      </Text>
                      {selected && (
                        <Ionicons name="checkmark" size={20} color={colors.secondary} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Voice Selector Modal */}
      {voiceModalVisible && (
        <Modal
          transparent
          animationType="fade"
          visible={voiceModalVisible}
          onRequestClose={() => setVoiceModalVisible(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modalOverlay}
            onPress={() => setVoiceModalVisible(false)}
          >
            <TouchableOpacity activeOpacity={1} style={styles.modalCard} onPress={() => { }}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Select Voice</Text>
                <Text style={styles.modalSubtitle}>
                  Choose your preferred voice for Finny's responses
                </Text>
              </View>
              <ScrollView style={styles.voiceModalScroll} showsVerticalScrollIndicator={false}>
                <View style={styles.modalList}>
                  {availableVoices.length === 0 ? (
                    <View style={styles.emptyState}>
                      <Ionicons name="mic-off-outline" size={48} color={colors.textMuted} />
                      <Text style={styles.emptyStateText}>No voices available</Text>
                      <Text style={styles.emptyStateSubtext}>
                        No text-to-speech voices are installed on this device
                      </Text>
                    </View>
                  ) : (
                    sortedVoices.map((voice, index) => {
                      const key = voiceKey(voice);
                      const isSelected = key === selectedVoice;
                      const isFinnysPick = recommendedVoices[0] === voice;
                      return (
                        <TouchableOpacity
                          key={index}
                          style={[styles.voiceRow, isSelected && styles.modalRowSelected]}
                          onPress={() => selectVoice(key)}
                        >
                          <View style={styles.voiceRowLeft}>
                            <Ionicons
                              name="person-circle-outline"
                              size={24}
                              color={isSelected ? colors.secondary : colors.textSecondary}
                            />
                            <View style={styles.voiceInfo}>
                              <Text style={[styles.voiceName, isSelected && styles.modalRowTextSelected]}>
                                {friendlyVoiceName(voice)}
                              </Text>
                              <Text style={styles.voiceLang}>
                                {voiceLang(voice)} • {isOfflineVoice(voice) ? 'Offline' : 'Online'}
                                {isFinnysPick ? " • Finny's pick" : ''}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.voiceRowRight}>
                            <TouchableOpacity
                              style={styles.previewButton}
                              onPress={(e) => {
                                e.stopPropagation();
                                previewVoice(voice);
                              }}
                            >
                              <Ionicons name="play" size={16} color={colors.secondary} />
                            </TouchableOpacity>
                            {isSelected && (
                              <Ionicons name="checkmark" size={20} color={colors.secondary} />
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              </ScrollView>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      )}

      {/* Rate App Modal */}
      {rateModalVisible && (
        <Modal
          visible={rateModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setRateModalVisible(false)}
        >
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={[styles.modalHeader, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', position: 'relative' }]}>
                <TouchableOpacity
                  style={{ position: 'absolute', left: 0, padding: 4 }}
                  onPress={() => setRateModalVisible(false)}
                >
                  <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.modalTitle}>Enjoying our banking app?</Text>
              </View>

              <View style={styles.ratingStarsContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity
                    key={star}
                    onPress={() => setRating(star)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={rating >= star ? 'star' : 'star-outline'}
                      size={44}
                      color={rating >= star ? '#FFD700' : colors.border}
                      style={{ marginHorizontal: 6 }}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ marginTop: spacing.md, marginBottom: spacing.sm }}>
                <TextInput
                  style={{
                    backgroundColor: colors.background,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: borderRadius.md,
                    padding: spacing.md,
                    color: colors.textPrimary,
                    minHeight: 80,
                    textAlignVertical: 'top',
                  }}
                  placeholder="Leave a comment..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  value={ratingComment}
                  onChangeText={setRatingComment}
                />
              </View>

              <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                <TouchableOpacity
                  style={[styles.editCtaOuter, { backgroundColor: colors.secondary }]}
                  onPress={() => {
                    setRateModalVisible(false);
                    setRatingComment('');
                    setRating(0);
                    alert('Thank you for your rating!');
                  }}
                >
                  <View style={styles.editCta}>
                    <Text style={styles.editCtaText}>Submit Review</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </SafeAreaView>
  );
};

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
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
    fontSize: 28,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarContainer: {
    position: 'relative',
    width: 72,
    height: 72,
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: colors.secondary,
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  avatarLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarGradient: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.background,
  },
  profileInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  profileEmail: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 2,
  },
  userIdChip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
    backgroundColor: 'rgba(66, 155, 251, 0.12)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.sm,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: 'rgba(66, 155, 251, 0.25)',
  },
  userIdChipLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginLeft: 4,
    fontWeight: '500',
  },
  userIdChipValue: {
    fontSize: 12,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    backgroundColor: colors.secondary + '20',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    alignSelf: 'flex-start',
  },
  memberText: {
    fontSize: 12,
    color: colors.secondary,
    fontWeight: '500',
    marginLeft: spacing.xs,
  },
  editButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.secondary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  statLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.border,
  },
  menuSection: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginLeft: spacing.sm,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.secondary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  menuItemLabel: {
    fontSize: 16,
    color: colors.textPrimary,
  },
  menuItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuBadge: {
    fontSize: 14,
    color: colors.textSecondary,
    marginRight: spacing.sm,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 60,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.error + '15',
    marginHorizontal: spacing.lg,
    marginTop: spacing.xl,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.error + '30',
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.error,
    marginLeft: spacing.sm,
  },
  versionText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  modalList: {
    gap: spacing.sm,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalRowSelected: {
    borderColor: colors.secondary,
    backgroundColor: colors.secondary + '10',
  },
  modalRowText: {
    fontSize: 15,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  modalRowTextSelected: {
    color: colors.secondary,
    fontWeight: '700',
  },
  ratingStarsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: spacing.md,
  },
  modalHeader: {
    marginBottom: spacing.md,
  },
  modalSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  voiceModalScroll: {
    maxHeight: 400,
  },
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  voiceRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: spacing.md,
  },
  voiceInfo: {
    marginLeft: spacing.md,
    flex: 1,
  },
  voiceName: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  voiceLang: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  voiceRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  previewButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.secondary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  emptyStateSubtext: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
    maxWidth: 250,
  },
  personalInfoCard: {
    paddingBottom: spacing.xl,
  },
  // Mirrors the inline header used by the electricity/gas sheets, so all pickers match.
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalCloseBtn: {
    padding: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  infoIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.secondary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  infoTextWrap: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 15,
    color: colors.textPrimary,
    fontWeight: '500',
  },

  // Edit Profile styles
  editInputWrapper: {
    marginBottom: 16,
  },
  editInputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  editInputFieldContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    height: 48,
    paddingHorizontal: 12,
  },
  editTextInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
    height: '100%',
    ...Platform.select({ web: { outlineStyle: 'none' } }),
  },
  editInputIcon: {
    marginLeft: 8,
  },
  editCtaOuter: {
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    marginTop: 8,
    marginBottom: 12,
  },
  editCta: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editCtaText: {
    color: colors.background,
    fontSize: 15,
    fontWeight: '700',
  },
  editErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  editErrorText: {
    color: colors.error,
    fontSize: 12,
    flex: 1,
  },
  editInfoText: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  editInfoEmail: {
    color: colors.secondary,
    fontWeight: '700',
  },
  editResendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  editResendLabel: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  editResendLink: {
    color: colors.secondary,
    fontWeight: '700',
    fontSize: 13,
  },
  editResendLinkDisabled: {
    color: colors.textMuted,
    fontWeight: '500',
  },
  editBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  editBackBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  qrCard: {
    backgroundColor: colors.border,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  qrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qrHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  qrTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  qrSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  qrContent: {
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  qrImageWrapper: {
    backgroundColor: '#FFFFFF',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: spacing.md,
  },
  qrImage: {
    width: 180,
    height: 180,
  },
  qrDetailsContainer: {
    width: '100%',
    backgroundColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  qrDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  qrDetailText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  qrDetailValue: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  qrInfoText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  captchaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
    marginTop: 10,
  },
  captchaCodeBox: {
    width: 100,
    height: 52,
    backgroundColor: colors.border,
    borderRadius: 26,
    borderWidth: 1.5,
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
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.border,
    borderWidth: 1.5,
    borderColor: colors.primary + '35',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captchaInputWrapper: {
    flex: 1,
    height: 52,
    backgroundColor: colors.border,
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
  inputError: {
    borderColor: colors.error,
  },
});

export default ProfileScreen;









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
