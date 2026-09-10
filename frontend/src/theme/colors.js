// Finny Banking - Design Theme
// Premium dark/light banking aesthetic with vibrant accents

if (global.isDarkMode === undefined) {
  global.isDarkMode = true;
}

export const colors = {
  // Primary backgrounds
  get background() { return global.isDarkMode ? '#0A1628' : '#F5F8FC'; },      // Deep navy vs Soft off-white
  get surface() { return global.isDarkMode ? '#111D31' : '#FFFFFF'; },         // Card background
  get surfaceLight() { return global.isDarkMode ? '#1A2744' : '#EBF2FC'; },    // Elevated surface
  
  // Brand colors
  get primary() { return '#5A40C3'; },         // Purple accent (Home screen matched)
  get primaryDark() { return '#3A2885'; },     // Darker purple
  get primaryLight() { return '#8F55FF'; },    // Lighter purple
  
  get secondary() { return global.isDarkMode ? '#429BFB' : '#2E8CFF'; },       // Blue accent
  get secondaryLight() { return global.isDarkMode ? '#66B2FF' : '#4898FF'; },  // Lighter blue
  
  // Gradients
  get gradientStart() { return '#5A40C3'; },
  get gradientEnd() { return global.isDarkMode ? '#429BFB' : '#00DFFF'; },
  
  // Text colors
  get textPrimary() { return global.isDarkMode ? '#FFFFFF' : '#1C1E22'; },
  get textSecondary() { return global.isDarkMode ? '#8892A6' : '#7E8B9B'; },
  get textMuted() { return global.isDarkMode ? '#5A6478' : '#A0AEC0'; },
  
  // Status colors
  get success() { return global.isDarkMode ? '#00D9A5' : '#00B594'; },
  get warning() { return '#FFB84D'; },
  get error() { return '#FF6B6B'; },
  get info() { return '#00B4D8'; },
  
  // Transaction colors
  get income() { return global.isDarkMode ? '#00D9A5' : '#00B594'; },
  get expense() { return '#FF6B6B'; },
  get transfer() { return '#5A40C3'; },
  
  // Chart colors
  get chartColors() { 
    return global.isDarkMode 
      ? ['#00D9A5', '#00B4D8', '#5A40C3', '#FFB84D', '#FF6B6B', '#F368E0']
      : ['#00B594', '#00B4D8', '#5A40C3', '#FFB84D', '#FF6B6B', '#F368E0']; 
  },
  
  // Borders
  get border() { return global.isDarkMode ? '#1E2D45' : '#E6ECF8'; },
  get borderLight() { return global.isDarkMode ? '#2A3B56' : '#F0F4FC'; },
  
  // Overlays
  get overlay() { return global.isDarkMode ? 'rgba(10, 22, 40, 0.9)' : 'rgba(245, 248, 252, 0.95)'; },
  
  // Chat specific
  get userBubble() { return global.isDarkMode ? '#00D9A5' : '#00B594'; },
  get botBubble() { return global.isDarkMode ? '#1A2744' : '#E8ECFF'; },
  get inputBackground() { return global.isDarkMode ? '#111D31' : '#FFFFFF'; },
};

export const gradients = {
  get primary() { return global.isDarkMode ? ['#00D9A5', '#00B4D8'] : ['#5A40C3', '#2E8CFF']; },
  get secondary() { return ['#6A52FC', '#429BFB']; },
  get dark() { return global.isDarkMode ? ['#0A1628', '#111D31'] : ['#F5F8FC', '#FFFFFF']; },
  get card() { return global.isDarkMode ? ['#1A2744', '#111D31'] : ['#FFFFFF', '#F5F8FC']; },
  get gold() { return ['#FFD700', '#FFA500']; },
  get welcome() { return global.isDarkMode ? ['#6F3CFF', '#4B2BFF', '#0B0830'] : ['#D9E9FF', '#F5F8FC']; },
};

export const shadows = {
  small: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 2,
  },
  medium: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.30,
    shadowRadius: 4.65,
    elevation: 4,
  },
  large: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.44,
    shadowRadius: 10.32,
    elevation: 8,
  },
  get glow() {
    return {
      shadowColor: colors.success,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 15,
      elevation: 10,
    };
  },
};

export const typography = {
  get largeTitle() {
    return {
      fontSize: 32,
      fontWeight: '700',
      color: colors.textPrimary,
    };
  },
  get title() {
    return {
      fontSize: 24,
      fontWeight: '600',
      color: colors.textPrimary,
    };
  },
  get headline() {
    return {
      fontSize: 18,
      fontWeight: '600',
      color: colors.textPrimary,
    };
  },
  get body() {
    return {
      fontSize: 16,
      fontWeight: '400',
      color: colors.textPrimary,
    };
  },
  get caption() {
    return {
      fontSize: 14,
      fontWeight: '400',
      color: colors.textSecondary,
    };
  },
  get small() {
    return {
      fontSize: 12,
      fontWeight: '400',
      color: colors.textMuted,
    };
  },
  get money() {
    return {
      fontSize: 28,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: 0.5,
    };
  },
  get moneyLarge() {
    return {
      fontSize: 36,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: 1,
    };
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};
