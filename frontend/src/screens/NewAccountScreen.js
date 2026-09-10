import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Modal,
  ActivityIndicator,
  Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

let DateTimePicker;
if (Platform.OS !== 'web') {
  DateTimePicker = require('@react-native-community/datetimepicker').default;
}

import ScreenBackground from '../components/ScreenBackground';
import { colors, shadows, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import CountryCodePickerModal, { countries } from '../components/CountryCodePickerModal';
import WebCalendarModal from '../components/WebCalendarModal';
import FileUploadPlaceholder from '../components/FileUploadPlaceholder';
import { getBranchDetails } from '../utils/branchHelper';

const TOTAL_STEPS = 7;

const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');


export default function NewAccountScreen({ navigation }) {
  const [currentStep, setCurrentStep] = useState(1);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerKey, setDatePickerKey] = useState(null);
  const [tempDate, setTempDate] = useState(new Date());
  const [validationError, setValidationError] = useState('');
  
  const { userProfile, userId, token } = useUser();
  const [autoFilled, setAutoFilled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('Submitting your application...');
  const [successData, setSuccessData] = useState(null);
  const [sameAsCurrent, setSameAsCurrent] = useState(false);
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [countryCode, setCountryCode] = useState('+91');
  const [showWebCalendar, setShowWebCalendar] = useState(false);
  const [webCalendarKey, setWebCalendarKey] = useState(null);
  const [viewDate, setViewDate] = useState(new Date());

  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const getSelectedCountry = () => {
    return countries.find(c => c.code.trim() === countryCode.trim()) || countries[0];
  };

  // Auto-fill existing details from userProfile
  React.useEffect(() => {
    if (userProfile && !autoFilled) {
      setFormData(prev => ({
        ...prev,
        fullName: prev.fullName || `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim(),
        email: prev.email || userProfile.email || '',
        mobile: prev.mobile || (userProfile.phone ? String(userProfile.phone) : ''),
        resAddress: prev.resAddress || `${userProfile.city || ''}, ${userProfile.state || ''}`.replace(/^,\s*/, '').trim(),
        permAddress: prev.permAddress || `${userProfile.city || ''}, ${userProfile.state || ''}`.replace(/^,\s*/, '').trim(),
        income: prev.income || (userProfile.annual_income ? String(userProfile.annual_income) : '')
      }));
      setAutoFilled(true);
    }
  }, [userProfile, autoFilled]);

  // Form State (just placeholders for UI interactivity)
  const [formData, setFormData] = useState({
    // Step 1: Personal
    fullName: '',
    dob: '',
    gender: '',
    parentName: '',
    maritalStatus: '',
    // Step 2: Contact
    mobile: '',
    email: '',
    resAddress: '',
    permAddress: '',
    // Step 3: KYC
    kycType: '',
    aadhaar: '',
    pan: '',
    passport: '',
    voterId: '',
    drivingLicense: '',
    // Step 4: Photo & Signature (boolean flags for uploaded state)
    photoUploaded: false,
    signatureUploaded: false,
    // Step 5: Employment
    occupation: '',
    company: '',
    income: '',
    // Step 6: Preferences
    accountType: '',
    debitCard: '',
    chequeBook: '',
    netBanking: '',
    // Step 7: Nominee
    nomineeName: '',
    nomineeRelation: '',
    nomineeDob: ''
  });

  // Sync Residential Address to Permanent Address when checkbox is checked
  React.useEffect(() => {
    if (sameAsCurrent) {
      setFormData(prev => ({ ...prev, permAddress: prev.resAddress }));
    }
  }, [formData.resAddress, sameAsCurrent]);

  // Parse out country code from auto-filled mobile number on load
  React.useEffect(() => {
    if (formData && formData.mobile && String(formData.mobile).startsWith('+')) {
      const match = String(formData.mobile).match(/^(\+\d{1,4})\s*(.*)$/);
      if (match) {
        setCountryCode(match[1]);
        setFormData(prev => ({ ...prev, mobile: match[2] }));
      }
    }
  }, [autoFilled]);

  const updateForm = (key, value) => {
    if (key === 'permAddress' && sameAsCurrent && value !== formData.resAddress) {
      setSameAsCurrent(false);
    }
    setFormData(prev => ({ ...prev, [key]: value }));
    setValidationError('');
  };

  const validateStep = (step) => {
    switch (step) {
      case 1:
        if (!formData.fullName || !formData.fullName.trim()) return 'Please enter your Full Name';
        if (!formData.dob || !formData.dob.trim()) return 'Please enter your Date of Birth';
        if (!formData.gender) return 'Please select your Gender';
        if (!formData.parentName || !formData.parentName.trim()) return 'Please enter parent name';
        break;
      case 2:
        if (!formData.mobile || !formData.mobile.trim()) return 'Please enter your Mobile Number';
        if (!formData.email || !formData.email.trim()) return 'Please enter your Email Address';
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.email.trim())) return 'Please enter a valid Email Address';
        if (!formData.resAddress || !formData.resAddress.trim()) return 'Please enter your Residential Address';
        if (!formData.permAddress || !formData.permAddress.trim()) return 'Please enter your Permanent Address';
        break;
      case 3:
        if (!formData.kycType) return 'Please select a Verification Type';
        const docNum = formData[formData.kycType]?.trim() || '';
        if (!docNum) {
          const kycLabels = {
            aadhaar: 'Aadhaar Card number',
            pan: 'PAN Card code',
            passport: 'Passport number',
            voterId: 'Voter ID number',
            drivingLicense: 'Driving License number'
          };
          return `Please enter your ${kycLabels[formData.kycType] || 'Identification number'}`;
        }
        if (formData.kycType === 'aadhaar' && docNum.replace(/\s/g, '').length !== 12) {
          return 'Aadhaar number must be exactly 12 digits';
        }
        if (formData.kycType === 'pan' && docNum.replace(/\s/g, '').length !== 10) {
          return 'PAN Card number must be exactly 10 characters';
        }
        break;
      case 4:
        if (!formData.photoUploaded) return 'Please upload your Passport-size Photo';
        if (!formData.signatureUploaded) return 'Please upload your Digital Signature';
        break;
      case 5:
        if (!formData.occupation || !formData.occupation.trim()) return 'Please enter your Occupation';
        if (!formData.company || !formData.company.trim()) return 'Please enter your Company Name';
        if (!formData.income || !formData.income.trim()) return 'Please enter your Annual Income';
        if (isNaN(Number(formData.income.trim())) || Number(formData.income.trim()) < 0) {
          return 'Please enter a valid Annual Income amount';
        }
        break;
      case 6:
        if (!formData.accountType) return 'Please select an Account Type';
        if (!formData.debitCard) return 'Please select Debit Card Requirement';
        if (!formData.chequeBook) return 'Please select Cheque Book Requirement';
        if (!formData.netBanking) return 'Please select Internet/Mobile Banking Preference';
        break;
      case 7:
        if (!formData.nomineeName || !formData.nomineeName.trim()) return 'Please enter Nominee Name';
        if (!formData.nomineeRelation || !formData.nomineeRelation.trim()) return 'Please enter Relationship with Nominee';
        break;
    }
    return null;
  };

  const handleNext = async () => {
    // Validate current step before moving forward
    const errorMsg = validateStep(currentStep);
    if (errorMsg) {
      setValidationError(errorMsg);
      return;
    }
    setValidationError('');

    if (currentStep < TOTAL_STEPS) {
      setCurrentStep(prev => prev + 1);
    } else {
      setLoading(true);
      setLoadingText('Compressing and preparing files...');
      try {
        const body = new FormData();
        
        // Exclude the actual File objects from the serialized JSON data
        const { photoUploadedFile, signatureUploadedFile, ...formMeta } = formData;

        // Escape HTML characters to prevent XSS
        const sanitizedFormMeta = {};
        for (const k in formMeta) {
          if (typeof formMeta[k] === 'string') {
            sanitizedFormMeta[k] = formMeta[k]
              .trim()
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&#x27;")
              .replace(/\//g, "&#x2F;");
          } else {
            sanitizedFormMeta[k] = formMeta[k];
          }
        }

        const fullMobile = `${countryCode} ${sanitizedFormMeta.mobile || ''}`.replace(/\s+/g, ' ').trim();
        const dataToSend = {
          ...sanitizedFormMeta,
          mobile: fullMobile
        };
        body.append('data', JSON.stringify(dataToSend));

        if (formData.photoUploadedFile) {
          if (Platform.OS === 'web') {
            body.append('photo', formData.photoUploadedFile, formData.photoUploadedFile.name);
          } else {
            body.append('photo', formData.photoUploadedFile);
          }
        }

        if (formData.signatureUploadedFile) {
          if (Platform.OS === 'web') {
            body.append('signature', formData.signatureUploadedFile, formData.signatureUploadedFile.name);
          } else {
            body.append('signature', formData.signatureUploadedFile);
          }
        }

        const headers = {};
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        } else {
          headers['x-demo-user'] = String(userId || 1);
        }

        setLoadingText('Uploading files to Azure Blob Storage & setting up Cosmos DB documents... (This may take a moment)');

        const response = await fetch(`${BASE_URL}/api/accounts/open`, {
          method: 'POST',
          headers,
          body
        });

        setLoadingText('Activating and finalising account...');

        const resData = await response.json();
        if (!response.ok) {
          throw new Error(resData.error || 'Failed to submit account opening application.');
        }

        setSuccessData(resData);
      } catch (err) {
        setValidationError(err.message || 'An error occurred during submission.');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleBack = () => {
    setValidationError('');
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
    } else {
      navigation.goBack();
    }
  };

  const renderInput = (label, key, placeholder, isMandatory = true, keyboardType = 'default') => (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>
        {label} {isMandatory && <Text style={styles.mandatory}>*</Text>}
      </Text>
      <TextInput
        style={styles.textInput}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        value={formData[key]}
        onChangeText={(val) => updateForm(key, val)}
        keyboardType={keyboardType}
      />
    </View>
  );

  const renderPhoneInput = (label, key, placeholder, isMandatory = true) => {
    const selected = getSelectedCountry();
    return (
      <View style={styles.inputContainer}>
        <Text style={styles.inputLabel}>
          {label} {isMandatory && <Text style={styles.mandatory}>*</Text>}
        </Text>
        <View style={styles.phoneInputRow}>
          {/* Country Code Trigger */}
          <TouchableOpacity
            style={styles.countryPickerButton}
            onPress={() => setShowCountryPicker(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.countryPickerFlag}>{selected.flag}</Text>
            <Text style={styles.countryPickerCode}>{selected.code.trim()}</Text>
            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
          </TouchableOpacity>

          {/* Main Phone Input */}
          <TextInput
            style={[styles.textInput, styles.phoneTextInput]}
            placeholder={placeholder}
            placeholderTextColor={colors.textSecondary}
            value={formData[key]}
            onChangeText={(val) => updateForm(key, val)}
            keyboardType="phone-pad"
          />
        </View>
      </View>
    );
  };

  const renderOptions = (label, key, options, isMandatory = true) => (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>
        {label} {isMandatory && <Text style={styles.mandatory}>*</Text>}
      </Text>
      <View style={styles.optionsContainer}>
        {options.map(option => {
          const optValue = option.id || option;
          const optLabel = option.label || option;
          return (
            <TouchableOpacity
              key={optValue}
              style={[styles.optionPill, formData[key] === optValue && styles.optionPillActive]}
              onPress={() => updateForm(key, optValue)}
            >
              <Text style={[styles.optionText, formData[key] === optValue && styles.optionTextActive]}>
                {optLabel}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const openDatePicker = (key) => {
    setDatePickerKey(key);
    if (formData[key]) {
      const parts = formData[key].split('/');
      if (parts.length === 3) {
        setTempDate(new Date(parts[2], parts[1] - 1, parts[0]));
      } else {
        setTempDate(new Date());
      }
    } else {
      setTempDate(new Date());
    }
    setShowDatePicker(true);
  };

  const openWebCalendar = (key) => {
    setWebCalendarKey(key);
    if (formData[key]) {
      const parts = formData[key].split('/');
      if (parts.length === 3) {
        setViewDate(new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10)));
      } else {
        setViewDate(new Date());
      }
    } else {
      setViewDate(new Date());
    }
    setShowWebCalendar(true);
  };

  const onDateChange = (event, selectedDate) => {
    if (event.type === 'dismissed') {
      setShowDatePicker(false);
      return;
    }
    if (selectedDate) {
      setTempDate(selectedDate);
      const day = selectedDate.getDate().toString().padStart(2, '0');
      const month = (selectedDate.getMonth() + 1).toString().padStart(2, '0');
      const year = selectedDate.getFullYear();
      updateForm(datePickerKey, `${day}/${month}/${year}`);
      
      if (Platform.OS === 'android') {
        setShowDatePicker(false);
      }
    }
  };

  const renderDatePicker = (label, key, placeholder, isMandatory = true) => {
    return (
      <View style={styles.inputContainer}>
        <Text style={styles.inputLabel}>
          {label} {isMandatory && <Text style={styles.mandatory}>*</Text>}
        </Text>
        
        <TouchableOpacity
          style={[styles.textInput, { justifyContent: 'center' }]}
          onPress={() => Platform.OS === 'web' ? openWebCalendar(key) : openDatePicker(key)}
          activeOpacity={0.8}
        >
          <Text style={{ color: formData[key] ? colors.textPrimary : colors.textSecondary, fontFamily: 'Poppins', fontSize: 14 }}>
            {formData[key] || placeholder}
          </Text>
          <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} style={{ position: 'absolute', right: 16 }} />
        </TouchableOpacity>
      </View>
    );
  };



  const handleUpload = (key) => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/gif,image/webp';
      input.onchange = (e) => {
        const file = e.target?.files?.[0];
        if (file) {
          const allowedExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
          const fileExtension = file.name.split('.').pop().toLowerCase();
          if (!allowedExtensions.includes(fileExtension)) {
            setValidationError('Only image files (jpg, jpeg, png, gif, webp) are allowed.');
            return;
          }
          if (file.size > 5 * 1024 * 1024) {
            setValidationError('Image file size must be less than 5MB.');
            return;
          }
          setValidationError('');
          updateForm(key, true);
          updateForm(key + 'File', file);
        }
      };
      input.click();
    } else {
      updateForm(key, true);
      updateForm(key + 'File', {
        uri: 'https://via.placeholder.com/300.png',
        name: key === 'photoUploaded' ? 'photo.png' : 'signature.png',
        type: 'image/png'
      });
    }
  };

  const renderUploadPlaceholder = (label, key, isMandatory = true) => {
    return (
      <FileUploadPlaceholder
        label={label}
        isUploaded={formData[key]}
        onUpload={() => handleUpload(key)}
        isMandatory={isMandatory}
      />
    );
  };

  const renderAutoFillBanner = () => {
    if (!userProfile) return null;
    return (
      <View style={styles.autoFillBanner}>
        <Ionicons name="sparkles" size={16} color={colors.primary} style={{ marginRight: 8 }} />
        <Text style={styles.autoFillBannerText}>
          Existing details auto-filled from your profile!
        </Text>
      </View>
    );
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <View>
            <Text style={styles.stepTitle}>Personal Details</Text>
            <Text style={styles.stepSubtitle}>Let's start with your basic information.</Text>
            {renderAutoFillBanner()}
            {renderInput('Full Name', 'fullName', 'Enter your full name')}
            {renderDatePicker('Date of Birth', 'dob', 'DD/MM/YYYY')}
            {renderOptions('Gender', 'gender', ['Male', 'Female', 'Other'])}
            {renderInput('Father’s / Mother’s Name', 'parentName', 'Enter parent name')}
            {renderOptions('Marital Status', 'maritalStatus', ['Single', 'Married'], false)}
          </View>
        );
      case 2:
        return (
          <View>
            <Text style={styles.stepTitle}>Contact Information</Text>
            <Text style={styles.stepSubtitle}>How can we reach you?</Text>
            {renderAutoFillBanner()}
            {renderPhoneInput('Mobile Number', 'mobile', 'Enter 10-digit number')}
            {renderInput('Email Address', 'email', 'Enter email address', true, 'email-address')}
            {renderInput('Residential Address', 'resAddress', 'Current address')}
            
            {/* Same as Current Address Checkbox */}
            <TouchableOpacity 
              style={styles.checkboxContainer} 
              activeOpacity={0.8}
              onPress={() => setSameAsCurrent(!sameAsCurrent)}
            >
              <Ionicons 
                name={sameAsCurrent ? "checkbox" : "square-outline"} 
                size={20} 
                color={sameAsCurrent ? colors.primary : colors.textSecondary} 
              />
              <Text style={styles.checkboxLabel}>Same as Current Address</Text>
            </TouchableOpacity>

            {renderInput('Permanent Address', 'permAddress', 'Permanent address')}
          </View>
        );
      case 3:
        const kycOptions = [
          { id: 'aadhaar', label: 'Aadhaar Card', placeholder: '12-digit Aadhaar number' },
          { id: 'pan', label: 'PAN Card', placeholder: '10-character PAN' },
          { id: 'passport', label: 'Passport', placeholder: 'Passport number' },
          { id: 'voterId', label: 'Voter ID', placeholder: 'Voter ID number' },
          { id: 'drivingLicense', label: 'Driving License', placeholder: 'DL number' },
        ];
        return (
          <View>
            <Text style={styles.stepTitle}>Identity Proof (KYC)</Text>
            <Text style={styles.stepSubtitle}>Please select your verification type and provide the identification number.</Text>
            
            <Text style={styles.inputLabel}>Type of Verification <Text style={styles.mandatory}>*</Text></Text>
            <View style={styles.optionsContainer}>
              {kycOptions.map(option => (
                <TouchableOpacity
                  key={option.id}
                  style={[styles.optionPill, formData.kycType === option.id && styles.optionPillActive]}
                  onPress={() => updateForm('kycType', option.id)}
                >
                  <Text style={[styles.optionText, formData.kycType === option.id && styles.optionTextActive]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {formData.kycType ? (
              <View style={{ marginTop: 20 }}>
                {renderInput(
                  kycOptions.find(o => o.id === formData.kycType).label,
                  formData.kycType,
                  kycOptions.find(o => o.id === formData.kycType).placeholder
                )}
              </View>
            ) : null}
          </View>
        );
      case 4:
        return (
          <View>
            <Text style={styles.stepTitle}>Photograph & Signature</Text>
            <Text style={styles.stepSubtitle}>Upload your digital assets.</Text>
            {renderUploadPlaceholder('Passport-size Photo', 'photoUploaded')}
            {renderUploadPlaceholder('Digital Signature', 'signatureUploaded')}
          </View>
        );
      case 5:
        return (
          <View>
            <Text style={styles.stepTitle}>Employment / Income Details</Text>
            <Text style={styles.stepSubtitle}>Help us understand your finances.</Text>
            {renderAutoFillBanner()}
            {renderInput('Occupation', 'occupation', 'e.g. Salaried, Self-employed')}
            {renderInput('Company Name', 'company', 'Enter your employer name')}
            {renderInput('Annual Income', 'income', 'e.g. 500000', true, 'numeric')}
          </View>
        );
      case 6:
        return (
          <View>
            <Text style={styles.stepTitle}>Account Preferences</Text>
            <Text style={styles.stepSubtitle}>Customize your account features.</Text>
            {renderOptions('Type of Account', 'accountType', ['Savings', 'Current'])}
            {renderOptions('Debit Card Requirement', 'debitCard', ['Yes', 'No'])}
            {renderOptions('Cheque Book Requirement', 'chequeBook', ['Yes', 'No'])}
            {renderOptions('Internet / Mobile Banking', 'netBanking', ['Yes', 'No'])}
          </View>
        );
      case 7:
        return (
          <View>
            <Text style={styles.stepTitle}>Nominee Details</Text>
            <Text style={styles.stepSubtitle}>Add a beneficiary for your account.</Text>
            {renderInput('Nominee Name', 'nomineeName', 'Enter nominee name')}
            {renderInput('Relationship with Nominee', 'nomineeRelation', 'e.g. Spouse, Parent')}
            {renderDatePicker('Nominee Date of Birth (if minor)', 'nomineeDob', 'DD/MM/YYYY')}
          </View>
        );
      default:
        return null;
    }
  };

  const isKycApproved = userProfile && (userProfile.kyc_status === 'Approved' || userProfile.kyc_status === 'approved');

  if (!isKycApproved) {
    return (
      <ScreenBackground edges={['top', 'bottom']}>
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.progressContainer}>
              <Text style={styles.progressText}>KYC Verification Required</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.kycRequiredContainer}>
            <View style={styles.kycCard}>
              <View style={styles.kycIconContainer}>
                <Ionicons name="shield-outline" size={44} color="#FFB84D" />
              </View>
              <Text style={styles.kycTitle}>KYC Verification Required</Text>
              <Text style={styles.kycDescription}>
                To open a new digital bank account, your identity details must first be verified. Please complete the KYC verification to proceed.
              </Text>

              <TouchableOpacity
                style={styles.kycButton}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('Kyc')}
              >
                <LinearGradient
                  colors={['#00D9A5', '#00B88F']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.kycButtonGradient}
                >
                  <Text style={styles.kycButtonText}>VERIFY KYC NOW</Text>
                  <Ionicons name="shield-checkmark" size={18} color="#0B0830" />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground edges={['top', 'bottom']}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleBack} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.progressContainer}>
            <Text style={styles.progressText}>Step {currentStep} of {TOTAL_STEPS}</Text>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${(currentStep / TOTAL_STEPS) * 100}%` }]} />
            </View>
          </View>
          <View style={{ width: 40 }} /> {/* Spacer to center the progress bar */}
        </View>

        <KeyboardAvoidingView 
          style={{ flex: 1 }} 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Form Content */}
            <View style={styles.formCard}>
              {renderStepContent()}
              
              {!!validationError && (
                <View style={styles.inlineErrorContainer}>
                  <Ionicons name="alert-circle-outline" size={16} color={colors.error} style={{ marginRight: 6 }} />
                  <Text style={styles.inlineErrorText}>{validationError}</Text>
                </View>
              )}
            </View>

            {/* Bottom Actions */}
            <View style={styles.bottomActions}>
              <TouchableOpacity
                style={styles.actionButton}
                activeOpacity={0.8}
                onPress={handleNext}
              >
                <LinearGradient
                  colors={['rgba(90, 64, 195, 1)', 'rgba(66, 155, 251, 1)']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.gradientButton}
                >
                  <Text style={styles.actionButtonText}>
                    {currentStep === TOTAL_STEPS ? 'Submit Application' : 'Next'}
                  </Text>
                  <Ionicons 
                    name={currentStep === TOTAL_STEPS ? 'checkmark' : 'arrow-forward'} 
                    size={20} 
                    color="#FFF" 
                    style={{ marginLeft: 8 }}
                  />
                </LinearGradient>
              </TouchableOpacity>
            </View>

          </ScrollView>
        </KeyboardAvoidingView>

        {/* Date Pickers (Mobile) */}
        {Platform.OS === 'ios' && showDatePicker ? (
          <Modal transparent={true} animationType="slide">
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
              <View style={{ backgroundColor: colors.surface, padding: 16 }}>
                <View style={{ alignItems: 'flex-end', marginBottom: 10 }}>
                  <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                    <Text style={{ color: colors.primary, fontFamily: 'Poppins-SemiBold', fontSize: 16 }}>Done</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempDate}
                  mode="date"
                  display="spinner"
                  onChange={onDateChange}
                  maximumDate={new Date()}
                  textColor={colors.textPrimary}
                />
              </View>
            </View>
          </Modal>
        ) : Platform.OS === 'android' && showDatePicker ? (
          <DateTimePicker
            value={tempDate}
            mode="date"
            display="default"
            onChange={onDateChange}
            maximumDate={new Date()}
          />
        ) : null}

        {/* Loading Overlay */}
        {loading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>{loadingText}</Text>
          </View>
        )}

        {/* Success Modal */}
        <Modal
          visible={successData !== null}
          transparent={true}
          animationType="fade"
        >
          <View style={styles.successOverlay}>
            <View style={styles.passbookCard}>
              {/* Passbook Header */}
              <View style={styles.passbookHeader}>
                <View>
                  <Text style={styles.passbookBrand}>FINNY DIGITAL BANK</Text>
                  <Text style={styles.passbookSubBrand}>OFFICIAL PASSBOOK SUMMARY</Text>
                </View>
                <Ionicons name="sparkles" size={22} color={colors.primary} />
              </View>

              <Text style={styles.passbookTitle}>ACCOUNT OPENED SUCCESSFULLY</Text>

              {/* Passbook Content: Photo & Key Details */}
              <View style={styles.passbookContent}>
                {/* Left: Photo Frame */}
                <View style={styles.passbookPhotoWrap}>
                  <Image
                    source={
                      successData?.photoUrl
                        ? { uri: successData.photoUrl }
                        : (userProfile?.avatar_url
                          ? { uri: userProfile.avatar_url }
                          : (formData.gender?.toLowerCase() === 'female'
                            ? require('../../assets/LadyAvatar.png')
                            : require('../../assets/finnybot.png')))
                    }
                    style={styles.passbookPhoto}
                    resizeMode="cover"
                  />
                  <View style={styles.verifiedStamp}>
                    <Text style={styles.verifiedStampText}>VERIFIED</Text>
                  </View>
                </View>

                {/* Right: Personal Details */}
                <View style={styles.passbookFields}>
                  <View style={styles.passbookRow}>
                    <Text style={styles.passbookLabel}>ACCOUNT HOLDER</Text>
                    <Text style={styles.passbookVal}>
                      {userProfile ? `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim() : 'Holder Name'}
                    </Text>
                  </View>
                  <View style={styles.passbookRow}>
                    <Text style={styles.passbookLabel}>CUSTOMER ID</Text>
                    <Text style={styles.passbookVal}>{userId || '50009'}</Text>
                  </View>
                  <View style={styles.passbookRow}>
                    <Text style={styles.passbookLabel}>ACCOUNT TYPE</Text>
                    <Text style={styles.passbookVal}>{successData?.accountType || 'Savings'}</Text>
                  </View>
                </View>
              </View>

              {/* Passbook Footer Grid: Number, Branch, IFSC */}
              <View style={styles.passbookGrid}>
                <View style={styles.passbookGridItemFull}>
                  <Text style={styles.passbookLabel}>ACCOUNT NUMBER</Text>
                  <Text style={styles.passbookNumberVal}>{successData?.accountNumber}</Text>
                </View>
                <View style={styles.passbookGridItem}>
                  <Text style={styles.passbookLabel}>BRANCH NAME</Text>
                  <Text style={styles.passbookVal}>{getBranchDetails(userProfile?.city).branch}</Text>
                </View>
                <View style={[styles.passbookGridItem, { borderRightWidth: 0 }]}>
                  <Text style={styles.passbookLabel}>IFSC CODE</Text>
                  <Text style={styles.passbookVal}>{getBranchDetails(userProfile?.city).ifsc}</Text>
                </View>
              </View>

              {/* Disclaimer */}
              <Text style={styles.passbookDisclaimer}>
                🛡️ This is an electronically generated digital passbook. KYC documents have been successfully validated and archived in secure Azure Storage.
              </Text>

              <TouchableOpacity
                style={styles.successCta}
                activeOpacity={0.8}
                onPress={() => {
                  setSuccessData(null);
                  navigation.reset({
                    index: 0,
                    routes: [{ name: 'Main' }]
                  });
                }}
              >
                <LinearGradient
                  colors={['#00D9A5', '#00B4D8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.successCtaGradient}
                >
                  <Text style={styles.successCtaText}>Go to Home Screen</Text>
                  <Ionicons name="home-outline" size={20} color="#FFFFFF" style={{ marginLeft: 8 }} />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <CountryCodePickerModal
          visible={showCountryPicker}
          onClose={() => setShowCountryPicker(false)}
          countryCode={countryCode}
          onSelect={(code) => setCountryCode(code)}
        />

        <WebCalendarModal
          visible={showWebCalendar}
          onClose={() => setShowWebCalendar(false)}
          value={formData[webCalendarKey]}
          onSelect={(date) => updateForm(webCalendarKey, date)}
        />

      </SafeAreaView>
    </ScreenBackground>
  );
}

const getStyles = () => StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  progressContainer: {
    alignItems: 'center',
    flex: 1,
  },
  progressText: {
    color: colors.textSecondary,
    fontFamily: 'Poppins',
    fontSize: 13,
    marginBottom: 6,
  },
  progressBarBg: {
    height: 6,
    width: '60%',
    backgroundColor: colors.surface,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: 40,
  },
  formCard: {
    backgroundColor: 'rgba(3, 4, 15, 0.7)',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.medium,
  },
  stepTitle: {
    fontSize: 22,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  stepSubtitle: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    marginBottom: 24,
  },
  inputContainer: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  mandatory: {
    color: '#FF4D4D',
  },
  textInput: {
    height: 52,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    paddingHorizontal: 16,
    color: colors.textPrimary,
    fontFamily: 'Poppins',
    fontSize: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  optionPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionPillActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(99, 62, 248, 0.2)',
  },
  optionText: {
    color: colors.textSecondary,
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
  },
  optionTextActive: {
    color: colors.primary,
  },
  uploadButton: {
    height: 60,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadButtonSuccess: {
    borderColor: '#4CAF50',
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
  },
  uploadText: {
    color: colors.primary,
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    marginLeft: 8,
  },
  bottomActions: {
    marginTop: 30,
    alignItems: 'center',
  },
  actionButton: {
    width: '100%',
    height: 56,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    ...shadows.large,
  },
  gradientButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 16,
  },
  autoFillBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 217, 165, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 217, 165, 0.25)',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.lg,
  },
  autoFillBannerText: {
    color: colors.primary,
    fontFamily: 'Poppins-Medium',
    fontSize: 13,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 22, 40, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  loadingText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Medium',
    fontSize: 16,
    marginTop: 16,
  },
  successOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 40, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  passbookCard: {
    backgroundColor: 'rgba(17, 29, 49, 0.95)',
    borderWidth: 1.5,
    borderColor: '#1E2D45',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    width: '100%',
    maxWidth: 420,
    ...shadows.large,
  },
  passbookHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: spacing.sm,
    marginBottom: spacing.md,
  },
  passbookBrand: {
    fontSize: 15,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
    letterSpacing: 1,
  },
  passbookSubBrand: {
    fontSize: 9,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  passbookTitle: {
    fontSize: 12,
    fontFamily: 'Poppins-Bold',
    color: '#FFB84D',
    textAlign: 'center',
    letterSpacing: 1,
    marginBottom: spacing.md,
  },
  passbookContent: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  passbookPhotoWrap: {
    position: 'relative',
    width: 96,
    height: 116,
    borderRadius: borderRadius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    backgroundColor: 'rgba(10, 22, 40, 0.6)',
  },
  passbookPhoto: {
    width: '100%',
    height: '100%',
  },
  verifiedStamp: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(0, 217, 165, 0.85)',
    borderRadius: 4,
    paddingVertical: 2,
    alignItems: 'center',
  },
  verifiedStampText: {
    fontSize: 8,
    fontFamily: 'Poppins-Bold',
    color: '#0A1628',
    letterSpacing: 0.5,
  },
  passbookFields: {
    flex: 1,
    justifyContent: 'space-between',
  },
  passbookRow: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    paddingBottom: 4,
    marginBottom: 4,
  },
  passbookLabel: {
    fontSize: 8,
    fontFamily: 'Poppins-Bold',
    color: colors.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  passbookVal: {
    fontSize: 12,
    fontFamily: 'Poppins-SemiBold',
    color: colors.textPrimary,
  },
  passbookGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: 'rgba(10, 22, 40, 0.4)',
    marginBottom: spacing.md,
  },
  passbookGridItem: {
    width: '50%',
    padding: spacing.sm,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
  },
  passbookGridItemFull: {
    width: '100%',
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  passbookNumberVal: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
    letterSpacing: 1.5,
  },
  passbookDisclaimer: {
    fontSize: 9,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 14,
    marginBottom: spacing.md,
  },
  successCta: {
    width: '100%',
    height: 52,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  successCtaGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCtaText: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-SemiBold',
    fontSize: 15,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: -8,
    gap: 8,
  },
  checkboxLabel: {
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
  },
  phoneInputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  countryPickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 52,
    gap: 6,
  },
  countryPickerFlag: {
    fontSize: 18,
  },
  countryPickerCode: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  phoneTextInput: {
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 40, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  countryPickerModalContent: {
    width: '100%',
    maxWidth: 320,
    maxHeight: '50%',
    backgroundColor: 'rgba(17, 29, 49, 0.98)',
    borderWidth: 1.5,
    borderColor: '#1E2D45',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.large,
  },
  countryPickerModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: spacing.sm,
    marginBottom: spacing.md,
  },
  countryPickerModalTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  countryItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: borderRadius.md,
    marginBottom: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  countryItemRowActive: {
    backgroundColor: 'rgba(99, 62, 248, 0.15)',
    borderWidth: 1,
    borderColor: colors.primary,
  },
  countryItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  countryItemFlag: {
    fontSize: 20,
  },
  countryItemName: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  countryItemCode: {
    fontSize: 14,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
  },
  webCalendarCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: 'rgba(17, 29, 49, 0.98)',
    borderWidth: 1.5,
    borderColor: '#1E2D45',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...shadows.large,
  },
  webCalendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: spacing.sm,
  },
  calendarNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarHeaderTitles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calendarMonthTitle: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
  },
  yearPickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  webYearOption: {
    backgroundColor: '#111D31',
    color: colors.textPrimary,
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  weekdayText: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontFamily: 'Poppins-Bold',
    color: colors.textSecondary,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayGridCell: {
    width: '14.28%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    marginBottom: 4,
  },
  dayGridCellEmpty: {
    backgroundColor: 'transparent',
  },
  dayGridCellActive: {
    backgroundColor: colors.primary,
    ...shadows.medium,
  },
  dayGridText: {
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  dayGridTextActive: {
    color: colors.textPrimary,
    fontFamily: 'Poppins-Bold',
  },
  kycRequiredContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    minHeight: 400,
  },
  kycCard: {
    backgroundColor: 'rgba(3, 4, 15, 0.75)',
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    alignSelf: 'center',
    ...shadows.large,
    ...Platform.select({ web: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } }),
  },
  kycIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 184, 77, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#FFB84D',
  },
  kycTitle: {
    fontSize: 22,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
    marginBottom: 12,
    textAlign: 'center',
  },
  kycDescription: {
    fontSize: 14,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  kycButton: {
    width: '100%',
    height: 52,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    ...shadows.medium,
  },
  kycButtonGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  kycButtonText: {
    color: '#0B0830',
    fontFamily: 'Poppins-Bold',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  inlineErrorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.3)',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  inlineErrorText: {
    color: colors.error,
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    flex: 1,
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
