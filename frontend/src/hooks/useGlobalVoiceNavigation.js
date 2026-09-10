import { useEffect, useRef, useState } from 'react';
import useSpeechRecognition from './useSpeechRecognition';
import { useUser } from '../context/UserContext';

const extractUtilityBillInfo = (text) => {
  let matchedSupplier = null;
  let consumerId = null;

  const lowerText = text.toLowerCase();

  const knownSuppliers = [
    { id: 'tneb', name: 'TNEB (Tamil Nadu Electricity Board)', code: 'TNEB', keys: ['tneb', 'tamil nadu', 'tn electricity'] },
    { id: 'bescom', name: 'BESCOM (Bangalore Electricity Supply Co.)', code: 'BESCOM', keys: ['bescom', 'bangalore electricity', 'bengaluru electricity'] },
    { id: 'mseb', name: 'MSEB (Maharashtra State Electricity Board)', code: 'MSEB', keys: ['mseb', 'maharashtra electricity', 'mahadiscom'] },
    { id: 'uppcl', name: 'UPPCL (Uttar Pradesh Power Corp. Ltd.)', code: 'UPPCL', keys: ['uppcl', 'uttar pradesh electricity', 'up power'] },
    { id: 'tata', name: 'Tata Power (Mumbai & Delhi)', code: 'TATA', keys: ['tata power', 'tata'] },
    { id: 'adani', name: 'Adani Electricity', code: 'ADANI', keys: ['adani electricity', 'adani power', 'adani'] },
    { id: 'cesc', name: 'CESC (Calcutta Electric Supply Corp.)', code: 'CESC', keys: ['cesc', 'calcutta electric', 'kolkata electric'] },
    { id: 'pspcl', name: 'PSPCL (Punjab State Power Corp. Ltd.)', code: 'PSPCL', keys: ['pspcl', 'punjab electricity', 'punjab power'] },
    { id: 'bwssb', name: 'BWSSB (Bangalore Water Supply Board)', code: 'BWSSB', keys: ['bwssb', 'bangalore water'] },
    { id: 'djb', name: 'Delhi Jal Board', code: 'DJB', keys: ['delhi jal board', 'djb'] },
  ];

  for (const supp of knownSuppliers) {
    if (supp.keys.some(k => lowerText.includes(k))) {
      matchedSupplier = { id: supp.id, name: supp.name, code: supp.code };
      break;
    }
  }

  const idMatch =
    text.match(/(?:consumer\s*(?:i\.?d\.?|number|no|code)?|account\s*(?:number|no|id)?)\s*(?:is|:)?\s*([A-Za-z0-9]{4,15})/i) ||
    text.match(/\b(?:id|number|no)\s*(?:is|:)?\s*([A-Za-z0-9]{4,15})/i) ||
    text.match(/\b(\d{5,15})\b/);

  if (idMatch) {
    consumerId = idMatch[1];
  }

  if (!matchedSupplier && !consumerId) return null;
  return { supplier: matchedSupplier, consumerId };
};

