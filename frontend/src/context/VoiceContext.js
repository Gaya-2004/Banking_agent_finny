import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { Platform, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUser } from './UserContext';
import useSpeechRecognition from '../hooks/useSpeechRecognition';
import { sendChatMessage, sendMoneyViaUPI, payBillViaChat } from '../api/backendClient';
import i18n, { getSpeechLocale, detectScriptLang, SUPPORTED_LANGUAGES } from '../i18n';
import {
  loadPreferredVoice,
  loadNativeVoices,
  pickNativeVoice,
  pickWebVoice as chooseWebVoice,
  pickFallbackWebVoice as chooseFallbackWebVoice,
} from '../utils/finnyVoice';
import { extractSpokenPhone, extractDigitsFromSpeech } from '../utils/voiceAuthParser';

let Speech = null;
if (Platform.OS !== 'web') {
  try {
    Speech = require('expo-speech');
  } catch (e) {
    console.warn('expo-speech not available in this environment');
  }
}

const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

const VoiceContext = createContext(null);

const cleanForSpeech = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/[\u{1F600}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1FA00}-\u{1FAFF}\u{200D}\u{FE0F}]/gu, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`{1,3}([^`]+)`{1,3}/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/[#>]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
};

// ─── NLU Extraction Helpers ──────────────────────────────────────────────────

/**
 * Extract login credentials from a natural-language transcript.
 * Handles: "My User ID is 50010 and my password is Pass@1234m.
 *           The P is capital and captcha is J67GD."
 */
const extractLoginCredentials = (text) => {
  let userId = null;
  let password = null;
  let captcha = null;

  // User ID — matches "user id is 50010", "my userid 50010", "id 50010", standalone 5–6 digit number
  const userIdMatch =
    text.match(/(?:my\s+)?(?:user\s*i\.?\s*d\.?|userid)\s*(?:is|:)?\s*(\d{4,6})/i) ||
    text.match(/\bid\s*(?:is|:)?\s*(\d{4,6})/i) ||
    text.match(/\b(\d{5,6})\b/);
  if (userIdMatch) userId = userIdMatch[userIdMatch.length - 1];

  // Password — matches "password is Pass@1234m", "pass is ...", "password Pass@1234m"
  const pwdMatch =
    text.match(/(?:my\s+)?pass(?:word)?\s+(?:is|:)?\s*([^\s,]+)/i) ||
    text.match(/password\s*[:\-]?\s*([^\s,]+)/i);
  if (pwdMatch) {
    let pwd = pwdMatch[1].replace(/[.,]$/, ''); // strip trailing punctuation
    // Handle spoken case corrections: "the P is capital", "P is uppercase", "capital P"
    for (const m of text.matchAll(/(?:the\s+)?(?:\bletter\s+)?\b([a-zA-Z])\b\s+is\s+(?:capital|uppercase)/gi)) {
      const letter = m[1];
      pwd = pwd.replace(new RegExp(letter, 'i'), letter.toUpperCase());
    }
    for (const m of text.matchAll(/\b(?:capital|uppercase)\s+(?:\bletter\s+)?\b([a-zA-Z])\b/gi)) {
      const letter = m[1];
      pwd = pwd.replace(new RegExp(letter, 'i'), letter.toUpperCase());
    }
    password = pwd;
  }

  // Captcha — matches "captcha is J67GD", "captcha J67GD", "code is J67GD"
  const captchaMatch =
    text.match(/captcha(?:\s+(?:is|code))?\s*(?:is|:)?\s*([A-Za-z0-9]{4,6})/i) ||
    text.match(/(?:security\s+)?code\s+(?:is|:)?\s*([A-Za-z0-9]{4,6})/i);
  if (captchaMatch) captcha = captchaMatch[1].toUpperCase();

  if (!userId && !password && !captcha) return null;
  return { userId, password, captcha };
};

/** Extract a numeric OTP from a natural-language transcript. */
const extractOTP = (text) => {
  const m =
    text.match(/(?:otp|o\.t\.p|one\s*time\s*pass(?:word)?|verification\s*code)\s+is\s+(\d{4,8})/i) ||
    text.match(/(?:my\s+)?(?:otp|code|pin)\s+is\s+(\d{4,8})/i) ||
    text.match(/(?:it\s+is\s+|is\s+)(\d{6})\b/i) ||
    text.match(/\b(\d{6})\b/);
  return m ? m[1] : null;
};

/** Determine if the user wants to download or view statements. */
const parseStatementIntent = (text) => {
  const t = text.toLowerCase();
  if (t.includes('download') || t.includes('pdf') || t.includes('save statement') || t.includes('get statement'))
    return 'download';
  if (t.includes('show') || t.includes('view') || t.includes('see') || t.includes('display') || t.includes('open'))
    return 'show';
  return null;
};

/** Extract utility supplier, consumer ID, and billType from spoken text */
const extractUtilityBillInfo = (text) => {
  let matchedSupplier = null;
  let consumerId = null;
  let billType = null;

  const lowerText = (text || '').toLowerCase();

  if (lowerText.includes('gas')) billType = 'gas';
  else if (lowerText.includes('water')) billType = 'water';
  else if (lowerText.includes('broadband') || lowerText.includes('wifi') || lowerText.includes('internet')) billType = 'broadband';
  else if (lowerText.includes('dth') || lowerText.includes('dish') || lowerText.includes('tata play') || lowerText.includes('sun direct')) billType = 'dth';
  else if (lowerText.includes('electricity') || lowerText.includes('electric') || lowerText.includes('power')) billType = 'electricity';

  const knownSuppliers = [
    // electricity
    { id: 'tneb', name: 'TNEB (Tamil Nadu Electricity Board)', code: 'TNEB', keys: ['tneb', 'tamil nadu electricity', 'tn electricity'], billType: 'electricity' },
    { id: 'bescom', name: 'BESCOM (Bangalore Electricity Supply Co.)', code: 'BESCOM', keys: ['bescom', 'bangalore electricity', 'bengaluru electricity'], billType: 'electricity' },
    { id: 'mseb', name: 'MSEB (Maharashtra State Electricity Board)', code: 'MSEB', keys: ['mseb', 'maharashtra electricity', 'mahadiscom'], billType: 'electricity' },
    { id: 'uppcl', name: 'UPPCL (Uttar Pradesh Power Corp. Ltd.)', code: 'UPPCL', keys: ['uppcl', 'uttar pradesh electricity', 'up power'], billType: 'electricity' },
    { id: 'tata', name: 'Tata Power (Mumbai & Delhi)', code: 'TATA', keys: ['tata power'], billType: 'electricity' },
    { id: 'adani', name: 'Adani Electricity', code: 'ADANI', keys: ['adani electricity', 'adani power'], billType: 'electricity' },
    { id: 'cesc', name: 'CESC (Calcutta Electric Supply Corp.)', code: 'CESC', keys: ['cesc', 'calcutta electric', 'kolkata electric'], billType: 'electricity' },
    { id: 'pspcl', name: 'PSPCL (Punjab State Power Corp. Ltd.)', code: 'PSPCL', keys: ['pspcl', 'punjab electricity', 'punjab power'], billType: 'electricity' },

    // water
    { id: 'bwssb', name: 'BWSSB (Bangalore Water Supply Board)', code: 'BWSSB', keys: ['bwssb', 'bangalore water'], billType: 'water' },
    { id: 'djb', name: 'Delhi Jal Board', code: 'DJB', keys: ['delhi jal board', 'djb'], billType: 'water' },
    { id: 'mcgm', name: 'MCGM (Municipal Corp. of Greater Mumbai)', code: 'MCGM', keys: ['mcgm', 'mumbai water'], billType: 'water' },
    { id: 'hmws', name: 'HMWS&SB (Hyderabad Water Supply Board)', code: 'HMWS', keys: ['hmws', 'hyderabad water'], billType: 'water' },

    // gas
    { id: 'igl', name: 'Indraprastha Gas Limited (IGL)', code: 'IGL', keys: ['igl', 'indraprastha gas'], billType: 'gas' },
    { id: 'mgl', name: 'Mahanagar Gas Limited (MGL)', code: 'MGL', keys: ['mgl', 'mahanagar gas'], billType: 'gas' },
    { id: 'adani_gas', name: 'Adani Gas', code: 'ADANI_GAS', keys: ['adani gas'], billType: 'gas' },
    { id: 'hp_gas', name: 'HP Gas (LPG)', code: 'HP_GAS', keys: ['hp gas'], billType: 'gas' },

    // dth
    { id: 'tata_play', name: 'Tata Play', code: 'TATA_PLAY', keys: ['tata play', 'tata sky'], billType: 'dth' },
    { id: 'dish_tv', name: 'Dish TV', code: 'DISH_TV', keys: ['dish tv', 'dishtv'], billType: 'dth' },
    { id: 'airtel_dth', name: 'Airtel Digital TV', code: 'AIRTEL_DTH', keys: ['airtel dth', 'airtel digital tv'], billType: 'dth' },
    { id: 'sun_direct', name: 'Sun Direct', code: 'SUN_DIRECT', keys: ['sun direct'], billType: 'dth' },

    // broadband
    { id: 'act', name: 'ACT Fibernet', code: 'ACT', keys: ['act fibernet', 'act broadband'], billType: 'broadband' },
    { id: 'airtel_fiber', name: 'Airtel Xstream Fiber', code: 'AIRTEL_FIBER', keys: ['airtel fiber', 'airtel xstream'], billType: 'broadband' },
    { id: 'jio_fiber', name: 'JioFiber', code: 'JIO_FIBER', keys: ['jio fiber', 'jiofiber'], billType: 'broadband' },
    { id: 'hathway', name: 'Hathway Broadband', code: 'HATHWAY', keys: ['hathway'], billType: 'broadband' },
  ];

  for (const supp of knownSuppliers) {
    if (supp.keys.some(k => lowerText.includes(k))) {
      matchedSupplier = { id: supp.id, name: supp.name, code: supp.code };
      if (!billType) billType = supp.billType;
      break;
    }
  }

  // Consumer ID parsing
  const idMatch =
    text.match(/(?:consumer\s*(?:i\.?d\.?|number|no|code)?|account\s*(?:number|no|id)?)\s*(?:is|:)?\s*([A-Za-z0-9]{4,15})/i) ||
    text.match(/\b(?:id|number|no)\s*(?:is|:)?\s*([A-Za-z0-9]{4,15})/i) ||
    text.match(/\b(\d{5,15})\b/);

  if (idMatch) {
    consumerId = idMatch[1];
  }

  if (!matchedSupplier && !consumerId && !billType) return null;
  return { supplier: matchedSupplier, consumerId, billType };
};

/** Extract mobile recharge phone number (digits or spoken words), operator, and plan amount */
const extractMobileRechargeInfo = (text) => {
  const clean = String(text || '').trim();
  const lower = clean.toLowerCase();

  let prefilledOperator = null;
  if (/\bjio\b/i.test(lower)) prefilledOperator = 'JIO';
  else if (/\bairtel\b/i.test(lower)) prefilledOperator = 'AIRTEL';
  else if (/\b(?:vi|vodafone)\b/i.test(lower)) prefilledOperator = 'VI';
  else if (/\bbsnl\b/i.test(lower)) prefilledOperator = 'BSNL';

  let prefilledPhone = null;
  const digitPhoneMatch = clean.replace(/(?<=\d)\s+(?=\d)/g, '').match(/\b([6-9]\d{9})\b/);
  if (digitPhoneMatch) {
    prefilledPhone = digitPhoneMatch[1];
  } else {
    const parsed = extractSpokenPhone(clean);
    if (parsed.valid) prefilledPhone = parsed.phone;
  }

  // Extract 2-4 digit plan amount without mistaking the 10-digit phone number for a plan amount
  const textWithoutPhone = prefilledPhone ? clean.replace(new RegExp(prefilledPhone, 'g'), ' ') : clean;
  const amtMatch = textWithoutPhone.match(/(?:₹|rs\.?\s*|plan\s*(?:of|is)?\s*|for\s*)(\d{2,4})\b/i) ||
    (!prefilledPhone ? textWithoutPhone.match(/\b(\d{2,4})\b/) : null);
  const prefilledAmount = amtMatch ? amtMatch[1] : null;

  if (!prefilledPhone && !prefilledOperator && !prefilledAmount) return null;
  return { prefilledPhone, prefilledOperator, prefilledAmount };
};

/** Extract transfer recipient name and INR amount from spoken text */
const extractTransferInfo = (text) => {
  const clean = String(text || '').trim();
  const amtMatch = clean.match(/(?:₹|rs\.?\s*)(\d+(?:\.\d+)?)|\b(\d+(?:\.\d+)?)\s*(?:rupees|rs|inr)\b/i);
  const amount = amtMatch ? (amtMatch[1] || amtMatch[2]) : null;
  const recMatch = clean.match(/\bto\s+([a-zA-Z]{2,25})\b/i);
  const recipientName = recMatch && !/^(?:home|login|accounts|transactions|proceed|confirm)$/i.test(recMatch[1])
    ? recMatch[1].charAt(0).toUpperCase() + recMatch[1].slice(1)
    : null;
  if (!amount && !recipientName) return null;
  return { amount, recipientName };
};

// ─────────────────────────────────────────────────────────────────────────────

const SPEECH_LANGUAGE_KEY = 'finny.speechLanguage';

export function VoiceProvider({ children, navigationRef }) {
  const { userId, token, userProfile, isMicMuted, setIsMicMuted } = useUser();
  const preferredName = userProfile?.first_name ?? 'there';

  // Phase state: 'idle' | 'listening' | 'processing' | 'speaking'
  const [voicePhase, setVoicePhase] = useState('idle');
  const [speechLanguage, setSpeechLanguageState] = useState(i18n.language || 'en');
  // Until the user picks a speaking language explicitly, it follows the display language.
  const speechLanguagePinnedRef = useRef(false);
  const [isVoiceSessionActive, setIsVoiceSessionActive] = useState(false);
  const [displayText, setDisplayText] = useState('');
  const [isSpeechEnabled, setIsSpeechEnabled] = useState(true); // speaker icon state (TTS toggle)
  const [currentScreen, setCurrentScreen] = useState('Front');

  // Global Chat message history synchronization
  const [messages, setMessages] = useState([
    {
      id: '1',
      type: 'bot',
      text: i18n.t('chat.welcome', { name: preferredName }),
      timestamp: new Date(),
    },
  ]);

  // Update welcome message name if profile loaded later
  useEffect(() => {
    if (preferredName !== 'there') {
      setMessages(prev => {
        if (prev.length === 1 && prev[0].id === '1' && prev[0].text.includes('there')) {
          return [
            {
              id: '1',
              type: 'bot',
              text: i18n.t('chat.welcome', { name: preferredName }),
              timestamp: prev[0].timestamp,
            }
          ];
        }
        return prev;
      });
    }
  }, [preferredName]);

  // UPI PIN Transaction states
  const [pendingTx, setPendingTxState] = useState(null);
  // Mirrored synchronously: restartMic runs from TTS callbacks created in an older render,
  // where the state value is stale. Reading the ref is what lets the microphone come back
  // after "Successfully paid ..." instead of staying idle until the mic is toggled.
  const pendingTxRef = useRef(null);
  const setPendingTx = useCallback((value) => {
    pendingTxRef.current = value;
    setPendingTxState(value);
    // A screen's touch "Pay" button lands here with the mic still open; the PIN pad must
    // not have Finny executing whatever is said while the user types the PIN.
    if (value && voicePhaseRef.current === 'listening') {
      setVoicePhase('idle');
      try { Promise.resolve(pauseListeningRef.current?.()).catch(() => { }); } catch (_) { }
    }
  }, []);
  const [pinDigits, setPinDigits] = useState('');
  const [pinError, setPinError] = useState('');
  const [isProcessingPin, setIsProcessingPin] = useState(false);

  const voicePhaseRef = useRef('idle');
  const isVoiceSessionActiveRef = useRef(false);
  const isSpeechEnabledRef = useRef(true);

  // ── Screen Handler Registry ─────────────────────────────────────────────────
  // Screens register callbacks here so VoiceContext can fill their forms / trigger
  // their actions without tight coupling.  Keys are route names (e.g. 'Login').
  const screenHandlersRef = useRef({});

  const registerScreenHandler = useCallback((screenName, handler) => {
    screenHandlersRef.current[screenName] = handler;
  }, []);

  const unregisterScreenHandler = useCallback((screenName) => {
    delete screenHandlersRef.current[screenName];
  }, []);
  // ───────────────────────────────────────────────────────────────────────────

  const startListeningRef = useRef(null);
  const pauseListeningRef = useRef(null);
  const stopListeningRef = useRef(null);

  // Keep references in sync to prevent stale closures in event handlers
  useEffect(() => { voicePhaseRef.current = voicePhase; }, [voicePhase]);
  useEffect(() => { isVoiceSessionActiveRef.current = isVoiceSessionActive; }, [isVoiceSessionActive]);
  useEffect(() => { isSpeechEnabledRef.current = isSpeechEnabled; }, [isSpeechEnabled]);

  // ── Spoken language ────────────────────────────────────────────────────────────
  // Deliberately separate from the display language: people read an English UI and still
  // speak Kannada/Tamil/Telugu. A browser recogniser cannot detect the language, it only
  // decodes the one it is handed, so this drives both STT and TTS.
  const speechLang = getSpeechLocale(speechLanguage);

  // Restore the remembered speaking language, and otherwise track the display language.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(SPEECH_LANGUAGE_KEY);
        if (!cancelled && saved) {
          speechLanguagePinnedRef.current = true;
          setSpeechLanguageState(saved);
        }
      } catch (_) { }
    })();
    const onLanguageChanged = (lng) => {
      if (!speechLanguagePinnedRef.current) setSpeechLanguageState(lng || 'en');
    };
    i18n.on('languageChanged', onLanguageChanged);
    return () => { cancelled = true; i18n.off('languageChanged', onLanguageChanged); };
  }, []);

  const setSpeechLanguage = useCallback((code) => {
    speechLanguagePinnedRef.current = true;
    setSpeechLanguageState(code);
    AsyncStorage.setItem(SPEECH_LANGUAGE_KEY, code).catch(() => { });
  }, []);

  // Apply a language change to a live microphone: the recogniser only reads its language
  // when it starts, so an active stretch has to be cycled.
  const speechLangAppliedRef = useRef(null);
  useEffect(() => {
    const previous = speechLangAppliedRef.current;
    speechLangAppliedRef.current = speechLang;
    if (previous === null || previous === speechLang) return;
    if (!isVoiceSessionActiveRef.current || voicePhaseRef.current !== 'listening') return;
    (async () => {
      try { await pauseListeningRef.current?.(); } catch (_) { }
      setTimeout(() => {
        if (isVoiceSessionActiveRef.current) startListeningRef.current?.();
      }, 200);
    })();
  }, [speechLang]);


  // Finny's voice: load the user's pick (Profile > Voice) and, on Android/iOS, the device's
  // voice list, so even the first spoken line can use a female voice.
  useEffect(() => {
    loadPreferredVoice();
    loadNativeVoices();
  }, []);

  // Track active screen from navigation
  useEffect(() => {
    let unsubscribe;
    let timer;

    const attachListener = () => {
      if (navigationRef?.current && navigationRef.current.isReady()) {
        const route = navigationRef.current.getCurrentRoute();
        if (route) setCurrentScreen(route.name);

        unsubscribe = navigationRef.current.addListener('state', () => {
          const currentRoute = navigationRef.current.getCurrentRoute();
          if (currentRoute) {
            setCurrentScreen(currentRoute.name);
          }
        });
        return true;
      }
      return false;
    };

    if (!attachListener()) {
      timer = setInterval(() => {
        if (attachListener()) {
          clearInterval(timer);
        }
      }, 200);
    }

    return () => {
      if (timer) clearInterval(timer);
      if (unsubscribe) unsubscribe();
    };
  }, [navigationRef]);

  // TTS Completion tokens and duration-based fallback
  const speechTokenRef = useRef(0);
  const speakingHandledRef = useRef(true);
  const ttsFallbackTimerRef = useRef(null);

  const clearTtsFallback = () => {
    if (ttsFallbackTimerRef.current) {
      clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
  };

  // Screen narration ("Welcome to the Electricity Bill center...") goes through the same
  // pipeline as Finny's replies so that it pauses the microphone while it plays. A narration
  // that arrives while a reply is being spoken waits its turn instead of cutting it off.
  const speechDoneRef = useRef(null);        // { token, cb } - fires only on a natural finish
  const queuedNarrationRef = useRef(null);   // { id, text, onFinish }
  const currentNarrationIdRef = useRef(null);
  const narrationSeqRef = useRef(0);

  const cancelTts = () => {
    // Invalidate the current utterance token so any late onDone/fallback
    // callback is ignored, then stop the platform TTS engine.
    speechTokenRef.current += 1;
    speakingHandledRef.current = true;
    speechDoneRef.current = null;
    queuedNarrationRef.current = null;
    currentNarrationIdRef.current = null;
    clearRestartMicTimer();
    clearTtsFallback();
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
        // Only interrupt the engine when it is actually busy. On Chromium/Edge an idle
        // cancel() can make the very next speak() drop its utterance silently, and
        // Edge's online "Natural" voices may stay mute until the page is reloaded.
        const synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) synth.cancel();
        webUtteranceQueueRef.current = [];
      } else if (Speech) {
        Speech.stop();
      }
    } catch (_) { }
  };

  const finishSpeaking = async (token) => {
    if (token !== speechTokenRef.current || speakingHandledRef.current) return;
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) {
          clearTtsFallback();
          ttsFallbackTimerRef.current = setTimeout(() => finishSpeaking(token), 1000);
          return;
        }
      } else if (Speech && (await Speech.isSpeakingAsync())) {
        clearTtsFallback();
        ttsFallbackTimerRef.current = setTimeout(() => finishSpeaking(token), 1000);
        return;
      }
    } catch (_) { }
    if (token !== speechTokenRef.current || speakingHandledRef.current) return;
    speakingHandledRef.current = true;
    clearTtsFallback();
    currentNarrationIdRef.current = null;

    const done = speechDoneRef.current;
    speechDoneRef.current = null;
    if (done && done.token === token) {
      try { done.cb(); } catch (_) { }
    }

    // A narration that waited for this reply speaks now; the mic resumes after it. If it
    // cannot be spoken after all (speaker muted meanwhile, empty text) fall through, or the
    // mic would never come back.
    const queued = queuedNarrationRef.current;
    if (queued) {
      queuedNarrationRef.current = null;
      const started = speakInternal(queued.text, undefined, { narrationId: queued.id, onFinish: queued.onFinish });
      if (started) return;
    }

    // Auto resume listening
    restartMic();
  };

  // Web TTS. Chromium/Edge quirks handled here:
  //  * speak() issued synchronously after cancel() is often dropped silently -> defer it;
  //  * utterances nobody references can be garbage-collected mid-speech, so onend never
  //    fires -> keep strong refs until the reply is done;
  //  * long utterances stop after ~15s on some engines -> speak sentence-sized chunks.
  const webUtteranceQueueRef = useRef([]);

  // A voice that accepted speak() but never fired onstart is remembered for the session so
  // later replies skip it immediately instead of waiting for the watchdog each time.
  const webBrokenVoiceRef = useRef(null);

  const pickWebVoice = (synth, locale) =>
    chooseWebVoice(synth.getVoices(), locale, { brokenName: webBrokenVoiceRef.current });

  const pickFallbackWebVoice = (synth, locale, failed) =>
    chooseFallbackWebVoice(synth.getVoices(), locale, failed?.name);

  const speakOnWeb = (text, token, locale) => {
    const synth = window.speechSynthesis;
    const wasBusy = synth.speaking || synth.pending;
    if (wasBusy) synth.cancel();

    // Sentence-sized chunks: some engines cut off very long utterances.
    const sentences = (text.match(/[^.!?\u0964]+[.!?\u0964]*\s*/g) || [text])
      .map((s) => s.trim())
      .filter(Boolean);
    const chunks = [];
    for (const s of sentences) {
      if (chunks.length && chunks[chunks.length - 1].length + s.length < 180) {
        chunks[chunks.length - 1] += ' ' + s;
      } else {
        chunks.push(s);
      }
    }

    const primary = pickWebVoice(synth, locale);
    // Escalation ladder: the chosen voice, then a different local voice, then whatever the
    // browser picks itself. Edge/Chromium voices routinely accept speak() and never start.
    const ladder = [];
    const addRung = (candidate) => { if (!ladder.some((x) => x === candidate)) ladder.push(candidate); };
    addRung(primary);
    addRung(pickFallbackWebVoice(synth, locale, primary));
    addRung(null);

    console.info(
      `[Finny TTS] speaking ${chunks.length} chunk(s) in ${locale} with voice ` +
      `"${primary ? primary.name : 'browser default'}"`,
    );
    webUtteranceQueueRef.current = [];

    const speakChunk = (i) => {
      if (token !== speechTokenRef.current) return; // superseded or cancelled
      if (i >= chunks.length) {
        finishSpeaking(token);
        return;
      }

      let attempt = 0; // bumped on every (re)try so old callbacks become no-ops
      let rung = 0;

      const tryRung = () => {
        const myAttempt = ++attempt;
        const stale = () => token !== speechTokenRef.current || myAttempt !== attempt;
        const voice = ladder[rung];
        const utterance = new SpeechSynthesisUtterance(chunks[i]);
        utterance.lang = locale;
        if (voice) utterance.voice = voice;
        // Keep a strong reference: an utterance that is garbage collected mid-speech
        // never fires onend, which would strand the 'speaking' phase.
        webUtteranceQueueRef.current.push(utterance);

        let started = false;
        let watchdog = null;

        // Duration fallback: if the engine loses onend entirely (or something outside the
        // app cancels our utterance), still move on instead of freezing in 'speaking'.
        clearTtsFallback();
        ttsFallbackTimerRef.current = setTimeout(
          () => { if (token === speechTokenRef.current) speakChunk(i + 1); },
          Math.min(20000, chunks[i].length * 90 + 4000),
        );

        const escalate = (why) => {
          if (stale()) return;
          clearTimeout(watchdog);
          if (voice) webBrokenVoiceRef.current = voice.name; // skip it for the rest of the session
          if (rung < ladder.length - 1) {
            rung += 1;
            attempt += 1; // IMPORTANT: retire this utterance's callbacks before cancelling,
                          // otherwise cancel() -> onerror('interrupted') would skip the chunk
                          // and the retry below would be discarded as stale.
            const nextVoice = ladder[rung];
            console.warn(
              `[Finny TTS] voice "${voice ? voice.name : 'browser default'}" ${why} - retrying with ` +
              `${nextVoice ? `"${nextVoice.name}"` : 'the browser default voice'}`,
            );
            try { synth.cancel(); } catch (_) { }
            // Measured on Edge: speaking sooner than ~300ms after cancel() gets cut off.
            setTimeout(() => { if (token === speechTokenRef.current) tryRung(); }, 300);
          } else {
            console.warn(`[Finny TTS] no voice could speak this reply (${why})`);
            // Clear the never-started utterance out of the engine, or `synth.speaking`
            // stays true and finishSpeaking waits on it for ever.
            try { synth.cancel(); } catch (_) { }
            setTimeout(() => { if (token === speechTokenRef.current) speakChunk(i + 1); }, 300);
          }
        };

        utterance.onstart = () => {
          if (stale()) return;
          started = true;
          clearTimeout(watchdog);
          console.info(
            `[Finny TTS] chunk ${i + 1}/${chunks.length} started ` +
            `(${voice ? voice.name : 'browser default'})`,
          );
        };
        utterance.onend = () => {
          if (stale()) return;
          clearTimeout(watchdog);
          speakChunk(i + 1);
        };
        utterance.onerror = (e) => {
          if (stale()) return;
          clearTimeout(watchdog);
          const code = (e && e.error) || 'unknown';
          // A deliberate cancel (mute, new question, leaving the screen) bumps the token,
          // so reaching here with 'interrupted' means something else stopped us: let the
          // duration fallback decide rather than racing it.
          if (code === 'interrupted' || code === 'canceled') return;
          escalate(`failed with "${code}"`);
        };

        if (synth.paused) synth.resume(); // a paused engine plays nothing at all
        synth.speak(utterance);

        // speak() accepted but nothing started -> this voice is silently dropping audio.
        watchdog = setTimeout(() => { if (!started) escalate('never started'); }, 1200);
      };

      tryRung();
    };

    // Deferred start: lets the engine settle after cancel() and lets the mic finish
    // releasing the audio device; both are known to swallow an immediate speak().
    setTimeout(() => speakChunk(0), wasBusy ? 300 : 60);
  };

  // langCode: the language `text` is actually written in. It wins over the chip, because a
  // Kannada answer to a typed Kannada question must not be read out by an English voice.
  // Callers with nothing to say about the text (navigation confirmations, errors) omit it
  // and fall back to the chosen speaking language.
  // opts.narrationId marks a screen narration; opts.onFinish fires only when the utterance
  // ends naturally (never when it is cancelled or superseded).
  // Returns true when it took over the speech pipeline (and will therefore hand the mic
  // back through finishSpeaking), false when it said nothing.
  const speakInternal = (text, langCode, opts = {}) => {
    const isNarration = opts.narrationId != null;

    if (!isSpeechEnabledRef.current) {
      if (isNarration) return false; // muted: nothing to say, and the mic is not ours to touch
      if (isVoiceSessionActiveRef.current) {
        restartMic();
      } else {
        setVoicePhase('idle');
      }
      return false;
    }

    const cleaned = cleanForSpeech(text);
    if (!cleaned) {
      if (isNarration) return false;
      if (isVoiceSessionActiveRef.current) restartMic();
      else setVoicePhase('idle');
      return false;
    }

    // A reply is in flight, or a command is still being processed and its reply is coming:
    // let that finish, then narrate. (A narration in flight is stale the moment a newer
    // one arrives, so that case falls through and supersedes it.)
    const replyInFlight = !speakingHandledRef.current && currentNarrationIdRef.current == null;
    const commandInFlight = voicePhaseRef.current === 'processing' || voicePhaseRef.current === 'calling_api';
    if (isNarration && (replyInFlight || commandInFlight)) {
      queuedNarrationRef.current = { id: opts.narrationId, text, onFinish: opts.onFinish };
      return false;
    }

    const locale = getSpeechLocale(langCode || speechLanguage);

    clearRestartMicTimer(); // a pending resume must not start the mic under this utterance
    setVoicePhase('speaking');
    // In voice mode the recognizer is still holding the microphone here. On web,
    // pauseListening resolves only once it has actually ended, and we start speaking
    // after that - otherwise Chromium/Edge drop or mute the utterance ("audio-busy").
    let micPaused;
    try {
      micPaused = Promise.resolve(pauseListeningRef.current?.());
    } catch (_) {
      micPaused = Promise.resolve();
    }
    micPaused = micPaused.catch(() => {});

    const token = ++speechTokenRef.current;
    speakingHandledRef.current = false;
    // A waiting narration is kept: a reply that supersedes another reply still ends with
    // the screen's narration. (processCommand drops it via cancelTts when the user speaks.)
    currentNarrationIdRef.current = isNarration ? opts.narrationId : null;
    speechDoneRef.current = typeof opts.onFinish === 'function' ? { token, cb: opts.onFinish } : null;
    clearTtsFallback();
    const estimatedMs = Math.min(30000, Math.max(2500, cleaned.length * 80 + 1500));
    ttsFallbackTimerRef.current = setTimeout(() => finishSpeaking(token), estimatedMs);

    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && window.speechSynthesis) {
          micPaused.then(() => {
            if (token !== speechTokenRef.current) return; // superseded meanwhile
            speakOnWeb(cleaned, token, locale);
          });
        } else {
          finishSpeaking(token);
        }
      } else if (Speech) {
        Speech.stop();
        // Finny's (female) voice for this language when the device has one; otherwise the
        // device's default voice for the language.
        const voice = pickNativeVoice(locale);
        console.info(
          `[Finny TTS] speaking in ${locale} with voice "${voice ? voice.name : 'device default'}"`,
        );
        Speech.speak(cleaned, {
          language: locale,
          ...(voice ? { voice: voice.identifier } : {}),
          onDone: () => finishSpeaking(token),
          onError: () => finishSpeaking(token),
        });
      } else {
        finishSpeaking(token);
      }
    } catch (err) {
      console.warn('TTS error:', err?.message || err);
      finishSpeaking(token);
    }
    return true;
  };

  const speakBotReply = (text, langCode) => { speakInternal(text, langCode); };

  // Used by useScreenNarration. Returns an id for cancelNarration.
  const speakNarration = (text, onFinish) => {
    const id = ++narrationSeqRef.current;
    speakInternal(text, undefined, { narrationId: id, onFinish });
    return id;
  };

  const cancelNarration = (id) => {
    if (id == null) return;
    if (queuedNarrationRef.current?.id === id) {
      queuedNarrationRef.current = null;
      return;
    }
    if (currentNarrationIdRef.current === id && !speakingHandledRef.current) {
      cancelTts();
      restartMic(); // the narration paused the mic, so it has to hand it back
    }
  };

  const restartMicTimerRef = useRef(null);
  const clearRestartMicTimer = () => {
    if (restartMicTimerRef.current) {
      clearTimeout(restartMicTimerRef.current);
      restartMicTimerRef.current = null;
    }
  };

  const restartMic = () => {
    clearRestartMicTimer();
    if (isVoiceSessionActiveRef.current && !pendingTxRef.current) {
      setVoicePhase('listening');
      setDisplayText('Listening... speak naturally');
      restartMicTimerRef.current = setTimeout(() => {
        restartMicTimerRef.current = null;
        if (isVoiceSessionActiveRef.current && !pendingTxRef.current) {
          startListeningRef.current?.();
        } else {
          setVoicePhase('idle');
        }
      }, 300);
    } else {
      setVoicePhase('idle');
    }
  };

  // Parse signals helper functions
  const parsePendingAuth = (reply) => {
    const PREFIX = 'FINNY_PENDING_AUTH::';
    const idx = reply.indexOf(PREFIX);
    if (idx === -1) return null;
    try {
      const encoded = reply.slice(idx + PREFIX.length).trim();
      const decoded = Platform.OS === 'web' ? window.atob(encoded) : require('base-64').decode(encoded);
      return JSON.parse(decoded);
    } catch (e) {
      return null;
    }
  };

  const stripPendingAuth = (reply) => {
    const PREFIX = 'FINNY_PENDING_AUTH::';
    const idx = reply.indexOf(PREFIX);
    if (idx === -1) return reply;
    return reply.slice(0, idx).trim();
  };

  const parseRedirect = (reply) => {
    const PREFIX = 'FINNY_REDIRECT::';
    const idx = reply.indexOf(PREFIX);
    if (idx === -1) return null;
    try {
      const encoded = reply.slice(idx + PREFIX.length).trim();
      const decoded = Platform.OS === 'web' ? window.atob(encoded) : require('base-64').decode(encoded);
      return JSON.parse(decoded);
    } catch (e) {
      return null;
    }
  };

  const stripRedirect = (reply) => {
    const PREFIX = 'FINNY_REDIRECT::';
    const idx = reply.indexOf(PREFIX);
    if (idx === -1) return reply;
    return reply.slice(0, idx).trim();
  };

  const parsePdfDownload = (reply) => {
    const PREFIX = 'FINNY_PDF_DOWNLOAD::';
    const idx = reply.indexOf(PREFIX);
    if (idx === -1) return null;
    try {
      const encoded = reply.slice(idx + PREFIX.length).trim();
      const decoded = Platform.OS === 'web' ? window.atob(encoded) : require('base-64').decode(encoded);
      return JSON.parse(decoded);
    } catch (e) {
      return null;
    }
  };

  const stripPdfDownload = (reply) => {
    const PREFIX = 'FINNY_PDF_DOWNLOAD::';
    const idx = reply.indexOf(PREFIX);
    if (idx === -1) return reply;
    return reply.slice(0, idx).trim();
  };

  // Navigate to a screen and narrate the move. Defined at provider scope so that
  // both processCommand and context consumers (e.g. TopInteractionBar) can call it.
  const navigateTo = (screen, params) => {
    if (!navigationRef?.current?.isReady()) return false;

    const route = navigationRef.current.getCurrentRoute();
    if (route && (route.name === screen || (screen === 'Home' && (route.name === 'Home' || route.name === 'Main'))) && !params) {
      speakBotReply(`You are already on the ${screen} page.`);
      setDisplayText(`Already on ${screen} screen.`);
      return true;
    }

    const tabRoutes = ['Home', 'Cards', 'Accounts', 'Profile', 'PayRecharge'];
    if (tabRoutes.includes(screen)) {
      navigationRef.current.navigate('Main', { screen, params });
    } else {
      navigationRef.current.navigate(screen, params);
    }

    speakBotReply(`Navigating to ${screen}.`);
    setDisplayText(`Opened ${screen} Screen`);
    return true;
  };

  // Global Chat/Command processing
  const processCommand = async (text) => {
    const cleanedText = (text || '').trim();
    if (!cleanedText) return;

    setVoicePhase('processing');
    setDisplayText('Thinking...');
    cancelTts();
    await pauseListeningRef.current?.();

    // Append user message to global chat history
    const userMsg = {
      id: Date.now().toString(),
      type: 'user',
      text: cleanedText,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMsg]);

    const t = cleanedText.toLowerCase();

    const activeScreen = navigationRef?.current?.isReady()
      ? (navigationRef.current.getCurrentRoute()?.name || currentScreen)
      : currentScreen;

    const activeHandler = screenHandlersRef.current[activeScreen];

    // Highest priority: Global Navigation intents (e.g. "return to home", "go to dashboard")
    const isGlobalNavIntent =
      /\b(?:return(?:\s+me)?(?:\s+to)?(?:\s+the)?\s+home|go\s+(?:back\s+)?(?:to\s+)?(?:the\s+)?(?:home|dashboard|main\s+(?:menu|page|screen))|back\s+(?:to\s+)?(?:the\s+)?home|take\s+me\s+(?:back\s+)?(?:to\s+)?(?:the\s+)?(?:home|dashboard)|open\s+(?:the\s+)?(?:dashboard|home\s+(?:page|screen))|home\s+(?:page|screen)|main\s+menu|dashboard|go\s+back)\b/i.test(cleanedText) ||
      t === 'home' ||
      t === 'dashboard' ||
      t === 'back';

    if (isGlobalNavIntent) {
      navigateTo('Home');
      return;
    }

    // "No" / "nothing" / "that's all" after a task: acknowledge and keep listening. Sending
    // it to the backend produces an "anything else?" loop, and a screen handler must never
    // read it as a command.
    if (/^(?:no|nope|nah|nothing|not\s+now|no\s+thanks?|no\s+thank\s+you|that(?:'?s|\s+is)\s+(?:all|it)|i(?:'?m|\s+am)\s+done|done|thanks?|thank\s+you)[.!]?$/i.test(cleanedText)) {
      const msg = 'Alright. I am here whenever you need me.';
      setDisplayText(msg);
      speakBotReply(msg);
      return;
    }

    // 0. Screen-specific handler
    //    (Login autofill/OTP, Statements download, etc.)
    {
      if (activeHandler) {
        if (activeScreen === 'Login' || activeScreen === 'Register') {
          const result = await activeHandler(cleanedText);
          if (result?.handled) return;
        }

        if (activeScreen === 'LegacyLogin') {
          // ── OTP branch — any extracted OTP ──
          const otp = extractOTP(cleanedText);
          if (otp) {
            const result = await activeHandler({ otp });
            if (result?.handled) {
              const msg = `OTP ${otp} received. Verifying your identity...`;
              setDisplayText(msg);
              speakBotReply(msg);
              return;
            }
          }

          // ── Credential autofill branch ──
          const creds = extractLoginCredentials(cleanedText);
          if (creds && (creds.userId || creds.password || creds.captcha)) {
            const result = activeHandler(creds);
            if (result?.handled) {
              const masked = creds.password
                ? '\u2022'.repeat(Math.min(creds.password.length, 10))
                : null;
              const parts = [];
              if (creds.userId) parts.push(`User ID: ${creds.userId}`);
              if (masked) parts.push(`Password: ${masked}`);
              if (creds.captcha) parts.push(`Captcha: ${creds.captcha}`);
              const msg = parts.length
                ? parts.join('  \u2502  ') + ' — Logging you in...'
                : 'Filling your login details...';
              setDisplayText(msg);
              speakBotReply('Got it! Filling your login details and logging you in.');
              return;
            }
          }
        }

        if (activeScreen === 'Statements') {
          const intent = parseStatementIntent(cleanedText);
          if (intent) {
            const result = activeHandler({ intent });
            if (result?.handled) {
              const msg =
                intent === 'download'
                  ? 'Downloading your bank statement...'
                  : 'Showing your account statements.';
              setDisplayText(msg);
              speakBotReply(msg);
              return;
            }
          }
        }

        if (activeScreen === 'MobileRecharge') {
          const isPayIntent = /\b(?:pay|confirm|proceed|yes|recharge now|pay now)\b/i.test(cleanedText);
          const rechargeInfo = extractMobileRechargeInfo(cleanedText) || {};
          const result = await activeHandler({ ...rechargeInfo, isPayIntent, text: cleanedText });

          if (result?.handled) {
            if (result.action === 'prompt_pin' && result.pendingTx) {
              setPendingTx(result.pendingTx);
              setPinDigits('');
              setPinError('');
              setDisplayText('Enter 4-digit UPI PIN to authorize');
              setVoicePhase('idle');
              speakBotReply('Please enter your UPI PIN to confirm this recharge.');
              return;
            }
            const msg = result.speech || 'Updated mobile recharge details.';
            setDisplayText(msg);
            speakBotReply(msg);
            return;
          }
        }

        if (activeScreen === 'SendMoney') {
          const isPayIntent = /\b(?:pay|confirm|proceed|yes|send now|transfer now)\b/i.test(cleanedText);
          const transferInfo = extractTransferInfo(cleanedText) || {};
          const result = await activeHandler({ ...transferInfo, isPayIntent, text: cleanedText });
          if (result?.handled) {
            const msg = result.speech || 'Updated transfer details.';
            setDisplayText(msg);
            speakBotReply(msg);
            return;
          }
        }

        if (activeScreen === 'ElectricityBill' || activeScreen === 'UtilityBill') {
          const isPayIntent = /\b(?:pay|confirm|proceed|yes|pay bill|pay now|savings account|recharge)\b/i.test(cleanedText);
          const info = extractUtilityBillInfo(cleanedText) || {};
          const result = await activeHandler({ ...info, isPayIntent, text: cleanedText });

          if (result?.handled) {
            if (result.action === 'prompt_pin' && result.pendingTx) {
              setPendingTx(result.pendingTx);
              setPinDigits('');
              setPinError('');
              setDisplayText('Enter 4-digit UPI PIN to authorize');
              setVoicePhase('idle');
              speakBotReply('Please enter your UPI PIN to confirm this payment.');
              return;
            }
            if (result.action === 'pay') {
              const msg = 'Processing your payment now...';
              setDisplayText(msg);
              speakBotReply(msg);
              return;
            }
            const parts = [];
            if (info.supplier) parts.push(`Supplier: ${info.supplier.code || info.supplier.name}`);
            if (info.consumerId) parts.push(`Consumer ID: ${info.consumerId}`);
            const msg = parts.length
              ? parts.join('  │  ') + ' — Fetching details...'
              : 'Processing...';
            setDisplayText(msg);
            speakBotReply(`Got it! Processing your command.`);
            return;
          }
        }

        // ── PayRecharge screen: listen for which bill type user wants ──────────
        // When user is on Pay & Recharge page and says a bill type, navigate directly
        if (activeScreen === 'PayRecharge') {
          const navRef = navigationRef?.current;
          if (t.includes('electricity') || t.includes('electric bill')) {
            if (navRef?.isReady()) navRef.navigate('ElectricityBill', { billType: 'electricity' });
            const msg = 'Opening Electricity Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if (t.includes('water') || t.includes('water bill')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'water' });
            const msg = 'Opening Water Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if (t.includes('dth') || t.includes('dish') || t.includes('tata play') || t.includes('airtel dth') || t.includes('sun direct')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'dth' });
            const msg = 'Opening DTH Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if (t.includes('gas') || t.includes('gas bill')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'gas' });
            const msg = 'Opening Gas Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if (t.includes('broadband') || t.includes('internet bill') || t.includes('wifi bill')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'broadband' });
            const msg = 'Opening Broadband Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if (t.includes('mobile') || t.includes('recharge') || t.includes('phone recharge') || t.includes('mobile recharge')) {
            if (navRef?.isReady()) navRef.navigate('MobileRecharge');
            const msg = 'Opening Mobile Recharge page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
        }

        // ── Early intercept: "pay bills" / "bills" → navigate to PayRecharge FIRST
        // This must run BEFORE isActionQuery check, so "pay" keyword doesn't send it to AI
        const isBillsNavIntent =
          t === 'pay bills' ||
          t === 'bills' ||
          t.includes('go to pay bills') ||
          t.includes('open pay bills') ||
          t.includes('bill payment') ||
          t.includes('open bills') ||
          (t.includes('pay') && t.includes('bill') && !t.includes('electricity') && !t.includes('water') && !t.includes('gas') && !t.includes('dth') && !t.includes('broadband') && !t.includes('mobile'));

        if (isBillsNavIntent && activeScreen !== 'PayRecharge' && activeScreen !== 'Chat') {
          const navRef = navigationRef?.current;
          if (navRef?.isReady()) navRef.navigate('PayRecharge');
          const msg = 'Opening Pay and Recharge page. Which bill would you like to pay? Say electricity, water, D T H, gas, broadband, or mobile recharge.';
          setDisplayText('Pay & Recharge — which bill?');
          speakBotReply(msg);
          return;
        }

        // ── Early intercept: specific bill type from any screen → navigate directly ─
        if (activeScreen !== 'Chat' && activeScreen !== 'ElectricityBill' && activeScreen !== 'UtilityBill' && activeScreen !== 'MobileRecharge') {
          const navRef = navigationRef?.current;
          if (t.includes('dth') || t.includes('dish tv') || t.includes('tata play') || t.includes('sun direct')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'dth' });
            const msg = 'Opening DTH Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if ((t.includes('pay') || t.includes('electricity')) && t.includes('electricity')) {
            if (navRef?.isReady()) navRef.navigate('ElectricityBill', { billType: 'electricity' });
            const msg = 'Opening Electricity Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if ((t.includes('pay') || t.includes('water')) && t.includes('water')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'water' });
            const msg = 'Opening Water Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if ((t.includes('pay') || t.includes('gas')) && t.includes('gas') && !t.includes('massage')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'gas' });
            const msg = 'Opening Gas Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
          if ((t.includes('pay') || t.includes('broadband')) && t.includes('broadband')) {
            if (navRef?.isReady()) navRef.navigate('UtilityBill', { billType: 'broadband' });
            const msg = 'Opening Broadband Bill page...';
            setDisplayText(msg); speakBotReply(msg); return;
          }
        }

      }

      // Special case: Utility bill details / mobile recharge from top bar interaction (activeScreen !== 'Chat')
      if (activeScreen !== 'Chat') {
        if (
          t.includes('electricity') ||
          t.includes('tneb') ||
          t.includes('bescom') ||
          t.includes('mseb') ||
          t.includes('uppcl')
        ) {
          if (activeScreen !== 'ElectricityBill' && activeScreen !== 'UtilityBill') {
            const info = extractUtilityBillInfo(cleanedText);
            if (navigationRef?.current?.isReady()) {
              navigationRef.current.navigate('ElectricityBill', {
                prefilledSupplier: info?.supplier,
                prefilledConsumerId: info?.consumerId,
              });
            }
            const msg = info?.consumerId
              ? `Opening Electricity Bill page for ${info.supplier?.code || 'supplier'} ID ${info.consumerId}...`
              : 'Opening Electricity Bill page...';
            setDisplayText(msg);
            speakBotReply(msg);
            return;
          }
        }

        if (
          t.includes('water') ||
          t.includes('gas') ||
          t.includes('broadband') ||
          t.includes('dth') ||
          t.includes('utility') ||
          t.includes('djb') ||
          t.includes('bwssb') ||
          t.includes('mcgm') ||
          t.includes('hmws') ||
          t.includes('igl') ||
          t.includes('mgl')
        ) {
          const info = extractUtilityBillInfo(cleanedText);
          let targetBillType = info?.billType || 'gas';
          if (!info?.billType) {
            if (t.includes('gas') || t.includes('igl') || t.includes('mgl')) targetBillType = 'gas';
            else if (t.includes('water') || t.includes('djb') || t.includes('bwssb') || t.includes('mcgm') || t.includes('hmws')) targetBillType = 'water';
            else if (t.includes('broadband') || t.includes('wifi') || t.includes('internet')) targetBillType = 'broadband';
            else if (t.includes('dth') || t.includes('dish')) targetBillType = 'dth';
          }
          const currentRoute = navigationRef?.current?.isReady() ? navigationRef.current.getCurrentRoute() : null;
          const currentBillType = currentRoute?.params?.billType;

          if (activeScreen !== 'UtilityBill' || currentBillType !== targetBillType) {
            if (navigationRef?.current?.isReady()) {
              navigationRef.current.navigate('UtilityBill', {
                billType: targetBillType,
                prefilledSupplier: info?.supplier,
                prefilledConsumerId: info?.consumerId,
              });
            }
            const typeLabel = targetBillType === 'dth' ? 'DTH' : targetBillType.charAt(0).toUpperCase() + targetBillType.slice(1);
            const msg = info?.consumerId
              ? `Opening ${typeLabel} Bill page for ${info.supplier?.code || 'supplier'} ID ${info.consumerId}...`
              : `Opening ${typeLabel} Bill page...`;
            setDisplayText(msg);
            speakBotReply(msg);
            return;
          }
        }

        if (
          t.includes('recharge') ||
          t.includes('mobile') ||
          t.includes('phone') ||
          t.includes('jio') ||
          t.includes('airtel') ||
          t.includes('vi') ||
          t.includes('bsnl')
        ) {
          if (!t.includes('card') && !t.includes('account')) {
            const rechargeInfo = extractMobileRechargeInfo(cleanedText) || {};
            if (activeScreen !== 'MobileRecharge') {
              if (navigationRef?.current?.isReady()) {
                navigationRef.current.navigate('MobileRecharge', {
                  prefilledPhone: rechargeInfo.prefilledPhone || undefined,
                  prefilledOperator: rechargeInfo.prefilledOperator || undefined,
                  prefilledAmount: rechargeInfo.prefilledAmount || undefined,
                });
              }
              const msg = rechargeInfo.prefilledPhone
                ? `Opening Mobile Recharge for ${rechargeInfo.prefilledPhone}...`
                : 'Opening Mobile Recharge page...';
              setDisplayText(msg);
              speakBotReply(msg);
              return;
            }
          }
        }
      }

      // Special case: "download my statements" from any screen
      if (
        (t.includes('download') || t.includes('save')) &&
        (t.includes('statement') || t.includes('bank statement'))
      ) {
        if (activeScreen !== 'Statements') {
          if (navigationRef?.current?.isReady()) {
            navigationRef.current.navigate('Statements');
          }
          const msg = 'Opening your statements page. Say \u201cdownload\u201d once it loads.';
          setDisplayText(msg);
          speakBotReply(msg);
          return;
        }
        // If already on Statements, the handler above caught it; fall through otherwise.
      }
    }

    // 1. Navigation Routing Checks
    const isActionQuery =
      /\b(?:pay|transfer|send|recharge|buy|deposit|withdraw)\b/i.test(cleanedText) ||
      /\b(?:savings|checking|current|salary)\s+account\b/i.test(cleanedText);

    // On the Chat screen the user is talking to the assistant, so a message that merely
    // *mentions* a screen keyword ("can you get me my transaction details?", "what is my
    // account balance?", "I want a loan") must reach the backend - not switch screens.
    // Only explicit navigation phrasing navigates from Chat ("go to transactions",
    // "open the cards page", "take me to my profile").
    const isExplicitNavRequest =
      /\b(?:go\s+to|navigate\s+to|take\s+me\s+to|switch\s+to|open\s+(?:the\s+|my\s+)?\w+\s+(?:screen|page|tab))\b/i.test(cleanedText);
    const allowKeywordNavigation = activeScreen !== 'Chat' || isExplicitNavRequest;

    if (!isActionQuery && allowKeywordNavigation) {
      if (currentScreen === 'Front') {
        if (t.includes('login') || t.includes('log in') || t.includes('sign in') || t.includes('skip')) {
          navigateTo('Login');
          return;
        }
      }

      if (
        t.includes('go back to home') ||
        t.includes('back to home') ||
        t.includes('go home') ||
        t.includes('go to home') ||
        t.includes('go back') ||
        t === 'home' ||
        t === 'back' ||
        t === 'dashboard'
      ) {
        navigateTo('Home');
        return;
      } else if (t.includes('login') || t.includes('log in') || t.includes('sign in') || t.includes('skip')) {
        navigateTo('Login');
        return;
      } else if (t.includes('transaction') || t.includes('history')) {
        navigateTo('Transactions');
        return;
      } else if (t.includes('analysis') || t.includes('statistics') || t.includes('finance')) {
        navigateTo('Statistics');
        return;
      } else if (t.includes('budget')) {
        navigateTo('Budget');
        return;
      } else if (t.includes('account') || t.includes('bank')) {
        navigateTo('Accounts');
        return;
      } else if (t.includes('profile') || t.includes('settings')) {
        navigateTo('Profile');
        return;
      } else if (
        t.includes('chat') ||
        t.includes('talk') ||
        t.includes('speak') ||
        t.includes('assistant') ||
        t.includes('bot')
      ) {
        navigateTo('Chat');
        return;
      } else if (t.includes('front screen') || t.includes('welcome page') || t.includes('logout') || t.includes('log out')) {
        navigateTo('Front');
        return;
      } else if (
        t.includes('send money') ||
        t.includes('transfer money') ||
        t.includes('send cash')
      ) {
        navigateTo('SendOptions');
        return;
      } else if (
        t.includes('cards') ||
        t.includes('my cards') ||
        t.includes('credit card') ||
        t.includes('debit card')
      ) {
        navigateTo('Cards');
        return;
      } else if (
        t.includes('invest') ||
        t.includes('mutual fund') ||
        t.includes('stocks')
      ) {
        navigateTo('InvestmentsHub');
        return;
      } else if (
        t.includes('loan') ||
        t.includes('apply loan')
      ) {
        navigateTo('ApplyLoan');
        return;
      } else if (t.includes('insurance')) {
        navigateTo('Insurance');
        return;
      } else if (
        t.includes('statement') ||
        t.includes('bank statement')
      ) {
        navigateTo('Statements');
        return;
      } else if (
        (t.includes('electricity') ||
          t.includes('electricity bill')) &&
        activeScreen !== 'Chat'
      ) {
        navigateTo('ElectricityBill');
        return;
      } else if (
        (t.includes('water bill') ||
          t.includes('utility bill') ||
          t.includes('gas bill') ||
          t.includes('broadband')) &&
        activeScreen !== 'Chat'
      ) {
        navigateTo('UtilityBill');
        return;
      } else if (
        (t.includes('dth') ||
          t.includes('dish tv') ||
          t.includes('tata play') ||
          t.includes('sun direct') ||
          t.includes('airtel dth')) &&
        activeScreen !== 'Chat'
      ) {
        navigateTo('UtilityBill', { billType: 'dth' });
        return;
      } else if (
        (t.includes('mobile recharge') ||
          t.includes('recharge mobile') ||
          t.includes('phone recharge')) &&
        activeScreen !== 'Chat'
      ) {
        navigateTo('MobileRecharge');
        return;
      } else if (
        (t.includes('pay bill') ||
          t.includes('recharge')) &&
        activeScreen !== 'Chat'
      ) {
        navigateTo('PayRecharge');
        return;
      } else if (
        t.includes('request money') ||
        t.includes('ask for money')
      ) {
        navigateTo('RequestMoney');
        return;
      } else if (
        t.includes('scan') ||
        t.includes('qr')
      ) {
        navigateTo('MyQR');
        return;
      } else if (
        t.includes('fund transfer') ||
        t.includes('fund transfers')
      ) {
        navigateTo('FundTransfers');
        return;
      } else if (
        t.includes('self transfer') ||
        t.includes('to self')
      ) {
        navigateTo('SelfTransfer');
        return;
      } else if (
        t.includes('upi transfer') ||
        t.includes('upi payment') ||
        t.includes('pay upi')
      ) {
        navigateTo('UPITransfer');
        return;
      } else if (
        t.includes('imps transfer') ||
        t.includes('imps payment')
      ) {
        navigateTo('IMPSTransfer');
        return;
      } else if (
        t.includes('neft transfer') ||
        t.includes('neft payment')
      ) {
        navigateTo('NEFTTransfer');
        return;
      } else if (
        t.includes('rtgs transfer') ||
        t.includes('rtgs payment')
      ) {
        navigateTo('RTGSTransfer');
        return;
      }
    }

    // 2. Chat API processing — guard: chat API requires authentication
    if (!userId) {
      // User is not logged in; the chat API will reject the request.
      // Prompt them to use voice-login or type their credentials.
      const activeScreen = navigationRef?.current?.isReady()
        ? (navigationRef.current.getCurrentRoute()?.name || currentScreen)
        : currentScreen;

      const notLoggedInMsg =
        activeScreen === 'Login' || activeScreen === 'Register' || activeScreen === 'Front'
          ? 'Please say Login or Register, then tell me your name and 10-digit phone number.'
          : 'Please log in first to use Finny.';
      setDisplayText(notLoggedInMsg);
      speakBotReply(notLoggedInMsg);
      return;
    }

    setVoicePhase('calling_api');
    setDisplayText('Calling Finny servers...');
    try {
      // Prefer the language the user actually wrote in (detected from its script);
      // fall back to the app's selected language when the script is ambiguous (e.g. plain English).
      const replyLang = detectScriptLang(cleanedText) || speechLanguage || i18n.language;
      const result = await sendChatMessage(cleanedText, userId, token, replyLang);
      const rawReply = result.reply ?? 'Sorry, I encountered an issue parsing your query.';

      const pendingData = parsePendingAuth(rawReply);
      const redirectData = parseRedirect(rawReply);
      const pdfDownloadData = parsePdfDownload(rawReply);
      const cleanReply = stripPdfDownload(stripRedirect(stripPendingAuth(rawReply)));

      // Append bot response to global history
      const botMsg = {
        id: (Date.now() + 1).toString(),
        type: 'bot',
        text: cleanReply,
        timestamp: new Date(),
        pdfUrl: pdfDownloadData ? `${BASE_URL}/api/transactions/download-statement?accountId=${pdfDownloadData.args.accountId}&token=${token || ''}&userId=${userId}` : null,
      };
      setMessages(prev => [...prev, botMsg]);

      // Sync UI screen & form fields with what the agent is talking about or asking for
      const uiAction = result?.state?.dialog_state?.ui_action;
      const liveScreen = navigationRef?.current?.isReady()
        ? (navigationRef.current.getCurrentRoute()?.name || currentScreen)
        : currentScreen;

      if (uiAction?.screen && liveScreen !== 'Chat' && navigationRef?.current?.isReady()) {
        if (liveScreen !== uiAction.screen) {
          navigationRef.current.navigate(uiAction.screen, uiAction.params || {});
        } else {
          navigationRef.current.setParams(uiAction.params || {});
          const handler = screenHandlersRef.current?.[uiAction.screen];
          if (typeof handler === 'function') {
            await handler({
              action: 'sync_from_agent',
              ...(uiAction.params || {}),
              reply: cleanReply,
            }).catch(() => {});
          }
        }
      }

      if (pendingData) {
        // We received a payment/auth request. Suspend listening, ask for PIN.
        setPendingTx({ action: pendingData.action, args: pendingData.args });
        setPinDigits('');
        setPinError('');
        setDisplayText('Enter 4-digit UPI PIN to authorize');
        setVoicePhase('idle');
        speakBotReply(cleanReply + '. Please enter your UPI PIN to authorize.', replyLang);
      } else {
        setDisplayText(cleanReply);
        speakBotReply(result.speech_reply || cleanReply, replyLang);

        // Redirect handler
        if (redirectData && redirectData.args?.url) {
          const targetUrl = redirectData.args.url;
          try {
            if (Platform.OS === 'web') window.open(targetUrl, '_blank');
            else Linking.openURL(targetUrl);
          } catch (e) {
            console.warn('Failed to open link:', e);
          }
        }
      }
    } catch (err) {
      const errorMsg = 'Sorry, I could not reach my server right now.';
      setDisplayText(errorMsg);
      speakBotReply(errorMsg);

      const botMsg = {
        id: (Date.now() + 1).toString(),
        type: 'bot',
        text: errorMsg,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, botMsg]);
    }
  };

  // UPI PIN keypad verification
  const submitPin = async (enteredPin) => {
    if (enteredPin !== '1234') {
      setPinError('Incorrect UPI PIN. Please try again.');
      setPinDigits('');
      return;
    }

    setIsProcessingPin(true);
    setPinError('');
    setDisplayText('Authorizing transaction...');

    try {
      let resultMsg = '';
      const { action, args } = pendingTx;
      const amount = Number(args.amount);

      if (action === 'transfer_funds') {
        const fromAccountId = args.from_account_internal_id || args.fromAccountId || '';

        // Recipient identification keys
        const RECIPIENT_KEYS = [
          'to_recipient', 'to_account_internal_id', 'toUpiId',
          'toUserPhoneOrName', 'upi_id', 'recipient', 'to_user',
          'to', 'receiver', 'destination', 'beneficiary',
          'to_phone', 'to_name', 'target', 'payee',
        ];
        let toUserPhoneOrName = RECIPIENT_KEYS.reduce((found, k) => found || args[k], null);

        if (!toUserPhoneOrName) {
          const SKIP_KEYS = new Set(['user_id', 'userId', 'amount', 'from_account_internal_id', 'fromAccountId']);
          toUserPhoneOrName = Object.entries(args)
            .filter(([k, v]) => !SKIP_KEYS.has(k) && typeof v === 'string' && v.trim() && isNaN(Number(v)))
            .map(([, v]) => v.trim())
            .find(Boolean) || null;
        }

        if (!toUserPhoneOrName) throw new Error('Recipient not identified.');
        if (!amount || amount <= 0) throw new Error('Invalid transfer amount.');

        const data = await sendMoneyViaUPI({ fromAccountId, toUserPhoneOrName, amount }, userId, token);
        const recipientDisplay = data.recipientName || toUserPhoneOrName || 'recipient';
        resultMsg = `Successfully sent ₹${amount.toLocaleString('en-IN')} to ${recipientDisplay}.`;
      } else if (action === 'pay_utility_bill') {
        const accountId = args.from_account_internal_id || args.fromAccountId || '';
        const billerName = args.biller_name || args.billerName || '';
        const consumerId = args.consumer_id || args.consumerId || '';

        if (!billerName || !consumerId || !amount) throw new Error('Biller, Consumer ID, or Amount missing.');

        const data = await payBillViaChat({ accountId, billerName, consumerId, amount }, userId, token);
        resultMsg = `Successfully paid ₹${amount.toLocaleString('en-IN')} to ${billerName}.`;

        // Notify the active screen handler
        const activeScreen = navigationRef?.current?.isReady()
          ? navigationRef.current.getCurrentRoute()?.name
          : null;
        if (activeScreen) {
          const handler = screenHandlersRef.current[activeScreen];
          if (handler) {
            setTimeout(() => {
              // Pass the API result through: the receipt shows transactionId, senderAccount
              // and timestamp, which only the server knows.
              Promise.resolve(
                handler({ action: 'payment_success', data: { ...data, success: true, amount, billerName, consumerId } }),
              ).catch((e) => console.warn('payment_success handler failed:', e?.message || e));
            }, 100);
          }
        }
      } else {
        throw new Error('Unsupported transaction type.');
      }

      // Clear the pending transaction BEFORE announcing, so the mic resumes once the
      // announcement ends instead of treating the PIN prompt as still open.
      setPendingTx(null);
      setPinDigits('');

      setDisplayText(`✅ ${resultMsg}`);
      speakBotReply(resultMsg);

      const successMsg = {
        id: Date.now().toString(),
        type: 'bot',
        text: `✅ **Transfer Successful!**\n\n${resultMsg}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, successMsg]);
    } catch (err) {
      const failMsg = err?.message || 'Transaction authorization failed.';
      setPinError(failMsg);
      setPinDigits('');
      setDisplayText(`❌ ${failMsg}`);
      speakBotReply(failMsg);

      const failMsgObj = {
        id: Date.now().toString(),
        type: 'bot',
        text: `❌ **Transaction Failed**\n\n${failMsg}`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, failMsgObj]);
    } finally {
      setIsProcessingPin(false);
    }
  };

  const cancelPin = () => {
    setPendingTx(null);
    setPinDigits('');
    setPinError('');
    const cancelMsg = 'Transaction cancelled.';
    setDisplayText(cancelMsg);
    speakBotReply(cancelMsg);

    const cancelMsgObj = {
      id: Date.now().toString(),
      type: 'bot',
      text: `❌ ${cancelMsg}`,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, cancelMsgObj]);
  };

  // Speech Recognition hook integration
  const speechConfig = useSpeechRecognition(
    speechLang,
    (finalTranscript) => {
      if (voicePhaseRef.current !== 'listening') return;
      processCommand(finalTranscript);
    },
    // While Finny is talking nothing the mic hears is the user; the recogniser is paused
    // for the duration, this covers the edges (a resume timer racing a new utterance).
    { isSpeaking: () => !speakingHandledRef.current },
  );

  const {
    isListening,
    transcript,
    error: speechError,
    startListening,
    pauseListening,
    stopListening,
    resetTranscript,
  } = speechConfig;

  // Sync speech state controls to refs
  useEffect(() => { startListeningRef.current = startListening; }, [startListening]);
  useEffect(() => { pauseListeningRef.current = pauseListening; }, [pauseListening]);
  useEffect(() => { stopListeningRef.current = stopListening; }, [stopListening]);

  // Synchronize transcript text into bar display during listening state
  useEffect(() => {
    if (isListening && transcript && voicePhaseRef.current === 'listening') {
      setDisplayText(transcript);
    }
  }, [transcript, isListening]);

  // Keep speech recognition synchronized with voice session activation.
  // Deliberately NOT keyed on the screen: this used to cycle the mic on every navigation,
  // which cancelled "Opening Electricity Bill page..." mid-word and had the mic listening
  // again 200ms before the new screen's narration started - so the app transcribed its own
  // "Welcome to the Electricity Bill center" as a command. Replies and narrations now pause
  // and resume the mic themselves.
  useEffect(() => {
    if (!isVoiceSessionActive) {
      cancelTts();
      stopListening();
      resetTranscript();
      setVoicePhase('idle');
      // Idle shows no filler text - the bar collapses to its controls instead.
      setDisplayText('');
    } else {
      if (setIsMicMuted) setIsMicMuted(false);
      if (!pendingTxRef.current) {
        setVoicePhase('listening');
        setDisplayText('Listening... speak naturally');
        setTimeout(() => {
          if (isVoiceSessionActiveRef.current && !pendingTxRef.current) {
            startListeningRef.current?.();
          }
        }, 150);
      }
    }
    return () => {
      cancelTts();
      stopListening();
    };
  }, [isVoiceSessionActive]);

  // Handle errors
  useEffect(() => {
    if (speechError && isVoiceSessionActive) {
      if (/permission denied|not available/i.test(speechError)) {
        setIsVoiceSessionActive(false);
      } else {
        // For temporary recognition errors (e.g. no speech detected)
        setDisplayText('Waiting for speech...');
        restartMic();
      }
    }
  }, [speechError]);

  return (
    <VoiceContext.Provider
      value={{
        voicePhase,
        isVoiceSessionActive,
        setIsVoiceSessionActive,
        displayText,
        setDisplayText,
        isSpeechEnabled,
        setIsSpeechEnabled,
        processCommand,
        speakBotReply,
        speakNarration,
        cancelNarration,
        startListening: () => {
          if (setIsMicMuted) setIsMicMuted(false);
          setIsVoiceSessionActive(true);
        },
        stopListening: () => setIsVoiceSessionActive(false),
        cancelSpeech: cancelTts,
        pendingTx,
        setPendingTx,
        pinDigits,
        setPinDigits,
        pinError,
        speechLanguage,
        setSpeechLanguage,
        speechLanguageOptions: SUPPORTED_LANGUAGES,
        isProcessingPin,
        submitPin,
        cancelPin,
        currentScreen,
        messages,
        setMessages,
        registerScreenHandler,
        unregisterScreenHandler,
        navigateTo,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoice() {
  const context = useContext(VoiceContext);
  if (!context) {
    throw new Error('useVoice must be used within a VoiceProvider');
  }
  return context;
}
