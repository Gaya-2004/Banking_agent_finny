// Finny Banking - Voice-First Login Screen
// Preserved legacy password/User-ID implementation lives in LegacyLoginPage.js
import React from 'react';
import VoiceAuthCard from '../components/VoiceAuthCard';

export default function LoginScreen({ navigation, route }) {
    return <VoiceAuthCard mode="login" navigation={navigation} route={route} />;
}
