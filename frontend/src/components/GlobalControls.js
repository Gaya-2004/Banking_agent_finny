import React from 'react';
import { View, TouchableOpacity, StyleSheet, Animated, PanResponder } from 'react-native';
import { useRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useUser } from '../context/UserContext';
import { useVoice } from '../context/VoiceContext';
import { colors, gradients } from '../theme/colors';

export default function GlobalControls() {
    const { isMuted, setIsMuted, isMicMuted, setIsMicMuted, isTouchEnabled, setIsTouchEnabled } = useUser();
    const { isSpeechEnabled, setIsSpeechEnabled, isVoiceSessionActive, setIsVoiceSessionActive } = useVoice();

    // Speaker and mic each used to have a second switch in the top bar wired to a
    // different flag, so the two could disagree. These are now the only switches,
    // and each one drives both flags it stands for.
    //   speaker -> isMuted (screen narration) + isSpeechEnabled (Finny's replies)
    //   mic     -> isMicMuted (hard mute) + isVoiceSessionActive (listening session)
    const isVoiceOn = !isMuted && isSpeechEnabled;
    const isListeningOn = !isMicMuted && isVoiceSessionActive;

    const toggleVoice = () => {
        const next = !isVoiceOn;
        setIsMuted(!next);
        setIsSpeechEnabled(next);
    };

    const toggleListening = () => {
        const next = !isListeningOn;
        setIsMicMuted(!next);
        setIsVoiceSessionActive(next);
    };

    const pan = useRef(new Animated.ValueXY()).current;
    
    const panResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (e, gestureState) => {
                // Differentiate drag from a simple button tap
                return Math.abs(gestureState.dx) > 5 || Math.abs(gestureState.dy) > 5;
            },
            onPanResponderGrant: () => {
                pan.setOffset({
                    x: pan.x._value,
                    y: pan.y._value
                });
                pan.setValue({ x: 0, y: 0 });
            },
            onPanResponderMove: Animated.event(
                [null, { dx: pan.x, dy: pan.y }],
                { useNativeDriver: false }
            ),
            onPanResponderRelease: () => {
                pan.flattenOffset();
            }
        })
    ).current;

    return (
        <Animated.View 
            style={[styles.container, { transform: [{ translateX: pan.x }, { translateY: pan.y }] }]}
            {...panResponder.panHandlers}
        >
            <TouchableOpacity
                onPress={toggleVoice}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={isVoiceOn ? "Mute Finny's voice" : "Unmute Finny's voice"}
            >
                <LinearGradient
                    colors={isVoiceOn ? gradients.secondary : [colors.error, colors.error]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.button}
                >
                    <Ionicons name={isVoiceOn ? 'volume-high' : 'volume-mute'} size={20} color="#FFF" />
                </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
                onPress={toggleListening}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={isListeningOn ? 'Stop listening' : 'Start listening'}
            >
                <LinearGradient
                    colors={isListeningOn ? gradients.secondary : [colors.error, colors.error]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.button}
                >
                    <Ionicons name={isListeningOn ? 'mic' : 'mic-off'} size={20} color="#FFF" />
                </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity 
                onPress={() => setIsTouchEnabled(!isTouchEnabled)}
                activeOpacity={0.8}
            >
                <LinearGradient
                    colors={isTouchEnabled ? gradients.secondary : [colors.error, colors.error]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.button}
                >
                    <Ionicons name={isTouchEnabled ? 'hand-left' : 'hand-left-outline'} size={20} color="#FFF" />
                </LinearGradient>
            </TouchableOpacity>
        </Animated.View>
    );
}

const getStyles = () => StyleSheet.create({
    container: {
        position: 'absolute',
        right: 16,
        top: '35%',
        backgroundColor: colors.surfaceLight,
        borderRadius: 30,
        padding: 8,
        gap: 12,
        zIndex: 99999,
        elevation: 10,
        borderWidth: 1,
        borderColor: colors.borderLight,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    button: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    }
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
