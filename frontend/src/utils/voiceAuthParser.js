/**
 * State-aware Voice Authentication Command & Slot Parser.
 * Extracts customer names, spoken phone numbers (digits, number words, double/triple),
 * 6-digit OTPs, and lifecycle navigation/correction commands without premature submission.
 */

const DIGIT_WORDS = {
  zero: '0',
  oh: '0',
  o: '0',
  nil: '0',
  one: '1',
  won: '1',
  two: '2',
  too: '2',
  to: '2',
  three: '3',
  four: '4',
  for: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  ate: '8',
  nine: '9',
  niner: '9',
};

const MULTIPLIER_WORDS = {
  double: 2,
  twice: 2,
  triple: 3,
  thrice: 3,
};

const NON_NAME_COMMANDS = new Set([
  'login',
  'log in',
  'sign in',
  'register',
  'sign up',
  'yes',
  'yeah',
  'yep',
  'no',
  'nope',
  'cancel',
  'stop',
  'submit',
  'confirm',
  'continue',
  'back',
  'go back',
  'correct',
  'retry',
  'clear',
  'reset',
]);

export function cleanTranscript(raw) {
  return String(raw || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeIndianPhone(digits) {
  const onlyDigits = String(digits || '').replace(/[^0-9]/g, '');
  if (onlyDigits.length === 10) return onlyDigits;
  if (onlyDigits.length === 12 && onlyDigits.startsWith('91')) return onlyDigits.slice(2);
  if (onlyDigits.length === 11 && onlyDigits.startsWith('0')) return onlyDigits.slice(1);
  if (onlyDigits.length > 10 && onlyDigits.startsWith('91')) {
    return onlyDigits.slice(onlyDigits.length - 10);
  }
  return onlyDigits;
}

export function formatPhoneDisplay(phone) {
  const d = normalizeIndianPhone(phone);
  if (d.length === 10) {
    return `${d.slice(0, 5)} ${d.slice(5)}`;
  }
  return d;
}

export function formatSpokenDigitsForReadback(phone) {
  const d = normalizeIndianPhone(phone);
  if (!d) return '';
  return d.split('').join(' ');
}

export function isValidTenDigitPhone(phone) {
  const d = normalizeIndianPhone(phone);
  if (!/^[0-9]{10}$/.test(d)) return false;
  if (/^([0-9])\1{9}$/.test(d)) return false;
  return true;
}

/**
 * Convert spoken digits, continuous numbers, and number words (including "double 9", "triple 0")
 * into a continuous digit string.
 */
export function extractDigitsFromSpeech(transcript) {
  const cleaned = cleanTranscript(transcript)
    .toLowerCase()
    .replace(/^(my phone number is|my number is|phone number is|phone number|number is|it is|its|call me at)\s+/i, '')
    .replace(/[(),.\-]/g, ' ');

  const tokens = cleaned.split(/\s+/).filter(Boolean);
  let digits = '';
  let pendingRepeat = 1;

  for (let i = 0; i < tokens.length; i++) {
    const rawToken = tokens[i];
    const token = rawToken.replace(/^\+/, '');

    if (MULTIPLIER_WORDS[token]) {
      pendingRepeat = MULTIPLIER_WORDS[token];
      continue;
    }

    if (/^[0-9]+$/.test(token)) {
      if (pendingRepeat > 1 && token.length === 1) {
        digits += token.repeat(pendingRepeat);
      } else {
        digits += token;
      }
      pendingRepeat = 1;
      continue;
    }

    if (DIGIT_WORDS[token] !== undefined) {
      digits += DIGIT_WORDS[token].repeat(pendingRepeat);
      pendingRepeat = 1;
      continue;
    }

    // Handle fused alphanumeric edge cases like "+919876543210"
    const embeddedDigits = token.replace(/[^0-9]/g, '');
    if (embeddedDigits.length > 0 && embeddedDigits.length === token.replace(/[^a-z0-9]/g, '').length) {
      digits += embeddedDigits;
      pendingRepeat = 1;
    } else {
      pendingRepeat = 1;
    }
  }

  return digits;
}

export function extractSpokenPhone(transcript) {
  const rawDigits = extractDigitsFromSpeech(transcript);
  if (!rawDigits) {
    return { valid: false, phone: '', rawDigits: '', reason: 'no_digits' };
  }
  const normalized = normalizeIndianPhone(rawDigits);
  if (!/^[0-9]{10}$/.test(normalized)) {
    return {
      valid: false,
      phone: normalized,
      rawDigits,
      reason: normalized.length < 10 ? 'too_short' : 'too_long',
    };
  }
  if (/^([0-9])\1{9}$/.test(normalized)) {
    return { valid: false, phone: normalized, rawDigits, reason: 'repeated_digits' };
  }
  return { valid: true, phone: normalized, rawDigits, reason: 'ok' };
}

export function extractSpokenOtp(transcript) {
  const cleaned = cleanTranscript(transcript)
    .toLowerCase()
    .replace(/^(my otp is|the otp is|otp is|code is|verification code is|otp|code)\s+/i, '');
  const rawDigits = extractDigitsFromSpeech(cleaned);
  if (rawDigits.length === 6) {
    return { valid: true, otp: rawDigits };
  }
  if (rawDigits.length > 6) {
    return { valid: false, otp: rawDigits.slice(0, 6), rawDigits, reason: 'too_long' };
  }
  return { valid: false, otp: rawDigits, rawDigits, reason: rawDigits ? 'incomplete' : 'no_digits' };
}

export function extractSpokenName(transcript, { allowBare = false } = {}) {
  const text = cleanTranscript(transcript).replace(/[.!?,]+$/g, '').trim();
  if (!text) return null;

  const prefixMatch = text.match(/^(?:my\s+name\s+is|i\s+am|i'm|im|this\s+is|name\s+is|call\s+me)\s+(.+)$/i);
  let candidate = prefixMatch ? prefixMatch[1].trim() : (allowBare ? text : '');
  if (!candidate) return null;

  // Reject if customer accidentally spoke mostly numbers instead of a name
  const digitCount = (candidate.match(/[0-9]/g) || []).length;
  if (digitCount >= 3) return null;

  candidate = candidate
    .replace(/\b(please|thank you|thanks)\b/gi, ' ')
    .replace(/[^a-zA-Z\s'.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (candidate.length < 2) return null;
  if (NON_NAME_COMMANDS.has(candidate.toLowerCase())) return null;

  // Title-case each name word cleanly while preserving short hyphens/apostrophes
  return candidate
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function detectNavigationOrControlCommand(lower) {
  if (/^(?:go\s+to\s+login|back\s+to\s+login|switch\s+to\s+login|open\s+login)$/i.test(lower)) {
    return { type: 'GO_TO_LOGIN' };
  }
  if (/^(?:go\s+to\s+registr(?:ation|y)|go\s+to\s+register|switch\s+to\s+registr(?:ation|y)|switch\s+to\s+register|open\s+register|create\s+(?:an\s+)?account|sign\s*up)$/i.test(lower)) {
    return { type: 'GO_TO_REGISTER' };
  }
  if (/\b(correct|change|edit|update|fix|modify|re-?enter)\s+(?:my\s+)?(customer\s+)?name\b/i.test(lower) || /^(?:wrong\s+name|change\s+name|edit\s+name|correct\s+name)$/i.test(lower)) {
    return { type: 'CORRECT_NAME' };
  }
  if (/\b(correct|change|edit|update|fix|modify|re-?enter)\s+(?:my\s+)?(?:phone\s*number|mobile\s*number|phone|number)\b/i.test(lower) || /^(?:wrong\s+(?:phone|number)|change\s+(?:phone|number))$/i.test(lower)) {
    return { type: 'CORRECT_PHONE' };
  }
  if (/^(?:go\s+back|back|previous(?:\s+step)?)$/i.test(lower)) {
    return { type: 'GO_BACK' };
  }
  if (/^(?:cancel|stop|never\s*mind|abort|clear|start\s+over|reset)$/i.test(lower)) {
    return { type: 'CANCEL' };
  }
  if (/^(?:resend|resend\s+otp|send\s+(?:new\s+|another\s+)?otp|send\s+again)$/i.test(lower)) {
    return { type: 'RESEND_OTP' };
  }
  if (/^(?:submit|continue|proceed|send\s+otp|verify|done)$/i.test(lower)) {
    return { type: 'SUBMIT' };
  }
  return null;
}

/**
 * State-aware parser that routes recognized speech strictly according to the current auth stage.
 * @param {string} transcript Raw speech-to-text output
 * @param {'greeting'|'name'|'phone'|'confirm'|'otp'|'not_found'|'already_registered'} stage Current auth stage
 * @returns {object} Structured command action for LoginScreen / RegisterScreen
 */
export function parseVoiceAuthCommand(transcript, stage = 'greeting') {
  const cleaned = cleanTranscript(transcript);
  if (!cleaned) {
    return { type: 'UNCLEAR', raw: cleaned };
  }
  const lower = cleaned.replace(/[.!?,]+$/g, '').toLowerCase().trim();

  // Always check explicit control/navigation/correction commands first
  const controlCmd = detectNavigationOrControlCommand(lower);
  if (controlCmd) {
    return { ...controlCmd, raw: cleaned };
  }

  // Explicit "login" / "register" intents
  const isLoginIntent = /^(?:log\s*in|sign\s*in|existing\s+customer|i\s+want\s+to\s+log\s*in|please\s+log\s*in)$/i.test(lower) || /\b(?:want\s+to|like\s+to)\s+log\s*in\b/i.test(lower);
  const isRegisterIntent = /^(?:register|sign\s*up|new\s+customer|i\s+want\s+to\s+register|please\s+register|create\s+account)$/i.test(lower) || /\b(?:want\s+to|like\s+to)\s+(?:register|create\s+an?\s+account)\b/i.test(lower);

  if (isLoginIntent) return { type: 'LOGIN_INTENT', raw: cleaned };
  if (isRegisterIntent) return { type: 'REGISTER_INTENT', raw: cleaned };

  const isYes = /^(?:yes|yeah|yep|yup|correct|that'?s\s+correct|right|that'?s\s+right|looks\s+good|sounds\s+good|ok|okay|confirm|sure)$/i.test(lower);
  const isNo = /^(?:no|nope|nah|incorrect|wrong|not\s+correct|not\s+right)$/i.test(lower);

  // Explicit "My phone number is ..." or "My name is ..." inline utterances
  const hasExplicitPhonePhrase = /\b(?:my\s+)?(?:phone|mobile)\s*(?:number\s*)?(?:is|:)/i.test(lower);
  const hasExplicitNamePhrase = /^(?:my\s+name\s+is|i\s+am|i'm|im|this\s+is|name\s+is)\b/i.test(lower);

  if (stage === 'greeting') {
    if (hasExplicitPhonePhrase || extractDigitsFromSpeech(lower).length >= 6) {
      return {
        type: 'OUT_OF_STAGE',
        raw: cleaned,
        message: 'Please tell me if you would like to log in or register before giving your details.',
      };
    }
    if (hasExplicitNamePhrase) {
      const name = extractSpokenName(cleaned, { allowBare: false });
      if (name) return { type: 'NAME_CAPTURED', name, raw: cleaned };
    }
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  if (stage === 'name') {
    if (hasExplicitPhonePhrase) {
      return {
        type: 'OUT_OF_STAGE',
        raw: cleaned,
        message: 'Please tell me your customer name first, then I will ask for your phone number.',
      };
    }
    if (isYes || isNo) {
      return { type: 'UNCLEAR', stage, raw: cleaned };
    }
    const name = extractSpokenName(cleaned, { allowBare: true });
    if (name) {
      return { type: 'NAME_CAPTURED', name, raw: cleaned };
    }
    const digits = extractDigitsFromSpeech(cleaned);
    if (digits.length >= 3) {
      return {
        type: 'OUT_OF_STAGE',
        raw: cleaned,
        message: 'That sounded like numbers. Please tell me your full name.',
      };
    }
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  if (stage === 'phone') {
    if (hasExplicitNamePhrase) {
      const correctedName = extractSpokenName(cleaned, { allowBare: false });
      if (correctedName) {
        return { type: 'NAME_CAPTURED', name: correctedName, inlineCorrection: true, raw: cleaned };
      }
    }
    const phoneRes = extractSpokenPhone(cleaned);
    if (phoneRes.valid) {
      return {
        type: 'PHONE_CAPTURED',
        phone: phoneRes.phone,
        formatted: formatPhoneDisplay(phoneRes.phone),
        raw: cleaned,
      };
    }
    if (phoneRes.rawDigits) {
      return {
        type: 'INVALID_PHONE',
        reason: phoneRes.reason,
        partialDigits: phoneRes.rawDigits,
        raw: cleaned,
      };
    }
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  if (stage === 'confirm') {
    if (isYes) return { type: 'CONFIRM_YES', raw: cleaned };
    if (isNo) return { type: 'CONFIRM_NO', raw: cleaned };

    if (hasExplicitNamePhrase) {
      const name = extractSpokenName(cleaned, { allowBare: false });
      if (name) return { type: 'NAME_CAPTURED', name, inlineCorrection: true, raw: cleaned };
    }
    if (hasExplicitPhonePhrase || extractDigitsFromSpeech(cleaned).length >= 7) {
      const phoneRes = extractSpokenPhone(cleaned);
      if (phoneRes.valid) {
        return {
          type: 'PHONE_CAPTURED',
          phone: phoneRes.phone,
          formatted: formatPhoneDisplay(phoneRes.phone),
          inlineCorrection: true,
          raw: cleaned,
        };
      }
      if (phoneRes.rawDigits) {
        return {
          type: 'INVALID_PHONE',
          reason: phoneRes.reason,
          partialDigits: phoneRes.rawDigits,
          raw: cleaned,
        };
      }
    }
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  if (stage === 'otp') {
    const otpRes = extractSpokenOtp(cleaned);
    if (otpRes.valid) {
      return { type: 'OTP_CAPTURED', otp: otpRes.otp, raw: cleaned };
    }
    if (otpRes.rawDigits) {
      return { type: 'INVALID_OTP', partialDigits: otpRes.rawDigits, reason: otpRes.reason, raw: cleaned };
    }
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  if (stage === 'not_found') {
    if (isYes) return { type: 'REGISTER_INTENT', raw: cleaned };
    if (isNo) return { type: 'GO_BACK', raw: cleaned };
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  if (stage === 'already_registered') {
    if (isYes) return { type: 'LOGIN_INTENT', raw: cleaned };
    if (isNo) return { type: 'GO_BACK', raw: cleaned };
    return { type: 'UNCLEAR', stage, raw: cleaned };
  }

  return { type: 'UNCLEAR', stage, raw: cleaned };
}
