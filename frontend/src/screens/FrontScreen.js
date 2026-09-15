
// Static dark theme colors for entry and admin screens (isolated from light theme)
const colors = {
  primary: '#5A40C3',
  primaryDark: '#3A2885',
  primaryLight: '#8F55FF',
  secondary: '#429BFB',
  secondaryLight: '#66B2FF',
  textPrimary: '#FFFFFF',
  textSecondary: '#8892A6',
  textMuted: '#5A6478',
  success: '#00D9A5',
  warning: '#FFB84D',
  error: '#FF6B6B',
  info: '#00B4D8',
  border: '#1E2D45',
  borderLight: '#2A3B56',
  surface: '#111D31',
  surfaceLight: '#1A2744',
  background: '#0A1628',
  overlay: 'rgba(10, 22, 40, 0.9)',
};

const gradients = {
  primary: ['#00D9A5', '#00B4D8'],
  secondary: ['#6A52FC', '#429BFB'],
  dark: ['#0A1628', '#111D31'],
  card: ['#1A2744', '#111D31'],
  gold: ['#FFD700', '#FFA500'],
  welcome: ['#6F3CFF', '#4B2BFF', '#0B0830'],
};

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
  Animated,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useUser } from '../context/UserContext';
import useScreenNarration from '../hooks/useScreenNarration';

const HERO_IMAGE_1 = require('../../assets/frontscreen1.png');
const HERO_IMAGE_2 = require('../../assets/frontscreen2.png');
const HERO_IMAGE_3 = require('../../assets/frontscreen3.png');
const slideImages = [HERO_IMAGE_1, HERO_IMAGE_2, HERO_IMAGE_3];

const SLIDES = [
  {
    title: 'Meet Finny',
    subtitle: 'Your voice banking assistant',
    subtext: 'Talk naturally. Finny gets it done.',
  },
  {
    title: 'Just speak.\nFinny handles the rest.',
    subtitle: 'Banking through simple conversations.',
    subtext: '',
  },
  {
    title: 'Secure by design\nBuilt around you',
    subtitle: 'Bank – Grade AI security on every word.',
    subtext: '',
  },
];

export default function FrontScreen({ navigation }) {
  const { setInteractionMode } = useUser();
  const { width, height } = useWindowDimensions();
  const [currentSlide, setCurrentSlide] = useState(0);

  // Mark app as opened before so landing screen is skipped on all subsequent app launches
  useEffect(() => {
    AsyncStorage.setItem('hasOpenedBefore', 'true').catch(() => {});
  }, []);

  // Animation for slide opacity
  const slideOpacity = useRef(new Animated.Value(1)).current;

  // Auto-listen on FrontScreen for 'login' command

  // Slide narration logic
  const narrationText = currentSlide === 0
    ? "Welcome to Finny! I am your personal voice banking assistant. I'm here to make managing your finances as easy as having a conversation."
    : currentSlide === 1
    ? "You don't need to navigate through complex menus anymore. Just tell me what you need, and I'll take care of it for you."
    : "Your security is our top priority. Everything is built safely around you. Whenever you're ready, just say 'login' to get started.";

  // Flag to prevent multiple auto-advances
  const isAdvancingRef = useRef(false);

  // Called when narration finishes
  const onNarrationFinish = () => {
    if (currentSlide < SLIDES.length - 1 && !isAdvancingRef.current) {
      isAdvancingRef.current = true;
      handleNext();
    }
  };

  useScreenNarration(narrationText, onNarrationFinish);

  const LAST_SLIDE = SLIDES.length - 1;
  const transitioningRef = useRef(false);

  const markOpenedAndProceed = async () => {
    try {
      await AsyncStorage.setItem('hasOpenedBefore', 'true');
    } catch (_) {}
    setInteractionMode('touch');
    navigation.replace('Login');
  };

  const handleNext = () => {
    if (currentSlide < LAST_SLIDE) {
      // A narration-finish callback and a tap can both land here before the fade-out
      // completes; only one transition may be in flight, or the index runs past SLIDES.
      if (transitioningRef.current) return;
      transitioningRef.current = true;
      Animated.timing(slideOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start(() => {
        setCurrentSlide((prev) => Math.min(prev + 1, LAST_SLIDE));
        isAdvancingRef.current = false;
        transitioningRef.current = false;
        Animated.timing(slideOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }).start();
      });
    } else {
      markOpenedAndProceed();
    }
  };

  const handleSkip = () => {
    markOpenedAndProceed();
  };

  const slide = SLIDES[Math.min(Math.max(currentSlide, 0), SLIDES.length - 1)];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.mainContainer}>
        {/* Header Skip button */}
        <TouchableOpacity onPress={handleSkip} style={styles.skipButton}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
        {/* Upper Character Section */}
        <View style={styles.imageWrapper}>
          <View style={styles.imageContainer}>
            <Image source={slideImages[currentSlide]} style={styles.characterImage} />
          </View>
        </View>

        {/* Lower Text and Description Section */}
        <View style={styles.bottomSection}>
          <Animated.View style={[styles.textWrapper, { opacity: slideOpacity }]}>
            <Text style={styles.title}>{slide.title}</Text>
            {slide.subtitle !== '' && (
              <Text style={styles.subtitle}>{slide.subtitle}</Text>
            )}
            {slide.subtext !== '' && (
              <Text style={styles.subtext}>{slide.subtext}</Text>
            )}
          </Animated.View>

          {/* Slide Indicator Dots */}
          <View style={styles.dotsContainer}>
            {SLIDES.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.dot,
                  currentSlide === index ? styles.activeDot : styles.inactiveDot,
                ]}
              />
            ))}
          </View>

          {/* Main Onboarding Next Button */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={handleNext}
              style={styles.ctaOuter}
            >
              <LinearGradient
                colors={['#6A52FC', '#429BFB']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.cta}
              >
                <Text style={styles.ctaText}>
                  {currentSlide === 2 ? 'Get Started' : 'Next'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#000000',
  },
  skipButton: {
    position: 'absolute',
    top: 16,
    right: 24,
    zIndex: 50,
    padding: 8,
  },
  skipText: {
    color: '#8892A6',
    fontSize: 15,
    fontFamily: 'Poppins-Medium',
    fontWeight: '500',
  },
  mainContainer: {
    flex: 1,
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    position: 'relative',
  },
  imageWrapper: {
    flex: 1.3,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  imageContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  characterImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },

  // Text details at the bottom
  bottomSection: {
    paddingBottom: 28,
  },
  textWrapper: {
    paddingHorizontal: 28,
    alignItems: 'center',
    marginVertical: 12,
  },
  title: {
    fontSize: 34,
    fontFamily: 'Poppins-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 42,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16.5,
    fontFamily: 'Poppins',
    fontWeight: '400',
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: 8,
    opacity: 0.95,
  },
  subtext: {
    fontSize: 13.5,
    fontFamily: 'Poppins-Light',
    color: '#8892A6',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 20,
    opacity: 0.85,
  },

  // Carousel indicator dots
  dotsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 12,
    marginVertical: 14,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 5,
  },
  activeDot: {
    backgroundColor: '#8F55FF',
    width: 8,
  },
  inactiveDot: {
    backgroundColor: '#3E3E5A',
  },

  // Bottom action buttons
  buttonContainer: {
    paddingHorizontal: 24,
    marginTop: 10,
  },
  ctaOuter: {
    borderRadius: 28,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  cta: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});

