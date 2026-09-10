import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './translations/en.json';
import ko from './translations/ko.json';
import ta from './translations/ta.json';
import te from './translations/te.json';
import kn from './translations/kn.json';

export const LANGUAGE_STORAGE_KEY = 'finny.language';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'ko', label: '한국어' },
];

// BCP-47 speech locale used for STT/TTS, keyed by the short i18n language code.
export const SPEECH_LOCALE_BY_LANG = {
  en: 'en-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ko: 'ko-KR',
};

// English name of each language — passed to the AI agent so it replies in-language.
export const LANGUAGE_NAME_BY_CODE = {
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  ko: 'Korean',
};

export function getSpeechLocale(code) {
  return SPEECH_LOCALE_BY_LANG[code] || 'en-IN';
}

// Detect a message's language from its script (deterministic, reliable for typed text).
// Returns a short code, or null when it can't tell — callers fall back to the app language.
export function detectScriptLang(text) {
  if (!text) return null;
  if (/[ಀ-೿]/.test(text)) return 'kn'; // Kannada
  if (/[஀-௿]/.test(text)) return 'ta'; // Tamil
  if (/[ఀ-౿]/.test(text)) return 'te'; // Telugu
  if (/[가-힯]/.test(text)) return 'ko'; // Hangul (Korean)
  return null;
}

let _initPromise = null;

function normalizeLang(code) {
  if (!code) return null;
  const short = String(code).split(/[-_]/)[0].toLowerCase();
  return SUPPORTED_LANGUAGES.some(l => l.code === short) ? short : null;
}

function getDeviceLanguage() {
  // expo-localization returns BCP-47 like "en-US"
  return normalizeLang(Localization.locale) || 'en';
}

export async function initI18n() {
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    const initial = normalizeLang(saved) || getDeviceLanguage();

    await i18n
      .use(initReactI18next)
      .init({
        resources: {
          en: { translation: en },
          ta: { translation: ta },
          te: { translation: te },
          kn: { translation: kn },
          ko: { translation: ko },
        },
        lng: initial,
        fallbackLng: 'en',
        interpolation: { escapeValue: false },
        compatibilityJSON: 'v3',
      });

    return i18n;
  })();

  return _initPromise;
}

export async function setAppLanguage(langCode) {
  const normalized = normalizeLang(langCode) || 'en';
  await i18n.changeLanguage(normalized);
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
}

export default i18n;


