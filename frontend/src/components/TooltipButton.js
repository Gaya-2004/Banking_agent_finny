import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Platform,
} from 'react-native';
import { colors, spacing, borderRadius, typography } from '../theme/colors';

/**
 * TooltipButton - A button component with tooltip support
 * Shows tooltip on hover (web) or long press (mobile)
 * 
 * @param {string} tooltip - Text to display in the tooltip
 * @param {React.ReactNode} children - Button content (usually an icon)
 * @param {object} style - Additional styles for the button
 * @param {function} onPress - Button press handler
 * @param {string} accessibilityLabel - Accessibility label
 * @param {string} accessibilityRole - Accessibility role
 * @param {object} hitSlop - Hit slop for touch area
 * @param {object} buttonStyle - Additional styles for the button container
 */
export default function TooltipButton({
  tooltip,
  placement = 'top',
  children,
  style,
  onPress,
  accessibilityLabel,
  accessibilityRole = 'button',
  hitSlop,
  buttonStyle,
  ...rest
}) {
  const [showTooltip, setShowTooltip] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef(null);

  useEffect(() => {
    if (showTooltip) {
      // Fade in
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();

      // Auto-dismiss after 2 seconds
      timeoutRef.current = setTimeout(() => {
        hideTooltip();
      }, 2000);
    } else {
      // Fade out
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [showTooltip]);

  const displayTooltip = () => {
    setShowTooltip(true);
  };

  const hideTooltip = () => {
    setShowTooltip(false);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const handleLongPress = () => {
    displayTooltip();
  };

  // Web-specific hover handlers
  const webHoverHandlers = Platform.OS === 'web' ? {
    onMouseEnter: displayTooltip,
    onMouseLeave: hideTooltip,
  } : {};

  const placementStyle =
    placement === 'bottom'
      ? styles.tooltipBottom
      : placement === 'right'
      ? styles.tooltipRight
      : placement === 'left'
      ? styles.tooltipLeft
      : styles.tooltipTop;

  const arrowStyle =
    placement === 'bottom'
      ? styles.tooltipArrowBottom
      : placement === 'right'
      ? styles.tooltipArrowRight
      : placement === 'left'
      ? styles.tooltipArrowLeft
      : styles.tooltipArrowTop;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[style, buttonStyle, Platform.OS === 'web' && { cursor: 'pointer' }]}
        onPress={onPress}
        onLongPress={handleLongPress}
        accessibilityLabel={accessibilityLabel}
        accessibilityRole={accessibilityRole}
        hitSlop={hitSlop}
        activeOpacity={0.85}
        {...webHoverHandlers}
        {...rest}
      >
        {children}
      </TouchableOpacity>

      {tooltip && (
        <Animated.View
          style={[
            styles.tooltipBase,
            placementStyle,
            {
              opacity: fadeAnim,
              transform: [
                {
                  translateY: fadeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [5, 0],
                  }),
                },
              ],
            },
          ]}
          pointerEvents="none"
        >
          <View style={styles.tooltipInner}>
            <Text style={styles.tooltipText}>{tooltip}</Text>
          </View>
          <View style={[styles.tooltipArrowBase, arrowStyle]} />
        </Animated.View>
      )}
    </View>
  );
}

const getStyles = () => StyleSheet.create({
  container: {
    position: 'relative',
    zIndex: 9999,
  },
  tooltipBase: {
    position: 'absolute',
    zIndex: 9999,
    elevation: 9999,
  },
  tooltipTop: {
    bottom: '100%',
    left: '50%',
    marginLeft: -50, // Half of tooltip minWidth for centering
    marginBottom: 8,
  },
  tooltipBottom: {
    top: '100%',
    left: '50%',
    marginLeft: -50,
    marginTop: 8,
  },
  tooltipRight: {
    left: '100%',
    top: '50%',
    marginLeft: 10,
    marginTop: -18,
  },
  tooltipLeft: {
    right: '100%',
    top: '50%',
    marginRight: 10,
    marginTop: -18,
  },
  tooltipInner: {
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm,
    minWidth: 100,
    maxWidth: 200,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...Platform.select({
      web: {
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 5,
      },
    }),
  },
  tooltipText: {
    ...typography.small,
    color: colors.textPrimary,
    textAlign: 'center',
    fontWeight: '500',
  },
  tooltipArrowBase: {
    position: 'absolute',
    width: 10,
    height: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.borderLight,
    transform: [{ rotate: '45deg' }],
  },
  tooltipArrowTop: {
    bottom: -5,
    left: '50%',
    marginLeft: -5,
  },
  tooltipArrowBottom: {
    top: -5,
    left: '50%',
    marginLeft: -5,
  },
  tooltipArrowRight: {
    left: -5,
    top: '50%',
    marginTop: -5,
  },
  tooltipArrowLeft: {
    right: -5,
    top: '50%',
    marginTop: -5,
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
