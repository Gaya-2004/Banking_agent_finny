import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Animated,
  ActivityIndicator,
  Platform,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useVoice } from '../context/VoiceContext';
import { colors, spacing, borderRadius } from '../theme/colors';

/**
 * A status-only strip: it reports what Finny is hearing or saying and hosts the UPI
 * PIN keypad. The voice and microphone switches live in GlobalControls (right edge)
 * so there is exactly one place to toggle each. With nothing to report it renders
 * nothing at all.
 */
export default function TopInteractionBar() {
  const insets = useSafeAreaInsets();
  const {
    voicePhase,
    displayText,
    pendingTx,
    pinDigits,
    setPinDigits,
    pinError,
    isProcessingPin,
    submitPin,
    cancelPin,
    currentScreen,
    navigateTo,
  } = useVoice();

  const pinInputRef = useRef(null);

  // Animations
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const waveAnim = useRef(new Animated.Value(0)).current;

  // Pulse animation for Listening state
  useEffect(() => {
    let anim;
    if (voicePhase === 'listening') {
      anim = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.25, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      );
      anim.start();
    } else {
      pulseAnim.setValue(1);
    }
    return () => anim?.stop();
  }, [voicePhase]);

  // Shimmer animation for Processing / Calling-API state
  useEffect(() => {
    let anim;
    if (voicePhase === 'processing' || voicePhase === 'calling_api') {
      anim = Animated.loop(
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1200,
          easing: Easing.linear,
          useNativeDriver: false, // gradient translation cannot use native driver
        })
      );
      anim.start();
    } else {
      shimmerAnim.setValue(0);
    }
    return () => anim?.stop();
  }, [voicePhase]);

  // Wave/Bouncing animation for Speaking state
  useEffect(() => {
    let anim;
    if (voicePhase === 'speaking') {
      anim = Animated.loop(
        Animated.sequence([
          Animated.timing(waveAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(waveAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
        ])
      );
      anim.start();
    } else {
      waveAnim.setValue(0);
    }
    return () => anim?.stop();
  }, [voicePhase]);

  // Auto focus secure PIN input when transaction becomes pending
  useEffect(() => {
    if (pendingTx) {
      setTimeout(() => pinInputRef.current?.focus(), 200);
    }
  }, [pendingTx]);

  const handlePinTextChange = (text) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, 4);
    setPinDigits(cleaned);
    if (cleaned.length === 4) {
      submitPin(cleaned);
    }
  };

  // Screen guards live below every hook so the hook order stays stable across renders.
  // Voice is disabled during auth, and ChatScreen carries its own composer.
  if (
    currentScreen === 'Chat' ||
    currentScreen === 'Login' ||
    currentScreen === 'Register' ||
    currentScreen === 'LegacyLogin' ||
    currentScreen === 'LegacyRegister' ||
    currentScreen === 'SessionTimeout'
  ) {
    return null;
  }

  // Nothing to report means nothing on screen - no placeholder, no empty pill.
  if (!pendingTx && !displayText) {
    return null;
  }

  // Determine border/shadow color depending on voiceState
  const getPhaseStyles = () => {
    switch (voicePhase) {
      case 'listening':
        return {
          borderColor: 'rgba(255, 107, 107, 0.4)',
          glowColor: 'rgba(255, 107, 107, 0.15)',
        };
      case 'processing':
        return {
          borderColor: 'rgba(143, 85, 255, 0.4)',
          glowColor: 'rgba(143, 85, 255, 0.15)',
        };
      case 'speaking':
        return {
          borderColor: 'rgba(66, 155, 251, 0.4)',
          glowColor: 'rgba(66, 155, 251, 0.15)',
        };
      case 'calling_api':
        return {
          borderColor: 'rgba(251, 191, 36, 0.4)',
          glowColor: 'rgba(251, 191, 36, 0.15)',
        };
      default:
        return {
          borderColor: 'rgba(255, 255, 255, 0.1)',
          glowColor: 'transparent',
        };
    }
  };

  const phaseConfig = getPhaseStyles();

  // Shimmer offset mapping
  const shimmerTranslateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-150, 300],
  });

  return (
    <View
      style={[
        styles.outerContainer,
        { top: Platform.OS === 'web' ? 12 : Math.max(10, insets.top) },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.barContainer,
          {
            borderColor: phaseConfig.borderColor,
            shadowColor: phaseConfig.glowColor !== 'transparent' ? phaseConfig.glowColor : '#000',
            shadowOpacity: phaseConfig.glowColor !== 'transparent' ? 0.8 : 0.15,
            shadowRadius: phaseConfig.glowColor !== 'transparent' ? 12 : 6,
          },
        ]}
      >
        {/* State Icon Indicator */}
        <View style={styles.indicatorWrapper}>
          {voicePhase === 'listening' ? (
            <Animated.View style={[styles.pulseDot, { transform: [{ scale: pulseAnim }] }]} />
          ) : voicePhase === 'speaking' ? (
            <Animated.View style={[styles.speakingIndicator, { opacity: waveAnim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }]}>
              <Ionicons name="volume-medium" size={18} color="#429BFB" />
            </Animated.View>
          ) : voicePhase === 'processing' ? (
            <Ionicons name="sparkles" size={16} color="#8F55FF" />
          ) : voicePhase === 'calling_api' ? (
            <ActivityIndicator size="small" color="#FBB024" />
          ) : (
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.textSecondary} />
          )}
        </View>

        {/* Center interaction area */}
        <View style={styles.textContainer}>
          {pendingTx ? (
            // Secure PIN Input field
            <View style={styles.pinInputWrapper}>
              <Text style={styles.pinLabel}>UPI PIN (1234):</Text>
              <View style={styles.dotsRow}>
                {Array.from({ length: 4 }).map((_, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.dotItem,
                      pinDigits.length > idx && styles.dotItemFilled,
                      !!pinError && styles.dotItemError,
                    ]}
                  />
                ))}
              </View>
              <TextInput
                ref={pinInputRef}
                style={styles.hiddenPinInput}
                keyboardType="numeric"
                maxLength={4}
                value={pinDigits}
                onChangeText={handlePinTextChange}
                secureTextEntry
                editable={!isProcessingPin}
              />
              <TouchableOpacity onPress={cancelPin} style={styles.pinCancelBtn}>
                <Ionicons name="close" size={16} color={colors.error} />
              </TouchableOpacity>
            </View>
          ) : (
            // Live transcript / bot response text (tap to open the full Chat screen)
            <TouchableOpacity
              activeOpacity={0.7}
              style={{ flex: 1, justifyContent: 'center' }}
              onPress={() => navigateTo('Chat')}
            >
              <Text
                style={[
                  styles.displayText,
                  voicePhase === 'listening' && styles.displayTextListening,
                  voicePhase === 'processing' && styles.displayTextProcessing,
                  voicePhase === 'calling_api' && styles.displayTextCallingApi,
                ]}
                numberOfLines={2}
                ellipsizeMode="tail"
              >
                {displayText}
              </Text>
            </TouchableOpacity>
          )}

          {/* Indeterminate shimmer loader for processing / calling-api states */}
          {(voicePhase === 'processing' || voicePhase === 'calling_api') && (
            <View style={styles.shimmerTrack}>
              <Animated.View
                style={[
                  styles.shimmerBar,
                  { transform: [{ translateX: shimmerTranslateX }] },
                ]}
              />
            </View>
          )}
        </View>
      </View>
      {/* Tiny PIN error bubble right below the bar */}
      {!!pinError && pendingTx && (
        <View style={styles.pinErrorBubble}>
          <Text style={styles.pinErrorText}>{pinError}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 99999,
    alignItems: 'center',
  },
  barContainer: {
    width: '100%',
    maxWidth: 500, // keep it neat on tablets/web
    height: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm + 2,
    backgroundColor: 'rgba(17, 29, 49, 0.85)',
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 10,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.24)',
      },
    }),
  },
  indicatorWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF3B30',
  },
  speakingIndicator: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    position: 'relative',
  },
  displayText: {
    fontSize: 14,
    color: colors.textPrimary,
    fontFamily: 'Poppins-Medium',
  },
  displayTextListening: {
    color: '#FFD3B6',
    fontStyle: 'italic',
  },
  displayTextProcessing: {
    color: colors.textSecondary,
  },
  displayTextCallingApi: {
    color: '#FBB024',
  },
  shimmerTrack: {
    position: 'absolute',
    bottom: 0,
    left: spacing.sm,
    right: spacing.sm,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 1,
    overflow: 'hidden',
  },
  shimmerBar: {
    width: 80,
    height: '100%',
    backgroundColor: '#8F55FF',
    borderRadius: 1,
  },
  // PIN Styles
  pinInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  pinLabel: {
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
    color: 'rgba(255, 255, 255, 0.9)',
    letterSpacing: 0.5,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  dotItem: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    backgroundColor: 'transparent',
  },
  dotItemFilled: {
    backgroundColor: '#8875FF',
    borderColor: '#8875FF',
  },
  dotItemError: {
    borderColor: colors.error,
  },
  hiddenPinInput: {
    position: 'absolute',
    opacity: 0,
    width: '100%',
    height: '100%',
    zIndex: 10,
  },
  pinCancelBtn: {
    marginLeft: 'auto',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pinErrorBubble: {
    marginTop: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: 'rgba(255, 107, 107, 0.15)',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.3)',
    maxWidth: '90%',
  },
  pinErrorText: {
    fontSize: 11,
    fontFamily: 'Poppins-Medium',
    color: colors.error,
    textAlign: 'center',
  },
});
