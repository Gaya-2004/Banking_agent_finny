import { useEffect, useRef } from 'react';
import { useUser } from '../context/UserContext';
import { useVoice } from '../context/VoiceContext';
import { useIsFocused } from '@react-navigation/native';

// Speaks a line when a screen gains focus (or its text changes).
//
// This used to drive window.speechSynthesis / expo-speech directly, in a voice of its own,
// with no idea that the microphone was open. The recogniser then transcribed the narration
// and sent it back as a command ("Welcome to the Electricity Bill center..." became
// "You are already on the ElectricityBill page"). Every spoken line now goes through
// VoiceContext, which pauses the mic before speaking, resumes it afterwards, uses one voice,
// and lets a narration wait for a reply that is already being spoken.
export default function useScreenNarration(textToSpeak, onFinish) {
    const { interactionMode, isMuted } = useUser();
    const { speakNarration, cancelNarration, isSpeechEnabled } = useVoice();
    const isFocused = useIsFocused();
    // The speaker button drives both flags; Chat's own speaker button only the second one.
    const silenced = isMuted || !isSpeechEnabled;

    // Callers pass a fresh arrow every render; keep the latest without re-triggering speech.
    const onFinishRef = useRef(onFinish);
    useEffect(() => { onFinishRef.current = onFinish; }, [onFinish]);
    const speakRef = useRef({ speakNarration, cancelNarration });
    useEffect(() => { speakRef.current = { speakNarration, cancelNarration }; });

    useEffect(() => {
        if (!isFocused || silenced || !textToSpeak) return;

        let narrationId = null;
        // Delay to allow transitions to complete before speaking
        const timer = setTimeout(() => {
            narrationId = speakRef.current.speakNarration(textToSpeak, () => onFinishRef.current?.());
        }, 500);

        return () => {
            clearTimeout(timer);
            if (narrationId != null) speakRef.current.cancelNarration(narrationId);
        };
    }, [isFocused, interactionMode, silenced, textToSpeak]);
}
