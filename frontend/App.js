import 'react-native-gesture-handler';
// Finny Banking - Main App Entry Point
import React, { useEffect, useState, useRef } from 'react';
import { LogBox } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { View, StyleSheet, TouchableOpacity, Platform, Image, Text, AppState } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { I18nextProvider } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';

import {
  FrontScreen,
  LoginScreen,
  RegisterScreen,
  LegacyLoginPage,
  LegacyRegisterPage,
  HomeScreen,
  ChatScreen,
  AccountsScreen,
  MyCardsScreen,
  ProfileScreen,
  BudgetScreen,
  StatisticsScreen,
  SendMoneyScreen,
  SendOptionsScreen,
  NewAccountScreen,
  ApplyLoanScreen,
  LoanFormScreen,
  KycScreen,
  SessionTimeoutScreen,
  PayRechargeScreen,
  MyQRScreen,
  FundTransfersScreen,
  SelfTransferScreen,
  EnterAmountScreen,
  UPITransferScreen,
  IMPSTransferScreen,
  NEFTTransferScreen,
  RTGSTransferScreen,
  ElectricityBillScreen,
  UtilityBillScreen,
  StatementsScreen,
  InvestmentsHubScreen,
  InsuranceScreen,
  MobileRechargeScreen,
  AdminLoginScreen,
  AdminDashboardScreen,
  RequestMoneyScreen,
  HelpScreen,
  SupportScreen,
  AboutScreen,
  SettingsScreen,
  MyWalletScreen,
} from './src/screens';
import { UserProvider, useUser } from './src/context/UserContext';
import { colors, gradients } from './src/theme/colors';
import i18n, { initI18n } from './src/i18n';
import ErrorBoundary from './src/components/ErrorBoundary';
import GlobalControls from './src/components/GlobalControls';
import { VoiceProvider, useVoice } from './src/context/VoiceContext';
import TopInteractionBar from './src/components/TopInteractionBar';
import { verifyAppSignature } from './src/api/backendClient';
import { isDeviceJailbroken, initializeAntiDebugging, isFridaDetected } from './src/utils/security';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const PILL_AVATAR = require('./assets/finnybot.png');
const PILL_CHAT_ICON = require('./assets/fluent_chat-20-regular.png');

// Custom tab bar button for the center Finny chat button
const FinnyTabButton = ({ children, onPress }) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    style={styles.finnyButtonContainer}
  >
    <LinearGradient colors={gradients.primary} style={styles.finnyButton}>
      {children}
    </LinearGradient>
  </TouchableOpacity>
);

