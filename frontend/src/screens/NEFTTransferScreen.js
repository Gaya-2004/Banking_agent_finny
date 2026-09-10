import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { colors,  spacing  } from '../theme/colors';

const PayeeCard = ({ title, subtitle, iconText, imageUri, onPress }) => (
  <TouchableOpacity style={styles.payeeCard} activeOpacity={0.8} onPress={onPress}>
    {imageUri ? (
      <Image source={{ uri: imageUri }} style={styles.iconWrap} />
    ) : (
      <LinearGradient
        colors={['#6A52FC', '#429BFB']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.iconWrap}
      >
        <Text style={styles.iconText}>{iconText}</Text>
      </LinearGradient>
    )}
    
    <View style={styles.payeeContent}>
      <Text style={styles.payeeTitle}>{title}</Text>
      <Text style={styles.payeeSubtitle}>{subtitle}</Text>
    </View>
  </TouchableOpacity>
);

export default function NEFTTransferScreen() {
  const navigation = useNavigation();

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>NEFT</Text>
          <Text style={styles.headerSubtitle}>National Electronic Funds Transfer</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Add Payee Button */}
        <TouchableOpacity style={styles.addPayeeBtn} activeOpacity={0.8}>
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.addIconWrap}
          >
            <Ionicons name="add" size={24} color="#FFF" />
          </LinearGradient>
          <Text style={styles.addPayeeText}>Add new payee</Text>
        </TouchableOpacity>

        {/* Section Title */}
        <Text style={styles.sectionTitle}>YOUR ACCOUNTS</Text>

        <PayeeCard 
          title="Rohan Gupta"
          subtitle="HDFC Bank • 5021••••8841"
          iconText="RG"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Rohan Gupta',
            accountSubtitle: 'HDFC Bank • 5021••••8841',
            badgeText: 'NEFT',
            iconText: 'RG'
          })}
        />

        <PayeeCard 
          title="Anita Desai"
          subtitle="ICICI Bank • 0029••••1190"
          imageUri="https://i.pravatar.cc/150?img=47"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Anita Desai',
            accountSubtitle: 'ICICI Bank • 0029••••1190',
            badgeText: 'NEFT',
            imageUri: "https://i.pravatar.cc/150?img=47"
          })}
        />

        <PayeeCard 
          title="Data Udipi"
          subtitle="Axis Bank • 9110••••5523"
          imageUri="https://i.pravatar.cc/150?img=68"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Data Udipi',
            accountSubtitle: 'Axis Bank • 9110••••5523',
            badgeText: 'NEFT',
            imageUri: "https://i.pravatar.cc/150?img=68"
          })}
        />

        <PayeeCard 
          title="Sneha Iyer"
          subtitle="SBI • 3344••••7766"
          imageUri="https://i.pravatar.cc/150?img=44"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Sneha Iyer',
            accountSubtitle: 'SBI • 3344••••7766',
            badgeText: 'NEFT',
            imageUri: "https://i.pravatar.cc/150?img=44"
          })}
        />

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
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  addPayeeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: colors.border,
  },
  addIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  addPayeeText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-Medium',
    letterSpacing: 0.5,
    marginBottom: 12,
    marginLeft: 4,
  },
  payeeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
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
  iconText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 16,
  },
  payeeContent: {
    flex: 1,
  },
  payeeTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  payeeSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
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
