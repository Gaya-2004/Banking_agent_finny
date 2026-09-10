import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors,  spacing  } from '../theme/colors';

const { width } = Dimensions.get('window');

const NumPadButton = ({ val, onPress }) => {
  return (
    <TouchableOpacity style={styles.numPadBtn} onPress={() => onPress(val)} activeOpacity={0.7}>
      {val === 'backspace' ? (
        <Ionicons name="backspace-outline" size={24} color="#FFF" />
      ) : (
        <Text style={styles.numPadText}>{val}</Text>
      )}
    </TouchableOpacity>
  );
};

export default function EnterAmountScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  
  const accountTitle = route.params?.accountTitle || 'Salary Account';
  const accountSubtitle = route.params?.accountSubtitle || 'Salary • 9087654356554';
  const badgeText = route.params?.badgeText || 'Self Transfer';
  const iconText = route.params?.iconText;
  const imageUri = route.params?.imageUri;

  const [amount, setAmount] = useState('0');
  const [selectedPayFrom, setSelectedPayFrom] = useState('Primary Savings');

  const handleNumPress = (val) => {
    if (val === 'backspace') {
      setAmount(prev => (prev.length > 1 ? prev.slice(0, -1) : '0'));
    } else if (val === '.') {
      if (!amount.includes('.')) {
        setAmount(prev => prev + '.');
      }
    } else {
      setAmount(prev => (prev === '0' ? val : prev + val));
    }
  };

  const handleQuickAmount = (val) => {
    setAmount(val);
  };

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Enter Amount</Text>
          <Text style={styles.headerSubtitle}>Move money between your account</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Target Account Card */}
        <View style={styles.targetCard}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.iconWrap} />
          ) : (
            <LinearGradient
              colors={['#6A52FC', '#429BFB']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconWrap}
            >
              {iconText ? (
                <Text style={{ color: '#FFF', fontFamily: 'Poppins-SemiBold', fontSize: 16 }}>{iconText}</Text>
              ) : (
                <MaterialCommunityIcons name="bank" size={20} color="#FFF" />
              )}
            </LinearGradient>
          )}
          
          <View style={styles.targetContent}>
            <Text style={styles.targetTitle}>{accountTitle}</Text>
            <Text style={styles.targetSubtitle}>{accountSubtitle}</Text>
          </View>

          <View style={styles.targetBadge}>
            <Text style={styles.targetBadgeText}>{badgeText}</Text>
          </View>
        </View>

        {/* Amount Section */}
        <View style={styles.amountSection}>
          <Text style={styles.amountLabel}>Amount</Text>
          <Text style={styles.amountValue}>₹{amount}</Text>

          <View style={styles.quickAmounts}>
            {['1000', '5000', '25000'].map(val => (
              <TouchableOpacity key={val} style={styles.quickAmountPill} onPress={() => handleQuickAmount(val)}>
                <Text style={styles.quickAmountText}>₹{Number(val).toLocaleString('en-IN')}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Pay From Section */}
        <View style={styles.payFromSection}>
          <Text style={styles.payFromLabel}>PAY FROM</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.payFromScroll}>
            {[
              { id: 'Primary Savings', bal: '₹2.49L' },
              { id: 'Salary Account', bal: '₹86,490' },
              { id: 'Current Account', bal: '₹86,490' },
            ].map(acc => {
              const isActive = selectedPayFrom === acc.id;
              return (
                <TouchableOpacity 
                  key={acc.id} 
                  style={[styles.payFromCard, isActive && styles.payFromCardActive]}
                  onPress={() => setSelectedPayFrom(acc.id)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.payFromAccTitle, isActive && styles.payFromAccTitleActive]}>{acc.id}</Text>
                  <Text style={[styles.payFromAccBal, isActive && styles.payFromAccBalActive]}>{acc.bal}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Custom Numpad */}
        <View style={styles.numPadContainer}>
          <View style={styles.numPadRow}>
            <NumPadButton val="1" onPress={handleNumPress} />
            <NumPadButton val="2" onPress={handleNumPress} />
            <NumPadButton val="3" onPress={handleNumPress} />
          </View>
          <View style={styles.numPadRow}>
            <NumPadButton val="4" onPress={handleNumPress} />
            <NumPadButton val="5" onPress={handleNumPress} />
            <NumPadButton val="6" onPress={handleNumPress} />
          </View>
          <View style={styles.numPadRow}>
            <NumPadButton val="7" onPress={handleNumPress} />
            <NumPadButton val="8" onPress={handleNumPress} />
            <NumPadButton val="9" onPress={handleNumPress} />
          </View>
          <View style={styles.numPadRow}>
            <NumPadButton val="." onPress={handleNumPress} />
            <NumPadButton val="0" onPress={handleNumPress} />
            <NumPadButton val="backspace" onPress={handleNumPress} />
          </View>
        </View>

      </ScrollView>

      {/* Footer Area */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.transferBtnWrap} activeOpacity={0.8}>
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.transferBtn}
          >
            <Ionicons name="checkmark" size={20} color="#FFF" style={{marginRight: 8}} />
            <Text style={styles.transferBtnText}>Transfer {amount !== '0' && amount !== '0.' ? amount : ''}</Text>
          </LinearGradient>
        </TouchableOpacity>
        
        <View style={styles.securityBadge}>
          <Ionicons name="shield-checkmark-outline" size={12} color="#8892A6" />
          <Text style={styles.securityText}>Secured with 256-bit encryption</Text>
        </View>
      </View>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backBtn: {
    marginRight: 16,
  },
  headerTextWrap: {
    justifyContent: 'center',
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 20,
    fontFamily: 'Poppins-SemiBold',
  },
  headerSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 120, // space for fixed footer
  },
  targetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 40,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  targetContent: {
    flex: 1,
  },
  targetTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  targetSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  targetBadge: {
    backgroundColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  targetBadgeText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
  },
  amountSection: {
    alignItems: 'center',
    marginBottom: 40,
  },
  amountLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    marginBottom: 4,
  },
  amountValue: {
    color: colors.textPrimary,
    fontSize: 56,
    fontFamily: 'Poppins-SemiBold',
    lineHeight: 64,
  },
  quickAmounts: {
    flexDirection: 'row',
    marginTop: 16,
  },
  quickAmountPill: {
    backgroundColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginHorizontal: 6,
  },
  quickAmountText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  payFromSection: {
    marginBottom: 24,
  },
  payFromLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  payFromScroll: {
    paddingRight: 20,
  },
  payFromCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 14,
    marginRight: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  payFromCardActive: {
    borderColor: '#8875FF',
    backgroundColor: 'rgba(136,117,255,0.1)',
  },
  payFromAccTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  payFromAccTitleActive: {
    color: colors.textPrimary,
  },
  payFromAccBal: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
  },
  payFromAccBalActive: {
    color: colors.textSecondary,
  },
  numPadContainer: {
    width: '100%',
    paddingHorizontal: 20,
  },
  numPadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  numPadBtn: {
    width: (width - 80) / 3,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numPadText: {
    color: colors.textPrimary,
    fontSize: 28,
    fontFamily: 'Poppins-Medium',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 24,
    paddingTop: 16,
    backgroundColor: colors.background, // Match background to avoid transparency issues
  },
  transferBtnWrap: {
    width: '100%',
    marginBottom: 12,
  },
  transferBtn: {
    flexDirection: 'row',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  transferBtnText: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-Medium',
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins',
    marginLeft: 6,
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
