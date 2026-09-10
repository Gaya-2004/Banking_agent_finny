---
name: Fix Chat Welcome and Voice
overview: "Fix two issues in the EAS-deployed Finny Banking app: (1) welcome message displaying each letter on a separate line due to React Native flex layout on mobile, and (2) voice (STT/TTS) not working completely on the native build."
todos: []
isProject: false
---

# Fix Chat Welcome Message and Voice on EAS Build

## Issue 1: Welcome Message Display - Letters on Separate Lines

**Root cause:** In [ChatScreen.js](frontend/src/screens/ChatScreen.js), the bot message bubble uses a row layout (`flexDirection: 'row'`) with an Image and Text. The Text has `flex: 1` but lacks `flexShrink: 1` and `minWidth: 0`. On React Native Android (and sometimes iOS), this causes the Text container to have an incorrect width during layout, resulting in text wrapping at every character instead of at word boundaries.

**Fix:** Apply the standard React Native fix for text wrapping in row layouts:

1. Wrap the Text in a View with `flexShrink: 1` and `minWidth: 0` so the flex engine allows the text container to shrink and wrap properly.
2. Optionally, apply Android-specific `lineHeight` workaround (set `lineHeight: undefined` on Android) if the above alone does not fix it, per [React Native issue #35039](https://github.com/facebook/react-native/issues/35039).

**Code change in `renderMessage` (lines 414-418):**

```jsx
{isBot ? (
  <View style={styles.botBubbleContent}>
    <Image source={botSparkleIcon} style={styles.botSparkleIcon} resizeMode="contain" />
    <View style={styles.botMessageTextWrapper}>
      <Text style={[styles.messageText, styles.botMessageText]}>
        {item.text}
      </Text>
    </View>
  </View>
) : (
```

Add new style:

```javascript
botMessageTextWrapper: {
  flex: 1,
  flexShrink: 1,
  minWidth: 0,
},
```

Remove `{ flex: 1 }` from the Text component (move to wrapper).

---

## Issue 2: Voice Not Working Completely on Mobile

**Architecture:** On mobile (EAS build), voice has two parts:

- **Speech-to-Text (STT):** Records with `expo-av`, uploads to backend `/api/speech/stt`, backend uses Azure Speech Services.
- **Text-to-Speech (TTS):** Uses `expo-speech` (device TTS).

**Likely causes for "voice not working completely":**


| Component          | Requirement                                         | Common failure                                                                            |
| ------------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| STT (microphone)   | Backend reachable, Azure configured, mic permission | `EXPO_PUBLIC_BACKEND_URL` not set for EAS build; backend not deployed; Azure keys missing |
| TTS (Finny speaks) | Device TTS enabled                                  | Usually works if STT/chat works; volume/mute or device TTS disabled                       |


**Planned fixes:**

### 2a. Ensure backend URL is set for EAS builds

The app uses `EXPO_PUBLIC_BACKEND_URL` from env or `window.__ENV` (web). For native EAS builds, this must be set at build time.

**Action:** Add `EXPO_PUBLIC_BACKEND_URL` to [eas.json](frontend/eas.json) build profiles so each build points to your deployed backend:

```json
"production": {
  "autoIncrement": true,
  "env": {
    "EXPO_PUBLIC_BACKEND_URL": "https://your-backend-url.azurewebsites.net"
  }
},
"preview": {
  "android": {
    "buildType": "apk"
  },
  "env": {
    "EXPO_PUBLIC_BACKEND_URL": "https://your-backend-url.azurewebsites.net"
  }
}
```

You will need to replace `https://your-backend-url.azurewebsites.net` with your actual backend URL.

### 2b. Improve voice error handling and user feedback

In [useSpeechRecognition.js](frontend/src/hooks/useSpeechRecognition.js), when `transcribeSpeech` fails (e.g., network error, backend down, Azure not configured), the error message is generic. Improve it to distinguish:

- Network/unreachable backend
- Permission denied
- Server/transcription error

In [ChatScreen.js](frontend/src/screens/ChatScreen.js), the `speechError` is shown below the input. Ensure it is visible and actionable (e.g., "Cannot reach server. Check internet and backend URL.").

### 2c. Verify backend and Azure configuration

- Backend must be deployed and reachable from the device (same network or public URL).
- In `backend/.env`: `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` must be set.
- Microphone permission: already declared in [app.json](frontend/app.json) (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`).

---

## Summary of Changes


| File                                                                                     | Change                                                                                                                                             |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [frontend/src/screens/ChatScreen.js](frontend/src/screens/ChatScreen.js)                 | Wrap bot message Text in a View with `flexShrink: 1`, `minWidth: 0`; add `botMessageTextWrapper` style; optionally adjust `lineHeight` for Android |
| [frontend/eas.json](frontend/eas.json)                                                   | Add `EXPO_PUBLIC_BACKEND_URL` to build `env` for preview and production (user supplies actual URL)                                                 |
| [frontend/src/hooks/useSpeechRecognition.js](frontend/src/hooks/useSpeechRecognition.js) | Improve error messages for network vs permission vs server errors                                                                                  |


---

## Verification

1. **Welcome message:** Rebuild with EAS, open Chat, confirm welcome text wraps by words/paragraphs, not by character.
2. **Voice STT:** Ensure backend is deployed and `EXPO_PUBLIC_BACKEND_URL` is correct; hold mic, speak, release; check that transcript appears and is sent.
3. **Voice TTS:** Send a message; Finny’s reply should be spoken if voice is enabled and device volume is up.

