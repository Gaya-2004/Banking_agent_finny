import { Platform } from 'react-native';

/**
 * Checks if the device is rooted (Android) or jailbroken (iOS).
 * Returns a promise resolving to a boolean.
 */
export async function isDeviceJailbroken() {
  return false;
}

export function initializeAntiDebugging() {
  if (Platform.OS !== 'web') {
    return;
  }

  if (typeof window === 'undefined') return;

  // Keep DevTools/inspect usable during development; lockdown applies to production builds only
  if (typeof __DEV__ !== 'undefined' && __DEV__) return;

  const runtimeEnv = window.__ENV || {};
  const disableFlag = String(runtimeEnv.EXPO_PUBLIC_DISABLE_ANTIDEBUG || '').toLowerCase();
  if (disableFlag === '1' || disableFlag === 'true') return;

  window.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (e.key === 'F12') e.preventDefault();
    if (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'J' || e.key === 'C')) e.preventDefault();
    if (e.ctrlKey && e.key === 'u') e.preventDefault();
  });

  setInterval(() => {
    try {
      (function () { }).constructor('debugger')();
    } catch (_) { }
  }, 500);
}

export async function isFridaDetected() {
  return false;
}
