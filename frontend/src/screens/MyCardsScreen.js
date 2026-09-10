import React, { useState, useEffect, useCallback } from 'react';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Switch,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { colors, gradients, spacing } from '../theme/colors';
import { useUser } from '../context/UserContext';

const { width } = Dimensions.get('window');

// Backend base URL
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

const QuickActionBtn = ({ icon, label, onPress }) => (
  <TouchableOpacity style={styles.actionBtn} activeOpacity={0.8} onPress={onPress}>
    <Ionicons name={icon} size={20} color={colors.textPrimary} style={{ marginBottom: 8 }} />
    <Text style={styles.actionLabel}>{label}</Text>
  </TouchableOpacity>
);

const DetailRow = ({ label, value, isPurple, showEye, isHidden, onToggleEye }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={[styles.detailValue, isPurple && { color: '#8875FF' }]}>{value}</Text>
      {showEye && (
        <TouchableOpacity style={{ marginLeft: 8, padding: 4 }} onPress={onToggleEye} activeOpacity={0.7}>
          <Ionicons name={isHidden ? "eye-off-outline" : "eye-outline"} size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      )}
    </View>
  </View>
);

const ControlRow = ({ icon, label, isEnabled, onToggle }) => (
  <View style={styles.controlRow}>
    <View style={styles.controlIconWrap}>
      <Ionicons name={icon} size={20} color={colors.textPrimary} />
    </View>
    <Text style={styles.controlLabel}>{label}</Text>
    <Switch
      trackColor={{ false: '#2C3040', true: '#8875FF' }}
      thumbColor="#FFF"
      ios_backgroundColor="#2C3040"
      onValueChange={onToggle}
      value={isEnabled}
    />
  </View>
);

