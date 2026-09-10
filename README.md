# 🐬 Finny Banking Agent

A beautiful mobile banking app with an AI-powered banking assistant named **Finny**.

![React Native](https://img.shields.io/badge/React%20Native-0.73-blue)
![Expo](https://img.shields.io/badge/Expo-50.0-white)
![Platform](https://img.shields.io/badge/Platform-iOS%20%7C%20Android%20%7C%20Web-green)

## ✨ Features

### 🤖 Finny - Your AI Banking Assistant
- **Natural Language Processing** - Talk to Finny naturally
- **Balance Inquiries** - "What's my balance?"
- **Transaction History** - "Show recent transactions"
- **Money Transfers** - "Send $100 to Sarah"
- **Bill Management** - "What bills are due?"
- **Budget Tracking** - "How's my spending this month?"
- **Speech-to-Speech** - Talk to Finny with voice input and hear spoken replies

### 📱 Full Banking Experience
- **Dashboard** - Overview of all accounts and recent activity
- **Accounts** - Checking, Savings, and Credit cards
- **Transactions** - Search, filter, and view all transactions
- **Profile** - Settings and preferences

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn
- Expo CLI
- iOS Simulator / Android Emulator / Expo Go app

### Installation

1. **Clone the repository**
   ```bash
   cd "banking agent"
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npx expo start
   ```

4. **Run on your device**
   - Press `i` for iOS simulator
   - Press `a` for Android emulator
   - Scan QR code with Expo Go app on your phone

## 📂 Project Structure

```
banking-agent/
├── App.js                    # Main app entry with navigation
├── src/
│   ├── agent/
│   │   └── finnyAgent.js     # AI agent logic & NLU
│   ├── data/
│   │   └── dummyData.js      # Mock banking data
│   ├── screens/
│   │   ├── HomeScreen.js     # Dashboard
│   │   ├── ChatScreen.js     # Finny chat interface
│   │   ├── AccountsScreen.js # Account management
│   │   ├── TransactionsScreen.js # Transaction history
│   │   └── ProfileScreen.js  # User profile & settings
│   └── theme/
│       └── colors.js         # Design system
├── package.json
└── README.md
```

## 💬 Talking to Finny

Here are some things you can ask Finny:

| Intent | Example Phrases |
|--------|-----------------|
| Check Balance | "What's my balance?", "How much money do I have?" |
| Transactions | "Show recent transactions", "What did I spend on?" |
| Transfer Money | "Send $50 to John", "Transfer money to Sarah" |
| Bills | "What bills are due?", "Upcoming payments" |
| Budget | "How's my budget?", "Spending this month" |
| Help | "What can you do?", "Help" |

## 🎨 Design System

The app uses a premium dark theme with mint green accents:

- **Background**: `#0A1628` (Deep Navy)
- **Primary**: `#00D9A5` (Mint Green)
- **Secondary**: `#6C5CE7` (Purple)
- **Text**: White with muted variants

## 🛠️ Tech Stack

- **React Native** - Cross-platform mobile development
- **Expo** - Development & build toolchain
- **React Navigation** - Native navigation
- **Expo Linear Gradient** - Beautiful gradients
- **Vector Icons** - Icon library

## 📝 Dummy Data

The app comes with pre-loaded dummy data:
- 1 User (Alex Johnson)
- 4 Accounts (Checking, 2 Savings, Credit Card)
- 10+ Transactions
- 3 Beneficiaries
- 3 Scheduled Payments
- 6 Spending Categories

## 🔮 Future Enhancements

- [ ] Connect to real banking APIs
- [ ] Add MCP server for Claude integration
- [ ] Biometric authentication
- [ ] Push notifications
- [ ] Transaction categorization with ML

## 🎙️ Voice Features

Finny supports full voice-to-voice interactions with speech recognition and text-to-speech.

### Quick Start

- **Web**: Uses browser Web Speech API for speech-to-text (Chrome/Edge/Safari)
- **Mobile (iOS/Android)**: Records audio and sends it to backend for Azure Speech transcription
  - Configure `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` in `backend/.env` (see `backend/env.example`)
- **Text-to-Speech**: Uses `expo-speech` on mobile and browser `speechSynthesis` on web
- **Voice Controls**: Use the top icons in chat to toggle voice on/off and switch between continuous/push-to-talk modes

### Voice Configuration

For detailed information about:
- How voice system works on different platforms
- Changing TTS voices (web, iOS, Android)
- Configuring Azure Speech Services
- Troubleshooting voice issues
- Advanced voice customization

See the **[Voice Configuration Guide](VOICE_CONFIG.md)** for complete details.

## 📄 License

MIT License - Feel free to use this for your projects!

---

Built with ❤️ by Finny Banking Team










