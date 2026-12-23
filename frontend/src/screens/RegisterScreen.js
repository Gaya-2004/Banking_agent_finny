// Finny Banking - Voice-First Registration Screen
// Preserved legacy email/password implementation lives in LegacyRegisterPage.js
import React from 'react';
import VoiceAuthCard from '../components/VoiceAuthCard';

export default function RegisterScreen({ navigation, route }) {
    return <VoiceAuthCard mode="register" navigation={navigation} route={route} />;
}
