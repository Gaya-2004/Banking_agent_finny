# WorkSphere Voice Implementation Guide

A comprehensive technical reference for the voice (STT + TTS + Audio) system built into trinity-worksphere, designed to help you port the same capability into any other React application.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Technology Stack](#technology-stack)
3. [STT — Speech-to-Text (`useVoiceRecognition`)](#stt--speech-to-text)
4. [TTS — Text-to-Speech (`useSpeechSynthesis`)](#tts--text-to-speech)
5. [Audio Recording (`useAudioRecorder`)](#audio-recording)
6. [Audio Playback (`useAudioPlayer`)](#audio-playback)
7. [Processing Audio Feedback (`useProcessingAudio`)](#processing-audio-feedback)
8. [Daily Recap Audio Player (`useDailyRecapPlayer`)](#daily-recap-audio-player)
9. [Visual Feedback — VoiceWaveBar](#visual-feedback--voicewavebar)
10. [Wiring Everything Together in ChatPanel](#wiring-everything-together)
11. [Voice Mode Lifecycle (State Machine)](#voice-mode-lifecycle)
12. [Environment / Configuration](#environment--configuration)
13. [Key Design Decisions](#key-design-decisions)
14. [Integration Checklist for Other Apps](#integration-checklist-for-other-apps)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                   ChatPanel (Orchestrator)               │
│                                                         │
│  ┌─────────────────┐    ┌──────────────────────────┐   │
│  │ useVoiceRecog   │    │   useSpeechSynthesis      │   │
│  │ (Azure SDK STT) │    │   (Browser TTS API)       │   │
│  │                 │    │                           │   │
│  │ Mic → Azure →   │    │ Text → Browser Voice →    │   │
│  │ onTranscript()  │    │ speak() / queueSpeak()    │   │
│  └────────┬────────┘    └──────────────┬────────────┘   │
│           │                            ▲                 │
│           │ text                       │ summary         │
│           ▼                            │                 │
│     sendTextQuery()            extractVoiceSummary()     │
│           │                            ▲                 │
│           ▼                            │                 │
│       trinity-core (WebSocket)  onResponseDone()         │
│                                                         │
│  ┌───────────────────────┐                              │
│  │  useProcessingAudio   │  (chime + ambient pulse      │
│  │  Web Audio API only   │   between STT and TTS)       │
│  └───────────────────────┘                              │
└─────────────────────────────────────────────────────────┘
```

**The two main voice paths are:**

| Direction | Hook | Technology |
|-----------|------|------------|
| User speaks → text | `useVoiceRecognition` | **Azure Cognitive Services Speech SDK** (continuous recognition) |
| Text → user hears | `useSpeechSynthesis` | **Web Speech API** (`window.speechSynthesis`) — browser-native, no API key |

The `useAudioRecorder` and `useAudioPlayer` hooks exist for a **real-time streaming audio** path (e.g., sending raw PCM to the backend and playing back PCM audio deltas), but the primary chat voice flow uses the two hooks above.

---

## Technology Stack

| Concern | Library / API | Notes |
|---------|---------------|-------|
| STT (recognition) | `microsoft-cognitiveservices-speech-sdk` | npm package — requires Azure Speech resource |
| TTS (synthesis) | `window.speechSynthesis` (Web Speech API) | Built into all modern browsers, no key needed |
| Raw audio capture | Web Audio API + `AudioWorkletNode` | For streaming PCM to backend |
| Raw audio playback | Web Audio API + `AudioWorkletNode` | For playing PCM audio deltas from backend |
| Processing feedback | Web Audio API (oscillators only) | Zero dependencies — generated tones |
| Daily Recap playback | HTML5 `<audio>` element | Blob URL fetched with Azure AD token |
| State management | Zustand (`useChatStore`) | `isVoiceMode`, `isVoiceListening` flags |

---

## STT — Speech-to-Text

**File:** `src/shared/hooks/useVoiceRecognition.ts`

### What it does

Wraps the `microsoft-cognitiveservices-speech-sdk` `SpeechRecognizer` in a React hook. Provides:
- **Continuous recognition** — stays open until explicitly stopped, handles multiple utterances.
- **Partial (interim) transcripts** — updates as the user speaks, before the final result.
- **Final transcripts** — calls `onTranscript(text)` callback when Azure confirms recognition.
- Silence timeout tuning — waits 2 seconds of silence before closing a speech segment.

### Hook API

```typescript
import { useVoiceRecognition } from '@shared/hooks/useVoiceRecognition';

const {
  startListening,       // () => void — start continuous recognition
  stopListening,        // () => void — stop and close recognizer
  isListening,          // boolean
  transcript,           // string — last final transcript
  interimTranscript,    // string — partial result while speaking
  error,                // string | null
} = useVoiceRecognition({
  onTranscript: (text) => { /* send text to your AI backend */ },
  language: 'en-US',    // optional BCP-47, default 'en-US'
});
```

### Azure SDK configuration applied

```typescript
speechConfig.setProperty(
  SpeechSDK.PropertyId.Speech_SegmentationSilenceTimeoutMs, '2000'
);
speechConfig.setProperty(
  SpeechSDK.PropertyId.SpeechServiceConnection_EndSilenceTimeoutMs, '2000'
);
```

### Event mapping

| Azure SDK event | Action |
|-----------------|--------|
| `recognizer.recognizing` | Sets `interimTranscript` (partial) |
| `recognizer.recognized` | Sets `transcript`, calls `onTranscript()` |
| `recognizer.canceled` | Sets `error` state |
| `recognizer.sessionStarted` | Logs only |
| `recognizer.sessionStopped` | Logs only |

### Required env vars

```
VITE_SPEECH_SERVICE_KEY=<Azure Cognitive Services key>
VITE_SPEECH_SERVICE_REGION=eastus
```

---

## TTS — Text-to-Speech

**File:** `src/shared/hooks/useSpeechSynthesis.ts`

### What it does

Wraps `window.speechSynthesis` (the browser's native Web Speech API). **No Azure key needed.**

- Automatically picks the best `en-US` voice (prefers remote/neural over local).
- Strips all Markdown formatting before speaking so bold, code blocks, headers, etc. don't get read aloud literally.
- Supports both immediate `speak()` (cancels current) and `queueSpeak()` (chains utterances).
- Auto-restarts the microphone after TTS finishes (so the conversation stays hands-free).

### Hook API

```typescript
import { useSpeechSynthesis } from '@shared/hooks/useSpeechSynthesis';

const {
  speak,          // (text: string) => void — cancels any current speech, speaks immediately
  queueSpeak,     // (text: string, onEnd?: () => void) => void — chains utterances
  stopSpeaking,   // () => void
  isSpeaking,     // boolean
  isSupported,    // boolean — false if browser doesn't support SpeechSynthesis
} = useSpeechSynthesis();
```

### Utterance settings

```typescript
utterance.rate   = 1.05;   // slightly faster than default
utterance.pitch  = 1.0;
utterance.volume = 1.0;
```

### Markdown stripping (built-in)

The hook internally calls `stripMarkdownForSpeech()` which removes:
- `**bold**`, `*italic*`, `` `code` ``, code blocks
- `## Headers`
- `- list items`
- `[links](url)` → just the link text
- Table pipes `|` → commas
- Horizontal rules, excess newlines

### Auto-restart mic pattern (used in ChatPanel)

```typescript
// After TTS finishes speaking, restart the microphone
const restartMic = () => {
  if (isVoiceModeRef.current) {
    setTimeout(() => startListeningRef.current(), 300);
  }
};
queueSpeak(summary, restartMic);
```

---

## Audio Recording

**File:** `src/shared/hooks/useAudioRecorder.ts`

> **Note:** This hook captures raw PCM audio for streaming to a backend (e.g., real-time transcription via WebSocket). The primary chat voice flow uses `useVoiceRecognition` instead. This hook is available if you need low-latency streaming audio.

### What it does

- Opens the microphone with `getUserMedia` at 16 kHz mono.
- Uses an `AudioWorkletNode` (`/audio-processor-worklet.js`) to capture Int16 PCM samples.
- Buffers samples and flushes every **1 second** as a base64-encoded WAV chunk.
- Calls `onAudioData(base64)` on each chunk so callers can stream it to a backend.

### Hook API

```typescript
const {
  isRecording,
  startRecording,   // (onAudioData: (base64: string) => void) => Promise<void>
  stopRecording,    // () => void
} = useAudioRecorder();
```

### Microphone constraints applied

```typescript
audio: {
  sampleRate: 16000,
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
}
```

### WAV format

Chunks are sent as 16-bit PCM, 16 kHz, mono, with a proper 44-byte RIFF/WAV header.  
The worklet file required at runtime: **`/audio-processor-worklet.js`** (must be served from the public folder).

---

## Audio Playback

**File:** `src/shared/hooks/useAudioPlayer.ts`

> **Note:** Plays raw PCM audio deltas from a backend — the counterpart to `useAudioRecorder`. Used for real-time streaming TTS from the server side. Not used in the primary chat voice flow (which uses `useSpeechSynthesis` instead).

### What it does

- Initializes a 24 kHz `AudioContext`.
- Uses an `AudioWorkletNode` (`/audio-playback-worklet.js`) for low-latency streaming playback.
- Falls back to `createBufferSource` if the worklet isn't available.
- Handles browser autoplay policy: suspends until a user interaction resumes the context.

### Hook API

```typescript
const {
  isPlaying,
  playAudio,                      // (base64: string) => Promise<void> — plays a PCM chunk
  stopAudioPlayer,                // () => void
  cleanup,                        // () => void — call on unmount
  enableAudioAfterUserInteraction,// () => Promise<void> — call from a click handler
  isAudioEnabled,                 // boolean
} = useAudioPlayer();
```

### Worklet file required

**`/audio-playback-worklet.js`** — must be served from the public folder.

---

## Processing Audio Feedback

**File:** `src/shared/hooks/useProcessingAudio.ts`

### What it does

Fills the silence gap between when the user finishes speaking and when the AI's TTS begins. Uses the Web Audio API oscillators directly — **no audio files needed**.

**Two layers:**
1. **Acknowledgment chime** (~200ms) — a C5 → E5 ascending two-tone plays immediately when processing starts, signalling "I heard you."
2. **Ambient pulse taps** — soft 0.25s tones cycling through a pentatonic scale (C5, D5, E5, G5, A5) at 1.3s intervals, starting 1.5s after the chime.

### Hook API

```typescript
const {
  startProcessing,  // () => void — play chime and start pulse loop
  stopProcessing,   // () => void — cancel pulse loop
} = useProcessingAudio();
```

### When to call

```typescript
// In handleVoiceTranscript (when user's speech is recognized):
startProcessing();
sendTextQuery(text);

// In onResponseDone (when AI response is complete):
stopProcessing();
// ...then call queueSpeak(summary)
```

---

## Daily Recap Audio Player

**File:** `src/shared/hooks/useDailyRecapPlayer.ts`

### What it does

Plays a pre-generated audio file for the Daily Recap feature. Fetches an authenticated blob URL from the backend (requires Azure AD token with Microsoft Graph scopes), then plays it with a standard HTML5 `<audio>` element.

### Hook API

```typescript
const {
  isPlaying, isPaused, isLoading,
  currentTime, duration,
  error,
  loadDailyRecap,    // (url: string, role?: string, country?: string) => Promise<void>
  togglePlayPause,   // () => Promise<void>
  cleanup,           // () => void
  formatTime,        // (seconds: number) => string  e.g. "1:23"
  retry,             // () => Promise<void>
  clearError,        // () => void
} = useDailyRecapPlayer();
```

### Auth scopes used

```typescript
['User.Read', 'User.ReadBasic.All', 'Calendars.Read', 'Contacts.Read', 'Mail.Read']
```

---

## Visual Feedback — VoiceWaveBar

**File:** `src/features/chat/VoiceWaveBar.tsx`

A full-width animated canvas bar rendered at the bottom of the viewport, visible only when voice mode is active.

### Visual states

| State | Color | Wave behavior | Condition |
|-------|-------|---------------|-----------|
| **Listening** | Cyan `#00d4ff` | Lively — amplitude 14, fast | `isListening === true` |
| **Processing** | Amber `#fbbf24` | Calm — amplitude 8, slow | `isTyping || streamingText` |
| **Speaking** | Green `#34d399` | Medium — amplitude 10 | Default (TTS active) |

Three layered sine waves with independent amplitude, frequency, and speed for each wave, rendered via `requestAnimationFrame` on an HTML `<canvas>`.

### Required Zustand state

```typescript
const isVoiceMode  = useChatStore((s) => s.isVoiceMode);
const isListening  = useChatStore((s) => s.isVoiceListening);
const isTyping     = useChatStore((s) => s.isTyping);
const streamingText = useChatStore((s) => s.streamingText);
```

---

## Wiring Everything Together

**File:** `src/features/chat/ChatPanel.tsx`

### Step-by-step flow in ChatPanel

```
1.  User clicks mic button  →  toggleVoiceMode()  →  isVoiceMode = true
2.  useEffect detects isVoiceMode=true  →  startListening()
3.  TTS greets: "Hi, voice mode is now active — go ahead, I'm listening."
4.  User speaks  →  Azure SDK → onTranscript(text)
5.  handleVoiceTranscript():
      stopSpeaking()          // cancel any ongoing TTS
      startProcessing()       // chime + ambient tones
      addUserMessage(text)    // show in chat
      sendTextQuery(text, voiceMode=true)
6.  AI streams response  →  appendStreamDelta()  →  commitStreamingMessage()
7.  onResponseDone():
      stopProcessing()        // silence the ambient audio
      extractVoiceSummary()   // extract <voice_summary> tag if LLM included it
        OR buildVoiceSummary() // client-side heuristic fallback
      queueSpeak(summary)
      queueSpeak("Full details displayed in chat.", restartMic)  // only when MCP tools ran
        OR queueSpeak(summary, restartMic)   // if voice covered full response
8.  TTS finishes  →  restartMic()  →  startListening()  →  go to step 4
```

### Voice mode guard — microphone auto-start/stop

```typescript
useEffect(() => {
  if (isVoiceMode && isFullyReady && !isListening) {
    startListening();
  } else if (!isVoiceMode && isListening) {
    stopListening();
  }
}, [isVoiceMode, isFullyReady, isListening]);
```

### TTS stop on user action

```typescript
// When user sends a typed message or new voice transcript
stopSpeaking();
```

---

## Voice Mode Lifecycle

```
Voice OFF
    │
    │ user clicks mic
    ▼
Voice ON ──────────────────────────────────────────────────┐
    │                                                       │
    │ startListening() called                              │
    ▼                                                       │
[LISTENING] ──── user speaks ────► onTranscript(text)     │
    ▲                                    │                  │
    │                                    ▼                  │
    │                         startProcessing()             │
    │                         sendTextQuery()               │
    │                                    │                  │
    │                                    ▼                  │
    │                         [PROCESSING] (chime+pulse)    │
    │                                    │                  │
    │                                    ▼                  │
    │                         onResponseDone()              │
    │                         stopProcessing()              │
    │                         queueSpeak(summary)           │
    │                                    │                  │
    │                                    ▼                  │
    │                         [SPEAKING] (TTS)              │
    │                                    │                  │
    └────────── TTS ends ◄───── restartMic() ◄─────────────┘
                                                 │
                                         user clicks mic
                                         OR panel closes
                                                 │
                                                 ▼
                                            Voice OFF
                                         stopListening()
                                         stopSpeaking()
```

---

## Environment / Configuration

### `.env` variables

```env
# Azure Cognitive Services Speech resource
VITE_SPEECH_SERVICE_KEY=<your-key>
VITE_SPEECH_SERVICE_REGION=eastus
```

### `src/core/env.ts` — consumed as

```typescript
env.speechServiceKey    // VITE_SPEECH_SERVICE_KEY
env.speechServiceRegion // VITE_SPEECH_SERVICE_REGION (default: 'eastus')
```

### npm package required for STT

```bash
npm install microsoft-cognitiveservices-speech-sdk
```

> **Security note:** The Speech key is currently read in the browser via the Vite env. The code comments flag this — in production it should be proxied through a backend token endpoint so the key never reaches the browser.

### Public folder assets (for raw PCM path only)

If using `useAudioRecorder` / `useAudioPlayer`, two AudioWorklet files must be served statically:
- `/audio-processor-worklet.js` — captures microphone PCM
- `/audio-playback-worklet.js` — plays back PCM deltas

These are not required for the primary voice chat flow (which uses Azure SDK + Web Speech API).

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Azure SDK for STT (not Web Speech API) | Web Speech API has poor punctuation, no silence tuning, limited language control. Azure gives far better transcription quality. |
| Browser `speechSynthesis` for TTS | No API key or server round-trip needed. Sufficient quality for conversational responses. Could be swapped for Azure Neural TTS for higher quality. |
| Two-layer audio feedback (`useProcessingAudio`) | Silence between STT and TTS response felt broken to users. Chime + ambient pulse confirms "I heard you" and keeps the conversation natural. |
| `voiceMode` flag sent with query | `sendTextQuery(text, voiceMode=true)` tells trinity-core to include a `<voice_summary>…</voice_summary>` XML tag in the response — a concise, spoken-friendly version pre-generated by the LLM. |
| Voice summary extraction | LLM-generated summaries (`extractVoiceSummary`) are preferred. A client-side heuristic (`buildVoiceSummary`) exists as fallback if the LLM tag is absent. |
| "Full details in chat" spoken only when MCP tools ran | Avoids redundant meta-commentary on greetings and simple Q&A. Only spoken when the full response was condensed from real data. |
| `restartMic` via callback on `queueSpeak` last item | Ensures the mic never restarts while TTS is still speaking, preventing the assistant from hearing itself. |
| Refs for stable callbacks (`isVoiceModeRef`, `startListeningRef`, `stopProcessingRef`) | Avoids stale closures inside `useMemo`-ized event handlers without re-creating them on every render. |

---

## Integration Checklist for Other Apps

To port this voice system to another React application:

- [ ] **Install** `microsoft-cognitiveservices-speech-sdk`
- [ ] **Add env vars** `VITE_SPEECH_SERVICE_KEY` and `VITE_SPEECH_SERVICE_REGION`
- [ ] **Copy hooks** from `src/shared/hooks/`:
  - `useVoiceRecognition.ts` — mandatory for STT
  - `useSpeechSynthesis.ts` — mandatory for TTS
  - `useProcessingAudio.ts` — optional but recommended for UX
  - `useAudioRecorder.ts` + `useAudioPlayer.ts` — only if you need raw PCM streaming
- [ ] **Add Zustand (or equivalent) state** for `isVoiceMode`, `isVoiceListening`
- [ ] **Implement the transcript handler** pattern:
  ```typescript
  const handleVoiceTranscript = (text) => {
    stopSpeaking();
    startProcessing();
    sendToAI(text);
  };
  ```
- [ ] **Implement the response-done handler** pattern:
  ```typescript
  const onResponseDone = (responseText) => {
    stopProcessing();
    if (isVoiceMode) {
      queueSpeak(buildSummary(responseText), () => {
        setTimeout(startListening, 300);
      });
    }
  };
  ```
- [ ] **Implement voice mode toggle** — start/stop `useVoiceRecognition` when `isVoiceMode` changes
- [ ] **Stop TTS when panel closes or voice is deactivated**
- [ ] **Optional:** Copy `VoiceWaveBar.tsx` for visual feedback (requires canvas rendering)
- [ ] **Optional:** Add `<voice_summary>` tag extraction if your AI backend supports it — prompt the LLM to include a short spoken summary inside `<voice_summary>…</voice_summary>` tags when `voice_mode=true` is passed
- [ ] **Production hardening:** Proxy the Speech key through a backend token endpoint instead of exposing it in the browser bundle

---

*Generated from trinity-worksphere source — March 2026*
