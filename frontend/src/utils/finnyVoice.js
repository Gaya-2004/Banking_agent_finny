// Finny's voice.
//
// Finny is one persona - the woman shown in the app - so every spoken line (replies, screen
// narration, login prompts) should come from a female voice, on every platform.
//
// Neither the Web Speech API nor Android/iOS expose a voice's gender, so this module ranks
// the voices a device offers using the signals that do exist (well-known voice names and
// engine naming conventions) and remembers the voice the user picks in Profile > Voice.
// All speech in the app chooses its voice through here.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

let Speech = null;
if (Platform.OS !== 'web') {
  try {
    Speech = require('expo-speech');
  } catch (_) {
    Speech = null;
  }
}

export const PREFERRED_VOICE_KEY = 'preferredVoiceName';

// ── Gender signals ───────────────────────────────────────────────────────────────────────
// Windows/Edge (Heera, Neerja, Zira...), iOS (Samantha, Veena, Lekha...), Chrome ("... Female"),
// Azure/Indic names (Pallavi, Shruti, Sapna, Swara...), Samsung TTS ("SMTf00" = female).
const FEMALE_SIGNAL =
  /female|\bzira\b|heera|neerja|veena|lekha|\bisha\b|swara|kalpana|pallavi|shruti|sapna|ananya|aarohi|\baria\b|jenny|hazel|susan|samantha|karen|moira|tessa|sonia|libby|natasha|\bemma\b|clara|\bava\b|allison|nicky|\bzoe\b|\bkate\b|serena|fiona|yuna|sunhi|sun-hi|smtf\d/i;
// "female" contains "male": only count "male" when it is not preceded by an "e".
const MALE_SIGNAL =
  /(?:^|[^e])male|\bravi\b|rishi|prabhat|madhur|hemant|valluvar|mohan|gagan|injoon|\bdavid\b|\bmark\b|george|daniel|aaron|arthur|\bfred\b|\balex\b|\btom\b|\bguy\b|\bryan\b|thomas|james|oliver|rocko|\breed\b|\beddy\b|grandpa|smtm\d/i;

const labelOf = (v) => `${v?.name || ''} ${v?.identifier || v?.voiceURI || ''}`;

export const isFemaleVoice = (v) => FEMALE_SIGNAL.test(labelOf(v));
export const isMaleVoice = (v) => !isFemaleVoice(v) && MALE_SIGNAL.test(labelOf(v));

// ── Locale helpers ───────────────────────────────────────────────────────────────────────
const norm = (s) => String(s || '').replace(/_/g, '-').toLowerCase();
const langOf = (s) => norm(s).split('-')[0];

// Web voices carry `lang`, expo-speech voices carry `language`.
export const voiceLang = (v) => norm(v?.lang || v?.language);
// The value the app stores as "the chosen voice": the name on web, the identifier on a phone.
export const voiceKey = (v) => (Platform.OS === 'web' ? v?.name : v?.identifier) || '';

// ── Ranking ──────────────────────────────────────────────────────────────────────────────
// Higher is better; null means "not for this language" and is never used.
export function scoreVoice(v, locale) {
  const have = voiceLang(v);
  const want = norm(locale);
  if (!have || langOf(have) !== langOf(want)) return null;

  let score = have === want ? 50 : 20;
  if (isFemaleVoice(v)) score += 100;
  else if (isMaleVoice(v)) score -= 100;

  if (Platform.OS === 'web') {
    // Edge's online "Natural" voices accept speak() and then silently never start, so a
    // local voice is the safer default (an online voice is only reached via the fallback
    // ladder or when the user chose it explicitly).
    if (v.localService) score += 60;
  } else {
    // Google's on-device voices come as "<lang>-<region>-x-<code>-local|network". Offline
    // voices work without data and never stall waiting for the network.
    if (!/-network$/i.test(norm(v.identifier || v.name))) score += 5;
    if (v.quality === 'Enhanced') score += 2;
  }
  return score;
}

