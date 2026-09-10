import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, borderRadius } from '../theme/colors';

export default function FileUploadPlaceholder({ label, isUploaded, onUpload, isMandatory = true }) {
  return (
    <View style={styles.inputContainer}>
      <Text style={styles.inputLabel}>
        {label} {isMandatory && <Text style={styles.mandatory}>*</Text>}
      </Text>
      <TouchableOpacity
        style={[styles.uploadButton, isUploaded && styles.uploadButtonSuccess]}
        onPress={onUpload}
        activeOpacity={0.8}
      >
        <Ionicons
          name={isUploaded ? 'checkmark-circle' : 'cloud-upload-outline'}
          size={24}
          color={isUploaded ? '#4CAF50' : colors.primary}
        />
        <Text style={[styles.uploadText, isUploaded && { color: '#4CAF50' }]}>
          {isUploaded ? 'Uploaded Successfully' : 'Tap to Upload Document'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const getStyles = () => StyleSheet.create({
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
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 56,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    gap: 10,
  },
  uploadButtonSuccess: {
    borderColor: '#4CAF50',
    backgroundColor: 'rgba(76, 175, 80, 0.05)',
  },
  uploadText: {
    fontSize: 14,
    fontFamily: 'Poppins-Medium',
    color: colors.primary,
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
