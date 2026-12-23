// Simple REST client for talking to the Node backend from React Native.
//
// This is how the frontend triggers the full 3-layer pipeline:
//   React Native → Backend (/api/chat) → ADK (/adk/chat) → Backend tools → DB
//
// For v1 we only need a single function: sendChatMessage.

import { Platform } from 'react-native';

// Configure backend URL via env var so deployments don't hardcode localhost.
//
// Expo convention:
// - Use EXPO_PUBLIC_* variables and they will be available in JS at build time.
// - Example: EXPO_PUBLIC_BACKEND_URL=https://my-backend.azurewebsites.net
//
// Local defaults:
// - Android emulator reaches host localhost via 10.0.2.2
// - iOS simulator / web dev: http://localhost:3000
// Web-only runtime injection (e.g., Nginx serving /env.js)
// IMPORTANT: prefer runtime value on web so Azure App Service App Settings can change it
// without rebuilding the image.
const RUNTIME_BACKEND_URL =
  typeof window !== 'undefined' && window.__ENV
    ? window.__ENV.EXPO_PUBLIC_BACKEND_URL
    : undefined;
const ENV_BACKEND_URL = RUNTIME_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL;
const DEFAULT_LOCAL_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
const BASE_URL = (ENV_BACKEND_URL || DEFAULT_LOCAL_URL).replace(/\/+$/, '');

export async function sendChatMessage(message, userId = 1, token = null, language = 'en') {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/chat', BASE_URL).toString(), {
    method: 'POST',
    headers,
    // `language` is the short i18n code (en/ta/te/kn); the ADK agent replies in this language.
    body: JSON.stringify({ message, language }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `Backend error (${response.status}): ${text || 'Unable to reach chat API'}`
    );
  }

  return response.json(); // expected shape: { reply: string, state: {...} }
}

// Upload recorded audio to backend STT.
// Endpoint: POST /api/speech/stt
// multipart/form-data:
// - audio: file
// - language: optional (en-IN, ko-KR, ...)
export async function transcribeSpeech({ uri, language = 'en-IN', userId = 1, token = null }) {
  if (!uri) {
    throw new Error('Missing audio uri');
  }

  const filename = uri.split('/').pop() || 'speech.aac';
  const ext = (filename.split('.').pop() || '').toLowerCase();

  let type = 'application/octet-stream';
  if (ext === 'wav' || ext === 'wave') type = 'audio/wav';
  else if (ext === 'aac') type = 'audio/aac';
  else if (ext === 'mp3') type = 'audio/mpeg';
  else if (ext === 'm4a' || ext === 'mp4') type = 'audio/mp4';

  const form = new FormData();
  form.append('language', language);
  form.append('audio', { uri, name: filename, type });

  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/speech/stt', BASE_URL).toString(), {
    method: 'POST',
    headers,
    body: form,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `STT error (${response.status}): ${text || 'Unable to reach speech STT API'}`
    );
  }

  return response.json(); // expected shape: { text: string }
}

// Fetch user accounts.
// Endpoint: GET /api/accounts
export async function getUserAccounts(userId = 1, token = null) {
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/accounts', BASE_URL).toString(), { headers });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `Accounts error (${response.status}): ${text || 'Unable to fetch accounts'}`
    );
  }

  return response.json(); // expected shape: { accounts: [...] }
}

// Fetch recent transactions for an account.
// Endpoint: GET /api/transactions?accountId=<id>&limit=<N>
export async function getRecentTransactionsForAccount(accountId, userId = 1, token = null, limit = 5) {
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const url = new URL('/api/transactions', BASE_URL);
  url.search = new URLSearchParams({
    accountId: String(accountId),
    limit: String(limit)
  }).toString();
  const response = await fetch(url.toString(), { headers });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `Transactions error (${response.status}): ${text || 'Unable to fetch transactions'}`
    );
  }

  return response.json(); // expected shape: { accountId, transactions: [...] }
}

// Submit a new loan application.
// Endpoint: POST /api/loans/apply
// multipart/form-data:
// - data: stringified JSON of all loan parameters
// - files: individual fields for each uploaded document
export async function applyForLoan(formDataPayload, files, userId = 1, token = null) {
  const form = new FormData();
  form.append('data', JSON.stringify(formDataPayload));

  if (files && Array.isArray(files)) {
    files.forEach(f => {
      if (Platform.OS === 'web' && f.fileObj) {
        form.append(f.fieldname, f.fileObj);
      } else {
        form.append(f.fieldname, {
          uri: f.uri,
          name: f.name || `${f.fieldname}.png`,
          type: f.type || 'image/png'
        });
      }
    });
  }

  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/loans/apply', BASE_URL).toString(), {
    method: 'POST',
    headers,
    body: form,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `Loan application error (${response.status}): ${text || 'Unable to submit loan application'}`
    );
  }

  return response.json();
}


// Pay utility bill (Electricity)
// Endpoint: POST /api/pay-bill
export async function payUtilityBill({ accountId, billerName, consumerId, amount }, userId = 1, token = null) {
  const headers = {
    'Content-Type': 'application/json',
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/pay-bill', BASE_URL).toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({ accountId, billerName, consumerId, amount }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    try {
      const parsed = JSON.parse(text);
      if (parsed.error) throw new Error(parsed.error);
    } catch (e) {
      if (e.message && e.message !== 'Unexpected token < in JSON at position 0') {
        throw e;
      }
    }
    throw new Error(
      `Bill payment error (${response.status}): ${text || 'Unable to pay utility bill'}`
    );
  }

  return response.json();
}


