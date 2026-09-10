# 🎙️ Voice Configuration Guide

Complete guide to understanding and configuring the voice system in Finny Banking Agent.

## Overview

Finny uses different voice technologies depending on the platform to provide seamless voice interactions:

- **Speech-to-Text (STT)**: Converts your spoken words into text
- **Text-to-Speech (TTS)**: Reads Finny's responses aloud in a natural voice

## Voice System Architecture

### Web Platform

**Speech-to-Text:**
- Uses browser's native **Web Speech API**
- Supported browsers: Chrome, Edge, Safari
- Real-time transcription with no backend required
- Continuous listening or push-to-talk modes

**Text-to-Speech:**
- Uses browser's native **`window.speechSynthesis` API**
- Voice depends on your browser and operating system settings
- No API keys or configuration needed

### Mobile Platform (iOS/Android)

**Speech-to-Text:**
- Records audio using **`expo-av`** library
- Uploads audio to backend server
- Backend transcribes using **Azure Speech Services**
- Requires Azure Speech API configuration

**Text-to-Speech:**
- Uses **`expo-speech`** library
- iOS: Uses VoiceOver TTS engine
- Android: Uses system TTS engine
- Voice depends on device settings

## Voice Sources

### Where Do the Voices Come From?

| Platform | TTS Engine | Voice Source |
|----------|-----------|--------------|
| **Web** | Browser speechSynthesis | System voices + browser-specific voices |
| **iOS** | VoiceOver | System Settings > Accessibility > Spoken Content |
| **Android** | System TTS | Settings > Accessibility > Text-to-speech |
| **STT (Mobile)** | Azure Speech | Azure cognitive services cloud API |

### Current Voice Implementation

Finny is one persona (the woman shown in the app), so every spoken line uses a female voice
wherever the platform offers one. `frontend/src/utils/finnyVoice.js` ranks the voices a device
has for the current speech language (female names first, male names last, offline voices
preferred) and every place that speaks - replies, screen narration, login prompts - picks its
voice through it:
- **Web**: the best local female voice for the language (Edge/Windows en-IN: Microsoft Heera)
- **Mobile**: the best female voice in `expo-speech`'s device list (Google TTS: the first listed voice for the language, e.g. `en-in-x-ena-local`), or the device default when the language has no installed voice
- **Override**: Profile > Voice lists the device's voices for the current language, "Finny's pick" first, each with a preview button; the chosen voice is remembered on that device
- **Language**: matches the app's current speech language (en / ta / te / kn / ko)

## How to Change Voices

### 🌐 Changing Voice on Web

#### Option 1: System Voice Settings (Easiest)

**Windows:**
1. Open Settings > Time & Language > Speech
2. Select a different voice from the dropdown
3. Refresh the Finny app

**macOS:**
1. System Preferences > Accessibility > Spoken Content
2. Click "System Voice" and select a voice
3. Download additional voices from the dropdown
4. Refresh the Finny app

**Linux:**
1. Install additional speech synthesis engines (e.g., espeak, festival)
2. Configure default voice in system settings
3. Refresh the Finny app

#### Option 2: Browser Settings

**Chrome/Edge:**
1. Navigate to `chrome://settings/accessibility`
2. Under "Text-to-Speech", select voice settings
3. Note: Chrome uses system voices, so adjust system settings

**Safari (macOS):**
1. Safari > Preferences > Websites > Auto-Play
2. Voice settings are controlled by macOS system preferences

#### Option 3: In-App Voice Selection (See Future Enhancement Below)

The app can be enhanced to include a voice picker in the settings screen that allows you to:
- Preview available voices
- Select your preferred voice
- Adjust speech rate and pitch
- Save preferences

### 📱 Changing Voice on Mobile

#### iOS

1. Go to **Settings > Accessibility > Spoken Content**
2. Tap **Voices**
3. Select a language (e.g., English)
4. Choose from available voices (e.g., Siri, Samantha, Daniel)
5. Download enhanced voices for better quality
6. Restart the Finny app

**Available iOS Voices:**
- Siri voices (multiple accents)
- Classic voices (Alex, Samantha, Victoria)
- Enhanced voices (download from iCloud)

#### Android

1. Go to **Settings > Accessibility > Text-to-speech output**
2. Tap **Preferred engine** (e.g., Google Text-to-speech)
3. Tap the settings icon next to the engine
4. Select **Install voice data** or **Language**
5. Choose your preferred voice and accent
6. Restart the Finny app

**Available Android Voices:**
- Google TTS (multiple languages and accents)
- Samsung TTS (on Samsung devices)
- Third-party engines (can be installed from Play Store)

### ☁️ Configuring Azure Speech Services (Mobile STT)

For mobile platforms, speech recognition uses Azure Speech Services on the backend.

#### Environment Variables

Configure in `backend/.env`:

```env
# Azure Speech Services Configuration
AZURE_SPEECH_KEY=your_azure_speech_subscription_key
AZURE_SPEECH_REGION=eastus
```

#### Available Regions and Accents

Azure Speech Services region affects the accent and recognition quality:

| Region | Location | Accent |
|--------|----------|--------|
| `eastus` | East US | American English |
| `westus` | West US | American English |
| `westeurope` | West Europe | British English |
| `uksouth` | UK South | British English |
| `australiaeast` | Australia East | Australian English |
| `canadacentral` | Canada Central | Canadian English |
| `southeastasia` | Southeast Asia | International English |

To change the accent:
1. Open `backend/.env`
2. Update `AZURE_SPEECH_REGION` to your preferred region
3. Restart the backend server
4. Test with mobile app

