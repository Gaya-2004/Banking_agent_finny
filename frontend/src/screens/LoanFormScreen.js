import React, { useState, useEffect } from 'react';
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
import CountryCodePickerModal from '../components/CountryCodePickerModal';
import WebCalendarModal from '../components/WebCalendarModal';
import FileUploadPlaceholder from '../components/FileUploadPlaceholder';
import { getBranchDetails } from '../utils/branchHelper';
import { colors, shadows, spacing, borderRadius } from '../theme/colors';
import { useUser } from '../context/UserContext';
import { applyForLoan } from '../api/backendClient';

const LOAN_CONFIGS = {
  personal: {
    title: 'Personal Loan',
    steps: 4,
    successMessage: 'Personal Loan Application Submitted Successfully!',
  },
  home: {
    title: 'Home Loan',
    steps: 4,
    successMessage: 'Home Loan Application Submitted Successfully!',
  },
  education: {
    title: 'Education Loan',
    steps: 4,
    successMessage: 'Education Loan Application Submitted Successfully!',
  },
  vehicle: {
    title: 'Vehicle Loan',
    steps: 5,
    successMessage: 'Vehicle Loan Application Submitted Successfully!',
  },
  gold: {
    title: 'Gold Loan',
    steps: 4,
    successMessage: 'Gold Loan Application Submitted Successfully!',
  },
  business: {
    title: 'Business Loan',
    steps: 5,
    successMessage: 'Business Loan Application Submitted Successfully!',
  },
  lap: {
    title: 'Loan Against Property',
    steps: 5,
    successMessage: 'LAP Loan Application Submitted Successfully!',
  },
};