// Fetch real-time utility bill detail
// Endpoint: GET /api/bills/:billerName/:consumerId
export async function fetchUtilityBill(billerName, consumerId, userId = 1, token = null) {
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const path = ['/api/bills', encodeURIComponent(billerName), encodeURIComponent(consumerId)].join('/');
  const response = await fetch(new URL(path, BASE_URL).toString(), {
    headers,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Failed to fetch real-time bill data: ${text}`);
  }

  return response.json();
}


// Send money via UPI ID — called by ChatScreen after PIN confirmation.
// Endpoint: POST /api/send-money
export async function sendMoneyViaUPI({ fromAccountId, toUserPhoneOrName, amount }, userId = 1, token = null) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/send-money', BASE_URL).toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({ fromAccountId, toUserPhoneOrName, amount }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    try {
      const parsed = JSON.parse(text);
      if (parsed.error) throw new Error(parsed.error);
    } catch (e) {
      if (e.message && !e.message.startsWith('Unexpected token')) throw e;
    }
    throw new Error(`Transfer error (${response.status}): ${text || 'Unable to complete UPI transfer'}`);
  }

  return response.json();
}


// Pay utility/mobile bill — called by ChatScreen after PIN confirmation.
// Endpoint: POST /api/pay-bill
export async function payBillViaChat({ accountId, billerName, consumerId, amount }, userId = 1, token = null) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    headers['x-demo-user'] = String(userId);
  }

  const response = await fetch(new URL('/api/pay-bill', BASE_URL).toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({ accountId, billerName, consumerId, amount }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    try {
      const parsed = JSON.parse(text);
      if (parsed.error) throw new Error(parsed.error);
    } catch (e) {
      if (e.message && !e.message.startsWith('Unexpected token')) throw e;
    }
    throw new Error(`Bill payment error (${response.status}): ${text || 'Unable to pay bill'}`);
  }

  return response.json();
}


export async function verifyAppSignature(signatureHash) {
  const response = await fetch(new URL('/api/verify-signature', BASE_URL).toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ signatureHash })
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    try {
      const parsed = JSON.parse(text);
      if (parsed.error) throw new Error(parsed.error);
    } catch (e) {
      if (e.message && !e.message.startsWith('Unexpected token')) throw e;
    }
    throw new Error(`Signature verification error (${response.status}): ${text || 'Invalid signature'}`);
  }

  return response.json();
}

function buildAuthHeaders(userId = 1, token = null, includeJson = false) {
  const headers = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  else headers['x-demo-user'] = String(userId);
  return headers;
}

async function handleApiResponse(response, fallbackMsg) {
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    try {
      const parsed = JSON.parse(text);
      if (parsed.error) {
        const err = new Error(parsed.error);
        err.code = parsed.code;
        err.status = response.status;
        err.data = parsed;
        throw err;
      }
    } catch (e) {
      if (e.status || (e.message && !e.message.startsWith('Unexpected token'))) throw e;
    }
    throw new Error(`${fallbackMsg} (${response.status}): ${text || 'Request failed'}`);
  }
  return response.json();
}

export async function createDummyBankAccount(
  { accountType = 'Savings', allowMultiple = false, initialBalance = 50000 } = {},
  userId = 1,
  token = null
) {
  const response = await fetch(new URL('/api/accounts/dummy/create', BASE_URL).toString(), {
    method: 'POST',
    headers: buildAuthHeaders(userId, token, true),
    body: JSON.stringify({ accountType, allowMultiple, initialBalance }),
  });
  return handleApiResponse(response, 'Create dummy account error');
}

export async function getLinkedBankAccounts(userId = 1, token = null) {
  const response = await fetch(new URL('/api/accounts/linked', BASE_URL).toString(), {
    headers: buildAuthHeaders(userId, token),
  });
  return handleApiResponse(response, 'Linked accounts error');
}

export async function getBeneficiariesList(userId = 1, token = null, search = '') {
  const url = new URL('/api/beneficiaries', BASE_URL);
  if (search) url.search = new URLSearchParams({ search }).toString();
  const response = await fetch(url.toString(), {
    headers: buildAuthHeaders(userId, token),
  });
  return handleApiResponse(response, 'Beneficiaries error');
}

export async function addDummyBeneficiary(
  { name, accountNumber = '', bankName = 'Finny Demo Bank', ifscCode = 'FINY0001234' },
  userId = 1,
  token = null
) {
  const response = await fetch(new URL('/api/beneficiaries', BASE_URL).toString(), {
    method: 'POST',
    headers: buildAuthHeaders(userId, token, true),
    body: JSON.stringify({ name, accountNumber, bankName, ifscCode }),
  });
  return handleApiResponse(response, 'Add beneficiary error');
}

export async function executeDummyTransfer(
  { fromAccountId, toRecipient, toBeneficiaryId, amount, idempotencyKey, description },
  userId = 1,
  token = null
) {
  const headers = buildAuthHeaders(userId, token, true);
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch(new URL('/api/transfers', BASE_URL).toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fromAccountId,
      toRecipient,
      toBeneficiaryId,
      amount,
      idempotencyKey,
      description,
      requireAccountSelectionWhenMultiple: true,
    }),
  });
  return handleApiResponse(response, 'Transfer error');
}

export async function getAllCustomerTransactions(
  { accountId = '', beneficiaryName = '', limit = 25 } = {},
  userId = 1,
  token = null
) {
  const url = new URL('/api/transactions', BASE_URL);
  const params = new URLSearchParams({ limit: String(limit) });
  if (accountId) params.set('accountId', String(accountId));
  if (beneficiaryName) params.set('beneficiaryName', String(beneficiaryName));
  url.search = params.toString();
  const response = await fetch(url.toString(), {
    headers: buildAuthHeaders(userId, token),
  });
  return handleApiResponse(response, 'Transactions error');
}