export default function useGlobalVoiceNavigation(navigationRef, delayMs = 1000) {
    const { isMicMuted } = useUser();
    const { transcript, startListening, stopListening } = useSpeechRecognition();
    const hasNavigatedRef = useRef(false);

    const [currentScreen, setCurrentScreen] = useState(null);

    // Track route changes to reset hasNavigatedRef and restart mic
    useEffect(() => {
        if (!navigationRef || !navigationRef.current) return;
        
        // Initial state
        const initialRoute = navigationRef.current.getCurrentRoute();
        if (initialRoute) {
            setCurrentScreen(initialRoute.name);
        }

        const unsubscribe = navigationRef.current.addListener('state', () => {
            hasNavigatedRef.current = false;
            const currentRoute = navigationRef.current.getCurrentRoute();
            const newScreen = currentRoute ? currentRoute.name : null;
            setCurrentScreen(newScreen);
            
            if (!isMicMuted && newScreen !== 'Chat' && newScreen !== 'Login') {
                stopListening();
                setTimeout(() => startListening(), delayMs);
            }
        });
        
        return unsubscribe;
    }, [navigationRef, isMicMuted]);

    // Keep mic listening
    useEffect(() => {
        if (isMicMuted || currentScreen === 'Chat' || currentScreen === 'Login') {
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
    }, [isMicMuted, currentScreen]);

    // Process spoken transcript for navigation
    useEffect(() => {
        if (isMicMuted || currentScreen === 'Chat' || currentScreen === 'Login' || !transcript || hasNavigatedRef.current || !navigationRef?.current?.isReady()) return;

        const t = transcript.toLowerCase();

        const navigateTo = (screen, params) => {
            if (currentScreen === screen && !params) return;
            hasNavigatedRef.current = true;
            stopListening();
            const tabRoutes = ['Home', 'Cards', 'Accounts', 'Profile', 'PayRecharge'];
            if (tabRoutes.includes(screen)) {
              navigationRef.current.navigate('Main', { screen, params });
            } else {
              navigationRef.current.navigate(screen, params);
            }
        };

        if (currentScreen === 'Front') {
            if (t.includes('login') || t.includes('log in') || t.includes('sign in') || t.includes('skip')) {
                navigateTo('Login');
            }
            return;
        }

        // Check if query is an action command (paying bills, transferring money, etc.)
        const isActionQuery =
            /\b(?:pay|transfer|send|recharge|buy|deposit|withdraw)\b/i.test(transcript) ||
            /\b(?:savings|checking|current|salary)\s+account\b/i.test(transcript);

        const isBillOrRechargeQuery =
            /\b(?:electricity|water|gas|broadband|dth|recharge|phone|mobile|biller|utility|bill)\b/i.test(transcript);

        if (isActionQuery && !isBillOrRechargeQuery) {
            navigateTo('Chat', { autoSendText: transcript });
            return;
        }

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
        } else if (t.includes('login') || t.includes('log in') || t.includes('sign in') || t.includes('skip')) {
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
            t.includes('electricity') ||
            t.includes('electricity bill')
        ) {
            const info = extractUtilityBillInfo(transcript);
            navigateTo('ElectricityBill', {
              prefilledSupplier: info?.supplier,
              prefilledConsumerId: info?.consumerId,
            });
        } else if (
            t.includes('water bill') ||
            t.includes('water') ||
            t.includes('utility bill') ||
            t.includes('gas bill') ||
            t.includes('gas') ||
            t.includes('broadband') ||
            t.includes('dth')
        ) {
            const info = extractUtilityBillInfo(transcript);
            let bType = info?.billType || 'gas';
            if (!info?.billType) {
              if (t.includes('gas')) bType = 'gas';
              else if (t.includes('water')) bType = 'water';
              else if (t.includes('broadband')) bType = 'broadband';
              else if (t.includes('dth')) bType = 'dth';
            }
            navigateTo('UtilityBill', {
              billType: bType,
              prefilledSupplier: info?.supplier,
              prefilledConsumerId: info?.consumerId,
            });
        } else if (
            t.includes('mobile recharge') ||
            t.includes('recharge mobile') ||
            t.includes('phone recharge')
        ) {
            const phoneMatch = transcript.match(/\b\d{10}\b/);
            const amountMatch = transcript.match(/\b(?:rs\.?\s*|₹\s*)?(\d{2,4})\b/i);
            let op = null;
            if (t.includes('jio')) op = 'JIO';
            else if (t.includes('airtel')) op = 'AIRTEL';
            else if (t.includes('vi')) op = 'VI';
            else if (t.includes('bsnl')) op = 'BSNL';

            navigateTo('MobileRecharge', {
              prefilledPhone: phoneMatch ? phoneMatch[0] : undefined,
              prefilledOperator: op,
              prefilledAmount: amountMatch ? amountMatch[1] : undefined,
            });
        } else if (
            t.includes('pay bill') ||
            t.includes('recharge')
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
        } else if (
            t.includes('fund transfer') ||
            t.includes('fund transfers')
        ) {
            navigateTo('FundTransfers');
        } else if (
            t.includes('self transfer') ||
            t.includes('to self')
        ) {
            navigateTo('SelfTransfer');
        } else if (
            t.includes('upi transfer') ||
            t.includes('upi payment') ||
            t.includes('pay upi')
        ) {
            navigateTo('UPITransfer');
        } else if (
            t.includes('imps transfer') ||
            t.includes('imps payment')
        ) {
            navigateTo('IMPSTransfer');
        } else if (
            t.includes('neft transfer') ||
            t.includes('neft payment')
        ) {
            navigateTo('NEFTTransfer');
        } else if (
            t.includes('rtgs transfer') ||
            t.includes('rtgs payment')
        ) {
            navigateTo('RTGSTransfer');
        } else if (t.length > 8 && t.split(' ').length >= 2) {
            // Unrecognized complex command (e.g. "transfer 500 rupees to John")
            // Route it to ChatScreen to be processed by the LLM
            navigateTo('Chat', { autoSendText: transcript });
        }

    }, [transcript, isMicMuted, currentScreen, navigationRef]);
}
