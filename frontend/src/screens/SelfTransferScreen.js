import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation } from '@react-navigation/native';
import { colors,  spacing  } from '../theme/colors';

const AccountCard = ({ title, subtitle, balance, icon = "bank", iconType = "material", onPress }) => (
  <TouchableOpacity style={styles.accountCard} activeOpacity={0.8} onPress={onPress}>
    <LinearGradient
      colors={['#6A52FC', '#429BFB']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.iconWrap}
    >
      {iconType === 'material' ? (
        <MaterialCommunityIcons name={icon} size={20} color="#FFF" />
      ) : (
        <Ionicons name={icon} size={20} color="#FFF" />
      )}
    </LinearGradient>
    
    <View style={styles.accountContent}>
      <Text style={styles.accountTitle}>{title}</Text>
      <Text style={styles.accountSubtitle}>{subtitle}</Text>
    </View>

    <Text style={styles.accountBalance}>{balance}</Text>
  </TouchableOpacity>
);

export default function SelfTransferScreen() {
  const navigation = useNavigation();

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Self Transfer</Text>
          <Text style={styles.headerSubtitle}>Move money between your account</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Add Account Button */}
        <TouchableOpacity style={styles.addAccountBtn} activeOpacity={0.8}>
          <LinearGradient
            colors={['#6A52FC', '#429BFB']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.addIconWrap}
          >
            <Ionicons name="add" size={24} color="#FFF" />
          </LinearGradient>
          <Text style={styles.addAccountText}>Add another account</Text>
        </TouchableOpacity>

        {/* Accounts List */}
        <Text style={styles.sectionTitle}>YOUR ACCOUNTS</Text>

        <AccountCard 
          title="Salary Account"
          subtitle="Salary • 9087654356554"
          balance="₹ 86,420"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Salary Account',
            accountSubtitle: 'Salary • 9087654356554'
          })}
        />

        <AccountCard 
          title="Current Account"
          subtitle="Current • 9087654356554"
          balance="₹ 32,110.7"
          onPress={() => navigation.navigate('EnterAmount', {
            accountTitle: 'Current Account',
            accountSubtitle: 'Current • 9087654356554'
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
  addAccountBtn: {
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
  addAccountText: {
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
  accountCard: {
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
  accountContent: {
    flex: 1,
  },
  accountTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    marginBottom: 2,
  },
  accountSubtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontFamily: 'Poppins',
  },
  accountBalance: {
    color: colors.textSecondary,
    fontSize: 12,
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