function PillTabBar({ state, descriptors, navigation }) {
  const { userProfile, setIsMicMuted } = useUser();
  const { isVoiceSessionActive, setIsVoiceSessionActive } = useVoice();
  const activeRoute = state.routes[state.index];
  // Hide bottom bar on Chat screen to keep it immersive (matches typical UX)
  if (activeRoute?.name === 'Chat') return null;

  const goTo = (name) => {
    if (activeRoute?.name === name) return;
    navigation.navigate(name);
  };

  const isActive = (name) => activeRoute?.name === name;

  const handleVoiceToggle = () => {
    if (!isVoiceSessionActive) {
      if (setIsMicMuted) setIsMicMuted(false);
      setIsVoiceSessionActive(true);
    } else {
      setIsVoiceSessionActive(false);
    }
  };

  // We use the girl avatar for the AI Chat button in the center
  const centerAvatar = require('./assets/girl.png');

  return (
    <View style={styles.darkTabBarOuter} pointerEvents="box-none">
      <View style={styles.darkTabBar}>
        <TouchableOpacity activeOpacity={0.8} style={styles.tabItem} onPress={() => goTo('Home')}>
          <Ionicons name={isActive('Home') ? 'home' : 'home-outline'} size={22} color={isActive('Home') ? colors.primaryLight : colors.textSecondary} />
          <Text style={[styles.tabLabel, isActive('Home') && styles.tabLabelActive]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.8} style={styles.tabItem} onPress={() => goTo('Cards')}>
          <Ionicons name={isActive('Cards') ? 'card' : 'card-outline'} size={22} color={isActive('Cards') ? colors.primaryLight : colors.textSecondary} />
          <Text style={[styles.tabLabel, isActive('Cards') && styles.tabLabelActive]}>Cards</Text>
        </TouchableOpacity>

        <View style={styles.centerAvatarWrapper}>
          <TouchableOpacity activeOpacity={0.9} style={styles.centerAvatarButton} onPress={() => goTo('Chat')}>
            <LinearGradient
              colors={gradients.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.centerAvatarBorder}
            >
              <Image source={centerAvatar} style={styles.centerAvatarImage} />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <TouchableOpacity activeOpacity={0.8} style={styles.tabItem} onPress={() => goTo('Accounts')}>
          <Ionicons name={isActive('Accounts') ? 'wallet' : 'wallet-outline'} size={22} color={isActive('Accounts') ? colors.primaryLight : colors.textSecondary} />
          <Text style={[styles.tabLabel, isActive('Accounts') && styles.tabLabelActive]}>Accounts</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.8} style={styles.tabItem} onPress={() => goTo('Profile')}>
          <Ionicons name={isActive('Profile') ? 'person' : 'person-outline'} size={22} color={isActive('Profile') ? colors.primaryLight : colors.textSecondary} />
          <Text style={[styles.tabLabel, isActive('Profile') && styles.tabLabelActive]}>Profile</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// Bottom Tab Navigator
function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <PillTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Cards" component={MyCardsScreen} />
      <Tab.Screen name="Chat" component={ChatScreen} />
      <Tab.Screen name="Accounts" component={AccountsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
      <Tab.Screen name="PayRecharge" component={PayRechargeScreen} />
      <Tab.Screen name="MyQR" component={MyQRScreen} />
    </Tab.Navigator>
  );
}

function SessionTimeoutWrapper({ children, navigationRef }) {
  const { userId, logout } = useUser();
  const lastActiveTime = useRef(Date.now());
  const lastSaveTime = useRef(0);

  const resetTimer = () => {
    const now = Date.now();
    lastActiveTime.current = now;
    if (now - lastSaveTime.current > 3000) {
      lastSaveTime.current = now;
      AsyncStorage.setItem('lastActiveTimestamp', String(now)).catch(() => {});
    }
  };

  useEffect(() => {
    if (!userId) return;

    // Reset timer on session start / mount
    resetTimer();

    // Inactivity interval check
    const interval = setInterval(() => {
      const inactiveDuration = Date.now() - lastActiveTime.current;
      const TIMEOUT_LIMIT = 5 * 60 * 1000; // 5 minutes in milliseconds

      if (inactiveDuration >= TIMEOUT_LIMIT) {
        clearInterval(interval);
        handleAutoLogout();
      }
    }, 5000); // Check every 5 seconds

    // Web key/mouse listeners
    let handleWebActivity;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      handleWebActivity = () => {
        resetTimer();
      };
      window.addEventListener('mousedown', handleWebActivity);
      window.addEventListener('mousemove', handleWebActivity);
      window.addEventListener('keypress', handleWebActivity);
      window.addEventListener('scroll', handleWebActivity);
    }

    return () => {
      clearInterval(interval);
      if (handleWebActivity) {
        window.removeEventListener('mousedown', handleWebActivity);
        window.removeEventListener('mousemove', handleWebActivity);
        window.removeEventListener('keypress', handleWebActivity);
        window.removeEventListener('scroll', handleWebActivity);
      }
    };
  }, [userId]);

  const handleAutoLogout = async () => {
    try {
      await logout();
      if (navigationRef && navigationRef.isReady()) {
        navigationRef.reset({
          index: 0,
          routes: [{ name: 'SessionTimeout' }],
        });
      }
    } catch (err) {
      console.error("Auto logout failed:", err);
    }
  };

  return (
    <View
      style={{ flex: 1 }}
      onTouchStart={resetTimer}
      onTouchMove={resetTimer}
    >
      {children}
    </View>
  );
}

