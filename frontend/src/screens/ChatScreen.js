import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Image,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients, shadows, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { getUserAccounts, getRecentTransactionsForAccount } from '../api/backendClient';
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { useVoice } from '../context/VoiceContext';
import TooltipButton from '../components/TooltipButton';
import MarkdownMessage from '../components/MarkdownMessage';
import AsyncStorage from '@react-native-async-storage/async-storage';

const botSparkleIcon = require('../../assets/Vector.png');
const ladyAvatarBg = require('../../assets/LadyAvatar.png');

const cleanForSpeech = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1FA00}-\u{1FAFF}\u{200D}\u{FE0F}]/gu, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`{1,3}([^`]+)`{1,3}/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/[#>]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
};

const formatINR = (amount) => {
  try {
    return Number(amount || 0).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } catch {
    return `₹${Number(amount || 0).toFixed(2)}`;
  }
};

const ChatScreen = ({ navigation: navProp }) => {
  const { t } = useTranslation();
  const navFromHook = useNavigation();
  const navigation = navProp ?? navFromHook;
  const route = useRoute();
  const { userId, token, userProfile, interactionMode, isMuted, setIsMuted, isMicMuted, setIsMicMuted, setFinnyScreenData } = useUser();
  const preferredName = userProfile?.first_name ?? 'there';

  const {
    messages,
    setMessages,
    voicePhase,
    isVoiceSessionActive,
    setIsVoiceSessionActive,
    isSpeechEnabled,
    setIsSpeechEnabled,
    processCommand,
    speakBotReply,
    cancelSpeech,
    pendingTx,
    pinDigits,
    setPinDigits,
    pinError,
    isProcessingPin,
    submitPin,
    cancelPin,
    displayText,
    setDisplayText,
    speechLanguage,
    setSpeechLanguage,
    speechLanguageOptions,
  } = useVoice();

  const [inputText, setInputText] = useState('');
  const flatListRef = useRef(null);
  // KeyboardAvoidingView measures itself relative to its parent, so it does not know the
  // SafeAreaView's top padding above it; without this offset the composer ends up that
  // many pixels under the keyboard.
  const insets = useSafeAreaInsets();
  const typingAnimation = useRef(new Animated.Value(0)).current;
  const pulseAnimation = useRef(new Animated.Value(1)).current;

  // Show the typing indicator for the whole wait: while the message is being processed
  // AND while the request is in flight to the server (otherwise it vanishes during the reply wait).
  const isTyping = voicePhase === 'processing' || voicePhase === 'calling_api';
  const isListening = voicePhase === 'listening';

  // Mirror live transcript to local input field for typing corrections
  useEffect(() => {
    if (isListening && displayText && displayText !== 'Listening... speak naturally') {
      setInputText(displayText);
    }
  }, [displayText, isListening]);

  // When a spoken message is sent (listening -> processing), clear the mirrored transcript
  // so it does not linger in the input box and get re-sent by mistake.
  useEffect(() => {
    if (voicePhase === 'processing' && isVoiceSessionActive) setInputText('');
  }, [voicePhase, isVoiceSessionActive]);

  // Scroll to bottom on new messages
  useEffect(() => {
    const timer = setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(timer);
  }, [messages, isTyping]);

  // Typing animation
  useEffect(() => {
    if (isTyping) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(typingAnimation, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(typingAnimation, { toValue: 0, duration: 500, useNativeDriver: true }),
        ])
      ).start();
    }
  }, [isTyping]);

  // Pulsating animation for mic
  useEffect(() => {
    if (isListening) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnimation, { toValue: 1.3, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnimation, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulseAnimation.setValue(1);
    }
  }, [isListening]);

  const quickActions = useMemo(() => ([
    { id: 'link_account', label: '🏦 Link Account', message: 'Link my bank account' },
    { id: 'balance', label: t('chat.quickActions.balance'), message: t('chat.quickMessages.balance') },
    { id: 'transactions', label: t('chat.quickActions.transactions'), message: t('chat.quickMessages.transactions') },
  ]), [t]);

  const handleCheckBalanceQuickAction = async () => {
    const userMessage = {
      id: Date.now().toString(),
      type: 'user',
      text: "💰 Check Balance",
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMessage]);
    setDisplayText('Checking balance...');

    try {
      const res = await getUserAccounts(userId, token);
      const accounts = res.accounts || [];

      let botText = "";
      if (accounts.length === 0) {
        botText = "No active accounts found for your profile.";
      } else {
        botText = "Here is your bank balance details:\n\n";
        accounts.forEach((acc) => {
          const type = (acc.type || 'Checking').toLowerCase();
          const capitalizedType = type.charAt(0).toUpperCase() + type.slice(1);
          const formattedBal = formatINR(acc.balance || 0);

          let emoji = "💰";
          if (type.includes('credit')) emoji = "💳";
          else if (type.includes('savings')) emoji = "🏦";
          else if (type.includes('salary')) emoji = "💵";

          botText += `${emoji}  **${capitalizedType} (${acc.accountId || acc.id})**:  ${formattedBal}\n\n`;
        });
      }

      const botMessage = {
        id: (Date.now() + 1).toString(),
        type: 'bot',
        text: botText,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMessage]);
      speakBotReply(botMessage.text);
      setDisplayText(botText);
    } catch (err) {
      const botMessage = {
        id: (Date.now() + 1).toString(),
        type: 'bot',
        text: `Sorry, I couldn't fetch your account balances right now.\n\nError details: ${err?.message || 'Unknown error'}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMessage]);
      speakBotReply(botMessage.text);
      setDisplayText('Failed to load accounts.');
    }
  };

  const handleTransactionsQuickAction = async () => {
    const userMessage = {
      id: Date.now().toString(),
      type: 'user',
      text: "📜 Transactions",
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMessage]);
    setDisplayText('Fetching recent transactions...');

    try {
      const accRes = await getUserAccounts(userId, token);
      const accountsList = accRes.accounts || [];

      let botText = "";
      if (accountsList.length === 0) {
        botText = "No active accounts found for your profile.";
      } else {
        botText = "Here is your recent transactions details:\n\n";

        for (const acc of accountsList) {
          const type = (acc.type || 'Checking').toLowerCase();
          const capitalizedType = type.charAt(0).toUpperCase() + type.slice(1);
          const accNumber = acc.accountId || acc.id || '';
          const accHeader = `**${capitalizedType} Account (Number: ${accNumber})**`;

          let emoji = "💰";
          if (type.includes('credit')) emoji = "💳";
          else if (type.includes('savings')) emoji = "🏦";
          else if (type.includes('salary')) emoji = "💵";

          botText += `${emoji}  ${accHeader}\n`;

          try {
            const txRes = await getRecentTransactionsForAccount(acc.id, userId, token, 3);
            const list = txRes.transactions || [];

            if (list.length === 0) {
              botText += `*   No recent transactions found for this account.\n\n`;
            } else {
              list.forEach((tx) => {
                const txType = (tx.type || '').toLowerCase();
                const desc = tx.description || 'Transaction';
                const isCredit = txType === 'credit';
                const prefix = isCredit ? '+' : '-';
                const formattedAmt = formatINR(tx.amount || 0);

                let dateStr = "";
                try {
                  dateStr = new Date(tx.timestamp).toLocaleDateString('en-IN', {
                    month: 'short',
                    day: 'numeric',
                  });
                } catch {
                  dateStr = tx.timestamp || "";
                }

                const txnEmoji = isCredit ? "📈" : "📉";
                botText += `*   ${txnEmoji} ${desc} :  **${prefix}${formattedAmt}**  (${dateStr})\n`;
              });
              botText += `\n`;
            }
          } catch (txErr) {
            botText += `*   Failed to fetch transactions for this account.\n\n`;
          }
        }
      }

      const botMessage = {
        id: (Date.now() + 1).toString(),
        type: 'bot',
        text: botText,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMessage]);
      speakBotReply(botMessage.text);
      setDisplayText('Transactions loaded.');
    } catch (err) {
      const botMessage = {
        id: (Date.now() + 1).toString(),
        type: 'bot',
        text: `Sorry, I couldn't fetch your transactions right now.\n\nError details: ${err?.message || 'Unknown error'}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMessage]);
      speakBotReply(botMessage.text);
      setDisplayText('Failed to load transactions.');
    }
  };

  const handleDownloadPdf = (url) => {
    try {
      if (Platform.OS === 'web') {
        window.open(url, '_blank');
      } else {
        Linking.openURL(url);
      }
    } catch (err) {
      console.warn('Failed to download PDF:', err);
    }
  };

  const handleQuickAction = async (action) => {
    if (action.id === 'balance') {
      await handleCheckBalanceQuickAction();
    } else if (action.id === 'transactions') {
      await handleTransactionsQuickAction();
    } else {
      processCommand(action.message);
    }
  };

  const handleSend = () => {
    processCommand(inputText);
    setInputText('');
  };

  const handleMicrophonePress = () => {
    if (!isVoiceSessionActive) {
      if (setIsMicMuted) setIsMicMuted(false);
      setIsVoiceSessionActive(true);
    } else {
      setIsVoiceSessionActive(false);
    }
  };

  // Which language Finny listens for (and answers in). Tapping cycles through the
  // supported languages - the recogniser has to be told, it cannot detect it.
  const speechLangOptions = speechLanguageOptions || [{ code: 'en', label: 'English' }];
  const activeSpeechLang =
    speechLangOptions.find((l) => l.code === speechLanguage) || speechLangOptions[0];

  const handleCycleSpeechLanguage = () => {
    const index = speechLangOptions.findIndex((l) => l.code === activeSpeechLang.code);
    const next = speechLangOptions[(index + 1) % speechLangOptions.length];
    setSpeechLanguage(next.code);
    setDisplayText(`Speaking language: ${next.label}`);
  };

  const handleBack = () => {
    if (navigation?.canGoBack?.() && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation?.navigate?.('Home');
  };

  const handleNewConversation = () => {
    setMessages([
      {
        id: Date.now().toString(),
        type: 'bot',
        text: i18n.t('chat.welcome', { name: preferredName }),
        timestamp: new Date(),
      },
    ]);
    cancelPin();
    setInputText('');
    cancelSpeech();
    setIsVoiceSessionActive(false);
  };

  const handleInputKeyPress = (e) => {
    if (Platform.OS !== 'web') return;
    const key = e?.nativeEvent?.key;
    const shiftKey = e?.nativeEvent?.shiftKey;
    if (key === 'Enter' && !shiftKey) {
      e?.preventDefault?.();
      e?.nativeEvent?.preventDefault?.();
      handleSend();
    }
  };

  const handlePinKeyPress = (val) => {
    if (isProcessingPin) return;
    if (val === 'delete') {
      setPinDigits(prev => prev.slice(0, -1));
      return;
    }
    if (pinDigits.length >= 4) return;
    const newPin = pinDigits + val;
    setPinDigits(newPin);
    if (newPin.length === 4) {
      submitPin(newPin);
    }
  };

  const handlePinCancel = () => {
    cancelPin();
  };

  // --- Render ---

  // Check for auto-send text from global navigation

  useEffect(() => {
    if (route.params?.autoSendText) {
      const textToProcess = route.params.autoSendText;
      // Clear it so it doesn't loop if the screen re-renders
      navigation.setParams({ autoSendText: undefined });

      // Delay slightly to ensure UI is ready before sending
      setTimeout(() => {
        processCommand(textToProcess);
      }, 500);
    }
  }, [route.params?.autoSendText, navigation]);

  const renderMessage = ({ item }) => {
    const isBot = item.type === 'bot';
    return (
      <Animated.View
        style={[
          styles.messageContainer,
          isBot ? styles.botMessageContainer : styles.userMessageContainer,
        ]}
      >
        <View style={[styles.messageBubble, isBot ? styles.botBubble : styles.userBubble]}>
          {isBot ? (
            <View style={styles.botBubbleContent}>
              <View style={styles.botBubbleHeader}>
                <Image source={botSparkleIcon} style={styles.botSparkleIcon} resizeMode="contain" />
              </View>
              <MarkdownMessage text={item.text} textStyle={[styles.messageText, styles.botMessageText]} />
              {item.pdfUrl && (
                <TouchableOpacity
                  style={styles.downloadButton}
                  onPress={() => handleDownloadPdf(item.pdfUrl)}
                  activeOpacity={0.7}
                >
                  <LinearGradient
                    colors={['#6A52FC', '#429BFB']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.downloadButtonGradient}
                  >
                    <Ionicons name="document-text" size={16} color="#FFF" style={{ marginRight: 6 }} />
                    <Text style={styles.downloadButtonText}>Download Statement (PDF)</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <Text style={styles.messageText}>{item.text}</Text>
          )}
          <Text style={styles.timestamp}>
            {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </Animated.View>
    );
  };

  const renderTypingIndicator = () => {
    if (!isTyping) return null;
    return (
      <View style={[styles.messageContainer, styles.botMessageContainer]}>
        <View style={[styles.messageBubble, styles.botBubble, styles.typingBubble]}>
          <View style={styles.typingDots}>
            {[0, 1, 2].map((i) => (
              <Animated.View
                key={i}
                style={[
                  styles.typingDot,
                  {
                    opacity: typingAnimation.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
                    transform: [{ translateY: typingAnimation.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -5, 0] }) }],
                  },
                ]}
              />
            ))}
          </View>
        </View>
      </View>
    );
  };

  const isBotSpeaking = voicePhase === 'speaking';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(111, 60, 255, 0.92)', 'rgba(11, 8, 48, 0.98)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <Image
        pointerEvents="none"
        source={ladyAvatarBg}
        resizeMode="contain"
        style={styles.backgroundAvatar}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.78)', 'rgba(0,0,0,0.92)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <View style={styles.topControls}>
        <TooltipButton
          tooltip="Back"
          placement="bottom"
          buttonStyle={styles.backButton}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </TooltipButton>

        <TooltipButton
          tooltip={isSpeechEnabled ? 'Mute Voice' : 'Unmute Voice'}
          placement="bottom"
          buttonStyle={styles.speakerButton}
          onPress={() => {
            setIsSpeechEnabled((v) => {
              if (v) cancelSpeech();
              return !v;
            });
          }}
          accessibilityRole="button"
          accessibilityLabel={isSpeechEnabled ? 'Mute assistant voice' : 'Unmute assistant voice'}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons
            name={isSpeechEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
            size={20}
            color={colors.textPrimary}
          />
        </TooltipButton>

        <TooltipButton
          tooltip="New Conversation"
          placement="bottom"
          buttonStyle={[styles.speakerButton, { marginLeft: spacing.sm }]}
          onPress={handleNewConversation}
          accessibilityRole="button"
          accessibilityLabel="New Conversation"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="add" size={24} color={colors.textPrimary} />
        </TooltipButton>
      </View>

      <View style={styles.chatContainer}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.messagesWrapper}
          keyboardVerticalOffset={insets.top}
        >
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id}
            style={styles.messages}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
            ListFooterComponent={renderTypingIndicator}
          />

          {messages.length <= 2 && !pendingTx && (
            <View style={styles.quickActionsContainer}>
              <Text style={styles.quickActionsTitle}>{t('chat.quickActionsTitle')}</Text>
              <View style={styles.quickActions}>
                {quickActions.map((action) => (
                  <TouchableOpacity
                    key={action.id}
                    style={styles.quickActionButton}
                    onPress={() => handleQuickAction(action)}
                  >
                    <Text style={styles.quickActionText}>{action.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* ── Inline UPI PIN Keypad ── */}
          {pendingTx && (
            <View style={styles.pinContainer}>
              <LinearGradient
                colors={['rgba(17,24,60,0.97)', 'rgba(10,10,35,0.99)']}
                style={styles.pinGradientBg}
              >
                {/* Secure badge */}
                <View style={styles.pinSecureBadge}>
                  <Ionicons name="shield-checkmark" size={12} color="#00D9A5" />
                  <Text style={styles.pinSecureText}>SECURE PAYMENT</Text>
                </View>

                {isProcessingPin ? (
                  <View style={styles.pinLoadingBox}>
                    <Animated.View style={{ opacity: typingAnimation.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }}>
                      <Ionicons name="lock-closed" size={36} color="#8875FF" />
                    </Animated.View>
                    <Text style={styles.pinLoadingText}>Processing Secure Transaction...</Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.pinHeaderRow}>
                      <Text style={styles.pinTitle}>ENTER UPI PIN</Text>
                      <TouchableOpacity onPress={handlePinCancel} style={styles.pinCancelBtn}>
                        <Ionicons name="close-circle" size={22} color="rgba(255,255,255,0.45)" />
                      </TouchableOpacity>
                    </View>

                    {/* PIN dots */}
                    <View style={styles.pinDotsRow}>
                      {Array.from({ length: 4 }).map((_, idx) => {
                        const filled = pinDigits.length > idx;
                        const hasError = !!pinError;
                        return (
                          <Animated.View
                            key={idx}
                            style={[
                              styles.pinDot,
                              filled && styles.pinDotFilled,
                              hasError && styles.pinDotError,
                            ]}
                          />
                        );
                      })}
                    </View>

                    {pinError ? (
                      <Text style={styles.pinErrorText}>{pinError}</Text>
                    ) : (
                      <Text style={styles.pinHintText}>Enter 4-digit UPI PIN to authorize</Text>
                    )}

                    {/* Numeric keypad */}
                    <View style={styles.pinKeypad}>
                      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'delete']].map((row, rIdx) => (
                        <View key={rIdx} style={styles.pinKeyRow}>
                          {row.map((btn) => (
                            <TouchableOpacity
                              key={btn || 'blank'}
                              disabled={btn === ''}
                              style={[styles.pinKey, btn === '' && styles.pinKeyBlank]}
                              activeOpacity={0.65}
                              onPress={() => handlePinKeyPress(btn)}
                            >
                              <LinearGradient
                                colors={
                                  btn === 'delete'
                                    ? ['rgba(255,80,80,0.18)', 'rgba(255,80,80,0.08)']
                                    : btn === ''
                                      ? ['transparent', 'transparent']
                                      : ['rgba(255,255,255,0.09)', 'rgba(255,255,255,0.04)']
                                }
                                style={styles.pinKeyGradient}
                              >
                                {btn === 'delete' ? (
                                  <Ionicons name="backspace-outline" size={22} color="rgba(255,120,120,0.9)" />
                                ) : (
                                  <Text style={styles.pinKeyText}>{btn}</Text>
                                )}
                              </LinearGradient>
                            </TouchableOpacity>
                          ))}
                        </View>
                      ))}
                    </View>
                  </>
                )}
              </LinearGradient>
            </View>
          )}

          {!pendingTx && (
            <View style={styles.inputContainer}>
              <View style={styles.inputWrapper}>
                <TouchableOpacity
                  style={styles.microphoneButton}
                  onPress={handleMicrophonePress}
                  activeOpacity={0.7}
                >
                  <LinearGradient
                    colors={
                      isVoiceSessionActive && isListening
                        ? ['#FF3B30', '#FF6B6B']
                        : ['rgba(99, 62, 248, 0.8)', 'rgba(99, 62, 248, 0.6)']
                    }
                    style={styles.microphoneButtonGradient}
                  >
                    {isVoiceSessionActive && isListening && (
                      <Animated.View
                        style={[styles.recordingIndicator, { transform: [{ scale: pulseAnimation }] }]}
                      />
                    )}
                    <Ionicons
                      name={isVoiceSessionActive ? 'mic' : 'mic-outline'}
                      size={20}
                      color="#FFFFFF"
                    />
                  </LinearGradient>
                </TouchableOpacity>

                <TooltipButton
                  tooltip={`Speaking language: ${activeSpeechLang.label} (tap to change)`}
                  placement="top"
                  buttonStyle={styles.speechLangButton}
                  onPress={handleCycleSpeechLanguage}
                  accessibilityRole="button"
                  accessibilityLabel={`Speaking language ${activeSpeechLang.label}. Tap to change.`}
                >
                  <Text style={styles.speechLangText}>{activeSpeechLang.code.toUpperCase()}</Text>
                </TooltipButton>

                <TextInput
                  style={styles.input}
                  placeholder={
                    isVoiceSessionActive && isListening
                      ? `Listening in ${activeSpeechLang.label}...`
                      : isTyping
                        ? 'Finny is thinking...'
                        : isVoiceSessionActive
                          ? 'Voice mode active... tap mic to stop'
                          : t('chat.inputPlaceholder')
                  }
                  placeholderTextColor={colors.textMuted}
                  value={inputText}
                  onChangeText={setInputText}
                  onKeyPress={handleInputKeyPress}
                  onSubmitEditing={handleSend}
                  returnKeyType="send"
                  multiline={false}
                  blurOnSubmit={false}
                  maxLength={500}
                  editable={true}
                />

                <TouchableOpacity
                  style={[styles.sendButton, inputText.trim() && styles.sendButtonActive]}
                  onPress={handleSend}
                  disabled={!inputText.trim()}
                >
                  <LinearGradient
                    colors={inputText.trim() ? gradients.welcome : ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.10)']}
                    style={styles.sendButtonGradient}
                  >
                    <Ionicons
                      name="send"
                      size={20}
                      color={inputText.trim() ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.55)'}
                    />
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      </View>
    </SafeAreaView>
  );
};

const getStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  topControls: {
    position: 'absolute', top: spacing.md, left: spacing.md,
    flexDirection: 'row', alignItems: 'center', zIndex: 100, elevation: 100,
  },
  backgroundAvatar: {
    ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 0.98,
  },
  backButton: {
    width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center',
    marginRight: spacing.sm, backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderWidth: 1, borderColor: colors.borderLight,
    ...Platform.select({ web: { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } }),
  },
  speakerButton: {
    width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)', borderWidth: 1, borderColor: colors.borderLight,
    ...Platform.select({ web: { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } }),
  },
  chatContainer: { flex: 1 },
  messagesWrapper: { flex: 1 },
  messages: { flex: 1 },
  messagesList: {
    paddingHorizontal: spacing.md, paddingTop: spacing.lg + 56, paddingBottom: spacing.lg,
  },
  messageContainer: {
    flexDirection: 'row', width: '100%', maxWidth: '100%',
    marginBottom: spacing.md, alignItems: 'flex-end',
  },
  botMessageContainer: { justifyContent: 'flex-start' },
  userMessageContainer: { justifyContent: 'flex-end' },
  botBubbleContent: {
    flexDirection: 'column', alignItems: 'flex-start',
    width: '100%', minWidth: 0, flexShrink: 1,
  },
  botBubbleHeader: { flexDirection: 'row', marginBottom: 6, maxWidth: '100%' },
  botSparkleIcon: { width: 18, height: 18 },
  messageBubble: {
    width: 'auto', maxWidth: '75%', minWidth: 0, flexShrink: 1,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, borderRadius: borderRadius.lg,
  },
  botBubble: {
    backgroundColor: 'rgba(17, 29, 49, 0.32)',
    borderWidth: 1, borderColor: 'rgba(12, 202, 255, 0.55)',
    borderBottomLeftRadius: borderRadius.lg,
    ...Platform.select({
      ios: { shadowColor: 'rgba(12, 202, 255, 1)', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.14, shadowRadius: 18 },
      android: { elevation: 6 },
      web: { boxShadow: '0 10px 22px rgba(0,0,0,0.28)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' },
    }),
  },
  userBubble: {
    backgroundColor: 'rgba(17, 29, 49, 0.26)',
    borderWidth: 1, borderColor: colors.borderLight,
    borderBottomRightRadius: borderRadius.lg, marginLeft: 'auto',
    ...Platform.select({
      web: { boxShadow: '0 10px 22px rgba(0,0,0,0.22)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' },
    }),
  },
  messageText: {
    fontSize: 15, flexShrink: 1, minWidth: 0,
    ...Platform.select({ android: { lineHeight: undefined }, default: { lineHeight: 22 } }),
    color: colors.textPrimary,
  },
  botMessageText: { width: '100%', color: colors.textPrimary },
  timestamp: { fontSize: 11, color: 'rgba(255,255,255,0.75)', marginTop: spacing.xs, alignSelf: 'flex-end' },
  typingBubble: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  typingDots: { flexDirection: 'row', alignItems: 'center' },
  typingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.secondaryLight, marginHorizontal: 3 },
  quickActionsContainer: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  quickActionsTitle: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing.sm },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickActionButton: {
    backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.border,
  },
  quickActionText: { fontSize: 14, color: colors.textPrimary },
  inputContainer: {
    paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm,
    borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.10)',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    ...Platform.select({ web: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } }),
  },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(17, 29, 49, 0.38)', borderRadius: borderRadius.xl,
    borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingLeft: spacing.md, paddingRight: spacing.xs, paddingVertical: spacing.xs,
    ...Platform.select({ web: { backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)' } }),
  },
  input: { flex: 1, minWidth: 0, fontSize: 16, color: colors.textPrimary, minHeight: 44, paddingVertical: spacing.sm },
  sendButton: { marginLeft: spacing.sm },
  sendButtonGradient: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  sendButtonActive: { ...shadows.glow },
  speechLangButton: {
    marginRight: spacing.sm,
    minWidth: 36, height: 28, borderRadius: 14,
    paddingHorizontal: spacing.xs,
    justifyContent: 'center', alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(99, 62, 248, 0.28)',
    borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.18)',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  speechLangText: {
    fontSize: 11, fontWeight: '700', letterSpacing: 0.5, color: colors.textPrimary,
  },
  microphoneButton: {
    marginRight: spacing.sm,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  microphoneButtonGradient: {
    width: 40, height: 40, borderRadius: 20,
    justifyContent: 'center', alignItems: 'center', position: 'relative',
  },
  recordingIndicator: {
    position: 'absolute', top: 2, right: 2,
    width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF3B30',
  },
  errorText: { fontSize: 11, color: '#FF6B6B', marginTop: spacing.xs, textAlign: 'center' },

  // ── Inline UPI PIN Keypad Styles ──
  pinContainer: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(136, 117, 255, 0.35)',
    ...Platform.select({
      ios: { shadowColor: '#8875FF', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 20 },
      android: { elevation: 8 },
      web: { boxShadow: '0 8px 32px rgba(136,117,255,0.25)' },
    }),
  },
  pinGradientBg: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  pinSecureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(0,217,165,0.12)',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    marginBottom: spacing.md,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(0,217,165,0.25)',
  },
  pinSecureText: {
    fontSize: 9,
    color: '#00D9A5',
    letterSpacing: 1.2,
    fontWeight: '700',
  },
  pinLoadingBox: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  pinLoadingText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.65)',
    marginTop: spacing.sm,
  },
  pinHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  pinTitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 2,
    fontWeight: '700',
  },
  pinCancelBtn: {
    padding: 2,
  },
  pinDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    marginVertical: spacing.md,
  },
  pinDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'transparent',
  },
  pinDotFilled: {
    backgroundColor: '#8875FF',
    borderColor: '#8875FF',
  },
  pinDotError: {
    borderColor: '#FF6B6B',
  },
  pinErrorText: {
    fontSize: 12,
    color: '#FF6B6B',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  pinHintText: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  pinKeypad: {
    marginTop: spacing.sm,
    gap: spacing.xs,
  },
  pinKeyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  pinKey: {
    width: 70,
    height: 52,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  pinKeyBlank: {
    borderColor: 'transparent',
    backgroundColor: 'transparent',
  },
  pinKeyGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pinKeyText: {
    fontSize: 20,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '600',
  },
  downloadButton: {
    marginTop: spacing.sm,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 240,
    ...shadows.glow,
  },
  downloadButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  downloadButtonText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
});

export default ChatScreen;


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
