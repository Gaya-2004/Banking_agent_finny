// Secure storage for sensitive biometric-login credentials.
//
// On native (Android/iOS) this uses expo-secure-store, which is backed by the
// Android Keystore / iOS Keychain and encrypts values at rest. On web (where no
// Keystore exists) it transparently falls back to AsyncStorage so the web build
// keeps working.
//
// It also auto-migrates any legacy *plaintext* values that earlier builds wrote to
// AsyncStorage: on first read it moves them into SecureStore and deletes the
// AsyncStorage copy. This means testers who enabled biometrics before this change
// don't have to re-enable, and no plaintext password is left behind on the device.

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

let SecureStore = null;
if (Platform.OS !== 'web') {
  try {
    SecureStore = require('expo-secure-store');
  } catch (e) {
    SecureStore = null;
  }
}

const canUseSecureStore = () =>
  !!(SecureStore && typeof SecureStore.setItemAsync === 'function');

export async function setSecureItem(key, value) {
  if (canUseSecureStore()) {
    await SecureStore.setItemAsync(key, value);
    // Scrub any legacy plaintext copy that an older build may have left behind.
    try { await AsyncStorage.removeItem(key); } catch (_) {}
    return;
  }
  await AsyncStorage.setItem(key, value);
}

export async function getSecureItem(key) {
  if (canUseSecureStore()) {
    try {
      const val = await SecureStore.getItemAsync(key);
      if (val != null) return val;
      // One-time migration: pull a legacy plaintext value out of AsyncStorage,
      // move it into SecureStore, then remove the plaintext copy.
      const legacy = await AsyncStorage.getItem(key);
      if (legacy != null) {
        try {
          await SecureStore.setItemAsync(key, legacy);
          await AsyncStorage.removeItem(key);
        } catch (_) {}
        return legacy;
      }
      return null;
    } catch (e) {
      // If the keychain is unavailable for any reason, degrade gracefully.
      try { return await AsyncStorage.getItem(key); } catch (_) { return null; }
    }
  }
  return AsyncStorage.getItem(key);
}

export async function deleteSecureItem(key) {
  if (canUseSecureStore()) {
    try { await SecureStore.deleteItemAsync(key); } catch (_) {}
  }
  // Always also clear AsyncStorage so no legacy copy can survive a disable.
  try { await AsyncStorage.removeItem(key); } catch (_) {}
}