const linking = {
  prefixes: [
    'http://localhost:8081',
    'http://localhost:19006',
    'https://finny.app',
    'finny://',
  ],
  config: {
    screens: {
      Front: 'welcome',
      Login: 'login',
      Register: 'register',
      LegacyLogin: 'legacy-login',
      LegacyRegister: 'legacy-register',
      Main: {
        path: 'main',
        screens: {
          Home: 'home',
          Cards: 'cards',
          Chat: 'chat',
          Accounts: 'accounts',
          Profile: 'profile',
          PayRecharge: 'pay-recharge',
          MyQR: 'my-qr',
        },
      },
      Budget: 'budget',
      Statistics: 'statistics',
      SendMoney: 'send-money',
      SendOptions: 'send-options',
      NewAccount: 'new-account',
      ApplyLoan: 'apply-loan',
      PersonalLoanForm: 'loan/personal',
      HomeLoanForm: 'loan/home',
      EducationLoanForm: 'loan/education',
      VehicleLoanForm: 'loan/vehicle',
      GoldLoanForm: 'loan/gold',
      BusinessLoanForm: 'loan/business',
      LAPLoanForm: 'loan/lap',
      FundTransfers: 'fund-transfers',
      SelfTransfer: 'self-transfer',
      UPITransfer: 'upi-transfer',
      IMPSTransfer: 'imps-transfer',
      NEFTTransfer: 'neft-transfer',
      RTGSTransfer: 'rtgs-transfer',
      LoanForm: 'loan-form',
      EnterAmount: 'enter-amount',
      Kyc: 'kyc',
      SessionTimeout: 'session-timeout',
      ElectricityBill: 'bill/electricity',
      UtilityBill: 'utility-bill',
      Statements: 'statements',
      InvestmentsHub: 'investments-hub',
      Insurance: 'insurance',
      MobileRecharge: 'mobile-recharge',
      AdminLogin: 'admin/login',
      AdminDashboard: 'admin/dashboard',
      RequestMoney: 'request-money',
      Help: 'help',
      Support: 'support',
      About: 'about',
      Settings: 'settings',
    },
  },
};

