import React from 'react';
import { TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { colors } from '../theme/colors';

const MuteButton = ({ style }) => {
  const { isMuted, setIsMuted } = useUser();

  const toggleMute = () => {
    setIsMuted(!isMuted);
    
    // If we're on web, cancel any ongoing speech when muting
    if (!isMuted && Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
    } else if (!isMuted && Platform.OS !== 'web') {
        try {
            require('expo-speech').stop();
        } catch (_) {}
    }
  };

  return (
    <TouchableOpacity 
      style={[styles.button, style]} 
      onPress={toggleMute}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={isMuted ? 'Unmute voice' : 'Mute voice'}
    >
      <Ionicons 
        name={isMuted ? 'volume-mute' : 'volume-high'} 
        size={22} 
        color={colors.textPrimary} 
      />
    </TouchableOpacity>
  );
};

const getStyles = () => StyleSheet.create({
  button: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default MuteButton;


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
