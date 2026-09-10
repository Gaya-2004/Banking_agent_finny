// Finny Banking - User Context
// Stores the logged-in user's profile data globally across all screens.
import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const RUNTIME_BACKEND_URL =
    typeof window !== 'undefined' && window.__ENV
        ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
        : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
    Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

const UserContext = createContext(null);

export function UserProvider({ children }) {
    const [userId, setUserId] = useState(null);
    const [userProfile, setUserProfile] = useState(null);
    const [token, setToken] = useState(null);
    // 'touch' | 'voice'
    const [interactionMode, setInteractionMode] = useState('voice');
    // Global voice mute. Restored after a merge dropped it while MuteButton/ChatScreen
    // still consume it (calling setIsMuted on the missing value threw on tap).
    const [isMuted, setIsMuted] = useState(false);
    const [isMicMuted, setIsMicMuted] = useState(false);
    const [isTouchEnabled, setIsTouchEnabled] = useState(true);
    const [hasGreeted, setHasGreeted] = useState(false);
    const [isDarkMode, setIsDarkMode] = useState(true);

    // Load persisted session on mount
    useEffect(() => {
        const loadSession = async () => {
            try {
                const storedToken = await AsyncStorage.getItem('userToken');
                const storedUserId = await AsyncStorage.getItem('userId');
                if (storedToken && storedUserId) {
                    setToken(storedToken);
                    setUserId(Number(storedUserId));
                }
                const storedTheme = await AsyncStorage.getItem('isDarkMode');
                if (storedTheme !== null) {
                    setIsDarkMode(storedTheme === 'true');
                }
            } catch (e) {
                console.error("Failed to load session", e);
            }
        };
        loadSession();
    }, []);

    // Automatically load user profile whenever userId is set (including on session restore or login)
    useEffect(() => {
        if (!userId) {
            setUserProfile(null);
            return;
        }

        const fetchUserProfile = async () => {
            try {
                const headers = token ? { 'Authorization': `Bearer ${token}` } : { 'x-demo-user': String(userId) };
                
                // Fetch user data
                const userRes = await fetch(`${BASE_URL}/api/user`, { headers });
                if (userRes.ok) {
                    const userData = await userRes.json();
                    
                    // Fetch accounts to compute total balance
                    let balance = 0;
                    try {
                        const accRes = await fetch(`${BASE_URL}/api/accounts`, { headers });
                        if (accRes.ok) {
                            const accData = await accRes.json();
                            const accounts = accData.accounts || [];
                            balance = accounts.reduce((sum, acc) => {
                                if (acc.type !== 'credit') return sum + (acc.balance || 0);
                                return sum;
                            }, 0);
                        }
                    } catch (e) {
                        console.error("Failed to load accounts for balance in UserContext", e);
                    }

                    if (userData.user) {
                        setUserProfile({
                            ...userData.user,
                            balance,
                        });
                    }
                }
            } catch (err) {
                console.error("Failed to fetch user profile in UserContext", err);
            }
        };

        fetchUserProfile();
    }, [userId, token]);

    // Toggle dark mode function
    const toggleDarkMode = async (value) => {
        setIsDarkMode(value);
        try {
            await AsyncStorage.setItem('isDarkMode', String(value));
        } catch (e) {
            console.error("Failed to save theme state", e);
        }
    };

    // Logout function
    const logout = async () => {
        setToken(null);
        setUserId(null);
        setUserProfile(null);
        setHasGreeted(false);
        await AsyncStorage.removeItem('userToken');
        await AsyncStorage.removeItem('userId');
    };

    return (
        <UserContext.Provider value={{
            userId, setUserId,
            userProfile, setUserProfile,
            token, setToken,
            interactionMode, setInteractionMode,
            isMuted, setIsMuted,
            isMicMuted, setIsMicMuted,
            isTouchEnabled, setIsTouchEnabled,
            hasGreeted, setHasGreeted,
            isDarkMode, toggleDarkMode,
            logout
        }}>
            {children}
        </UserContext.Provider>
    );
}

export function useUser() {
    const ctx = useContext(UserContext);
    if (!ctx) throw new Error('useUser must be used within a UserProvider');
    return ctx;
}