#### Getting Azure Speech Keys

1. Create an Azure account at [portal.azure.com](https://portal.azure.com)
2. Create a new **Speech Service** resource
3. Navigate to **Keys and Endpoint**
4. Copy one of the keys and the region
5. Update your `.env` file

## Voice Control Features

### In-App Controls (Top Icons)

The chat screen has three control icons at the top:

1. **Back Button** (←) 
   - Navigate back to home screen
   - Stops any active voice recording/playback

2. **Speaker/Volume Button** (🔊/🔇)
   - Toggle voice responses on/off
   - When muted: Finny's text appears but isn't spoken
   - When active: Finny speaks all responses
   - Hover or long-press for tooltip

3. **Recording Mode Button** (⊙/○)
   - Toggle between push-to-talk and continuous listening
   - **Push-to-talk** (⊙ filled): Hold the mic button to speak
   - **Continuous** (○ hollow): Finny listens continuously
   - Hover or long-press for tooltip

### Voice Interaction Modes

**Continuous Mode (Default):**
- Finny listens continuously
- Speak naturally without holding a button
- Automatically sends after a brief pause
- Best for natural conversations

**Push-to-Talk Mode:**
- Press and hold the microphone button to speak
- Release when done speaking
- More precise control
- Better for noisy environments

## Troubleshooting

### Voice Not Working on Web

**Problem:** No voice output
- Check browser permissions: Allow microphone and speech access
- Verify browser supports Web Speech API (Chrome, Edge, Safari)
- Ensure volume is not muted (both app and system)
- Try a different browser

**Problem:** Voice sounds robotic or unclear
- Update your operating system
- Install high-quality voices from system settings
- On macOS, download enhanced Siri voices
- On Windows, install additional voice packs

### Voice Not Working on Mobile

**Problem:** Can't transcribe speech
- Check microphone permissions in device settings
- Verify internet connection (Azure API requires network)
- Ensure backend server is running
- Check Azure Speech credentials in backend `.env`

**Problem:** TTS not speaking
- Check device volume
- Verify TTS engine is enabled in accessibility settings
- Install language packs for your preferred language
- Restart the app

**Problem:** Wrong language or accent
- Change device language settings
- Install additional language packs
- Update `i18n` language setting in app

## Advanced Configuration

### Code-Level Customization

#### Changing TTS Voice Programmatically (Web)

Edit `frontend/src/screens/ChatScreen.js`:

```javascript
// In the speakBotReply function
const utterance = new SpeechSynthesisUtterance(cleaned);
utterance.lang = speechLang;
utterance.rate = 1.0; // Speech rate (0.1 to 10)
utterance.pitch = 1.0; // Pitch (0 to 2)
utterance.volume = 1.0; // Volume (0 to 1)

// Select specific voice (example: female voice)
const voices = window.speechSynthesis.getVoices();
const femaleVoice = voices.find(v => v.name.includes('Female') || v.name.includes('Samantha'));
if (femaleVoice) {
  utterance.voice = femaleVoice;
}

window.speechSynthesis.speak(utterance);
```

#### Changing TTS Voice Programmatically (Mobile)

Edit `frontend/src/screens/ChatScreen.js`:

```javascript
// In the speakBotReply function
Speech.speak(cleaned, {
  language: speechLang,
  pitch: 1.0,
  rate: 0.9,
  onDone: () => { /* callback */ },
  onError: () => { /* error handling */ }
});
```

#### Customizing Azure Speech Parameters

Edit `backend/src/services/speechService.ts`:

```typescript
// Add query parameters for different recognition modes
const url = `${endpoint}?language=${language}&format=detailed&profanity=masked`;
```

## Future Enhancements

### Planned Features

- [ ] **In-app voice selector** for web platform
- [ ] **Voice preview** - test voices before selecting
- [ ] **Custom voice profiles** - save preferred voice per user
- [ ] **Speech rate/pitch controls** in settings
- [ ] **Voice biometrics** for authentication
- [ ] **Multi-language voice support** with automatic detection
- [ ] **Voice commands** for navigation (e.g., "Go to transactions")
- [ ] **Emotion detection** from voice tone
- [ ] **Integration with ElevenLabs** for premium AI voices

### Contributing Voice Improvements

To add voice configuration features:

1. For web voice selector, see `frontend/src/screens/ProfileScreen.js`
2. Add voice selection dropdown
3. Store preference in `AsyncStorage` or `localStorage`
4. Apply selected voice in `ChatScreen.js`

Example implementation in settings screen:

```javascript
// Get available voices
const voices = window.speechSynthesis.getVoices();

// Store selection
AsyncStorage.setItem('preferredVoice', selectedVoice.name);

// Retrieve and apply
const preferredVoiceName = await AsyncStorage.getItem('preferredVoice');
const voice = voices.find(v => v.name === preferredVoiceName);
```

## Support

If you encounter issues with voice functionality:

1. Check this guide's troubleshooting section
2. Verify all environment variables are set correctly
3. Test with different browsers/devices
4. Check backend logs for Azure API errors
5. Review browser console for Web Speech API errors

## References

- [Web Speech API Documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)
- [Azure Speech Services Docs](https://docs.microsoft.com/azure/cognitive-services/speech-service/)
- [Expo Speech Documentation](https://docs.expo.dev/versions/latest/sdk/speech/)
- [iOS VoiceOver Settings](https://support.apple.com/guide/iphone/spoken-content-iph96b214f0/ios)
- [Android TTS Settings](https://support.google.com/accessibility/android/answer/6006983)

---

Built with ❤️ by the Finny Banking Team
