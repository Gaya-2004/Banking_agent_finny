import { useEffect, useRef } from 'react';
import useSpeechRecognition from './useSpeechRecognition';
import { useIsFocused } from '@react-navigation/native';
import { useUser } from '../context/UserContext';

/**
 * useVoiceNavigation
 * Automatically starts listening when the screen is focused.
 * Processes voice commands for navigation on every screen.
 * Works in ALL modes (voice & touch) — mic is always active for navigation unless muted.
 */
export default function useVoiceNavigation(navigation, currentScreen, delayMs = 1000) {
    const isFocused = useIsFocused();
    const { isMicMuted } = useUser();
    const { transcript, startListening, stopListening, isListening } = useSpeechRecognition();
    const hasNavigatedRef = useRef(false);

    // Start mic when screen gains focus; stop when it loses focus or mic is muted
    useEffect(() => {
        if (!isFocused || isMicMuted) {
            stopListening();
            return;
        }

        hasNavigatedRef.current = false;

        const timer = setTimeout(() => {
            startListening();
        }, delayMs);

        return () => {
            clearTimeout(timer);
            stopListening();
        };
    }, [isFocused, isMicMuted]);

    // Process spoken transcript for navigation
    useEffect(() => {
        if (!isFocused || isMicMuted || !transcript || hasNavigatedRef.current) return;

        const t = transcript.toLowerCase();

        const navigateTo = (screen) => {
            if (currentScreen === screen) return;
            hasNavigatedRef.current = true;
            stopListening();
            navigation.navigate(screen);
        };

        // Search for keywords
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
        } else if (t.includes('login') || t.includes('log in') || t.includes('sign in')) {
            navigateTo('Login');
        } else if (t.includes('transaction') || t.includes('history')) {
            navigateTo('Transactions');
        } else if (t.includes('analysis') || t.includes('statistics') || t.includes('finance')) {
            navigateTo('Statistics');
        } else if (t.includes('budget')) {
            navigateTo('Budget');
        } else if (t.includes('account') || t.includes('bank')) {
            navigateTo('Accounts');
        } else if (t.includes('profile') || t.includes('settings')) {
            navigateTo('Profile');
        } else if (
            t.includes('chat') ||
            t.includes('talk') ||
            t.includes('speak') ||
            t.includes('assistant') ||
            t.includes('bot')
        ) {
            navigateTo('Chat');
        } else if (t.includes('front screen') || t.includes('welcome page') || t.includes('logout') || t.includes('log out')) {
            navigateTo('Front');
        } else if (
            t.includes('send money') ||
            t.includes('transfer money') ||
            t.includes('send cash')
        ) {
            navigateTo('SendOptions');
        } else if (
            t.includes('cards') ||
            t.includes('my cards') ||
            t.includes('credit card') ||
            t.includes('debit card')
        ) {
            navigateTo('Cards');
        } else if (
            t.includes('invest') ||
            t.includes('mutual fund') ||
            t.includes('stocks')
        ) {
            navigateTo('InvestmentsHub');
        } else if (
            t.includes('loan') ||
            t.includes('apply loan')
        ) {
            navigateTo('ApplyLoan');
        } else if (t.includes('insurance')) {
            navigateTo('Insurance');
        } else if (
            t.includes('statement') ||
            t.includes('bank statement')
        ) {
            navigateTo('Statements');
        } else if (
            t.includes('pay bill') ||
            t.includes('recharge') ||
            t.includes('electricity') ||
            t.includes('mobile')
        ) {
            navigateTo('PayRecharge');
        } else if (
            t.includes('request money') ||
            t.includes('ask for money')
        ) {
            navigateTo('RequestMoney');
        } else if (
            t.includes('scan') ||
            t.includes('qr')
        ) {
            navigateTo('MyQR');
        }

    }, [transcript, isFocused]);
}
