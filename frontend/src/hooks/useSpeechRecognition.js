import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useUser } from '../context/UserContext';
import { transcribeSpeech } from '../api/backendClient';

let Audio = null;
let ExpoSpeechRecognitionModule = null;
let addSpeechRecognitionListener = null;
let supportsOnDeviceRecognition = null;
let isRecognitionAvailable = null;
let getDefaultRecognitionService = null;
if (Platform.OS !== 'web') {
  // expo-av intentionally removed. It has no Expo SDK 55 build (deprecated after SDK 53),
  // and the stale SDK-53 native lib crashed the app at startup with
  // `UnsatisfiedLinkError: ...CallInvokerHolder...getCallInvoker referenced by libexpo-av.so`.
  // Audio stays null, which disables the legacy record->backend-STT fallback below
  // (every Audio usage is guarded by `if (!Audio)`). Native speech uses
  // expo-speech-recognition, which is the primary path. If the recording fallback is ever
  // needed again, migrate it to expo-audio (the SDK 55 replacement), not expo-av.

  try {
    const speechRecognition = require('expo-speech-recognition');
    const mod = speechRecognition.ExpoSpeechRecognitionModule ?? null;
    ExpoSpeechRecognitionModule = mod;
    // IMPORTANT: expo-speech-recognition re-exports these helpers as *detached*
    // method references (e.g. `export const x = Module.addListener`). On Expo SDK 52
    // the JSI EventEmitter/native modules read their native state from `this`, so
    // calling them detached dereferences a null pointer and crashes the app with a
    // native SIGSEGV. Always invoke them as methods on the module so `this` is bound.
    if (mod) {
      addSpeechRecognitionListener = typeof mod.addListener === 'function'
        ? (eventName, listener) => mod.addListener(eventName, listener)
        : null;
      supportsOnDeviceRecognition = typeof mod.supportsOnDeviceRecognition === 'function'
        ? () => mod.supportsOnDeviceRecognition()
        : null;
      isRecognitionAvailable = typeof mod.isRecognitionAvailable === 'function'
        ? () => mod.isRecognitionAvailable()
        : null;
      getDefaultRecognitionService = typeof mod.getDefaultRecognitionService === 'function'
        ? () => mod.getDefaultRecognitionService()
        : null;
    }
  } catch (e) {
    ExpoSpeechRecognitionModule = null;
  }
}

// How long a pause means "I have finished speaking". The whole flow is hands-free:
// nothing is ever sent by tapping, so this must tolerate people thinking mid-sentence.
const SILENCE_DEBOUNCE_MS = 4000;
const AUTO_RESTART_DELAY_MS = 300;
// Consecutive failed (re)starts before we stop and tell the user; a successful start resets it.
const MAX_CONSECUTIVE_RESTARTS = 8;
// Same text within this window is a genuine double-send (debounce + manual stop racing),
// not the user deliberately repeating themselves.
const DUPLICATE_WINDOW_MS = 6000;

