import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Animated,
  PanResponder,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useUser } from '../context/UserContext';
import { useVoice } from '../context/VoiceContext';
import { colors, gradients } from '../theme/colors';

export default function GlobalControls() {
  const { isMuted, setIsMuted, isMicMuted, setIsMicMuted, isTouchEnabled, setIsTouchEnabled } = useUser();
  const { isSpeechEnabled, setIsSpeechEnabled, isVoiceSessionActive, setIsVoiceSessionActive } = useVoice();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const isVoiceOn = !isMuted && isSpeechEnabled;
  const isListeningOn = !isMicMuted && isVoiceSessionActive;

  const [isExpanded, setIsExpanded] = useState(false);
  const [dockSide, setDockSide] = useState('right'); // 'left' or 'right'

  const initialX = windowWidth - 64;
  const initialY = windowHeight * 0.35;

  const pan = useRef(new Animated.ValueXY({ x: initialX, y: initialY })).current;
  const currentPos = useRef({ x: initialX, y: initialY });
  const dockAnim = useRef(new Animated.Value(0)).current; // 0 = active, 1 = docked/partially hidden
  const timerRef = useRef(null);

  useEffect(() => {
    const listenerId = pan.addListener((value) => {
      currentPos.current = value;
    });
    return () => pan.removeListener(listenerId);
  }, [pan]);

  const wakeUpAndResetTimer = () => {
    // 1. Restore to 100% opacity and full edge position
    Animated.timing(dockAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();

    // 2. Reset inactivity timer
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    // 3. Set 3-second timer to collapse menu & dock partially into screen edge
    timerRef.current = setTimeout(() => {
      setIsExpanded(false);
      Animated.timing(dockAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: false,
      }).start();
    }, 3000);
  };

  useEffect(() => {
    wakeUpAndResetTimer();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const toggleVoice = () => {
    wakeUpAndResetTimer();
    const next = !isVoiceOn;
    setIsMuted(!next);
    setIsSpeechEnabled(next);
  };

  const toggleListening = () => {
    wakeUpAndResetTimer();
    const next = !isListeningOn;
    setIsMicMuted(!next);
    setIsVoiceSessionActive(next);
  };

  const toggleTouch = () => {
    wakeUpAndResetTimer();
    setIsTouchEnabled(!isTouchEnabled);
  };

  const handleMainButtonPress = () => {
    wakeUpAndResetTimer();
    setIsExpanded((prev) => !prev);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (e, gestureState) => {
        return Math.abs(gestureState.dx) > 6 || Math.abs(gestureState.dy) > 6;
      },
      onPanResponderGrant: () => {
        wakeUpAndResetTimer();
        pan.setOffset({
          x: currentPos.current.x,
          y: currentPos.current.y,
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event(
        [null, { dx: pan.x, dy: pan.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: (e, gestureState) => {
        pan.flattenOffset();
        const curX = currentPos.current.x;
        const curY = currentPos.current.y;

        const isLeft = curX + 26 < windowWidth / 2;
        const targetX = isLeft ? 12 : windowWidth - 64;
        const targetY = Math.max(60, Math.min(windowHeight - 220, curY));

        setDockSide(isLeft ? 'left' : 'right');

        Animated.spring(pan, {
          toValue: { x: targetX, y: targetY },
          useNativeDriver: false,
          friction: 7,
          tension: 40,
        }).start();

        wakeUpAndResetTimer();
      },
    })
  ).current;

  // Interpolate docking offset and opacity when idle after 3s
  const dockTranslateX = dockAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dockSide === 'right' ? 36 : -36],
  });

  const dockOpacity = dockAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.45],
  });

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [
            { translateX: Animated.add(pan.x, dockTranslateX) },
            { translateY: pan.y },
          ],
          opacity: dockOpacity,
        },
      ]}
      {...panResponder.panHandlers}
    >
      {/* Settings Main Toggle Button */}
      <TouchableOpacity
        onPress={handleMainButtonPress}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Toggle Settings Controls"
        style={styles.mainBtnWrapper}
      >
        <LinearGradient
          colors={isExpanded ? gradients.primary : ['#6F6CF2', '#429BFB']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.mainButton}
        >
          <Ionicons
            name={isExpanded ? 'close' : 'settings'}
            size={22}
            color="#FFFFFF"
          />
        </LinearGradient>
      </TouchableOpacity>

      {/* Expanded Controls Menu */}
      {isExpanded && (
        <View style={styles.expandedMenu}>
          {/* Speaker Button */}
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

          {/* Mic Button */}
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

          {/* Hand Gesture Button */}
          <TouchableOpacity
            onPress={toggleTouch}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={isTouchEnabled ? 'Disable Gesture Touch' : 'Enable Gesture Touch'}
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
        </View>
      )}
    </Animated.View>
  );
}

const getStyles = () => StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: colors.surfaceLight || '#111827',
    borderRadius: 28,
    padding: 6,
    alignItems: 'center',
    zIndex: 99999,
    elevation: 10,
    borderWidth: 1,
    borderColor: colors.borderLight || 'rgba(255,255,255,0.15)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  mainBtnWrapper: {
    padding: 2,
  },
  mainButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  expandedMenu: {
    marginTop: 8,
    gap: 10,
    alignItems: 'center',
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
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