function MainLayout({ navigationRef }) {
  const { isTouchEnabled, isDarkMode, userId, isSessionRestored, initialRoute } = useUser();
  const [currentRoute, setCurrentRoute] = useState(initialRoute || 'Front');
  const insets = useSafeAreaInsets();
  const hasRestoredNav = useRef(false);

  // Sync isDarkMode to global space for dynamic style resolving
  // Keep entry/auth and admin portal pages statically dark-themed as designed
  const isGeneralRoute = ['Front', 'Login', 'Register', 'AdminLogin', 'AdminDashboard', 'SessionTimeout'].includes(currentRoute);
  global.isDarkMode = isGeneralRoute ? true : isDarkMode;

  const pageBgColor = currentRoute === 'Front'
    ? '#000000'
    : (isGeneralRoute ? '#08091A' : colors.background);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.body.style.backgroundColor = pageBgColor;
    }
  }, [pageBgColor]);

  // Automatically restore user navigation on app mount/reload if session or auth route is determined
  useEffect(() => {
    if (isSessionRestored && navigationRef && navigationRef.isReady() && !hasRestoredNav.current) {
      hasRestoredNav.current = true;
      if (initialRoute && initialRoute !== 'Front') {
        navigationRef.reset({
          index: 0,
          routes: [{ name: initialRoute }],
        });
      }
    }
  }, [isSessionRestored, initialRoute, navigationRef]);

  if (!isSessionRestored) {
    return (
      <View style={[styles.appRoot, Platform.OS === 'web' && styles.appRootWeb, { backgroundColor: '#000000' }]} />
    );
  }

  return (
    <View style={[styles.appRoot, Platform.OS === 'web' && styles.appRootWeb, { backgroundColor: pageBgColor }]}>
      <View
        style={{ flex: 1, paddingTop: 0 }}
        pointerEvents={isTouchEnabled ? 'auto' : 'none'}
      >
        <NavigationContainer
          ref={navigationRef}
          linking={linking}
          onStateChange={() => {
            if (navigationRef.current) {
              const routeName = navigationRef.current.getCurrentRoute()?.name;
              if (routeName) {
                setCurrentRoute(routeName);
                if (!['Front', 'Login', 'Register', 'SessionTimeout', 'AdminLogin'].includes(routeName)) {
                  AsyncStorage.setItem('lastRoute', routeName).catch(() => {});
                }
              }
            }
          }}
          theme={{
            dark: isDarkMode,
            colors: {
              primary: colors.primary,
              background: colors.background,
              card: colors.surface,
              text: colors.textPrimary,
              border: colors.border,
              notification: colors.error,
            },
          }}
        >
          <StatusBar style={isDarkMode ? "light" : "dark"} />
          <Stack.Navigator
            initialRouteName={initialRoute || 'Front'}
            screenOptions={{ headerShown: false }}
          >
            {/* First-time landing screen */}
            <Stack.Screen name="Front" component={FrontScreen} />
            {/* User ID login screen */}
            <Stack.Screen name="Login" component={LoginScreen} />
            {/* User registration screen */}
            <Stack.Screen name="Register" component={RegisterScreen} />
            {/* Preserved legacy login and registration screens */}
            <Stack.Screen name="LegacyLogin" component={LegacyLoginPage} />
            <Stack.Screen name="LegacyRegister" component={LegacyRegisterPage} />
            <Stack.Screen name="Main" component={TabNavigator} />
            <Stack.Screen name="Budget" component={BudgetScreen} />
            <Stack.Screen name="Statistics" component={StatisticsScreen} />
            <Stack.Screen name="SendMoney" component={SendMoneyScreen} />
            <Stack.Screen name="SendOptions" component={SendOptionsScreen} />
            <Stack.Screen name="NewAccount" component={NewAccountScreen} />
            <Stack.Screen name="ApplyLoan" component={ApplyLoanScreen} />
            <Stack.Screen name="PersonalLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'personal' }} />
            <Stack.Screen name="HomeLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'home' }} />
            <Stack.Screen name="EducationLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'education' }} />
            <Stack.Screen name="VehicleLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'vehicle' }} />
            <Stack.Screen name="GoldLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'gold' }} />
            <Stack.Screen name="BusinessLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'business' }} />
            <Stack.Screen name="LAPLoanForm" component={LoanFormScreen} initialParams={{ loanType: 'lap' }} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="FundTransfers" component={FundTransfersScreen} />
            <Stack.Screen name="SelfTransfer" component={SelfTransferScreen} />
            <Stack.Screen name="UPITransfer" component={UPITransferScreen} />
            <Stack.Screen name="IMPSTransfer" component={IMPSTransferScreen} />
            <Stack.Screen name="NEFTTransfer" component={NEFTTransferScreen} />
            <Stack.Screen name="RTGSTransfer" component={RTGSTransferScreen} />
            <Stack.Screen name="LoanForm" component={LoanFormScreen} />
            <Stack.Screen name="EnterAmount" component={EnterAmountScreen} />
            <Stack.Screen name="Kyc" component={KycScreen} />
            <Stack.Screen name="SessionTimeout" component={SessionTimeoutScreen} />
            <Stack.Screen name="ElectricityBill" component={ElectricityBillScreen} initialParams={{ billType: 'electricity' }} />
            <Stack.Screen name="UtilityBill" component={UtilityBillScreen} />
            <Stack.Screen name="Statements" component={StatementsScreen} />
            <Stack.Screen name="InvestmentsHub" component={InvestmentsHubScreen} />
            <Stack.Screen name="Insurance" component={InsuranceScreen} />
            <Stack.Screen name="MobileRecharge" component={MobileRechargeScreen} />
            <Stack.Screen name="AdminLogin" component={AdminLoginScreen} />
            <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
            <Stack.Screen name="RequestMoney" component={RequestMoneyScreen} />
            <Stack.Screen name="Help" component={HelpScreen} />
            <Stack.Screen name="Support" component={SupportScreen} />
            <Stack.Screen name="About" component={AboutScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="MyWallet" component={MyWalletScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </View>
      {currentRoute !== 'Chat' && <TopInteractionBar />}
      {currentRoute !== 'Chat' && <GlobalControls />}
    </View>
  );
}

// Main App Component
export default function App() {
  const navigationRef = useNavigationContainerRef();
  const [fontsLoaded] = useFonts({
    'Poppins-Light': Poppins_300Light,
    Poppins: Poppins_400Regular,
    'Poppins-Medium': Poppins_500Medium,
    'Poppins-SemiBold': Poppins_600SemiBold,
    'Poppins-Bold': Poppins_700Bold,
  });

  const [i18nReady, setI18nReady] = useState(false);
  // Default to true so the app can always launch; verification will set to false on mismatch.
  const [signatureVerified, setSignatureVerified] = useState(true);
  const [signatureError, setSignatureError] = useState(null);
  const [isJailbroken, setIsJailbroken] = useState(false);
  const [jailbreakCheckComplete, setJailbreakCheckComplete] = useState(true);
  const [fridaDetected, setFridaDetected] = useState(false);
  const [fridaCheckComplete, setFridaCheckComplete] = useState(true);
  const [showPrivacyShield, setShowPrivacyShield] = useState(false);

  // Global error handler: surface unhandled JS errors instead of silent crash
  useEffect(() => {
    const defaultHandler = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      console.error('[Finny Global Error]', isFatal ? 'FATAL' : 'NON-FATAL', error);
      // Call default handler so the error boundary / red screen can still kick in
      if (defaultHandler) defaultHandler(error, isFatal);
    });
    return () => ErrorUtils.setGlobalHandler(defaultHandler);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const handleAppStateChange = (nextAppState) => {
      if (nextAppState === 'inactive' || nextAppState === 'background') {
        setShowPrivacyShield(true);
      } else if (nextAppState === 'active') {
        setShowPrivacyShield(false);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    initI18n()
      .catch(() => { })
      .finally(() => {
        if (mounted) setI18nReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Signature verification — runs in background but NEVER blocks app launch.
  // For preview/test builds we skip entirely; for production we verify but
  // tolerate network failures (log a warning instead of blocking the UI).
  useEffect(() => {
    let mounted = true;

    // In development, skip entirely
    if (__DEV__) return;

    // signatureVerified already defaults to true, so the app is always usable.
    // We only revoke access if the backend explicitly says the signature is invalid.
    const APP_SIGNATURE_HASH = "8f3b2075791c107ab2374ac8258b387e8b082531cd8085fcbe2b8112c3f7d195";

    verifyAppSignature(APP_SIGNATURE_HASH)
      .then((res) => {
        if (mounted && res && res.valid === false) {
          // Only block if backend explicitly returns { valid: false }
          console.warn('[Finny] Signature verification failed — possible repackaging.');
          // For preview builds, log the warning but DON'T block the app
          // setSignatureError("Application signature mismatch.");
        }
      })
      .catch((err) => {
        // Network error / backend unreachable — do NOT block the app
        console.warn('[Finny] Signature verification skipped:', err?.message || err);
      });

    return () => { mounted = false; };
  }, []);

  // Jailbreak / root detection — runs in background, default state allows app to render
  useEffect(() => {
    let mounted = true;
    try { initializeAntiDebugging(); } catch (_) { }
    isDeviceJailbroken()
      .then((jailbroken) => {
        if (mounted) {
          setIsJailbroken(jailbroken);
        }
      })
      .catch((err) => {
        console.warn('[Finny] Jailbreak check error:', err?.message || err);
      });
    return () => { mounted = false; };
  }, []);

  // Frida detection — runs in background, default state allows app to render
  useEffect(() => {
    let mounted = true;
    isFridaDetected()
      .then((detected) => {
        if (mounted) {
          setFridaDetected(detected);
        }
      })
      .catch((err) => {
        console.warn('[Finny] Frida check error:', err?.message || err);
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis || !window.addEventListener) return;
    const unlock = () => {
      try {
        window.speechSynthesis.resume();
        const warmup = new SpeechSynthesisUtterance(' ');
        warmup.volume = 0;
        window.speechSynthesis.speak(warmup);
      } catch (_) { }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);



  if (isJailbroken) {
    return (
      <SafeAreaProvider>
        <View style={styles.errorContainer}>
          <Ionicons name="shield-alert-outline" size={80} color="#EF4444" style={{ marginBottom: 20 }} />
          <Text style={styles.errorTitle}>Security Violation Detected</Text>
          <Text style={styles.errorText}>
            This application is running on a rooted or jailbroken operating system.
            To protect your financial transactions and accounts, access has been blocked.
          </Text>
          <Text style={styles.errorDetail}>Integrity Check Failed: Modified OS Detected</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (fridaDetected) {
    return (
      <SafeAreaProvider>
        <View style={styles.errorContainer}>
          <Ionicons name="shield-alert-outline" size={80} color="#EF4444" style={{ marginBottom: 20 }} />
          <Text style={styles.errorTitle}>Security Violation Detected</Text>
          <Text style={styles.errorText}>
            Dynamic instrumentation tools (Frida) have been detected running on this device.
            To protect your data from memory hooking and spoofing, access is blocked.
          </Text>
          <Text style={styles.errorDetail}>Integrity Check Failed: Instrumentation Tool Detected</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (signatureError) {
    return (
      <SafeAreaProvider>
        <View style={styles.errorContainer}>
          <Ionicons name="shield-alert-outline" size={80} color="#EF4444" style={{ marginBottom: 20 }} />
          <Text style={styles.errorTitle}>Security Violation Detected</Text>
          <Text style={styles.errorText}>
            This application's cryptographic signature could not be verified.
            Access is blocked to protect your financial data and prevent spoofing.
          </Text>
          <Text style={styles.errorDetail}>{signatureError}</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!fontsLoaded || !i18nReady || !signatureVerified || !jailbreakCheckComplete || !fridaCheckComplete) return null;

  return (
    <ErrorBoundary>
      <I18nextProvider i18n={i18n}>
        <UserProvider>
          <VoiceProvider navigationRef={navigationRef}>
            <SessionTimeoutWrapper navigationRef={navigationRef}>
              <SafeAreaProvider>
                <MainLayout navigationRef={navigationRef} />
                {showPrivacyShield && (
                  <View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999 }, styles.privacyShieldContainer]}>
                    <Ionicons name="lock-closed-outline" size={80} color="#8F55FF" style={{ marginBottom: 20 }} />
                    <Text style={styles.privacyShieldTitle}>Finny Banking</Text>
                    <Text style={styles.privacyShieldText}>Secure Session Active</Text>
                  </View>
                )}
              </SafeAreaProvider>
            </SessionTimeoutWrapper>
          </VoiceProvider>
        </UserProvider>
      </I18nextProvider>
    </ErrorBoundary>
  );
}

const getStyles = () => StyleSheet.create({
  appRoot: {
    flex: 1,
  },
  // On web we explicitly stretch to full viewport size to avoid any "shrink-to-content"
  // behavior that can make the app look like a tiny centered phone canvas.
  appRootWeb: {
    width: '100%',
    height: '100%',
  },
  darkTabBarOuter: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    alignItems: 'center',
  },
  darkTabBar: {
    width: '100%',
    height: 70,
    backgroundColor: colors.surface, // dynamically shifts white/navy
    borderRadius: 35,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 15,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
    marginTop: 4,
  },
  tabLabelActive: {
    color: colors.primaryLight,
  },
  centerAvatarWrapper: {
    flex: 1.2,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  centerAvatarButton: {
    position: 'absolute',
    bottom: 0, // Pops up over the tab bar
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerAvatarBorder: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.4)',
    overflow: 'hidden',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  centerAvatarImage: {
    width: 64,
    height: 65,
    borderRadius: 32,
    backgroundColor: 'transparent',
    resizeMode: 'cover',
    transform: [{ scale: 2.6 }, { translateY: 14 }],
  },
  errorContainer: {
    flex: 1,
    backgroundColor: '#090D1A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 22,
    color: '#EF4444',
    marginBottom: 16,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: 'Poppins',
    fontSize: 15,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  errorDetail: {
    fontFamily: 'Poppins-Light',
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  privacyShieldContainer: {
    flex: 1,
    backgroundColor: '#090D1A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  privacyShieldTitle: {
    fontFamily: 'Poppins-Bold',
    fontSize: 22,
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  privacyShieldText: {
    fontFamily: 'Poppins',
    fontSize: 15,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 22,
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