// Voices usable for `locale`, best first. Ties keep engine order (alphabetical identifier):
// Google's on-device voices carry no name, and its list order ("Voice I, II, III...") puts
// the female voice first in the language packs we know of. Best effort - Profile > Voice
// lets the user override it.
export function rankVoices(voices, locale) {
  return (voices || [])
    .map((v) => ({ v, s: scoreVoice(v, locale) }))
    .filter((x) => x.s != null)
    .sort((a, b) => b.s - a.s || labelOf(a.v).localeCompare(labelOf(b.v)))
    .map((x) => x.v);
}

// ── The user's pick (Profile > Voice) ────────────────────────────────────────────────────
let preferredVoiceKey = null;
let preferredVoiceLoad = null;

export function loadPreferredVoice() {
  if (!preferredVoiceLoad) {
    preferredVoiceLoad = AsyncStorage.getItem(PREFERRED_VOICE_KEY)
      .then((saved) => {
        preferredVoiceKey = saved || null;
        return preferredVoiceKey;
      })
      .catch(() => null);
  }
  return preferredVoiceLoad;
}

export const getPreferredVoiceKey = () => preferredVoiceKey;

export async function setPreferredVoice(key) {
  preferredVoiceKey = key || null;
  try {
    if (key) await AsyncStorage.setItem(PREFERRED_VOICE_KEY, key);
    else await AsyncStorage.removeItem(PREFERRED_VOICE_KEY);
  } catch (error) {
    console.warn('Failed to save voice preference:', error);
  }
}

// ── Web ──────────────────────────────────────────────────────────────────────────────────
export function pickWebVoice(voices, locale, { brokenName } = {}) {
  const usable = (voices || []).filter((v) => v && v.name !== brokenName);
  const ranked = rankVoices(usable, locale);
  const preferred = preferredVoiceKey ? ranked.find((v) => v.name === preferredVoiceKey) : null;
  // Honour the user's choice when it is a local voice, or when no local voice exists for
  // this language (Tamil/Telugu/Kannada usually only have online voices).
  if (preferred && (preferred.localService || !ranked.some((v) => v.localService))) return preferred;
  return ranked[0] || null;
}

// A different LOCAL voice to try after `failedName` never started: same language first,
// then any local voice that is at least not male. null -> the browser's default voice.
export function pickFallbackWebVoice(voices, locale, failedName) {
  const local = (voices || []).filter((v) => v && v.localService && v.name !== failedName);
  return (
    rankVoices(local, locale)[0] ||
    local.find(isFemaleVoice) ||
    local.find((v) => !isMaleVoice(v)) ||
    local[0] ||
    null
  );
}

// ── Android / iOS (expo-speech) ──────────────────────────────────────────────────────────
let nativeVoices = [];
let nativeVoicesLoad = null;

// Fetches the device's voice list once and caches it, so speak() can stay synchronous.
export function loadNativeVoices() {
  if (Platform.OS === 'web' || !Speech?.getAvailableVoicesAsync) return Promise.resolve([]);
  if (!nativeVoicesLoad) {
    nativeVoicesLoad = Speech.getAvailableVoicesAsync()
      .then((list) => {
        nativeVoices = Array.isArray(list) ? list : [];
        // An engine that is still initialising answers with nothing: let the next call retry.
        if (nativeVoices.length === 0) nativeVoicesLoad = null;
        return nativeVoices;
      })
      .catch(() => {
        nativeVoicesLoad = null;
        return [];
      });
  }
  return nativeVoicesLoad;
}

export const getNativeVoices = () => nativeVoices;

// The voice to pass to expo-speech for `locale`, or null to let the device choose.
export function pickNativeVoice(locale, voices = nativeVoices) {
  const ranked = rankVoices(voices, locale);
  const preferred = preferredVoiceKey ? ranked.find((v) => v.identifier === preferredVoiceKey) : null;
  return preferred || ranked[0] || null;
}

// ── Stand-alone speaking (screens that do not go through VoiceContext) ──────────────────
let lastWebUtterance = null; // a garbage-collected utterance never fires onend
let webSpeakSafetyTimer = null;

