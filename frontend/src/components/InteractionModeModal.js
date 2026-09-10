// Finny Banking - Interaction Mode Modal
// Shown after login. Finny speaks the prompt; user picks Touch or Voice mode.
import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Modal,
    Platform,
    Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors, gradients, borderRadius, spacing } from '../theme/colors';
import { speakOnce, stopSpeaking } from '../utils/finnyVoice';

const PROMPT_TEXT =
    "Hi I'm Finny, a banking agent. How can I help you? Do you want to login? You can choose to talk, or click touch screen to enable.";

// Finny's voice (female, matching her avatar) is chosen centrally in utils/finnyVoice.
function speakText(text, onEnd) {
    speakOnce(text, { rate: 0.92, pitch: 1.08, onDone: onEnd });
}

function stopSpeech() {
    stopSpeaking();
}

export default function InteractionModeModal({ visible, onSelect }) {
    const slideAnim = useRef(new Animated.Value(300)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            Animated.parallel([
                Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 60, friction: 10 }),
                Animated.timing(opacityAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
            ]).start();
            // Speak after a short delay so slide animation plays first
            const timer = setTimeout(() => speakText(PROMPT_TEXT), 500);
            return () => clearTimeout(timer);
        } else {
            slideAnim.setValue(300);
            opacityAnim.setValue(0);
            stopSpeech();
        }
    }, [visible]);

    const handleSelect = (mode) => {
        stopSpeech();
        onSelect(mode);
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
        >
            <Animated.View style={[styles.overlay, { opacity: opacityAnim }]}>
                <Animated.View style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]}>
                    {/* Header */}
                    <LinearGradient
                        colors={gradients.primary}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.iconRing}
                    >
                        <Ionicons name="chatbubble-ellipses" size={26} color="#fff" />
                    </LinearGradient>

                    <Text style={styles.title}>How would you like to respond?</Text>
                    <Text style={styles.subtitle}>
                        I'll speak to you either way — just choose how you reply to me.
                    </Text>

                    {/* Touch Mode Option */}
                    <TouchableOpacity
                        activeOpacity={0.85}
                        style={styles.optionCard}
                        onPress={() => handleSelect('touch')}
                    >
                        <LinearGradient
                            colors={['rgba(99,62,248,0.18)', 'rgba(99,62,248,0.08)']}
                            style={styles.optionGradient}
                        >
                            <View style={styles.optionIconWrap}>
                                <Ionicons name="hand-left-outline" size={28} color={colors.primary} />
                            </View>
                            <View style={styles.optionText}>
                                <Text style={styles.optionTitle}>Touch Screen</Text>
                                <Text style={styles.optionDesc}>
                                    Tap options I show you. I'll read every screen aloud — no typing needed.
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.primary} />
                        </LinearGradient>
                    </TouchableOpacity>

                    {/* Voice Mode Option */}
                    <TouchableOpacity
                        activeOpacity={0.85}
                        style={styles.optionCard}
                        onPress={() => handleSelect('voice')}
                    >
                        <LinearGradient
                            colors={['rgba(0,198,162,0.18)', 'rgba(0,198,162,0.08)']}
                            style={styles.optionGradient}
                        >
                            <View style={[styles.optionIconWrap, styles.optionIconVoice]}>
                                <Ionicons name="mic-outline" size={28} color="#00C6A2" />
                            </View>
                            <View style={styles.optionText}>
                                <Text style={[styles.optionTitle, styles.optionTitleVoice]}>Voice</Text>
                                <Text style={styles.optionDesc}>
                                    Speak your answers. Completely hands-free — no screen tapping required.
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color="#00C6A2" />
                        </LinearGradient>
                    </TouchableOpacity>
                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

const getStyles = () => StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.72)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: '#0D1128',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 28,
        paddingBottom: 40,
        paddingHorizontal: 24,
        borderTopWidth: 1,
        borderColor: 'rgba(99,62,248,0.25)',
        alignItems: 'center',
    },
    iconRing: {
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontFamily: 'Poppins-SemiBold',
        color: colors.textPrimary,
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 13,
        color: colors.textSecondary,
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 24,
    },
    optionCard: {
        width: '100%',
        borderRadius: borderRadius.xl,
        overflow: 'hidden',
        marginBottom: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.10)',
    },
    optionGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 18,
        gap: 14,
    },
    optionIconWrap: {
        width: 52,
        height: 52,
        borderRadius: 14,
        backgroundColor: 'rgba(99,62,248,0.20)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    optionIconVoice: {
        backgroundColor: 'rgba(0,198,162,0.20)',
    },
    optionText: {
        flex: 1,
    },
    optionTitle: {
        fontSize: 16,
        fontFamily: 'Poppins-SemiBold',
        color: colors.textPrimary,
        marginBottom: 3,
    },
    optionTitleVoice: {
        color: colors.textPrimary,
    },
    optionDesc: {
        fontSize: 12,
        color: colors.textSecondary,
        lineHeight: 18,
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