// options.isSpeaking: () => boolean. While it returns true the app itself is talking, so
// recogniser results are discarded rather than treated as the user's words.
const useSpeechRecognition = (language = 'en-IN', onTranscriptComplete = null, options = {}) => {
  const { isMicMuted } = useUser();
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState(null);
  const [isSupported, setIsSupported] = useState(true);

  const silenceDebounceMs =
    typeof options.silenceDebounceMs === 'number' && options.silenceDebounceMs >= 200
      ? options.silenceDebounceMs
      : SILENCE_DEBOUNCE_MS;

  const onTranscriptCompleteRef = useRef(onTranscriptComplete);
  const isSpeakingRef = useRef(options.isSpeaking);
  useEffect(() => { isSpeakingRef.current = options.isSpeaking; });
  const appIsSpeaking = () => {
    try { return !!isSpeakingRef.current?.(); } catch (_) { return false; }
  };
  const recognitionRef = useRef(null);
  const recordingRef = useRef(null);

  const desiredListeningRef = useRef(false);
  const suppressAutoRestartRef = useRef(false);
  const accumulatedRef = useRef('');
  const interimRef = useRef('');
  const debounceRef = useRef(null);
  const isManualStopRef = useRef(false);
  const lastSentRef = useRef('');
  const lastSentAtRef = useRef(0);
  const webRestartsRef = useRef(0);
  const nativeRestartsRef = useRef(0);
  const webRestartTimerRef = useRef(null);
  const isTranscribingRef = useRef(false);
  const nativeOptionsRef = useRef(null);
  const nativeListenersRef = useRef([]);

  const isAndroid = Platform.OS === 'android';
  const androidApi = isAndroid && typeof Platform.Version === 'number' ? Platform.Version : null;

  useEffect(() => {
    onTranscriptCompleteRef.current = onTranscriptComplete;
  }, [onTranscriptComplete]);

  const normalize = (s) => (s || '').replace(/\s+/g, ' ').trim();

  const mergeOverlap = (prev, next) => {
    const a = normalize(prev);
    const b = normalize(next);
    if (!b) return a;
    if (!a) return b;
    if (a === b) return a;
    if (b.startsWith(a)) return b;
    if (a.includes(b)) return a;
    const max = Math.min(a.length, b.length);
    for (let len = max; len >= 3; len--) {
      if (a.slice(-len) === b.slice(0, len)) {
        return normalize(a + ' ' + b.slice(len));
      }
    }
    return normalize(a + ' ' + b);
  };

  const clearDebounce = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  };

  const clearWebRestart = () => {
    if (webRestartTimerRef.current) {
      clearTimeout(webRestartTimerRef.current);
      webRestartTimerRef.current = null;
    }
  };

  // Hand a transcript to the orchestrator unless it is an immediate duplicate.
  const sendIfNew = (text) => {
    const cb = onTranscriptCompleteRef.current;
    if (!text || !cb) return false;
    const now = Date.now();
    if (text === lastSentRef.current && now - lastSentAtRef.current < DUPLICATE_WINDOW_MS) return false;
    lastSentRef.current = text;
    lastSentAtRef.current = now;
    cb(text);
    return true;
  };

  const updateDisplay = () => {
    const display = normalize(
      accumulatedRef.current + (interimRef.current ? ' ' + interimRef.current : '')
    );
    setTranscript(display);
  };

  // Single send path: called only from debounce completion or manual stop.
  // Never called from pauseListening.
  const flushAndSend = () => {
    clearDebounce();
    const combined = mergeOverlap(accumulatedRef.current, interimRef.current);
    sendIfNew(normalize(combined));
    accumulatedRef.current = '';
    interimRef.current = '';
    setTranscript('');
  };

  const scheduleSend = () => {
    clearDebounce();
    debounceRef.current = setTimeout(() => {
      flushAndSend();
    }, silenceDebounceMs);
  };

  const friendlyError = (err) => {
    const msg = err?.message || String(err);
    const code = err?.code || err?.error || '';
    if (/network|fetch|failed to fetch|connection refused/i.test(msg))
      return 'Cannot reach server. Check internet connection.';
    if (/permission|denied|microphone|not-allowed/i.test(msg))
      return 'Microphone permission denied. Enable in device settings.';
    if (/service-not-allowed|language-not-supported|speech recognizer unavailable/i.test(`${code} ${msg}`))
      return 'Speech recognition is unavailable on this device right now.';
    if (/no-speech|speech-timeout|aborted/i.test(`${code} ${msg}`))
      return '';
    if (/not configured|AZURE_SPEECH_KEY|AZURE_SPEECH_REGION/i.test(msg))
      return 'Speech service not configured on server.';
    if (/502|503|500/i.test(msg))
      return 'Server error. Please try again.';
    return 'Could not transcribe speech. Please try again.';
  };

  // --- Native speech capabilities (Android/iOS) ---

  const getNativeCapabilities = async () => {
    let available = !!ExpoSpeechRecognitionModule?.start;
    let onDevice = false;
    let defaultPkg = null;

    try {
      if (typeof isRecognitionAvailable === 'function') {
        const res = isRecognitionAvailable();
        available = res instanceof Promise ? await res : !!res;
      }
    } catch (_) { }
    try {
      if (typeof supportsOnDeviceRecognition === 'function') {
        const res = supportsOnDeviceRecognition();
        onDevice = res instanceof Promise ? await res : !!res;
      }
    } catch (_) { }
    try {
      if (typeof getDefaultRecognitionService === 'function') {
        const res = getDefaultRecognitionService();
        defaultPkg = res?.packageName ?? null;
      }
    } catch (_) { }

    const continuous = !isAndroid || androidApi == null || androidApi > 31;
    const punctuation = !isAndroid || androidApi == null || androidApi >= 33;
    const googleService = defaultPkg === 'com.google.android.as';

    return {
      available,
      onDevice,
      continuous,
      punctuation,
      googleService,
      defaultPkg,
      moduleReady: !!ExpoSpeechRecognitionModule?.start,
      listenersReady: typeof addSpeechRecognitionListener === 'function',
    };
  };

  const buildNativeOptions = (caps, overrides = {}) => {
    const base = {
      lang: language,
      interimResults: true,
      continuous: caps.continuous,
      // Prefer cloud-based recognition for EAS APK compatibility (on-device often fails on many devices)
      requiresOnDeviceRecognition: false,
      addsPunctuation: false, // Simpler config for broader device support
      ...overrides,
    };
    // On Android, explicitly use default service when known (helps EAS APK package visibility)
    if (isAndroid && caps.defaultPkg && !('androidRecognitionServicePackage' in overrides)) {
      base.androidRecognitionServicePackage = caps.defaultPkg;
    }
    return base;
  };

  const getMobileRecordingOptions = () => {
    try {
      if (!Audio) return null;
      if (Platform.OS === 'ios' && Audio?.IOSOutputFormat?.LINEARPCM) {
        return {
          isMeteringEnabled: true,
          ios: {
            extension: '.wav', outputFormat: Audio.IOSOutputFormat.LINEARPCM,
            audioQuality: Audio.IOSAudioQuality?.HIGH ?? Audio.IOSAudioQuality?.MAX,
            sampleRate: 16000, numberOfChannels: 1, bitRate: 256000,
            linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false,
          },
          android: Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY?.android,
          web: Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY?.web,
        };
      }
      if (isAndroid && Audio?.AndroidOutputFormat?.AAC_ADTS && Audio?.AndroidAudioEncoder?.AAC) {
        return {
          isMeteringEnabled: true,
          android: {
            extension: '.aac', outputFormat: Audio.AndroidOutputFormat.AAC_ADTS,
            audioEncoder: Audio.AndroidAudioEncoder.AAC,
            sampleRate: 16000, numberOfChannels: 1, bitRate: 64000,
          },
          ios: Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY?.ios,
          web: Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY?.web,
        };
      }
    } catch (_) { }
    return Audio?.RECORDING_OPTIONS_PRESET_HIGH_QUALITY ?? null;
  };

  // --- Support detection ---

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) {
          setIsSupported(false);
          setError('Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.');
        }
      }
    } else {
      const caps = getNativeCapabilities();
      const ok = (caps.moduleReady && caps.listenersReady && caps.available) || !!Audio;
      if (!ok) {
        setIsSupported(false);
        setError('Speech recognition is not available on this device.');
      } else {
        setIsSupported(true);
      }
    }
    return () => clearDebounce();
  }, []);

  // --- Native event listeners (APK) ---

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (typeof addSpeechRecognitionListener !== 'function') return;
    // Guard the whole native-listener registration: on some Android devices the
    // expo-speech-recognition native module can throw at registration time, which
    // would otherwise crash the app the moment this screen mounts.
    try {

    nativeListenersRef.current.forEach((l) => l?.remove?.());
    nativeListenersRef.current = [];

    const stopNative = (message) => {
      desiredListeningRef.current = false;
      setIsListening(false);
      if (message) setError(message);
    };

    const tryNativeRestart = (overrides = {}) => {
      if (!desiredListeningRef.current) return;
      // Only *consecutive* failures count - a successful start resets the streak below,
      // so a long silent session can restart as often as it likes.
      nativeRestartsRef.current += 1;
      if (nativeRestartsRef.current > MAX_CONSECUTIVE_RESTARTS) {
        stopNative('The microphone kept dropping out. Tap the mic to start listening again.');
        return;
      }
      setTimeout(async () => {
        if (!desiredListeningRef.current) return;
        try {
          const caps = await getNativeCapabilities();
          if (!caps.moduleReady || !caps.listenersReady || !caps.available) return;
          const opts = nativeOptionsRef.current
            ? { ...nativeOptionsRef.current, ...overrides }
            : buildNativeOptions(caps, overrides);
          nativeOptionsRef.current = opts;
          await ExpoSpeechRecognitionModule.start(opts);
        } catch (e) {
          const msg = friendlyError(e);
          if (msg) setError(msg);
        }
      }, AUTO_RESTART_DELAY_MS);
    };

    const onStart = addSpeechRecognitionListener('start', () => {
      nativeRestartsRef.current = 0; // a real start clears the failure streak
      setError(null);
      setIsListening(true);
    });

    const onEnd = addSpeechRecognitionListener('end', () => {
      setIsListening(false);

      // Only flush on manual stop (user toggled mic off).
      // On pause (orchestrator pausing for TTS), do nothing.
      if (isManualStopRef.current) {
        isManualStopRef.current = false;
        flushAndSend();
        return;
      }

      if (suppressAutoRestartRef.current) {
        suppressAutoRestartRef.current = false;
        return;
      }

      if (desiredListeningRef.current) {
        tryNativeRestart();
      }
    });

    const onResult = addSpeechRecognitionListener('result', (event) => {
      const seg = event?.results?.[0]?.transcript || '';
      if (!seg) return;
      if (appIsSpeaking()) { interimRef.current = ''; updateDisplay(); return; }

      if (event?.isFinal) {
        accumulatedRef.current = mergeOverlap(accumulatedRef.current, seg);
        interimRef.current = '';
        updateDisplay();
        if (desiredListeningRef.current) scheduleSend();
      } else {
        interimRef.current = seg;
        updateDisplay();
      }
    });

    const onError = addSpeechRecognitionListener('error', (event) => {
      if (event?.error === 'no-speech' || event?.error === 'speech-timeout') {
        setError(null);
        setIsListening(false);
        if (suppressAutoRestartRef.current) { suppressAutoRestartRef.current = false; return; }
        if (desiredListeningRef.current) tryNativeRestart({ continuous: false, addsPunctuation: false });
        return;
      }

      const code = event?.error;
      // Retrying cannot fix these; looping would only burn battery and hide the reason.
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        stopNative('Microphone blocked. Allow microphone access in your phone settings, then tap the mic again.');
        return;
      }
      if (code === 'language-not-supported') {
        stopNative(`This device cannot recognise speech in ${language}. Pick another speaking language in the chat bar.`);
        return;
      }

      const msg = friendlyError({ message: event?.message || event?.error, error: event?.error });
      if (msg) setError(msg);
      setIsListening(false);

      if (suppressAutoRestartRef.current) { suppressAutoRestartRef.current = false; return; }
      if (desiredListeningRef.current) tryNativeRestart({ continuous: false, addsPunctuation: false });
    });

    nativeListenersRef.current = [onStart, onEnd, onResult, onError];
    } catch (e) {
      console.warn('Failed to register speech recognition listeners:', e);
      setIsSupported(false);
    }
    return () => {
      nativeListenersRef.current.forEach((l) => l?.remove?.());
      nativeListenersRef.current = [];
    };
  }, [language]);

  // --- startListening ---

  const startListening = async () => {
    setError(null);
    setTranscript('');
    accumulatedRef.current = '';
    interimRef.current = '';
    isManualStopRef.current = false;
    // NOTE: lastSentRef is NOT reset here. It persists across the voice session
    // to prevent duplicate sends. Only resetTranscript clears it.
    desiredListeningRef.current = true;
    suppressAutoRestartRef.current = false;
    clearDebounce();

    // --- Web ---
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') { setError('Speech recognition not available'); return; }
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        setError('Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.');
        return;
      }

      // Proactively trigger microphone permission prompt in browser if not already granted
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream?.getTracks?.().forEach((track) => track.stop());
        } catch (permErr) {
          if (permErr?.name === 'NotAllowedError' || permErr?.name === 'PermissionDeniedError') {
            setError('Microphone permission denied. Allow microphone access in your browser settings.');
            desiredListeningRef.current = false;
            setIsListening(false);
            return;
          }
        }
      }

      clearWebRestart();
      webRestartsRef.current = 0;

      if (recognitionRef.current) {
        try { recognitionRef.current.abort(); } catch (_) { }
        recognitionRef.current = null;
      }

      const launch = () => {
        if (!desiredListeningRef.current) return;

        const giveUp = (message) => {
          desiredListeningRef.current = false;
          recognitionRef.current = null;
          setIsListening(false);
          if (message) setError(message);
        };

        let recognition;
        try {
          recognition = new SR();
        } catch (e) {
          giveUp(friendlyError(e) || 'Speech recognition could not start.');
          return;
        }
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = language;

        recognition.onstart = () => {
          webRestartsRef.current = 0; // a real start clears the failure streak
          setError(null);
          setIsListening(true);
        };

        recognition.onresult = (event) => {
          // VoiceContext pauses the mic before it speaks; this covers the edges where an
          // utterance and a live recogniser still overlap. (Deliberately not keyed on
          // window.speechSynthesis.speaking: Edge leaves that stuck on true after a mute
          // voice, which would silence the mic for good.)
          if (appIsSpeaking()) {
            interimRef.current = '';
            updateDisplay();
            return;
          }
          let finalText = '';
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const t = event.results[i][0].transcript;
            if (event.results[i].isFinal) finalText += t;
            else interim += t;
          }

          if (finalText && finalText.trim()) {
            accumulatedRef.current = mergeOverlap(accumulatedRef.current, finalText);
            interimRef.current = '';
            if (desiredListeningRef.current) scheduleSend();
          } else {
            interimRef.current = interim;
          }
          updateDisplay();
        };

        recognition.onerror = (event) => {
          const code = event?.error;
          if (code === 'aborted') return;          // we stopped it on purpose
          if (code === 'no-speech') return;        // just silence; onend restarts us
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            giveUp('Microphone blocked. Allow microphone access for this site, then tap the mic again.');
            return;
          }
          if (code === 'language-not-supported') {
            giveUp(`This browser cannot recognise speech in ${language}. Pick another speaking language or type instead.`);
            return;
          }
          // network / audio-capture / unknown: onend will retry, keep the user informed.
          setError(friendlyError({ error: code, message: code }) || null);
        };

        recognition.onend = () => {
          if (recognitionRef.current !== recognition) return; // paused/stopped/superseded
          recognitionRef.current = null;
          setIsListening(false);

          if (isManualStopRef.current) {
            isManualStopRef.current = false;
            clearDebounce();
            const combined = mergeOverlap(accumulatedRef.current, interimRef.current);
            sendIfNew(normalize(combined));
            accumulatedRef.current = '';
            interimRef.current = '';
            setTranscript('');
            return;
          }
          if (!desiredListeningRef.current) return;

          webRestartsRef.current += 1;
          if (webRestartsRef.current > MAX_CONSECUTIVE_RESTARTS) {
            giveUp('The microphone kept dropping out. Tap the mic to start listening again.');
            return;
          }
          clearWebRestart();
          webRestartTimerRef.current = setTimeout(launch, AUTO_RESTART_DELAY_MS);
        };

        recognitionRef.current = recognition;
        try {
          recognition.start();
          setIsListening(true);
        } catch (e) {
          // Most often InvalidStateError when the previous instance has not fully released.
          recognitionRef.current = null;
          webRestartsRef.current += 1;
          if (webRestartsRef.current > MAX_CONSECUTIVE_RESTARTS) {
            giveUp('Could not start the microphone. Tap the mic to try again.');
            return;
          }
          clearWebRestart();
          webRestartTimerRef.current = setTimeout(launch, AUTO_RESTART_DELAY_MS * webRestartsRef.current);
        }
      };

      launch();
      return;
    }

    // --- Native (APK): prefer expo-speech-recognition ---
    if (ExpoSpeechRecognitionModule?.start && typeof addSpeechRecognitionListener === 'function') {
      try {
        const caps = await getNativeCapabilities();
        if (!caps.available) throw { message: 'Speech recognition service unavailable', error: 'service-not-allowed' };

        const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync?.();
        if (perm && !perm.granted && perm.status !== 'granted') {
          setError('Microphone permission denied. Enable in device settings.');
          desiredListeningRef.current = false;
          setIsListening(false);
          return;
        }

        try {
          if (ExpoSpeechRecognitionModule?.stop) {
            try { await ExpoSpeechRecognitionModule.stop(); } catch (_) { }
          }
          const opts = buildNativeOptions(caps);
          nativeOptionsRef.current = opts;
          await ExpoSpeechRecognitionModule.start(opts);
          setIsListening(true);
          return;
        } catch (nativeErr) {
          if (isAndroid) {
            const relaxed = buildNativeOptions(caps, {
              continuous: false, requiresOnDeviceRecognition: false,
              addsPunctuation: false, androidRecognitionServicePackage: undefined,
            });
            nativeOptionsRef.current = relaxed;
            await ExpoSpeechRecognitionModule.start(relaxed);
            setIsListening(true);
            return;
          }
          throw nativeErr;
        }
      } catch (err) {
        console.warn('Native speech recognition unavailable, falling back:', err);
        if (!Audio) { setError(friendlyError(err)); desiredListeningRef.current = false; return; }
      }
    }

    // --- Legacy fallback: expo-av recording + backend STT ---
    if (!Audio) { setError('Audio recording not available'); desiredListeningRef.current = false; return; }

    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') { setError('Microphone permission denied'); desiredListeningRef.current = false; return; }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const recording = new Audio.Recording();
      const opts = getMobileRecordingOptions();
      await recording.prepareToRecordAsync(opts || Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY);
      await recording.startAsync();
      recordingRef.current = recording;
      setIsListening(true);
    } catch (err) {
      console.error('Failed to start recording:', err);
      setError(friendlyError(err));
      desiredListeningRef.current = false;
    }
  };

  // --- pauseListening: stops STT without sending. Used by orchestrator
  //     when transitioning to PROCESSING or SPEAKING phase. ---

  const pauseListening = async () => {
    clearDebounce();
    clearWebRestart();
    nativeRestartsRef.current = 0;
    suppressAutoRestartRef.current = true;
    isManualStopRef.current = false;
    nativeOptionsRef.current = null;
    // Do NOT call flushAndSend here. The orchestrator handles sending.

    if (Platform.OS === 'web') {
      const rec = recognitionRef.current;
      recognitionRef.current = null; // the onend handler must not auto-restart it
      setIsListening(false);
      if (rec) {
        // Resolve only once the recognizer has really ended (capped at 700ms). Speaking
        // while the microphone capture is still winding down makes Chromium/Edge drop
        // or mute the utterance - the "voice mode is silent" bug.
        await new Promise((resolve) => {
          let done = false;
          const finish = () => { if (!done) { done = true; clearTimeout(timer); resolve(); } };
          const timer = setTimeout(finish, 700);
          const prevOnEnd = rec.onend;
          rec.onend = (e) => { try { prevOnEnd?.(e); } catch (_) { } finish(); };
          try { rec.stop(); } catch (_) { finish(); }
        });
      }
      return;
    }

    if (ExpoSpeechRecognitionModule?.stop) {
      try { ExpoSpeechRecognitionModule.stop(); } catch (_) { }
      return;
    }

    if (recordingRef.current) {
      const rec = recordingRef.current;
      recordingRef.current = null;
      try { await rec.stopAndUnloadAsync(); } catch (_) { }
      setIsListening(false);
    }
  };

  // --- stopListening: user-initiated full stop (mic toggle off) ---

  const stopListening = async () => {
    isManualStopRef.current = true;
    desiredListeningRef.current = false;
    suppressAutoRestartRef.current = false;
    nativeOptionsRef.current = null;
    clearDebounce();
    clearWebRestart();

    if (Platform.OS === 'web') {
      const combined = mergeOverlap(accumulatedRef.current, interimRef.current);
      sendIfNew(normalize(combined));
      accumulatedRef.current = '';
      interimRef.current = '';
      setTranscript('');
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (_) { }
        recognitionRef.current = null;
      }
      setIsListening(false);
      return;
    }

    if (ExpoSpeechRecognitionModule?.stop) {
      try { ExpoSpeechRecognitionModule.stop(); } catch (_) { }
      // Native onEnd handler will see isManualStopRef and call flushAndSend.
      return;
    }

    // Legacy fallback
    if (isTranscribingRef.current) return;
    isTranscribingRef.current = true;
    const rec = recordingRef.current;
    recordingRef.current = null;
    setIsListening(false);

    if (rec) {
      try {
        await rec.stopAndUnloadAsync();
        const uri = rec.getURI();
        if (!uri) throw new Error('No audio URI');
        const result = await transcribeSpeech({ uri, language });
        const text = normalize(result?.text);
        if (text && onTranscriptCompleteRef.current && text !== lastSentRef.current) {
          lastSentRef.current = text;
          onTranscriptCompleteRef.current(text);
        }
      } catch (err) {
        console.error('Failed to transcribe:', err);
        setError(friendlyError(err));
      } finally {
        isTranscribingRef.current = false;
      }
    } else {
      isTranscribingRef.current = false;
    }
  };

  const resetTranscript = () => {
    setTranscript('');
    setError(null);
    accumulatedRef.current = '';
    interimRef.current = '';
    lastSentRef.current = '';
    lastSentAtRef.current = 0;
    clearDebounce();
  };

  return {
    isListening,
    transcript,
    error,
    isSupported,
    startListening,
    pauseListening,
    stopListening,
    resetTranscript,
  };
};

export default useSpeechRecognition;