export function stopSpeaking() {
  if (webSpeakSafetyTimer) {
    clearTimeout(webSpeakSafetyTimer);
    webSpeakSafetyTimer = null;
  }
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    } else if (Speech) {
      Speech.stop();
    }
  } catch (_) { }
}

// Speaks `text` once in Finny's voice. `onDone` fires when it ends, fails, or cannot speak.
export function speakOnce(text, { locale = 'en-IN', rate, pitch, onDone } = {}) {
  let finished = false;
  const finish = () => {
    if (webSpeakSafetyTimer) {
      clearTimeout(webSpeakSafetyTimer);
      webSpeakSafetyTimer = null;
    }
    if (finished) return;
    finished = true;
    if (typeof onDone === 'function') onDone();
  };
  if (!text) {
    finish();
    return;
  }
  try {
    if (Platform.OS === 'web') {
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
      if (!synth) {
        finish();
        return;
      }
      if (webSpeakSafetyTimer) {
        clearTimeout(webSpeakSafetyTimer);
        webSpeakSafetyTimer = null;
      }
      synth.cancel();
      let spoken = false;
      const say = () => {
        if (spoken) return;
        spoken = true;
        const u = new SpeechSynthesisUtterance(text);
        u.lang = locale;
        if (rate) u.rate = rate;
        if (pitch) u.pitch = pitch;
        const voice = pickWebVoice(synth.getVoices(), locale);
        if (voice) u.voice = voice;
        u.onend = finish;
        u.onerror = finish;
        lastWebUtterance = u;
        // Guard against Chromium blocking un-gestured TTS without firing onend/onerror
        const safetyMs = Math.min(Math.max(text.length * 90, 2500), 10000);
        webSpeakSafetyTimer = setTimeout(finish, safetyMs);
        synth.speak(u);
      };
      if (synth.getVoices().length > 0 || typeof synth.addEventListener !== 'function') {
        say();
      } else {
        // Voices load asynchronously in Chromium. Listen (without clobbering anyone else's
        // onvoiceschanged) and give up waiting after a moment - the default voice is still
        // better than silence.
        synth.addEventListener('voiceschanged', say, { once: true });
        setTimeout(say, 1500);
      }
      return;
    }

    if (!Speech) {
      finish();
      return;
    }
    Speech.stop();
    loadNativeVoices().then((voices) => {
      const voice = pickNativeVoice(locale, voices);
      const options = { language: locale, onDone: finish, onError: finish };
      if (voice) options.voice = voice.identifier;
      if (rate) options.rate = rate;
      if (pitch) options.pitch = pitch;
      try {
        Speech.speak(text, options);
      } catch (_) {
        finish();
      }
    });
  } catch (_) {
    finish();
  }
}

// Plays a short sample in a specific voice (Profile > Voice preview).
export function previewVoice(voice, text = 'Hello, this is how I sound.') {
  try {
    if (Platform.OS === 'web') {
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
      if (!synth) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice?.lang || 'en-IN';
      u.onerror = (event) => console.error('Speech synthesis error:', event);
      lastWebUtterance = u;
      synth.speak(u);
    } else if (Speech && voice?.identifier) {
      Speech.stop();
      Speech.speak(text, { voice: voice.identifier, language: voice.language || 'en-IN' });
    }
  } catch (error) {
    console.error('Failed to preview voice:', error);
  }
}

// ── Display helpers (Profile > Voice) ────────────────────────────────────────────────────
export const isOfflineVoice = (v) =>
  Platform.OS === 'web' ? !!v?.localService : !/-network$/i.test(norm(v?.identifier || v?.name));

// Google's on-device voices have no display name ("en-in-x-ena-local"); give them one.
export function friendlyVoiceName(v) {
  const name = v?.name || v?.identifier || '';
  const m = /^([a-z]{2,3})-([a-z]{2,3})-x-([a-z0-9]+)(?:-(local|network))?$/i.exec(name);
  if (!m) return name;
  return `Google voice ${m[3].toUpperCase()} (${m[1]}-${m[2].toUpperCase()})`;
}