export default function LoanFormScreen({ navigation, route }) {
  const loanType = route.params?.loanType || 'personal';
  const config = LOAN_CONFIGS[loanType] || LOAN_CONFIGS.personal;
  const TOTAL_STEPS = config.steps;

  const [currentStep, setCurrentStep] = useState(1);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerKey, setDatePickerKey] = useState(null);
  const [tempDate, setTempDate] = useState(new Date());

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

  // Auto-fill existing details from userProfile
  useEffect(() => {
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

  // Combined Form State
  const [formData, setFormData] = useState({
    fullName: '',
    dob: '',
    mobile: '',
    email: '',
    resAddress: '',
    permAddress: '',
    kycType: '',
    pan: '',
    aadhaar: '',
    passport: '',
    voterId: '',
    drivingLicense: '',
    addressProofType: '',
    addressProofUploaded: false,
    
    // Personal/Home/Vehicle/Business/LAP Employment Details
    employmentType: '',
    company: '',
    experience: '',
    salarySlipsUploaded: false,
    bankStatementUploaded: false,
    form16Uploaded: false,
    itrUploaded: false,
    businessProofUploaded: false,
    plStatementUploaded: false,
    balanceSheetUploaded: false,
    
    // Gold Details
    goldWeight: '',
    expectedLoanAmount: '',
    branchVisitAgreed: false,

    // Education Details
    courseDuration: '',
    loanAmount: '',
    feeStructureUploaded: false,
    prospectusUploaded: false,
    studentBankStatementUploaded: false,
    collateralUploaded: false,
    coApplicantName: '',
    coApplicantAadhaar: '',
    coApplicantPan: '',
    parentBankStatementUploaded: false,
    coApplicantIncomeProofUploaded: false,
    marksUploaded: false,
    degreeUploaded: false,
    scorecardUploaded: false,
    admissionLetterUploaded: false,

    // Vehicle Details
    quotationUploaded: false,
    proformaInvoiceUploaded: false,

    // Business Details
    businessName: '',
    businessType: '',
    gstUploaded: false,
    tradeLicenseUploaded: false,
    udyamUploaded: false,
    ownershipProofUploaded: false,

    // LAP Details
    titleDeedUploaded: false,
    saleDeedUploaded: false,
    ecUploaded: false,
    taxReceiptsUploaded: false,
    buildingPlanUploaded: false,
    nocUploaded: false,
    existingEmis: '',

    // Credit score & photos
    cibilScore: '',
    photoUploaded: false,
  });

  // Sync Residential Address to Permanent Address when checkbox is checked
  useEffect(() => {
    if (sameAsCurrent) {
      setFormData(prev => ({ ...prev, permAddress: prev.resAddress }));
    }
  }, [formData.resAddress, sameAsCurrent]);

  // Parse out country code from auto-filled mobile number on load
  useEffect(() => {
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
  };

  const handleNext = async () => {
    if (currentStep < TOTAL_STEPS) {
      setCurrentStep(prev => prev + 1);
    } else {
      setLoading(true);
      setLoadingText('Submitting your loan application...');

      try {
        const filesToUpload = [];
        const cleanFormData = { ...formData };
        
        Object.keys(formData).forEach(key => {
          if (key.endsWith('File') && formData[key]) {
            const fieldName = key.replace(/UploadedFile$/, '').replace(/File$/, '');
            filesToUpload.push({
              fieldname: fieldName,
              uri: formData[key].uri || (Platform.OS === 'web' ? URL.createObjectURL(formData[key]) : undefined),
              name: formData[key].name || `${fieldName}.png`,
              type: formData[key].type || 'image/png',
              fileObj: Platform.OS === 'web' ? formData[key] : undefined
            });
            delete cleanFormData[key];
          }
        });

        cleanFormData.loanType = loanType;

        const result = await applyForLoan(cleanFormData, filesToUpload, userId, token);
        console.log('[LOAN SUBMIT SUCCESS]:', result);
        
        setLoading(false);
        alert(config.successMessage);
        
        navigation.reset({
          index: 0,
          routes: [{ name: 'Main' }]
        });
      } catch (err) {
        console.error('[LOAN SUBMIT ERROR]:', err);
        setLoading(false);
        alert(err.message || 'Failed to submit loan application.');
      }
    }
  };

  const handleBack = () => {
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
            <Text style={styles.countryPickerCode}>{countryCode}</Text>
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

  const renderDatePickerField = (label, key, placeholder, isMandatory = true) => {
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
      input.accept = 'image/*';
      input.onchange = (e) => {
        const file = e.target?.files?.[0];
        if (file) {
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

  // Helper to render shared Personal & KYC steps (Steps 1 & 2 for most)
  const renderPersonalStep = () => {
    const isEdu = loanType === 'education';
    return (
      <View>
        <Text style={styles.stepTitle}>{isEdu ? 'Student Details' : 'Personal Details'}</Text>
        <Text style={styles.stepSubtitle}>{isEdu ? 'Provide your basic personal information.' : "Let's start with your basic information."}</Text>
        {renderAutoFillBanner()}
        {renderInput(isEdu ? 'Student Full Name' : 'Full Name', 'fullName', 'Enter your full name')}
        {renderDatePickerField('Date of Birth', 'dob', 'DD/MM/YYYY')}
        {renderPhoneInput('Mobile Number', 'mobile', 'Enter 10-digit number')}
        {renderInput('Email Address', 'email', 'Enter email address', true, 'email-address')}
        {renderInput('Residential Address', 'resAddress', 'Current address')}
        {isEdu && <FileUploadPlaceholder label="Passport-size Photos" isUploaded={formData.photoUploaded} onUpload={() => handleUpload('photoUploaded')} />}
      </View>
    );
  };

  const renderKycStep = () => {
    const isEdu = loanType === 'education';
    if (isEdu) {
      return (
        <View>
          <Text style={styles.stepTitle}>Identity & Academic Records</Text>
          <Text style={styles.stepSubtitle}>Provide your KYC and academic documents.</Text>
          {renderInput('Aadhaar Card Number', 'aadhaar', '12-digit Aadhaar number')}
          {renderInput('PAN Card Number (If available)', 'pan', '10-character PAN', false)}
          {renderInput('Passport Number (Mandatory for abroad)', 'passport', 'Enter passport number', false)}
          
          <View style={{ marginTop: 20 }}>
            <Text style={styles.inputLabel}>Academic Documents <Text style={styles.mandatory}>*</Text></Text>
            <FileUploadPlaceholder label="10th & 12th Mark Sheets" isUploaded={formData.marksUploaded} onUpload={() => handleUpload('marksUploaded')} />
            <FileUploadPlaceholder label="Degree Certificates (for higher studies)" isUploaded={formData.degreeUploaded} onUpload={() => handleUpload('degreeUploaded')} isMandatory={false} />
            <FileUploadPlaceholder label="Entrance Exam Scorecard (NEET/JEE/GRE/etc)" isUploaded={formData.scorecardUploaded} onUpload={() => handleUpload('scorecardUploaded')} isMandatory={false} />
            <FileUploadPlaceholder label="Admission Letter from University" isUploaded={formData.admissionLetterUploaded} onUpload={() => handleUpload('admissionLetterUploaded')} />
          </View>
        </View>
      );
    }

    const isBiz = loanType === 'business';
    const isVeh = loanType === 'vehicle';
    
    // KYC options configurations
    const kycOptions = isVeh ? [
      { id: 'drivingLicense', label: 'Driving License (Preferred)', placeholder: 'DL number' },
      { id: 'aadhaar', label: 'Aadhaar Card', placeholder: '12-digit Aadhaar number' },
      { id: 'passport', label: 'Passport', placeholder: 'Passport number' },
      { id: 'voterId', label: 'Voter ID', placeholder: 'Voter ID number' },
    ] : [
      { id: 'aadhaar', label: 'Aadhaar Card', placeholder: '12-digit Aadhaar number' },
      { id: 'passport', label: 'Passport', placeholder: 'Passport number' },
      { id: 'voterId', label: 'Voter ID', placeholder: 'Voter ID number' },
      { id: 'drivingLicense', label: 'Driving License', placeholder: 'DL number' },
    ];
    
    const addressOptions = ['Aadhaar', 'Electricity bill', 'Rental agreement', 'Passport'];
    
    return (
      <View>
        <Text style={styles.stepTitle}>{isBiz ? 'Personal & Identity Details' : 'Identity & Address Proof'}</Text>
        <Text style={styles.stepSubtitle}>{isBiz ? 'Basic details of the business owner.' : 'Please provide your KYC details.'}</Text>
        {isBiz && renderAutoFillBanner()}
        {isBiz && renderInput('Full Name', 'fullName', 'Enter your full name')}
        {isBiz && renderInput('Mobile Number', 'mobile', 'Enter 10-digit number')}
        {isBiz && renderInput('Email Address', 'email', 'Enter email address', true, 'email-address')}

        <View style={{ marginTop: isBiz ? 20 : 0 }}>
          {isBiz ? (
            renderInput('PAN Card Number (Mandatory)', 'pan', '10-character PAN')
          ) : (
            renderInput(isVeh ? 'PAN Card Number' : 'PAN Card Number (Required for higher amounts)', 'pan', isVeh ? '10-character PAN (Mandatory)' : '10-character PAN', !isVeh)
          )}
          
          <Text style={styles.inputLabel}>{isVeh ? 'Other Identity Proof' : 'Primary Identity Proof'} <Text style={styles.mandatory}>*</Text></Text>
          <View style={styles.optionsContainer}>
            {kycOptions.map(option => (
              <TouchableOpacity key={option.id} style={[styles.optionPill, formData.kycType === option.id && styles.optionPillActive]} onPress={() => updateForm('kycType', option.id)}>
                <Text style={[styles.optionText, formData.kycType === option.id && styles.optionTextActive]}>{option.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {formData.kycType ? renderInput(kycOptions.find(o => o.id === formData.kycType).label, formData.kycType, kycOptions.find(o => o.id === formData.kycType).placeholder) : null}
          
          {renderOptions('Address Proof Type', 'addressProofType', addressOptions)}
          <FileUploadPlaceholder label="Upload Address Proof" isUploaded={formData.addressProofUploaded} onUpload={() => handleUpload('addressProofUploaded')} />
        </View>
      </View>
    );
  };

  const renderEmploymentStep = () => {
    return (
      <View>
        <Text style={styles.stepTitle}>Employment & Income Proof</Text>
        <Text style={styles.stepSubtitle}>Provide details about your employment.</Text>
        {renderOptions('Employment Type', 'employmentType', ['Salaried', 'Self-Employed'])}
        {renderInput('Company Name', 'company', 'Enter your employer or business name')}
        {renderInput('Joining Date / Experience', 'experience', 'e.g. 2 years')}
        
        <View style={{ marginTop: 20 }}>
          <Text style={styles.inputLabel}>Income Proof Documents <Text style={styles.mandatory}>*</Text></Text>
          {formData.employmentType === 'Salaried' ? (
            <>
              <FileUploadPlaceholder label="Last 3–6 months salary slips" isUploaded={formData.salarySlipsUploaded} onUpload={() => handleUpload('salarySlipsUploaded')} />
              <FileUploadPlaceholder label="Last 6 months bank statement" isUploaded={formData.bankStatementUploaded} onUpload={() => handleUpload('bankStatementUploaded')} />
              <FileUploadPlaceholder label="Form 16 (Optional)" isUploaded={formData.form16Uploaded} onUpload={() => handleUpload('form16Uploaded')} isMandatory={false} />
            </>
          ) : (
            <>
              <FileUploadPlaceholder label="Last 2–3 years ITR" isUploaded={formData.itrUploaded} onUpload={() => handleUpload('itrUploaded')} />
              <FileUploadPlaceholder label="Bank statements (6–12 months)" isUploaded={formData.bankStatementUploaded} onUpload={() => handleUpload('bankStatementUploaded')} />
              <FileUploadPlaceholder label="Business proof (GST/Registration)" isUploaded={formData.businessProofUploaded} onUpload={() => handleUpload('businessProofUploaded')} />
            </>
          )}
        </View>
      </View>
    );
  };

  const renderStepContent = () => {
    // ----------------------------------------------------
    // GOLD LOAN FLOW (4 STEPS)
    // ----------------------------------------------------
    if (loanType === 'gold') {
      switch (currentStep) {
        case 1: return renderPersonalStep();
        case 2: return renderKycStep();
        case 3: return (
          <View>
            <Text style={styles.stepTitle}>Gold Details</Text>
            <Text style={styles.stepSubtitle}>Provide details about the gold you wish to pledge.</Text>
            {renderInput('Approximate Gold Weight (in Grams)', 'goldWeight', 'e.g. 50', true, 'numeric')}
            {renderInput('Expected Loan Amount (₹)', 'expectedLoanAmount', 'e.g. 200000', false, 'numeric')}
            
            <View style={styles.noticeBox}>
              <Text style={styles.noticeTitle}>Important Notice</Text>
              <Text style={styles.noticeText}>
                Gold ornaments (usually 18–22 karat) are accepted. Final loan amount is subject to physical assessment of gold purity and weight at the branch.
              </Text>
            </View>
            
            <TouchableOpacity 
              style={[styles.checkboxContainer, { marginTop: 20 }]} 
              activeOpacity={0.8}
              onPress={() => updateForm('branchVisitAgreed', !formData.branchVisitAgreed)}
            >
              <Ionicons 
                name={formData.branchVisitAgreed ? "checkbox" : "square-outline"} 
                size={22} 
                color={formData.branchVisitAgreed ? colors.primary : colors.textSecondary} 
              />
              <Text style={styles.checkboxLabel}>I agree to visit the nearest branch with the original gold ornaments for appraisal.</Text>
            </TouchableOpacity>
          </View>
        );
        case 4: return (
          <View>
            <Text style={styles.stepTitle}>Photographs & Submit</Text>
            <Text style={styles.stepSubtitle}>Final details for your application.</Text>
            <FileUploadPlaceholder label="Passport-size Photos" isUploaded={formData.photoUploaded} onUpload={() => handleUpload('photoUploaded')} />
          </View>
        );
        default: return null;
      }
    }

    // ----------------------------------------------------
    // EDUCATION LOAN FLOW (4 STEPS)
    // ----------------------------------------------------
    if (loanType === 'education') {
      switch (currentStep) {
        case 1: return renderPersonalStep();
        case 2: return renderKycStep();
        case 3: return (
          <View>
            <Text style={styles.stepTitle}>Course & Loan Details</Text>
            <Text style={styles.stepSubtitle}>Information about the course and financial needs.</Text>
            {renderInput('Course Duration (e.g. 4 years)', 'courseDuration', 'Enter duration')}
            {renderInput('Required Loan Amount (₹)', 'loanAmount', 'e.g. 800000', true, 'numeric')}
            
            <View style={{ marginTop: 20 }}>
              <FileUploadPlaceholder label="Fee Structure from College" isUploaded={formData.feeStructureUploaded} onUpload={() => handleUpload('feeStructureUploaded')} />
              <FileUploadPlaceholder label="Prospectus / Offer Letter" isUploaded={formData.prospectusUploaded} onUpload={() => handleUpload('prospectusUploaded')} />
              <FileUploadPlaceholder label="Student Bank Statement (last 6 months)" isUploaded={formData.studentBankStatementUploaded} onUpload={() => handleUpload('studentBankStatementUploaded')} />
            </View>
            
            {Number(formData.loanAmount) > 750000 && (
              <View style={{ marginTop: 20 }}>
                <Text style={styles.inputLabel}>Collateral Documents (Loan > ₹7.5 Lakh) <Text style={styles.mandatory}>*</Text></Text>
                <FileUploadPlaceholder label="Property / FD / Assets Proof" isUploaded={formData.collateralUploaded} onUpload={() => handleUpload('collateralUploaded')} />
              </View>
            )}
          </View>
        );
        case 4: return (
          <View>
            <Text style={styles.stepTitle}>Co-Applicant (Parent/Guardian)</Text>
            <Text style={styles.stepSubtitle}>Details of the financial co-applicant.</Text>
            {renderInput('Co-Applicant Name', 'coApplicantName', 'Enter parent/guardian name')}
            {renderInput('Co-Applicant Aadhaar Number', 'coApplicantAadhaar', '12-digit Aadhaar number')}
            {renderInput('Co-Applicant PAN Number', 'coApplicantPan', '10-character PAN')}
            
            <View style={{ marginTop: 20 }}>
              <Text style={styles.inputLabel}>Income & Bank Proofs <Text style={styles.mandatory}>*</Text></Text>
              <FileUploadPlaceholder label="Parent Bank Statement (last 6 months)" isUploaded={formData.parentBankStatementUploaded} onUpload={() => handleUpload('parentBankStatementUploaded')} />
              <FileUploadPlaceholder label="Income Proof (Salary Slips / ITR / etc.)" isUploaded={formData.coApplicantIncomeProofUploaded} onUpload={() => handleUpload('coApplicantIncomeProofUploaded')} />
            </View>
          </View>
        );
        default: return null;
      }
    }

    // ----------------------------------------------------
    // VEHICLE LOAN FLOW (5 STEPS)
    // ----------------------------------------------------
    if (loanType === 'vehicle') {
      switch (currentStep) {
        case 1: return renderPersonalStep();
        case 2: return renderKycStep();
        case 3: return renderEmploymentStep();
        case 4: return (
          <View>
            <Text style={styles.stepTitle}>Vehicle Details</Text>
            <Text style={styles.stepSubtitle}>Provide information about the vehicle you wish to purchase.</Text>
            <FileUploadPlaceholder label="Quotation from Dealer (Car/Bike price)" isUploaded={formData.quotationUploaded} onUpload={() => handleUpload('quotationUploaded')} />
            <FileUploadPlaceholder label="Proforma Invoice" isUploaded={formData.proformaInvoiceUploaded} onUpload={() => handleUpload('proformaInvoiceUploaded')} />
          </View>
        );
        case 5: return (
          <View>
            <Text style={styles.stepTitle}>Credit Score & Photographs</Text>
            <Text style={styles.stepSubtitle}>Final details for your application.</Text>
            {renderInput('CIBIL Score', 'cibilScore', 'Enter your credit score (e.g. 750+)', true, 'numeric')}
            <FileUploadPlaceholder label="Passport-size Photos" isUploaded={formData.photoUploaded} onUpload={() => handleUpload('photoUploaded')} />
          </View>
        );
        default: return null;
      }
    }

    // ----------------------------------------------------
    // BUSINESS LOAN FLOW (5 STEPS)
    // ----------------------------------------------------
    if (loanType === 'business') {
      switch (currentStep) {
        case 1: return renderKycStep();
        case 2: return (
          <View>
            <Text style={styles.stepTitle}>Business Details</Text>
            <Text style={styles.stepSubtitle}>Provide proofs for your business.</Text>
            {renderInput('Business Name', 'businessName', 'Enter company or shop name')}
            {renderOptions('Business Type', 'businessType', ['Proprietorship', 'Partnership', 'Company/LLP'])}
            
            <View style={{ marginTop: 20 }}>
              <Text style={styles.inputLabel}>Business Proof Documents <Text style={styles.mandatory}>*</Text></Text>
              <FileUploadPlaceholder label="GST Registration Certificate" isUploaded={formData.gstUploaded} onUpload={() => handleUpload('gstUploaded')} isMandatory={false} />
              <FileUploadPlaceholder label="Shop Act / Trade License" isUploaded={formData.tradeLicenseUploaded} onUpload={() => handleUpload('tradeLicenseUploaded')} />
              <FileUploadPlaceholder label="Udyam Registration (MSME)" isUploaded={formData.udyamUploaded} onUpload={() => handleUpload('udyamUploaded')} isMandatory={false} />
            </View>
            
            <View style={{ marginTop: 20 }}>
              <Text style={styles.inputLabel}>Ownership Proof <Text style={styles.mandatory}>*</Text></Text>
              {formData.businessType === 'Partnership' && <FileUploadPlaceholder label="Partnership Deed" isUploaded={formData.ownershipProofUploaded} onUpload={() => handleUpload('ownershipProofUploaded')} />}
              {formData.businessType === 'Company/LLP' && <FileUploadPlaceholder label="MOA / AOA / COI" isUploaded={formData.ownershipProofUploaded} onUpload={() => handleUpload('ownershipProofUploaded')} />}
              {formData.businessType === 'Proprietorship' && <Text style={{ color: colors.textSecondary, marginBottom: 15 }}>No separate ownership proof needed for Proprietorship.</Text>}
            </View>
          </View>
        );
        case 3: return (
          <View>
            <Text style={styles.stepTitle}>Financial Documents</Text>
            <Text style={styles.stepSubtitle}>Upload your income and bank proofs.</Text>
            <FileUploadPlaceholder label="Last 2-3 years ITR" isUploaded={formData.itrUploaded} onUpload={() => handleUpload('itrUploaded')} />
            <FileUploadPlaceholder label="Profit & Loss Statement" isUploaded={formData.plStatementUploaded} onUpload={() => handleUpload('plStatementUploaded')} />
            <FileUploadPlaceholder label="Balance Sheet" isUploaded={formData.balanceSheetUploaded} onUpload={() => handleUpload('balanceSheetUploaded')} />
            <FileUploadPlaceholder label="Business Bank Statement (6-12 months)" isUploaded={formData.bankStatementUploaded} onUpload={() => handleUpload('bankStatementUploaded')} />
          </View>
        );
        case 4: return (
          <View>
            <Text style={styles.stepTitle}>Loan Details & Liabilities</Text>
            <Text style={styles.stepSubtitle}>Specify your requirements.</Text>
            {renderInput('Requested Loan Amount (₹)', 'loanAmount', 'e.g. 1500000', true, 'numeric')}
            {renderInput('Existing EMIs / Liabilities (₹ per month)', 'existingEmis', 'e.g. 25000 (0 if none)', true, 'numeric')}
            
            {renderOptions('Loan Type', 'loanType', ['Unsecured', 'Secured'])}
            
            {formData.loanType === 'Secured' && (
              <View style={{ marginTop: 10 }}>
                <Text style={styles.inputLabel}>Collateral Documents <Text style={styles.mandatory}>*</Text></Text>
                <FileUploadPlaceholder label="Property / Machinery / Asset Proof" isUploaded={formData.collateralUploaded} onUpload={() => handleUpload('collateralUploaded')} />
              </View>
            )}
            {formData.loanType === 'Unsecured' && (
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 5 }}>
                Note: Unsecured loans require no collateral, but usually have lower maximum limits.
              </Text>
            )}
          </View>
        );
        case 5: return (
          <View>
            <Text style={styles.stepTitle}>Photographs & Submit</Text>
            <Text style={styles.stepSubtitle}>Final step for your application.</Text>
            <FileUploadPlaceholder label="Passport-size Photos (Owner/Directors)" isUploaded={formData.photoUploaded} onUpload={() => handleUpload('photoUploaded')} />
          </View>
        );
        default: return null;
      }
    }

    // ----------------------------------------------------
    // LAP LOAN FLOW (5 STEPS)
    // ----------------------------------------------------
    if (loanType === 'lap') {
      switch (currentStep) {
        case 1: return renderPersonalStep();
        case 2: return renderKycStep();
        case 3: return renderEmploymentStep();
        case 4: return (
          <View>
            <Text style={styles.stepTitle}>Property & Liability Details</Text>
            <Text style={styles.stepSubtitle}>Provide information about the property to be mortgaged.</Text>
            
            <Text style={styles.inputLabel}>Property Documents <Text style={styles.mandatory}>*</Text></Text>
            <FileUploadPlaceholder label="Title Deed (Ownership Proof)" isUploaded={formData.titleDeedUploaded} onUpload={() => handleUpload('titleDeedUploaded')} />
            <FileUploadPlaceholder label="Sale Deed" isUploaded={formData.saleDeedUploaded} onUpload={() => handleUpload('saleDeedUploaded')} />
            <FileUploadPlaceholder label="Encumbrance Certificate (EC)" isUploaded={formData.ecUploaded} onUpload={() => handleUpload('ecUploaded')} />
            <FileUploadPlaceholder label="Property Tax Receipts" isUploaded={formData.taxReceiptsUploaded} onUpload={() => handleUpload('taxReceiptsUploaded')} />
            <FileUploadPlaceholder label="Approved Building Plan" isUploaded={formData.buildingPlanUploaded} onUpload={() => handleUpload('buildingPlanUploaded')} />
            <FileUploadPlaceholder label="NOC (If applicable)" isUploaded={formData.nocUploaded} onUpload={() => handleUpload('nocUploaded')} isMandatory={false} />
            
            <View style={{ marginTop: 20 }}>
              {renderInput('Existing EMIs / Liabilities (₹ per month)', 'existingEmis', 'e.g. 25000 (0 if none)', true, 'numeric')}
            </View>
          </View>
        );
        case 5: return (
          <View>
            <Text style={styles.stepTitle}>Photographs & Submit</Text>
            <Text style={styles.stepSubtitle}>Final step for your LAP application.</Text>
            <FileUploadPlaceholder label="Passport-size Photos" isUploaded={formData.photoUploaded} onUpload={() => handleUpload('photoUploaded')} />
          </View>
        );
        default: return null;
      }
    }

    // ----------------------------------------------------
    // PERSONAL & HOME LOAN FLOW (4 STEPS)
    // ----------------------------------------------------
    switch (currentStep) {
      case 1: return renderPersonalStep();
      case 2: return renderKycStep();
      case 3: return renderEmploymentStep();
      case 4: return (
        <View>
          <Text style={styles.stepTitle}>Credit Score & Photographs</Text>
          <Text style={styles.stepSubtitle}>Final details for your application.</Text>
          {renderInput('CIBIL Score', 'cibilScore', 'Enter your credit score (e.g. 750+)', true, 'numeric')}
          <FileUploadPlaceholder label="Passport-size Photos (2-4)" isUploaded={formData.photoUploaded} onUpload={() => handleUpload('photoUploaded')} />
        </View>
      );
      default: return null;
    }
  };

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
          <View style={{ width: 40 }} />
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

        {/* Reusable Modals */}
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

        {/* Success Modal (defined to match the original screens structure) */}
        <Modal
          visible={successData !== null}
          transparent={true}
          animationType="fade"
        >
          <View style={styles.successOverlay}>
            <View style={styles.passbookCard}>
              <View style={styles.passbookHeader}>
                <View>
                  <Text style={styles.passbookBrand}>FINNY DIGITAL BANK</Text>
                  <Text style={styles.passbookSubBrand}>OFFICIAL PASSBOOK SUMMARY</Text>
                </View>
                <Ionicons name="sparkles" size={22} color={colors.primary} />
              </View>
              <Text style={styles.passbookTitle}>ACCOUNT OPENED SUCCESSFULLY</Text>
              <View style={styles.passbookContent}>
                <View style={styles.passbookPhotoWrap}>
                  <Image
                    source={
                      successData?.photoUrl
                        ? { uri: successData.photoUrl }
                        : (userProfile?.avatar_url
                          ? { uri: userProfile.avatar_url }
                          : require('../../assets/finnybot.png'))
                    }
                    style={styles.passbookPhoto}
                    resizeMode="cover"
                  />
                  <View style={styles.verifiedStamp}>
                    <Text style={styles.verifiedStampText}>VERIFIED</Text>
                  </View>
                </View>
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
                  colors={['rgba(90, 64, 195, 1)', 'rgba(66, 155, 251, 1)']}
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
  phoneInputRow: {
    flexDirection: 'row',
    gap: 12,
  },
  countryPickerButton: {
    width: 80,
    height: 52,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  countryPickerCode: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
  },
  phoneTextInput: {
    flex: 1,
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
    fontSize: 13,
    fontFamily: 'Poppins-Medium',
    color: colors.textSecondary,
  },
  optionTextActive: {
    color: colors.primary,
    fontFamily: 'Poppins-Bold',
  },
  noticeBox: {
    marginTop: 20,
    padding: 15,
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FF9800',
  },
  noticeTitle: {
    fontSize: 14,
    color: '#E65100',
    fontWeight: 'bold',
    marginBottom: 5,
  },
  noticeText: {
    fontSize: 13,
    color: '#E65100',
    lineHeight: 20,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkboxLabel: {
    fontSize: 12,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 18,
  },
  bottomActions: {
    marginTop: 30,
  },
  actionButton: {
    width: '100%',
    height: 54,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
  },
  gradientButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    color: colors.textPrimary,
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(3, 4, 15, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  loadingText: {
    color: colors.textPrimary,
    marginTop: 15,
    fontFamily: 'Poppins-Medium',
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 30,
  },
  successOverlay: {
    flex: 1,
    backgroundColor: 'rgba(3, 4, 15, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  passbookCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: 'rgba(17, 29, 49, 0.95)',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.lg,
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
    fontSize: 14,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
  },
  passbookSubBrand: {
    fontSize: 10,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
  },
  passbookTitle: {
    fontSize: 15,
    fontFamily: 'Poppins-Bold',
    color: colors.textPrimary,
    textAlign: 'center',
    marginVertical: spacing.sm,
  },
  passbookContent: {
    flexDirection: 'row',
    gap: 16,
    marginVertical: spacing.md,
  },
  passbookPhotoWrap: {
    width: 80,
    height: 100,
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
    position: 'relative',
  },
  passbookPhoto: {
    width: '100%',
    height: '100%',
  },
  verifiedStamp: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: '#4CAF50',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 2,
  },
  verifiedStampText: {
    fontSize: 8,
    color: colors.textPrimary,
    fontFamily: 'Poppins-Bold',
  },
  passbookFields: {
    flex: 1,
    justifyContent: 'center',
    gap: 8,
  },
  passbookRow: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    paddingBottom: 2,
  },
  passbookLabel: {
    fontSize: 9,
    fontFamily: 'Poppins-Bold',
    color: colors.textSecondary,
  },
  passbookVal: {
    fontSize: 12,
    fontFamily: 'Poppins-Medium',
    color: colors.textPrimary,
  },
  passbookGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: borderRadius.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    marginVertical: spacing.md,
  },
  passbookGridItemFull: {
    width: '100%',
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  passbookNumberVal: {
    fontSize: 16,
    fontFamily: 'Poppins-Bold',
    color: colors.primary,
    letterSpacing: 1,
  },
  passbookGridItem: {
    flex: 1,
    padding: spacing.sm,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.1)',
  },
  passbookDisclaimer: {
    fontSize: 10,
    fontFamily: 'Poppins',
    color: colors.textSecondary,
    lineHeight: 14,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  successCta: {
    marginTop: spacing.sm,
  },
  successCtaGradient: {
    height: 48,
    borderRadius: borderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCtaText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontFamily: 'Poppins-Bold',
  },
  autoFillBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 62, 248, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(99, 62, 248, 0.3)',
    borderRadius: borderRadius.md,
    padding: 12,
    marginBottom: 20,
  },
  autoFillBannerText: {
    color: colors.primary,
    fontSize: 12,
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
