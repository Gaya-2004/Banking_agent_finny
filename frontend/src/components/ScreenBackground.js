import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '../theme/colors';

/**
 * Shared background wrapper to keep the same dynamic glow aesthetic across screens.
 * Extracted from HomeScreen so we can reuse it (Budget, etc).
 */
export default function ScreenBackground({ children, edges = ['top'] }) {
  const isDark = global.isDarkMode;

  return (
    <SafeAreaView style={styles.container} edges={edges}>
      {/* Figma-style background glow (top-right blurred ellipse) */}
      <View style={styles.bgLayer} pointerEvents="none">
        <LinearGradient
          colors={[colors.background, colors.background]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />

        {isDark ? (
          // Dark Theme ambient glow
          Platform.OS === 'web' ? (
            <>
              <View style={styles.blueGlowWeb} />
              {/* Mid blue-dark band */}
              <LinearGradient
                colors={[
                  'rgba(3, 4, 15, 0)',
                  'rgba(0, 123, 255, 0.10)',
                  'rgba(3, 4, 15, 0.78)',
                ]}
                locations={[0, 0.35, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.midShade}
              />
              {/* Lower shade band */}
              <LinearGradient
                colors={[
                  'rgba(3, 4, 15, 0)',
                  'rgba(0, 123, 255, 0.06)',
                  'rgba(3, 4, 15, 0.85)',
                ]}
                locations={[0, 0.35, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.lowerShade}
              />
            </>
          ) : (
            <>
              {/* Native fallback: large soft gradients positioned offscreen */}
              <LinearGradient
                colors={['rgba(0, 123, 255, 0.14)', 'rgba(0, 123, 255, 0)']}
                start={{ x: 0.35, y: 0.35 }}
                end={{ x: 1, y: 1 }}
                style={styles.blueGlow}
              />
              <LinearGradient
                colors={['rgba(0, 123, 255, 0.07)', 'rgba(0, 123, 255, 0)']}
                start={{ x: 0.45, y: 0.35 }}
                end={{ x: 1, y: 1 }}
                style={styles.blueGlowSoft}
              />
              {/* Mid darkening overlay */}
              <LinearGradient
                colors={[
                  'rgba(3, 4, 15, 0)',
                  'rgba(3, 4, 15, 0.55)',
                  'rgba(3, 4, 15, 0)',
                ]}
                locations={[0, 0.55, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.midVignette}
              />

              {/* Mid-screen glow */}
              <LinearGradient
                colors={['rgba(0, 123, 255, 0.18)', 'rgba(0, 123, 255, 0)']}
                start={{ x: 0.15, y: 0.35 }}
                end={{ x: 0.85, y: 0.95 }}
                style={styles.blueGlowMid}
              />
              <LinearGradient
                colors={['rgba(0, 123, 255, 0.10)', 'rgba(0, 123, 255, 0)']}
                start={{ x: 0.20, y: 0.40 }}
                end={{ x: 0.90, y: 1 }}
                style={styles.blueGlowMidSoft}
              />

              {/* Mid blue-dark band */}
              <LinearGradient
                colors={[
                  'rgba(3, 4, 15, 0)',
                  'rgba(0, 123, 255, 0.10)',
                  'rgba(3, 4, 15, 0.78)',
                ]}
                locations={[0, 0.35, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.midShade}
              />

              {/* Local dark pocket */}
              <LinearGradient
                colors={[
                  'rgba(3, 4, 15, 0)',
                  'rgba(3, 4, 15, 0.72)',
                  'rgba(3, 4, 15, 0)',
                ]}
                locations={[0, 0.5, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.financePocket}
              />

              {/* Lower shade band */}
              <LinearGradient
                colors={[
                  'rgba(3, 4, 15, 0)',
                  'rgba(0, 123, 255, 0.06)',
                  'rgba(3, 4, 15, 0.88)',
                ]}
                locations={[0, 0.35, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.lowerShade}
              />
            </>
          )
        ) : (
          // Light Theme premium ambient glow (soft sky blue gradients)
          <>
            <LinearGradient
              colors={['rgba(166, 203, 255, 0.28)', 'rgba(245, 248, 252, 0)']}
              start={{ x: 0.35, y: 0.35 }}
              end={{ x: 1, y: 1 }}
              style={styles.blueGlow}
            />
            <LinearGradient
              colors={['rgba(166, 203, 255, 0.12)', 'rgba(245, 248, 252, 0)']}
              start={{ x: 0.15, y: 0.35 }}
              end={{ x: 0.85, y: 0.95 }}
              style={styles.blueGlowMid}
            />
          </>
        )}
      </View>

      <View style={styles.contentLayer}>{children}</View>
    </SafeAreaView>
  );
}

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  bgLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  contentLayer: {
    flex: 1,
    zIndex: 1,
  },
  blueGlow: {
    position: 'absolute',
    top: -260,
    right: -200,
    width: 720,
    height: 720,
    borderRadius: 360,
  },
  blueGlowSoft: {
    position: 'absolute',
    top: -140,
    right: -120,
    width: 520,
    height: 520,
    borderRadius: 260,
  },
  blueGlowMid: {
    position: 'absolute',
    top: 300,
    left: -260,
    width: 900,
    height: 900,
    borderRadius: 450,
  },
  blueGlowMidSoft: {
    position: 'absolute',
    top: 390,
    left: -180,
    width: 720,
    height: 720,
    borderRadius: 360,
  },
  midVignette: {
    position: 'absolute',
    top: 320,
    left: -220,
    width: 1400,
    height: 980,
    borderRadius: 700,
  },
  midShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 360,
    height: 460,
  },
  financePocket: {
    position: 'absolute',
    top: 300,
    left: 0,
    right: 0,
    height: 240,
  },
  lowerShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 520,
    height: 520,
  },
  blueGlowWeb: {
    ...StyleSheet.absoluteFillObject,
    backgroundImage:
      'radial-gradient(520px 520px at 100% 0%, rgba(0,123,255,0.34) 0%, rgba(0,123,255,0.0) 62%), radial-gradient(900px 900px at 78% -6%, rgba(0,123,255,0.12) 0%, rgba(0,123,255,0.0) 65%), radial-gradient(700px 700px at 50% 70%, rgba(0,123,255,0.22) 0%, rgba(0,123,255,0.0) 72%), radial-gradient(1200px 1200px at 52% 70%, rgba(3,4,15,0.55) 0%, rgba(3,4,15,0.0) 72%), radial-gradient(520px 520px at 50% 46%, rgba(3,4,15,0.80) 0%, rgba(3,4,15,0.0) 70%), radial-gradient(900px 900px at 52% 92%, rgba(3,4,15,0.70) 0%, rgba(3,4,15,0.0) 70%)',
    opacity: 1,
    mixBlendMode: 'normal',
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