export default function MyCardsScreen() {
  const navigation = useNavigation();
  useScreenNarration('Welcome to your cards. Here you can securely manage your debit and credit cards.');
  const { userId, token, userProfile } = useUser();
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isCardHidden, setIsCardHidden] = useState(true);
  const [isCardNumHidden, setIsCardNumHidden] = useState(true);
  const [isExpiryHidden, setIsExpiryHidden] = useState(true);
  const [isCvvHidden, setIsCvvHidden] = useState(true);

  const accountHolderName = userProfile ? `${userProfile.first_name} ${userProfile.last_name}`.trim() : "";

  const formatNumber = (amount, locale = 'en-IN') => {
    try {
      const n = Number(amount || 0);
      return new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(n);
    } catch {
      const n = Number(amount || 0);
      return n.toFixed(2);
    }
  };

  const formatINRNumber = (amount) => formatNumber(amount, 'en-IN');

  const formatCardNumber = (num, isHidden) => {
    if (!num) return "";
    const clean = num.replace(/\s+/g, "");
    if (isHidden) {
      if (clean.length <= 4) return clean;
      const maskedPart = "••••".repeat(Math.ceil((clean.length - 4) / 4));
      const visiblePart = clean.slice(-4);
      const fullMasked = (maskedPart.slice(0, clean.length - 4) + visiblePart);
      return fullMasked.replace(/(.{4})/g, "$1 ").trim();
    } else {
      return clean.replace(/(.{4})/g, "$1 ").trim();
    }
  };

  const fetchCards = useCallback(async () => {
    if (!userId) return;
    try {
      const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
      const res = await fetch(`${BASE_URL}/api/cards`, { headers });
      if (res.ok) {
        const data = await res.json();
        setCards(data.cards || []);
      }
    } catch (err) {
      console.error('Error fetching cards:', err);
    } finally {
      setLoading(false);
    }
  }, [userId, token]);

  useEffect(() => {
    fetchCards();
  }, [fetchCards]);

  const handleSetPrimary = async (cardId) => {
    const previousCards = [...cards];
    setCards(prevCards => prevCards.map(c => ({
      ...c,
      isPrimary: c.id === cardId
    })));

    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
      };
      const res = await fetch(`${BASE_URL}/api/cards/primary`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ cardId }),
      });
      if (!res.ok) {
        throw new Error('Failed to set primary card');
      }
      fetchCards();
    } catch (err) {
      console.error('Error setting primary card:', err);
      setCards(previousCards);
    }
  };

  const handleToggleControl = async (cardId, controlKey, value) => {
    const backendControlKey = controlKey === 'intlUsage' ? 'international' : controlKey;
    const previousCards = [...cards];

    setCards(prevCards => prevCards.map(c => {
      if (c.id === cardId) {
        return {
          ...c,
          controls: {
            ...c.controls,
            [backendControlKey]: value
          }
        };
      }
      return c;
    }));

    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) })
      };
      const res = await fetch(`${BASE_URL}/api/cards/controls`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          cardId,
          controls: {
            [backendControlKey]: value
          }
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to update card control');
      }
    } catch (err) {
      console.error('Error updating card control:', err);
      setCards(previousCards);
    }
  };

  const handleScroll = (event) => {
    const scrollOffset = event.nativeEvent.contentOffset.x;
    const cardWidthWithSpacing = width * 0.85 + 16;
    const index = Math.round(scrollOffset / cardWidthWithSpacing);
    if (index >= 0 && index < cards.length && index !== activeIndex) {
      setActiveIndex(index);
    }
  };

  if (loading) {
    return (
      <ScreenBackground>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>My Cards</Text>
            <Text style={styles.headerSubtitle}>Loading...</Text>
          </View>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#8875FF" />
        </View>
      </ScreenBackground>
    );
  }

  const activeCard = cards[activeIndex];

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>My Cards</Text>
          <Text style={styles.headerSubtitle}>{cards.length} cards</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Card Carousel */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={width * 0.85 + 16}
          decelerationRate="fast"
          contentContainerStyle={styles.carouselContainer}
          onScroll={handleScroll}
          scrollEventThrottle={16}
        >
          {cards.map((card, i) => {
            const styleIndex = i % 3;

            if (styleIndex === 0) {
              return (
                <LinearGradient
                  key={card.id}
                  colors={['#6A52FC', '#429BFB']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardItem}
                >
                  <View style={styles.cardEllipsePurple} pointerEvents="none" />
                  <View style={styles.cardEllipseBlue} pointerEvents="none" />

                  <View style={styles.cardHeader}>
                    <Text style={styles.cardType}>{card.type === 'credit' ? 'Credit card' : 'Debit card'}</Text>
                    {card.isPrimary ? (
                      <View style={[styles.primaryBadge, { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }]}>
                        <Ionicons name="star" size={12} color="#FFD700" />
                        <Text style={styles.primaryText}>Primary</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => handleSetPrimary(card.id)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="ellipse-outline" size={14} color="#FFF" />
                        <Text style={{ color: '#FFF', fontSize: 10, fontFamily: 'Poppins-Medium', marginLeft: 4 }}>Set Primary</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={styles.cardBalance}>₹{formatINRNumber(card.balance)}.00</Text>
                  <Text style={styles.cardLinkedAccount}>{card.linkedAccount}</Text>

                  <View style={styles.cardFooter}>
                    <Text style={styles.cardNumberMask}>{formatCardNumber(card.cardNumber, true)}</Text>
                    <View style={styles.mcCircles}>
                      <View style={[styles.mcCircle, { backgroundColor: 'rgba(255,255,255,0.7)', right: -8 }]} />
                      <View style={[styles.mcCircle, { backgroundColor: 'rgba(255,255,255,0.4)' }]} />
                    </View>
                  </View>
                </LinearGradient>
              );
            } else if (styleIndex === 1) {
              return (
                <LinearGradient
                  key={card.id}
                  colors={['#9DE8D7', '#86D7C3']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardItem}
                >
                  <View style={styles.cardHeader}>
                    <Text style={[styles.cardType, { color: '#000' }]}>{card.type === 'credit' ? 'Credit card' : 'Debit card'}</Text>
                    {card.isPrimary ? (
                      <View style={[styles.primaryBadge, { backgroundColor: 'rgba(0,0,0,0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }]}>
                        <Ionicons name="star" size={12} color="#FFD700" />
                        <Text style={[styles.primaryText, { color: '#000' }]}>Primary</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => handleSetPrimary(card.id)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="ellipse-outline" size={14} color="#000" />
                        <Text style={{ color: '#000', fontSize: 10, fontFamily: 'Poppins-Medium', marginLeft: 4 }}>Set Primary</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={[styles.cardBalance, { color: '#000' }]}>₹{formatINRNumber(card.balance)}.00</Text>
                  <Text style={[styles.cardLinkedAccount, { color: '#333' }]}>{card.linkedAccount}</Text>

                  <View style={styles.cardFooter}>
                    <Text style={[styles.cardNumberMask, { color: '#333' }]}>{formatCardNumber(card.cardNumber, true)}</Text>
                    <View style={styles.mcCircles}>
                      <View style={[styles.mcCircle, { backgroundColor: 'rgba(0,0,0,0.4)', right: -8 }]} />
                      <View style={[styles.mcCircle, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
                    </View>
                  </View>
                </LinearGradient>
              );
            } else {
              return (
                <View key={card.id} style={[styles.cardItem, { backgroundColor: '#F0F0F0', overflow: 'hidden' }]}>
                  <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: '#E0E0E0', right: -50, bottom: -50 }} />

                  <View style={styles.cardHeader}>
                    <Text style={[styles.cardType, { color: '#333' }]}>{card.type === 'credit' ? 'Credit card' : 'Debit card'}</Text>
                    {card.isPrimary ? (
                      <View style={[styles.primaryBadge, { backgroundColor: 'rgba(0,0,0,0.05)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }]}>
                        <Ionicons name="star" size={12} color="#FFD700" />
                        <Text style={[styles.primaryText, { color: '#333' }]}>Primary</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center' }}
                        onPress={() => handleSetPrimary(card.id)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="ellipse-outline" size={14} color="#333" />
                        <Text style={{ color: '#333', fontSize: 10, fontFamily: 'Poppins-Medium', marginLeft: 4 }}>Set Primary</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={[styles.cardBalance, { color: '#000' }]}>₹{formatINRNumber(card.balance)}.00</Text>
                  <Text style={[styles.cardLinkedAccount, { color: '#666' }]}>{card.linkedAccount}</Text>

                  <View style={styles.cardFooter}>
                    <Text style={[styles.cardNumberMask, { color: '#666' }]}>{formatCardNumber(card.cardNumber, true)}</Text>
                    <View style={styles.mcCircles}>
                      <View style={[styles.mcCircle, { backgroundColor: 'rgba(0,0,0,0.2)', right: -8 }]} />
                      <View style={[styles.mcCircle, { backgroundColor: 'rgba(0,0,0,0.1)' }]} />
                    </View>
                  </View>
                </View>
              );
            }
          })}

          {/* Add Card Button */}
          <View style={styles.addCardWrap}>
            <TouchableOpacity style={styles.addCardCircle}>
              <Ionicons name="add" size={28} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Pagination Dots */}
        <View style={styles.pagination}>
          {cards.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                index === activeIndex && styles.activeDot
              ]}
            />
          ))}
          <View style={styles.dot} />
        </View>

        {/* Quick Actions */}
        <View style={styles.actionsRow}>
          <QuickActionBtn icon="snow-outline" label="Freeze" />
          <QuickActionBtn
            icon={isCardHidden ? "eye-outline" : "eye-off-outline"}
            label={isCardHidden ? "Details" : "Hide"}
            onPress={() => {
              const nextVal = !isCardHidden;
              setIsCardHidden(nextVal);
              setIsCardNumHidden(nextVal);
              setIsExpiryHidden(nextVal);
              setIsCvvHidden(nextVal);
            }}
          />
          <QuickActionBtn icon="options-outline" label="Settings" />
        </View>

        {/* Card Details */}
        {activeCard ? (
          <View style={styles.detailsContainer}>
            <DetailRow
              label="Card number"
              value={formatCardNumber(activeCard.cardNumber, isCardNumHidden)}
              showEye
              isHidden={isCardNumHidden}
              onToggleEye={() => setIsCardNumHidden(!isCardNumHidden)}
            />
            <View style={styles.divider} />
            <DetailRow label="Cardholder" value={accountHolderName || activeCard.cardholderName || "Kiran Gupta"} />
            <View style={styles.divider} />
            <DetailRow
              label="Expiry"
              value={isExpiryHidden ? "••/••" : activeCard.expiry}
              showEye
              isHidden={isExpiryHidden}
              onToggleEye={() => setIsExpiryHidden(!isExpiryHidden)}
            />
            <View style={styles.divider} />
            <DetailRow
              label="CVV"
              value={isCvvHidden ? "•••" : activeCard.cvv}
              showEye
              isHidden={isCvvHidden}
              onToggleEye={() => setIsCvvHidden(!isCvvHidden)}
            />
            <View style={styles.divider} />
            <DetailRow
              label="Available balance"
              value={`₹${formatINRNumber(activeCard.availableBalance)}`}
              isPurple
            />
          </View>
        ) : (
          <View style={styles.detailsContainer}>
            <Text style={{ color: '#8892A6', textAlign: 'center', fontFamily: 'Poppins' }}>No card selected</Text>
          </View>
        )}

        {/* Card Controls */}
        {activeCard && (
          <>
            <Text style={styles.controlsTitle}>Card Controls</Text>
            <View style={styles.controlsContainer}>
              <ControlRow
                icon="globe-outline"
                label="Online payements"
                isEnabled={!!activeCard.controls?.onlinePayments}
                onToggle={(val) => handleToggleControl(activeCard.id, 'onlinePayments', val)}
              />
              <View style={styles.divider} />
              <ControlRow
                icon="card-outline"
                label="ATM withdrawals"
                isEnabled={!!activeCard.controls?.atmWithdrawals}
                onToggle={(val) => handleToggleControl(activeCard.id, 'atmWithdrawals', val)}
              />
              <View style={styles.divider} />
              <ControlRow
                icon="shield-checkmark-outline"
                label="International usage"
                isEnabled={!!activeCard.controls?.international}
                onToggle={(val) => handleToggleControl(activeCard.id, 'intlUsage', val)}
              />
            </View>
          </>
        )}

      </ScrollView>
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
    paddingBottom: 100, // accommodate bottom tab bar
  },
  carouselContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  cardItem: {
    width: width * 0.85,
    height: 180,
    borderRadius: 20,
    padding: 24,
    marginRight: 16,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  cardEllipseBlue: {
    position: 'absolute',
    right: -100,
    bottom: -50,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: '#429BFB',
    opacity: 0.8,
  },
  cardEllipsePurple: {
    position: 'absolute',
    right: 20,
    bottom: -150,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: '#8F55FF',
    opacity: 0.5,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardType: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  primaryText: {
    color: '#FFD700',
    fontSize: 12,
    fontFamily: 'Poppins-SemiBold',
    marginLeft: 4,
  },
  cardBalance: {
    color: colors.textPrimary,
    fontSize: 36,
    fontFamily: 'Poppins-SemiBold',
    marginTop: 8,
    marginBottom: 4,
  },
  cardLinkedAccount: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins',
    opacity: 0.9,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 'auto',
  },
  cardNumberMask: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    opacity: 0.8,
  },
  mcCircles: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    width: 40,
    height: 24,
  },
  mcCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    position: 'absolute',
  },
  addCardWrap: {
    height: 190,
    justifyContent: 'center',
    paddingRight: 20,
  },
  addCardCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  //dot: {
  // width: 8,
  //height: 8,
  //borderRadius: 4,
  //backgroundColor: 'rgba(255,255,255,0.3)',
  //marginHorizontal: 4,
  //},
  activeDot: {
    width: 20,
    backgroundColor: '#8875FF',
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 32,
  },
  actionBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
    marginHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionLabel: {
    color: colors.textPrimary,
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
  },
  detailsContainer: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    marginHorizontal: 20,
    padding: 24,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
  },
  detailValue: {
    color: colors.textPrimary,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
  },
  cvvLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins',
    marginHorizontal: 4,
  },
  divider: {
    height: 1,
    backgroundColor: colors.surfaceLight,
    marginVertical: 16,
  },
  controlsTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
    marginHorizontal: 24,
    marginBottom: 16,
  },
  controlsContainer: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    marginHorizontal: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  controlIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  controlLabel: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins',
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
