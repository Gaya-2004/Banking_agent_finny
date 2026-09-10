import React, { useState, useEffect } from 'react';
import useScreenNarration from '../hooks/useScreenNarration';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ScreenBackground from '../components/ScreenBackground';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors,  spacing  } from '../theme/colors';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useUser } from '../context/UserContext';

export default function MyQRScreen() {
  const navigation = useNavigation();
  const { userProfile } = useUser();
  useScreenNarration('Welcome to your QR code center! You can show your QR code to receive money securely, or use the scanner to pay.');
  const route = useRoute();
  const [activeTab, setActiveTab] = useState('My QR');
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (route.params?.activeTab) {
      setActiveTab(route.params.activeTab);
    }
  }, [route.params?.activeTab]);

  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      await requestPermission();
    }
    setScannerOpen(true);
  };

  const fullName = userProfile ? `${userProfile.first_name} ${userProfile.last_name}` : 'Aarav Mehta';
  const userId = userProfile ? userProfile.user_id : '50001';
  const upiId = `${userId}@finnybank`;
  const initial = userProfile ? userProfile.first_name[0] : 'A';
  const qrData = `finny:pay?userId=${userId}&name=${encodeURIComponent(fullName)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrData)}`;

  const handleBarcodeScanned = ({ data }) => {
    console.log("Scanned QR:", data);
    setScannerOpen(false);

    let targetUserId = null;
    let targetName = "";

    if (data.startsWith('finny:pay?')) {
      const params = data.split('?')[1] || '';
      const parts = params.split('&');
      parts.forEach(p => {
        const [k, v] = p.split('=');
        if (k === 'userId') targetUserId = v;
        if (k === 'name') targetName = decodeURIComponent(v);
      });
    } else if (data.includes('@finnybank')) {
      const parts = data.split('@');
      if (!isNaN(Number(parts[0]))) {
        targetUserId = parts[0];
      }
    } else if (!isNaN(Number(data))) {
      targetUserId = data;
    }

    if (targetUserId) {
      navigation.navigate('SendMoney', {
        recipientAccount: targetUserId,
        recipientName: targetName || `User ${targetUserId}`
      });
    } else {
      navigation.navigate('SendMoney', {
        recipientAccount: data,
        recipientName: 'UPI Recipient'
      });
    }
  };

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>UPI QR</Text>
          <Text style={styles.headerSubtitle}>Receive & Pay</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Segmented Control */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity 
            style={styles.tabBtnWrap} 
            activeOpacity={0.8}
            onPress={() => setActiveTab('My QR')}
          >
            {activeTab === 'My QR' ? (
              <LinearGradient
                colors={['#6A52FC', '#429BFB']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.tabGradient}
              >
                <Text style={styles.tabTextActive}>My QR</Text>
              </LinearGradient>
            ) : (
              <View style={styles.tabInactive}>
                <Text style={styles.tabTextInactive}>My QR</Text>
              </View>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.tabBtnWrap} 
            activeOpacity={0.8}
            onPress={() => setActiveTab('Scan')}
          >
            {activeTab === 'Scan' ? (
              <LinearGradient
                colors={['#6A52FC', '#429BFB']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.tabGradient}
              >
                <Text style={styles.tabTextActive}>Scan</Text>
              </LinearGradient>
            ) : (
              <View style={styles.tabInactive}>
                <Text style={styles.tabTextInactive}>Scan</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {activeTab === 'My QR' ? (
          <View style={styles.qrCard}>
            <View style={styles.qrHeader}>
              <Ionicons name="qr-code-outline" size={24} color="#A582F7" style={styles.qrHeaderIcon} />
              <View>
                <Text style={styles.userName}>{fullName}</Text>
                <Text style={styles.userUpi}>{upiId}</Text>
              </View>
            </View>

            <View style={styles.qrImageContainer}>
              {/* Fallback to online QR generator */}
              <Image 
                source={{ uri: qrUrl }} 
                style={styles.qrImage} 
              />
              
              {/* Center Logo on QR */}
              <View style={styles.qrCenterLogoWrap}>
                <LinearGradient
                  colors={['#6A52FC', '#429BFB']}
                  style={styles.qrCenterLogoGradient}
                >
                  <Text style={styles.qrCenterInitial}>{initial}</Text>
                </LinearGradient>
              </View>
            </View>

            <Text style={styles.scanInstruction}>Scan with any UPI app to pay {fullName.split(' ')[0]}</Text>

            <View style={styles.cardActions}>
              <TouchableOpacity style={styles.saveBtn} activeOpacity={0.8}>
                <Ionicons name="download-outline" size={18} color="#FFF" style={{marginRight: 6}} />
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.shareBtnWrap} activeOpacity={0.8}>
                <LinearGradient
                  colors={['#6A52FC', '#429BFB']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.shareGradient}
                >
                  <Ionicons name="share-social-outline" size={18} color="#FFF" style={{marginRight: 6}} />
                  <Text style={styles.shareBtnText}>Share</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.scanTabContent}>
            <View style={styles.scannerBoxWrapper}>
              {scannerOpen && permission?.granted ? (
                <CameraView 
                  style={styles.cameraView} 
                  facing="back"
                  onBarcodeScanned={handleBarcodeScanned}
                />
              ) : (
                <View style={styles.scannerPlaceholder} />
              )}
              
              <View style={styles.scannerOverlay}>
                <View style={[styles.cornerBox, styles.cornerTL]} />
                <View style={[styles.cornerBox, styles.cornerTR]} />
                <View style={[styles.cornerBox, styles.cornerBL]} />
                <View style={[styles.cornerBox, styles.cornerBR]} />
                <View style={styles.scannerLaser} />
              </View>
            </View>

            <TouchableOpacity style={styles.openScannerBtnWrap} activeOpacity={0.8} onPress={handleOpenScanner}>
              <LinearGradient
                colors={['#6A52FC', '#429BFB']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.openScannerGradient}
              >
                <Ionicons name="scan-outline" size={20} color="#FFF" style={{marginRight: 8}} />
                <Text style={styles.openScannerText}>Open scanner</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.manualUpiBtn} 
              activeOpacity={0.8}
              onPress={() => navigation.navigate('SendMoney')}
            >
              <Text style={styles.manualUpiText}>Enter UPI ID manually</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Receiving In Section */}
        <View style={styles.receivingSection}>
          <Text style={styles.receivingLabel}>RECEIVING IN</Text>
          <View style={styles.receivingRow}>
            <Text style={styles.receivingValue}>Primary Savings</Text>
            <Text style={styles.receivingAcc}>.... 799</Text>
          </View>
        </View>

        <View style={styles.securityBadge}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#8892A6" />
          <Text style={styles.securityText}>UPI secured by Finny Bank</Text>
        </View>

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
    paddingBottom: 120, // Tab bar space
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 30,
    padding: 4,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabBtnWrap: {
    flex: 1,
  },
  tabGradient: {
    borderRadius: 26,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabInactive: {
    borderRadius: 26,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabTextActive: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
  },
  tabTextInactive: {
    color: colors.textSecondary,
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
  },
  qrCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  qrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  qrHeaderIcon: {
    marginRight: 12,
  },
  userName: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  userUpi: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
  },
  qrImageContainer: {
    width: 200,
    height: 200,
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    position: 'relative',
  },
  qrImage: {
    width: 180,
    height: 180,
  },
  qrCenterLogoWrap: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrCenterLogoGradient: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrCenterInitial: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-SemiBold',
  },
  scanInstruction: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    marginBottom: 24,
  },
  cardActions: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginRight: 8,
  },
  saveBtnText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  shareBtnWrap: {
    flex: 1,
    marginLeft: 8,
  },
  shareGradient: {
    flexDirection: 'row',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  shareBtnText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  receivingSection: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  receivingLabel: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: 'Poppins-SemiBold',
    letterSpacing: 1,
    marginBottom: 8,
  },
  receivingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receivingValue: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  receivingAcc: {
    color: colors.textSecondary,
    fontSize: 14,
    fontFamily: 'Poppins',
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  securityText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontFamily: 'Poppins',
    marginLeft: 6,
  },
  scanTabContent: {
    alignItems: 'center',
    marginBottom: 24,
  },
  scannerBoxWrapper: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 32,
    overflow: 'hidden',
    marginBottom: 20,
    position: 'relative',
  },
  scannerPlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#E6E6E6', // Light grey box from screenshot
  },
  cameraView: {
    ...StyleSheet.absoluteFillObject,
  },
  scannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerBox: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderColor: colors.textPrimary,
    borderWidth: 0,
  },
  cornerTL: {
    top: '30%',
    left: '30%',
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 12,
  },
  cornerTR: {
    top: '30%',
    right: '30%',
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 12,
  },
  cornerBL: {
    bottom: '30%',
    left: '30%',
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 12,
  },
  cornerBR: {
    bottom: '30%',
    right: '30%',
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 12,
  },
  scannerLaser: {
    width: '100%',
    height: 2,
    backgroundColor: '#A582F7',
    shadowColor: '#A582F7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5,
  },
  openScannerBtnWrap: {
    width: '100%',
    marginBottom: 12,
  },
  openScannerGradient: {
    flexDirection: 'row',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  openScannerText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  manualUpiBtn: {
    width: '100%',
    backgroundColor: colors.surfaceLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  manualUpiText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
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
