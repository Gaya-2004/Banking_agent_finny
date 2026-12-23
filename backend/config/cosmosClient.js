const { CosmosClient } = require("@azure/cosmos");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const axios = require("axios");
const path = require("path");

// Load .env
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { encryptField, decryptField } = require("../utils/encryption");

// -------------------------------------------------------------
// Environment Variables & Configuration
// -------------------------------------------------------------
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const ADK_BASE_URL = process.env.ADK_BASE_URL || "http://localhost:8000";
const AZURE_SPEECH_KEY = process.env.AZURE_SPEECH_KEY;
const AZURE_SPEECH_REGION = process.env.AZURE_SPEECH_REGION;

const isProd = process.env.NODE_ENV === "production";

if (!process.env.JWT_SECRET && isProd) {
  throw new Error("CRITICAL SECURITY ERROR: JWT_SECRET environment variable is missing in production!");
}
const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret_key_change_in_production";

// -------------------------------------------------------------
// Initialize Cosmos DB Client
// -------------------------------------------------------------
const endpoint = process.env.AZURE_COSMOS_ENDPOINT;
const key = process.env.AZURE_COSMOS_KEY;

if (!endpoint || !key) {
  console.warn("WARNING: AZURE_COSMOS_ENDPOINT and AZURE_COSMOS_KEY must be set to use Cosmos DB.");
}

const databaseId = process.env.AZURE_COSMOS_DATABASE || "FinnybankDB";
console.log(`Cosmos DB Initialized: Database=${databaseId}`);

const client = endpoint && key ? new CosmosClient({ endpoint, key }) : null;

function getCosmosClient() {
  if (!client) {
    throw new Error("CosmosClient is not initialized. Please check your .env coordinates.");
  }
  return client;
}

function getDatabase() {
  return getCosmosClient().database(databaseId);
}

function getUsersContainer() { return getDatabase().container("users"); }
function getAccountsContainer() { return getDatabase().container("accounts"); }
function getTransactionsContainer() { return getDatabase().container("transactions"); }
function getBudgetsContainer() { return getDatabase().container("budgets"); }
function getLoansContainer() { return getDatabase().container("loans"); }
function getAssetsContainer() { return getDatabase().container("assets"); }
function getUserHistoryContainer() { return getDatabase().container("login_history"); }
function getInvestmentsContainer() { return getDatabase().container("investments"); }
function getAuditLogsContainer() { return getDatabase().container("activity_logs"); }

// New container getters
function getUpiProfilesContainer() { return getDatabase().container("upi_profiles"); }
function getUpiTransactionsContainer() { return getDatabase().container("upi_transactions"); }
function getBeneficiariesContainer() { return getDatabase().container("beneficiaries"); }
function getCardsContainer() { return getDatabase().container("cards"); }
function getLoanApplicationsContainer() { return getDatabase().container("loan_applications"); }
function getLoanDocumentsContainer() { return getDatabase().container("loan_documents"); }
function getInsurancePoliciesContainer() { return getDatabase().container("insurance_policies"); }
function getBillersContainer() { return getDatabase().container("billers"); }
function getUserBillersContainer() { return getDatabase().container("user_billers"); }
function getUserPreferencesContainer() { return getDatabase().container("user_preferences"); }
function getUserSecurityContainer() { return getDatabase().container("user_security"); }
function getKycDocumentsContainer() { return getDatabase().container("kyc_documents"); }
function getLoginHistoryContainer() { return getDatabase().container("login_history"); }
function getActivityLogsContainer() { return getDatabase().container("activity_logs"); }
function getSupportTicketsContainer() { return getDatabase().container("support_tickets"); }
function getMoneyRequestsContainer() { return getDatabase().container("money_requests"); }

let auditLogsContainerInitialized = false;

async function initializeAuditLogsContainer() {
  if (auditLogsContainerInitialized) return;
  try {
    await getDatabase().containers.createIfNotExists({
      id: "activity_logs",
      partitionKey: { paths: ["/userId"] }
    });
    auditLogsContainerInitialized = true;
    console.log("[AUDIT LOG] Container 'activity_logs' initialized successfully.");
  } catch (err) {
    console.error("[AUDIT LOG] Failed to initialize container 'activity_logs':", err);
  }
}

let moneyRequestsContainerInitialized = false;

async function initializeMoneyRequestsContainer() {
  if (moneyRequestsContainerInitialized) return;
  try {
    await getDatabase().containers.createIfNotExists({
      id: "money_requests",
      partitionKey: { paths: ["/userId"] }
    });
    moneyRequestsContainerInitialized = true;
    console.log("[MONEY REQUEST] Container 'money_requests' initialized successfully.");
  } catch (err) {
    console.error("[MONEY REQUEST] Failed to initialize container 'money_requests':", err);
  }
}

// -------------------------------------------------------------
// Database Normalization Helpers
// -------------------------------------------------------------
function mapToUser(raw) {
  return {
    id: raw.id,
    user_id: Number(raw.userId || raw.user_id),
    first_name: raw.personal?.firstName || raw.first_name || "",
    last_name: raw.personal?.lastName || raw.last_name || "",
    email: decryptField(raw.personal?.email || raw.email),
    phone: decryptField(raw.personal?.phone || raw.phone),
    city: raw.address?.city || raw.city || "",
    state: raw.address?.state || raw.state || "",
    kyc_status: raw.kyc?.status || raw.kyc_status || "Pending",
    created_at: raw.createdAt || raw.created_at || "",
    password: raw.auth?.passwordHash || decryptField(raw.password),
    annual_income: raw.employment?.annualIncome !== undefined ? Number(raw.employment.annualIncome) : (raw.financialProfile?.annualIncome || raw.annual_income),
    risk_profile: raw.employment?.riskProfile || raw.financialProfile?.riskProfile || raw.risk_profile,
    avatar_url: raw.avatar_url || raw.documents?.photoUrl || "",
    failed_login_attempts: raw.auth?.failed_login_attempts !== undefined ? Number(raw.auth.failed_login_attempts) : (raw.failed_login_attempts !== undefined ? Number(raw.failed_login_attempts) : 0),
    is_locked: raw.auth?.is_locked !== undefined ? Boolean(raw.auth.is_locked) : (raw.is_locked !== undefined ? Boolean(raw.is_locked) : false),
    electricity_provider: raw.utility_details?.electricity_provider || raw.electricity_provider || "",
    electricity_consumer_id: raw.utility_details?.electricity_consumer_id || raw.electricity_consumer_id || "",
    gas_provider: raw.utility_details?.gas_provider || raw.gas_provider || "",
    gas_consumer_id: raw.utility_details?.gas_consumer_id || raw.gas_consumer_id || "",
  };
}

function mapToAccount(raw) {
  const rawAccountNumber = raw.accountNumber || raw.account_number;
  const decryptedUnmasked = decryptField(rawAccountNumber) || rawAccountNumber || "";
  let displayAccountNumber = decryptedUnmasked;

  // Mask all but last 4 digits when longer than 4 chars
  if (displayAccountNumber && displayAccountNumber.length > 4) {
    displayAccountNumber = "X".repeat(displayAccountNumber.length - 4) + displayAccountNumber.slice(-4);
  }

  const availBalance = Number(
    raw.balance?.available ?? raw.availableBalance ?? raw.account_balance ?? raw.balance ?? 0
  );
  const acctType = raw.accountType || raw.account_type || "savings";
  const acctStatus = raw.accountStatus || raw.status || "Active";

  return {
    id: raw.id,
    accountId: raw.accountId || raw.account_id || raw.id,
    customerId: String(raw.customerId || raw.userId || raw.user_id || ""),
    account_number: displayAccountNumber,
    fullAccountNumber: decryptedUnmasked,
    account_name: raw.account_name || `${raw.bankName || "Finny Demo Bank"} ${acctType}`,
    accountHolderName: raw.accountHolderName || "",
    bankName: raw.bankName || "Finny Demo Bank",
    ifscCode: raw.ifscCode || "FINY0001234",
    user_id: Number(raw.userId || raw.user_id),
    account_type: acctType,
    accountType: acctType,
    currency: raw.balance?.currency || raw.currency || "INR",
    balance: availBalance,
    availableBalance: availBalance,
    created_at: raw.createdAt || raw.created_at || "",
    createdAt: raw.createdAt || raw.created_at || "",
    updatedAt: raw.updatedAt || raw.createdAt || raw.created_at || "",
    status: acctStatus,
    accountStatus: acctStatus,
    isSimulated: raw.isSimulated !== undefined ? Boolean(raw.isSimulated) : true,
  };
}

// -------------------------------------------------------------
// Database Operations
// -------------------------------------------------------------
async function getUserById(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await getUsersContainer().items.query(querySpec).fetchAll();
  return resources.length > 0 ? mapToUser(resources[0]) : undefined;
}

async function getAllUsers() {
  const { resources } = await getUsersContainer().items.query("SELECT TOP 100 * FROM c").fetchAll();
  return resources.map(mapToUser);
}

async function getAccountsByUser(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await getAccountsContainer().items.query(querySpec).fetchAll();
  return resources.map(mapToAccount);
}

async function getLoansByUser(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  try {
    const { resources } = await getLoansContainer().items.query(querySpec).fetchAll();
    return resources.map(loan => {
      const details = { ...(loan.details || {}) };
      if (details.pan) details.pan = decryptField(details.pan);
      if (details.aadhaar) details.aadhaar = decryptField(details.aadhaar);
      if (details.passport) details.passport = decryptField(details.passport);
      if (details.coApplicantAadhaar) details.coApplicantAadhaar = decryptField(details.coApplicantAadhaar);
      if (details.coApplicantPan) details.coApplicantPan = decryptField(details.coApplicantPan);

      return {
        ...loan,
        accountNumber: decryptField(loan.accountNumber) || loan.accountNumber,
        details
      };
    });
  } catch (e) {
    return [];
  }
}

async function getAssetsByUser(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  try {
    const { resources } = await getAssetsContainer().items.query(querySpec).fetchAll();
    return resources;
  } catch (e) {
    return [];
  }
}

async function getUserHistory(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  try {
    const { resources } = await getUserHistoryContainer().items.query(querySpec).fetchAll();
    return resources;
  } catch (e) {
    console.error("Error fetching user history:", e);
    return [];
  }
}

async function getAccountByIdForUser(userId, accountId) {
  const querySpec = {
    query: `SELECT * FROM c WHERE (c.id = @aid OR c.accountId = @aid OR c.accountNumber = @aid OR c.account_number = @aid) AND (c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr)`,
    parameters: [
      { name: "@aid", value: accountId },
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await getAccountsContainer().items.query(querySpec).fetchAll();
  return resources.length > 0 ? mapToAccount(resources[0]) : undefined;
}

async function getTransactionsForAccount(userId, accountIds, limit) {
  const ids = Array.isArray(accountIds) ? accountIds : [accountIds];
  const limitQuery = limit ? `TOP @limit` : "";
  const idPlaceholders = ids.map((_, i) => `@aid${i}`).join(", ");
  
  const querySpec = {
    query: `SELECT ${limitQuery} * FROM c WHERE (c.accountId IN (${idPlaceholders}) OR c.account_id IN (${idPlaceholders}) OR c.id IN (${idPlaceholders})) AND (c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr) ORDER BY c.timestamp DESC`,
    parameters: [
      ...ids.map((id, i) => ({ name: `@aid${i}`, value: id })),
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  if (limit) {
    querySpec.parameters.push({ name: "@limit", value: limit });
  }

  try {
    const { resources } = await getTransactionsContainer().items.query(querySpec).fetchAll();
    return resources.map((raw) => {
      const merchantName = decryptField(raw.merchant?.name);
      const note = decryptField(raw.metadata?.note);
      let description = merchantName;
      if (note) description += ` - ${note}`;
      if (!description) description = raw.description || raw.category || "";

      return {
        id: raw.id,
        transactionId: raw.transactionId || raw.id,
        customerId: String(raw.customerId || raw.userId || raw.user_id || ""),
        accountId: raw.accountId || raw.account_id,
        senderAccountId: raw.senderAccountId || raw.accountId || raw.account_id,
        receiverAccountId: raw.receiverAccountId || "",
        receiverName: raw.receiverName || "",
        type: raw.type,
        transactionType: raw.transactionType || (raw.type === "credit" ? "Money Received" : "Money Transfer"),
        amount: Math.abs(Number(raw.amount)),
        currency: raw.currency || "INR",
        transactionStatus: raw.transactionStatus || raw.status || "Successful",
        status: raw.transactionStatus || raw.status || "Successful",
        transactionReference: raw.transactionReference || raw.id,
        description: raw.description || description,
        timestamp: raw.timestamp || raw.createdAt,
        createdAt: raw.createdAt || raw.timestamp,
        category: raw.category || raw.merchant?.category || "Other",
        isSimulated: raw.isSimulated !== undefined ? Boolean(raw.isSimulated) : true
      };
    });
  } catch (e) {
    console.warn("Transactions container query failed.", e);
    return [];
  }
}

async function performInternalTransfer(params) {
  const { userId, fromAccountId, toAccountId, amount } = params;

  const fromRaw = await getAccountsContainer().items.query({
    query: `SELECT * FROM c WHERE (c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr)
            AND (c.id = @aid OR c.accountNumber = @aid OR c.account_number = @aid)`,
    parameters: [
      { name: "@uid", value: userId }, { name: "@uidStr", value: userId.toString() },
      { name: "@aid", value: fromAccountId }
    ]
  }).fetchAll();

  const toRaw = await getAccountsContainer().items.query({
    query: `SELECT * FROM c WHERE (c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr)
            AND (c.id = @aid OR c.accountNumber = @aid OR c.account_number = @aid)`,
    parameters: [
      { name: "@uid", value: userId }, { name: "@uidStr", value: userId.toString() },
      { name: "@aid", value: toAccountId }
    ]
  }).fetchAll();

  if (!fromRaw.resources.length || !toRaw.resources.length) {
    throw new Error("Accounts must belong to the same demo user.");
  }

  const fromDoc = fromRaw.resources[0];
  const toDoc = toRaw.resources[0];

  const fromBalance = Number(fromDoc.balance?.available || fromDoc.account_balance || 0);
  const toBalance = Number(toDoc.balance?.available || toDoc.account_balance || 0);

  if (fromBalance < amount) {
    throw new Error("Insufficient funds in source account.");
  }

  if (fromDoc.balance?.available !== undefined) {
    fromDoc.balance.available = fromBalance - amount;
  } else {
    fromDoc.account_balance = String(fromBalance - amount);
  }

  if (toDoc.balance?.available !== undefined) {
    toDoc.balance.available = toBalance + amount;
  } else {
    toDoc.account_balance = String(toBalance + amount);
  }

  await getAccountsContainer().items.upsert(fromDoc);
  await getAccountsContainer().items.upsert(toDoc);

  return { from: mapToAccount(fromDoc), to: mapToAccount(toDoc) };
}

async function getInvestmentsByUser(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  try {
    const { resources } = await getInvestmentsContainer().items.query(querySpec).fetchAll();
    return resources;
  } catch (e) {
    console.error("Error fetching investments:", e);
    return [];
  }
}

// Smart decryptor for card sensitive fields.
// Validates that the decrypted value looks like real card data before using it.
function smartDecryptCardField(value, fieldType) {
  if (!value || typeof value !== 'string') return value || '';

  // If already looks like plaintext (no base64 padding, correct length), return it
  if (fieldType === 'cardNumber' && /^[0-9]{12,19}$/.test(value.replace(/\s/g, ''))) return value;
  if (fieldType === 'cvv' && /^[0-9]{3,4}$/.test(value)) return value;
  if (fieldType === 'expiry' && /^[0-9]{2}\/[0-9]{2,4}$/.test(value)) return value;

  // Try AES decryption first
  const aesResult = decryptField(value);

  // Validate AES result looks like real data
  if (fieldType === 'cardNumber' && /^[0-9]{12,19}$/.test(aesResult.replace(/\s/g, ''))) return aesResult;
  if (fieldType === 'cvv' && /^[0-9]{3,4}$/.test(aesResult)) return aesResult;
  if (fieldType === 'expiry' && /^[0-9]{2}\/[0-9]{2,4}$/.test(aesResult)) return aesResult;

  // Return whatever the AES attempt gave us (better than raw ciphertext)
  return aesResult || value;
}

async function getCardsByUser(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  try {
    const { resources } = await getCardsContainer().items.query(querySpec).fetchAll();
    const accounts = await getAccountsByUser(userId);
    return resources.map(card => {
      const cardData = {
        ...card,
        cardNumber: smartDecryptCardField(card.cardNumber, 'cardNumber'),
        cvv: smartDecryptCardField(card.cvv, 'cvv'),
        expiry: smartDecryptCardField(card.expiry, 'expiry'),
      };

      if (cardData.linkedAccountId) {
        const linkedAccountDoc = accounts.find(
          acc => acc.accountId === cardData.linkedAccountId || acc.id === cardData.linkedAccountId
        );
        if (linkedAccountDoc) {
          cardData.balance = linkedAccountDoc.balance;
          cardData.availableBalance = linkedAccountDoc.balance;
          if (!cardData.linkedAccount) {
            const displayType = linkedAccountDoc.account_type
              ? (linkedAccountDoc.account_type.charAt(0).toUpperCase() + linkedAccountDoc.account_type.slice(1))
              : 'Savings';
            cardData.linkedAccount = `${displayType} - ${linkedAccountDoc.account_number}`;
          }
        }
      }
      return cardData;
    });
  } catch (e) {
    console.error("Error fetching cards:", e);
    return [];
  }
}

async function updateCardControlsInCosmos(userId, cardId, controls) {
  const container = getCardsContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE c.id = @cid AND (c.userId = @uidStr OR c.user_id = @uid)",
    parameters: [
      { name: "@cid", value: cardId },
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) {
    throw new Error("Card not found.");
  }
  const cardDoc = resources[0];
  cardDoc.controls = {
    ...cardDoc.controls,
    ...controls
  };
  await container.items.upsert(cardDoc);
  return {
    ...cardDoc,
    cardNumber: smartDecryptCardField(cardDoc.cardNumber, 'cardNumber'),
    cvv: smartDecryptCardField(cardDoc.cvv, 'cvv'),
    expiry: smartDecryptCardField(cardDoc.expiry, 'expiry'),
  };
}

async function setCardPrimaryInCosmos(userId, cardId) {
  const container = getCardsContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources: cards } = await container.items.query(querySpec).fetchAll();
  
  let updatedCard = null;
  for (const card of cards) {
    const isTarget = card.id === cardId;
    card.isPrimary = isTarget;
    await container.items.upsert(card);
    if (isTarget) {
      updatedCard = card;
    }
  }
  
  if (!updatedCard) {
    throw new Error("Card not found.");
  }
  
  return {
    ...updatedCard,
    cardNumber: smartDecryptCardField(updatedCard.cardNumber, 'cardNumber'),
    cvv: smartDecryptCardField(updatedCard.cvv, 'cvv'),
    expiry: smartDecryptCardField(updatedCard.expiry, 'expiry'),
  };
}

async function searchUsersInDbByName(name) {
  const lowerName = name.toLowerCase().trim();
  const querySpec = {
    query: `SELECT * FROM c WHERE 
            (IS_DEFINED(c.personal.firstName) AND CONTAINS(LOWER(c.personal.firstName), @name)) OR 
            (IS_DEFINED(c.personal.lastName) AND CONTAINS(LOWER(c.personal.lastName), @name)) OR 
            (IS_DEFINED(c.personal.firstName) AND IS_DEFINED(c.personal.lastName) AND CONTAINS(LOWER(CONCAT(c.personal.firstName, " ", c.personal.lastName)), @name))`,
    parameters: [
      { name: "@name", value: lowerName }
    ]
  };
  const { resources } = await getUsersContainer().items.query(querySpec).fetchAll();
  return resources.map(mapToUser);
}

async function checkEmailRegisteredInDb(email) {
  const encryptedEmail = encryptField(email.toLowerCase().trim());
  const querySpec = {
    query: "SELECT VALUE COUNT(1) FROM c WHERE c.personal.email = @email",
    parameters: [
      { name: "@email", value: encryptedEmail }
    ]
  };
  const { resources } = await getUsersContainer().items.query(querySpec).fetchAll();
  return resources.length > 0 && resources[0] > 0;
}

async function createLoanInDb(loanDoc) {
  return await getLoansContainer().items.create(loanDoc);
}

async function createLoanApplicationInDb(applicationDoc) {
  return await getLoanApplicationsContainer().items.create(applicationDoc);
}

async function createLoanDocumentInDb(docDoc) {
  return await getLoanDocumentsContainer().items.create(docDoc);
}

async function getLoanApplicationsByUser(userId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  try {
    const { resources } = await getLoanApplicationsContainer().items.query(querySpec).fetchAll();
    return resources.map(app => {
      const details = { ...(app.details || {}) };
      if (details.pan) details.pan = decryptField(details.pan);
      if (details.aadhaar) details.aadhaar = decryptField(details.aadhaar);
      if (details.passport) details.passport = decryptField(details.passport);
      if (details.coApplicantAadhaar) details.coApplicantAadhaar = decryptField(details.coApplicantAadhaar);
      if (details.coApplicantPan) details.coApplicantPan = decryptField(details.coApplicantPan);

      return {
        ...app,
        details
      };
    });
  } catch (e) {
    return [];
  }
}

async function getLoanDocumentsByApplication(applicationId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE c.applicationId = @aid",
    parameters: [
      { name: "@aid", value: applicationId }
    ]
  };
  try {
    const { resources } = await getLoanDocumentsContainer().items.query(querySpec).fetchAll();
    return resources;
  } catch (e) {
    return [];
  }
}

async function getLoanApplicationById(userId, applicationId) {
  const querySpec = {
    query: "SELECT * FROM c WHERE (c.id = @aid OR c.applicationId = @aid) AND (c.userId = @uidStr OR c.user_id = @uid)",
    parameters: [
      { name: "@aid", value: applicationId },
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await getLoanApplicationsContainer().items.query(querySpec).fetchAll();
  if (resources.length === 0) return undefined;
  const app = resources[0];
  const details = { ...(app.details || {}) };
  if (details.pan) details.pan = decryptField(details.pan);
  if (details.aadhaar) details.aadhaar = decryptField(details.aadhaar);
  if (details.passport) details.passport = decryptField(details.passport);
  if (details.coApplicantAadhaar) details.coApplicantAadhaar = decryptField(details.coApplicantAadhaar);
  if (details.coApplicantPan) details.coApplicantPan = decryptField(details.coApplicantPan);

  return {
    ...app,
    details
  };
}

async function updateLoanApplicationStatus(userId, applicationId, status) {
  const container = getLoanApplicationsContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE (c.id = @aid OR c.applicationId = @aid) AND (c.userId = @uidStr OR c.user_id = @uid)",
    parameters: [
      { name: "@aid", value: applicationId },
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) throw new Error("Application not found.");
  const appDoc = resources[0];
  appDoc.status = status;
  appDoc.updatedAt = new Date().toISOString();
  await container.items.upsert(appDoc);
  return appDoc;
}

// -------------------------------------------------------------
// Enriched Service Functions (moved from bankingService.ts)
// -------------------------------------------------------------
async function enrichUserWithLoansAndBalance(user, userId) {
  const loans = await getLoansByUser(userId);
  if (loans && loans.length > 0) {
    const activeLoan = loans.find((l) => l.status?.toLowerCase() === 'active') || loans[0];
    user.loans = "yes";
    user.type_of_loan = activeLoan.type;
    user.loan_expiry_date = activeLoan.tenure?.endDate;
    user.rate_of_interest_for_loans = activeLoan.interestRate;
    user.loan_account_number = activeLoan.accountNumber;
    user.all_loans = loans;
  } else {
    user.loans = "no";
    user.all_loans = [];
  }

  const accounts = await getAccountsByUser(userId);
  const totalBalance = accounts.reduce((sum, acct) => sum + (acct.balance || 0), 0);
  user.account_balance = totalBalance;

  const assets = await getAssetsByUser(userId);
  user.assets = assets || [];

  return user;
}

async function getUserInfoForUser(userId) {
  const user = await getUserById(userId);
  if (!user) {
    throw new Error("User not found.");
  }
  return await enrichUserWithLoansAndBalance(user, userId);
}

async function verifyUserPassword(userId, password) {
  const user = await getUserById(userId);
  if (!user) {
    throw new Error("User not found.");
  }

  if (user.is_locked) {
    throw new Error("Account is locked. Please verify your identity to unlock your account.");
  }

  if (!user.password) {
    throw new Error("Invalid password.");
  }

  let isMatch = false;
  if (user.password.startsWith("$2a$") || user.password.startsWith("$2b$")) {
    isMatch = await bcrypt.compare(password, user.password);
  } else {
    isMatch = (user.password === password);
  }

  if (!isMatch) {
    const newlyLocked = await incrementFailedAttempts(userId);
    if (newlyLocked) {
      throw new Error("Account is locked. Please verify your identity to unlock your account.");
    }
    throw new Error("Invalid password.");
  }

  await resetFailedAttempts(userId);
  return await enrichUserWithLoansAndBalance(user, userId);
}

async function searchUsersByName(query) {
  return await searchUsersInDbByName(query);
}

async function listAccountsForUser(userId) {
  return await getAccountsByUser(userId);
}

async function getAccountBalanceForUser(userId, accountId) {
  const account = await getAccountByIdForUser(userId, accountId);
  if (!account) {
    throw new Error("Account not found for this user.");
  }
  return account;
}

async function getRecentTransactionsForAccount(userId, accountId, limit) {
  const account = await getAccountByIdForUser(userId, accountId);
  if (!account) {
    throw new Error("Account not found for this user.");
  }
  return await getTransactionsForAccount(userId, [account.id, account.accountId], limit);
}

async function transferBetweenOwnAccounts(params) {
  const { userId, fromAccountId, toAccountId, amount } = params;

  if (amount <= 0) {
    throw new Error("Transfer amount must be greater than zero.");
  }

  const { from, to } = await performInternalTransfer({
    userId,
    fromAccountId,
    toAccountId,
    amount
  });

  return { from, to };
}

async function getUserHistoryForUser(userId) {
  return await getUserHistory(userId);
}

const MUTUAL_FUND_CODES = {
  "sbi bluechip fund": 119598,
  "axis long term equity fund": 120503,
  "hdfc top 100 fund": 119018,
  "kotak emerging equity fund": 119775,
  "icici prudential technology fund": 120594,
  "nippon india small cap fund": 118778,
  "bandhan small cap fund": 147946,
  "motilal oswal midcap fund": 127042
};

const NAV_CACHE = {};
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

async function getInvestmentsForUser(userId) {
  const investments = await getInvestmentsByUser(userId);
  const enriched = [];

  for (const inv of investments) {
    if (inv.type !== "mutual_fund") {
      enriched.push(inv);
      continue;
    }

    const invested = inv.investment?.invested || 0;
    const units = inv.investment?.units || (invested / 100);

    if (inv.investment && inv.investment.current === undefined) {
      inv.investment.current = invested;
    }
    if (!inv.performance) {
      inv.performance = {
        profitLoss: 0,
        percentage: 0,
        trend: "up"
      };
    }

    if (enriched.filter(x => x.type === "mutual_fund").length > 0) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }

    try {
      let schemeCode;
      const normName = (inv.name || "").toLowerCase().trim();

      if (MUTUAL_FUND_CODES[normName] !== undefined) {
        schemeCode = MUTUAL_FUND_CODES[normName];
      } else {
        let searchRes = await axios.get(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(inv.name)}`, { timeout: 10000 });
        let schemes = searchRes.data || [];
        
        if (schemes.length === 0) {
          const cleanName = inv.name.replace(/\s*[Ff]und\s*$/, "").trim();
          if (cleanName !== inv.name) {
            searchRes = await axios.get(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(cleanName)}`, { timeout: 10000 });
            schemes = searchRes.data || [];
          }
        }

        if (schemes.length > 0) {
          const bestMatch = schemes.find((s) =>
            s.schemeName.toLowerCase().includes("direct") &&
            s.schemeName.toLowerCase().includes("growth")
          ) || schemes.find((s) =>
            s.schemeName.toLowerCase().includes("growth")
          ) || schemes[0];
          schemeCode = bestMatch.schemeCode;
        }
      }

      if (schemeCode) {
        let nav;
        const cached = NAV_CACHE[schemeCode];
        const now = Date.now();

        if (cached && (now - cached.timestamp < CACHE_TTL_MS)) {
          nav = cached.nav;
        } else {
          const navRes = await axios.get(`https://api.mfapi.in/mf/${schemeCode}/latest`, { timeout: 10000 });
          const navData = navRes.data?.data?.[0];
          if (navData && navData.nav) {
            const parsedNav = parseFloat(navData.nav);
            if (!isNaN(parsedNav)) {
              nav = parsedNav;
              NAV_CACHE[schemeCode] = {
                nav: parsedNav,
                timestamp: now
              };
            }
          }
        }

        if (nav !== undefined) {
          const current = Math.round(units * nav);
          const profitLoss = current - invested;
          const percentage = Number(((profitLoss / invested) * 100).toFixed(2));

          inv.investment = {
            ...inv.investment,
            current: current
          };
          inv.performance = {
            profitLoss: profitLoss,
            percentage: percentage,
            trend: profitLoss >= 0 ? "up" : "down"
          };

          if (Array.isArray(inv.history) && inv.history.length > 0) {
            inv.history[inv.history.length - 1].value = current;
          }
        }
      }
    } catch (err) {
      console.warn(`Failed to enrich investment ${inv.name} with live NAV:`, err.message);
    }

    enriched.push(inv);
  }

  return enriched;
}

function getDeterministicStockQuote(symbol, basePrice, baseChangePercent) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) {
    seed = (seed << 5) - seed + dateStr.charCodeAt(i) + symbol.charCodeAt(0);
    seed |= 0;
  }
  
  // Minor time fluctuation
  const minutes = now.getMinutes() + now.getHours() * 60;
  const fl = Math.sin(minutes / 10) * 0.2; // -0.2% to +0.2%
  const pct = baseChangePercent + fl;
  
  const price = Math.round(basePrice * (1 + pct / 100) * 100) / 100;
  const change = Math.round((price - (basePrice / (1 + baseChangePercent / 100))) * 100) / 100;
  
  const sparkPoints = [];
  const startPrice = basePrice * 0.98;
  for (let i = 0; i < 7; i++) {
    const noise = Math.sin(seed + i) * 15;
    const pointVal = startPrice + (price - startPrice) * (i / 6) + noise;
    sparkPoints.push(Number(pointVal.toFixed(2)));
  }
  
  return {
    price,
    changePercent: Number(pct.toFixed(2)),
    tone: pct >= 0 ? "up" : "down",
    sparkPoints
  };
}

function getDeterministicStockIndices() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  
  let seed = 0;
  for (let i = 0; i < dateStr.length; i++) {
    seed = (seed << 5) - seed + dateStr.charCodeAt(i);
    seed |= 0;
  }
  
  const nseBase = 23700;
  const bseBase = 75400;
  
  const nsePercent = ((Math.abs(seed % 300) / 150) - 1.0) * 1.5;
  const bsePercent = nsePercent + ((Math.abs((seed * 31) % 100) / 50) - 1.0) * 0.15;
  
  const nseVal = Math.round(nseBase * (1 + nsePercent / 100) * 100) / 100;
  const bseVal = Math.round(bseBase * (1 + bsePercent / 100) * 100) / 100;
  
  const nseChange = Math.round((nseVal - nseBase) * 100) / 100;
  const bseChange = Math.round((bseVal - bseBase) * 100) / 100;

  const tickers = [
    { symbol: "RELIANCE", name: "Reliance Industries", basePrice: 2945.50, baseChange: 1.25 },
    { symbol: "HDFCBANK", name: "HDFC Bank Ltd.", basePrice: 1810.20, baseChange: -0.45 },
    { symbol: "TATAMOTORS", name: "Tata Motors Ltd.", basePrice: 965.30, baseChange: 2.10 },
    { symbol: "INFY", name: "Infosys Ltd.", basePrice: 1495.80, baseChange: 0.80 },
    { symbol: "TCS", name: "Tata Consultancy Services", basePrice: 3912.40, baseChange: -0.15 },
    { symbol: "ICICIBANK", name: "ICICI Bank Ltd.", basePrice: 1150.70, baseChange: 1.10 },
    { symbol: "SBIN", name: "State Bank of India", basePrice: 830.40, baseChange: -0.65 },
    { symbol: "BHARTIARTL", name: "Bharti Airtel Ltd.", basePrice: 1420.30, baseChange: 0.95 },
    { symbol: "LT", name: "Larsen & Toubro Ltd.", basePrice: 3540.80, baseChange: -0.30 },
    { symbol: "ITC", name: "ITC Ltd.", basePrice: 430.15, baseChange: 1.50 }
  ];

  const stocksList = tickers.map(t => {
    const det = getDeterministicStockQuote(t.symbol, t.basePrice, t.baseChange);
    return {
      symbol: t.symbol,
      name: t.name,
      price: det.price,
      changePercent: det.changePercent,
      tone: det.tone,
      sparkPoints: det.sparkPoints
    };
  });
  
  return {
    nse: {
      value: nseVal,
      change: nseChange,
      changePercent: Number(nsePercent.toFixed(2)),
      direction: nseChange >= 0 ? "up" : "down"
    },
    bse: {
      value: bseVal,
      change: bseChange,
      changePercent: Number(bsePercent.toFixed(2)),
      direction: bseChange >= 0 ? "up" : "down"
    },
    stocks: stocksList
  };
}

async function getStockIndices() {
  const tickers = [
    { symbol: "RELIANCE", yahooSymbol: "RELIANCE.NS", name: "Reliance Industries", basePrice: 2945.50, baseChange: 1.25 },
    { symbol: "HDFCBANK", yahooSymbol: "HDFCBANK.NS", name: "HDFC Bank Ltd.", basePrice: 1810.20, baseChange: -0.45 },
    { symbol: "TATAMOTORS", yahooSymbol: "TATAMOTORS.NS", name: "Tata Motors Ltd.", basePrice: 965.30, baseChange: 2.10 },
    { symbol: "INFY", yahooSymbol: "INFY.NS", name: "Infosys Ltd.", basePrice: 1495.80, baseChange: 0.80 },
    { symbol: "TCS", yahooSymbol: "TCS.NS", name: "Tata Consultancy Services", basePrice: 3912.40, baseChange: -0.15 },
    { symbol: "ICICIBANK", yahooSymbol: "ICICIBANK.NS", name: "ICICI Bank Ltd.", basePrice: 1150.70, baseChange: 1.10 },
    { symbol: "SBIN", yahooSymbol: "SBIN.NS", name: "State Bank of India", basePrice: 830.40, baseChange: -0.65 },
    { symbol: "BHARTIARTL", yahooSymbol: "BHARTIARTL.NS", name: "Bharti Airtel Ltd.", basePrice: 1420.30, baseChange: 0.95 },
    { symbol: "LT", yahooSymbol: "LT.NS", name: "Larsen & Toubro Ltd.", basePrice: 3540.80, baseChange: -0.30 },
    { symbol: "ITC", yahooSymbol: "ITC.NS", name: "ITC Ltd.", basePrice: 430.15, baseChange: 1.50 }
  ];

  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
  };

  try {
    const promises = [
      axios.get("https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI", { headers, timeout: 3000 }),
      axios.get("https://query1.finance.yahoo.com/v8/finance/chart/%5EBSESN", { headers, timeout: 3000 }),
      ...tickers.map(t => axios.get(`https://query1.finance.yahoo.com/v8/finance/chart/${t.yahooSymbol}?interval=1d&range=5d`, { headers, timeout: 3000 }))
    ];

    const results = await Promise.allSettled(promises);

    const nseRes = results[0];
    const bseRes = results[1];

    let nseData = null;
    let bseData = null;

    if (nseRes.status === "fulfilled") {
      const nseMeta = nseRes.value.data?.chart?.result?.[0]?.meta;
      if (nseMeta) {
        const nseVal = nseMeta.regularMarketPrice;
        const nsePrevClose = nseMeta.chartPreviousClose || nseVal;
        const nseChange = nseVal - nsePrevClose;
        const nsePercent = (nseChange / nsePrevClose) * 100;
        nseData = {
          value: Number(nseVal.toFixed(2)),
          change: Number(nseChange.toFixed(2)),
          changePercent: Number(nsePercent.toFixed(2)),
          direction: nseChange >= 0 ? "up" : "down"
        };
      }
    }

    if (bseRes.status === "fulfilled") {
      const bseMeta = bseRes.value.data?.chart?.result?.[0]?.meta;
      if (bseMeta) {
        const bseVal = bseMeta.regularMarketPrice;
        const bsePrevClose = bseMeta.chartPreviousClose || bseVal;
        const bseChange = bseVal - bsePrevClose;
        const bsePercent = (bseChange / bsePrevClose) * 100;
        bseData = {
          value: Number(bseVal.toFixed(2)),
          change: Number(bseChange.toFixed(2)),
          changePercent: Number(bsePercent.toFixed(2)),
          direction: bseChange >= 0 ? "up" : "down"
        };
      }
    }

    const fallbackIndices = getDeterministicStockIndices();
    const finalIndices = {
      nse: nseData || fallbackIndices.nse,
      bse: bseData || fallbackIndices.bse
    };

    const stocksList = tickers.map((t, idx) => {
      const res = results[idx + 2];
      if (res && res.status === "fulfilled") {
        try {
          const meta = res.value.data?.chart?.result?.[0]?.meta;
          const quote = res.value.data?.chart?.result?.[0]?.indicators?.quote?.[0];
          const prices = quote?.close ? quote.close.filter(p => p !== null) : [];
          
          if (meta) {
            const price = meta.regularMarketPrice;
            const prevClose = meta.chartPreviousClose || price;
            const change = price - prevClose;
            const changePercent = (change / prevClose) * 100;
            const sparkPoints = prices.length > 0 ? prices.map(p => Number(p.toFixed(2))) : [t.basePrice * 0.98, t.basePrice * 0.99, t.basePrice * 1.01, t.basePrice];
            
            return {
              symbol: t.symbol,
              name: t.name,
              price: Number(price.toFixed(2)),
              changePercent: Number(changePercent.toFixed(2)),
              tone: change >= 0 ? "up" : "down",
              sparkPoints
            };
          }
        } catch (e) {
          console.warn(`Failed to process ticker data for ${t.symbol}:`, e.message);
        }
      }
      const det = getDeterministicStockQuote(t.symbol, t.basePrice, t.baseChange);
      return {
        symbol: t.symbol,
        name: t.name,
        price: det.price,
        changePercent: det.changePercent,
        tone: det.tone,
        sparkPoints: det.sparkPoints
      };
    });

    return {
      ...finalIndices,
      stocks: stocksList
    };

  } catch (err) {
    console.warn("Stock API fetch failed entirely, using deterministic local generator:", err.message);
    return getDeterministicStockIndices();
  }
}

function resolveAccount(accounts, searchStr) {
  if (!searchStr) return null;
  const cleanSearch = String(searchStr).trim().toLowerCase();

  for (const acc of accounts) {
    const accId = String(acc.id || "").trim().toLowerCase();
    const accNumRaw = String(acc.accountNumber || "").trim().toLowerCase();
    
    if (cleanSearch === accId || cleanSearch === accNumRaw) {
      return acc;
    }

    try {
      const decoded = decryptField(acc.accountNumber).toLowerCase();
      if (cleanSearch === decoded) {
        return acc;
      }
    } catch (e) {}
  }

  for (const acc of accounts) {
    const accId = String(acc.id || "").trim().toLowerCase();
    const accType = String(acc.accountType || acc.account_type || "").trim().toLowerCase();
    
    if (cleanSearch.includes("savings") && (accType.includes("savings") || accId.includes("savings"))) {
      return acc;
    }
    if ((cleanSearch.includes("checking") || cleanSearch.includes("current")) && 
        (accType.includes("current") || accType.includes("checking") || accId.includes("current") || accId.includes("checking"))) {
      return acc;
    }
    if (cleanSearch.includes("salary") && (accType.includes("salary") || accId.includes("salary"))) {
      return acc;
    }
  }

  const digits = cleanSearch.replace(/[^0-9]/g, "");
  if (digits.length > 0) {
    const lastDigit = digits.slice(-1);
    for (const acc of accounts) {
      const accId = String(acc.id || "").trim().toLowerCase();
      
      if (accId.endsWith(`_${lastDigit}`) || accId === `acc_${lastDigit}`) {
        return acc;
      }

      try {
        const decoded = decryptField(acc.accountNumber).toLowerCase();
        if (decoded.endsWith(lastDigit)) {
          return acc;
        }
      } catch (e) {}
    }
  }

  return null;
}

async function sendMoneyToUser(params) {
  const { userId, fromAccountId, toUserPhoneOrName, amount } = params;

  if (amount <= 0) {
    throw new Error("Transfer amount must be greater than zero.");
  }

  const fromAccounts = await getAccountsContainer().items.query({
    query: `SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid`,
    parameters: [
      { name: "@uid", value: userId }, { name: "@uidStr", value: userId.toString() }
    ]
  }).fetchAll();

  // Helper: pick savings → primary → first available account from the user's accounts
  const autoPickAccount = (accs) =>
    accs.find(a => (a.accountType || a.account_type || "").toLowerCase().includes("savings")) ||
    accs.find(a => !!(a.isPrimary)) ||
    accs[0] ||
    null;

  // Resolve source account:
  //   1. If fromAccountId is blank → auto-pick
  //   2. Try resolveAccount (exact ID / account-number / type keyword)
  //   3. If still not found → fall back to auto-pick (handles any ID-format mismatch from the AI agent)
  let fromDoc;
  if (!fromAccountId || !fromAccountId.trim()) {
    fromDoc = autoPickAccount(fromAccounts.resources);
    console.log(`[sendMoney] fromAccountId blank → auto-picked: ${fromDoc?.id}`);
  } else {
    fromDoc = resolveAccount(fromAccounts.resources, fromAccountId);
    if (!fromDoc) {
      console.log(`[sendMoney] resolveAccount("${fromAccountId}") returned null → falling back to auto-pick`);
      fromDoc = autoPickAccount(fromAccounts.resources);
    } else {
      console.log(`[sendMoney] resolveAccount("${fromAccountId}") → ${fromDoc?.id}`);
    }
  }

  if (!fromDoc) {
    throw new Error("Sender account not found. Please ensure you have at least one active account.");
  }

  const fromBalance = Number(fromDoc.balance?.available || fromDoc.account_balance || fromDoc.balance || 0);

  if (fromBalance < amount) {
    throw new Error("Insufficient funds in sender account.");
  }

  const normRecipient = toUserPhoneOrName.trim().toLowerCase();
  let targetUserDoc = null;
  let toDoc = null;

  if (normRecipient.includes("@")) {
    console.log(`Resolving UPI recipient: ${normRecipient}`);
    const upiQuery = {
      query: "SELECT * FROM c WHERE LOWER(c.upiId) = @upiId",
      parameters: [{ name: "@upiId", value: normRecipient }]
    };
    const { resources: upiProfiles } = await getUpiProfilesContainer().items.query(upiQuery).fetchAll();
    if (upiProfiles.length > 0) {
      const upiProfile = upiProfiles[0];
      const targetUserId = upiProfile.userId;
      
      const userQuery = {
        query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid",
        parameters: [
          { name: "@uid", value: Number(targetUserId) },
          { name: "@uidStr", value: targetUserId.toString() }
        ]
      };
      const { resources: users } = await getUsersContainer().items.query(userQuery).fetchAll();
      if (users.length > 0) {
        targetUserDoc = users[0];
        
        const primaryLinked = upiProfile.linkedAccounts?.find(a => a.isPrimary);
        const targetAccountId = primaryLinked?.accountId;
        
        const accountsQuery = {
          query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid",
          parameters: [
            { name: "@uid", value: Number(targetUserId) },
            { name: "@uidStr", value: targetUserId.toString() }
          ]
        };
        const { resources: accounts } = await getAccountsContainer().items.query(accountsQuery).fetchAll();
        
        if (targetAccountId) {
          toDoc = accounts.find(a => a.id === targetAccountId || a.accountId === targetAccountId);
        }
        if (!toDoc && accounts.length > 0) {
          toDoc = accounts.find(a => (a.accountType || a.account_type || "").toLowerCase() === "savings") || accounts[0];
        }
      }
    }
  } else {
    // 1. Try to find the account via optimized query first
    const aesEnc = encryptField(toUserPhoneOrName.trim());
    
    const targetQuery = {
      query: `SELECT * FROM c WHERE c.id = @rec OR c.accountId = @rec OR c.accountNumber = @rec OR c.account_number = @rec OR c.accountNumber = @aes OR c.account_number = @aes`,
      parameters: [
        { name: "@rec", value: toUserPhoneOrName.trim() },
        { name: "@aes", value: aesEnc }
      ]
    };
    const { resources: targetAccounts } = await getAccountsContainer().items.query(targetQuery).fetchAll();
    
    let matchedAccount = targetAccounts.find(acc => {
      const decryptedAccNum = decryptField(acc.accountNumber || acc.account_number || "").toLowerCase();
      const accId = String(acc.accountId || acc.id || "").toLowerCase();
      return decryptedAccNum === normRecipient || accId === normRecipient;
    });

    // 2. Fallback to full database scan only if not found via optimized query
    if (!matchedAccount) {
      console.log(`Optimized query missed. Falling back to full account scan for: ${normRecipient}`);
      const { resources: allAccounts } = await getAccountsContainer().items.query("SELECT * FROM c").fetchAll();
      matchedAccount = allAccounts.find(acc => {
        const decryptedAccNum = decryptField(acc.accountNumber || acc.account_number || "").toLowerCase();
        const accId = String(acc.accountId || acc.id || "").toLowerCase();
        return decryptedAccNum === normRecipient || accId === normRecipient;
      });
    }

    if (matchedAccount) {
      console.log(`Matched Account Number: ${normRecipient}`);
      toDoc = matchedAccount;
      const targetUserId = matchedAccount.userId || matchedAccount.user_id;
      const userQuery = {
        query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid",
        parameters: [
          { name: "@uid", value: Number(targetUserId) },
          { name: "@uidStr", value: targetUserId.toString() }
        ]
      };
      const { resources: users } = await getUsersContainer().items.query(userQuery).fetchAll();
      if (users.length > 0) {
        targetUserDoc = users[0];
      }
    }

  if (!targetUserDoc) {
    // 1. Try to find the user using optimized targeted queries
    const encryptedPhone = encryptField(toUserPhoneOrName.trim());
    const querySpec = {
      query: `SELECT * FROM c WHERE 
              c.userId = @rec OR c.user_id = @rec OR c.user_id = @recNum OR
              c.personal.phone = @encPhone OR
              (IS_DEFINED(c.personal.firstName) AND CONTAINS(LOWER(c.personal.firstName), @name)) OR 
              (IS_DEFINED(c.personal.lastName) AND CONTAINS(LOWER(c.personal.lastName), @name)) OR 
              (IS_DEFINED(c.personal.firstName) AND IS_DEFINED(c.personal.lastName) AND CONTAINS(LOWER(CONCAT(c.personal.firstName, " ", c.personal.lastName)), @name))`,
      parameters: [
        { name: "@rec", value: toUserPhoneOrName.trim() },
        { name: "@recNum", value: Number(toUserPhoneOrName.trim()) || -1 },
        { name: "@encPhone", value: encryptedPhone },
        { name: "@name", value: normRecipient }
      ]
    };
    const { resources: targetedUsers } = await getUsersContainer().items.query(querySpec).fetchAll();
    if (targetedUsers.length > 0) {
      targetUserDoc = targetedUsers[0];
    }

    // 2. Fallback to full database scan only if not found via optimized query
    if (!targetUserDoc) {
      console.log(`Optimized user query missed. Falling back to full user scan for: ${normRecipient}`);
      const allUsersRes = await getUsersContainer().items.query({
        query: `SELECT * FROM c`
      }).fetchAll();
      
      for (const u of allUsersRes.resources) {
        const fName = (u.personal?.firstName || u.first_name || "").toLowerCase();
        const lName = (u.personal?.lastName || u.last_name || "").toLowerCase();
        const fullName = `${fName} ${lName}`.trim();
        let rawPhone = u.personal?.phone || u.phone || "";
        try {
          rawPhone = decryptField(rawPhone);
        } catch (e) {}

        if (
          fName.includes(normRecipient) || 
          lName.includes(normRecipient) || 
          fullName.includes(normRecipient) ||
          rawPhone === normRecipient ||
          u.userId === normRecipient ||
          u.user_id?.toString() === normRecipient
        ) {
          targetUserDoc = u;
          break;
        }
      }
    }
  }

    if (targetUserDoc && !toDoc) {
      const recipientUserId = targetUserDoc.userId || targetUserDoc.user_id;
      const toAccounts = await getAccountsContainer().items.query({
        query: `SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid`,
        parameters: [
          { name: "@uid", value: Number(recipientUserId) }, 
          { name: "@uidStr", value: recipientUserId.toString() }
        ]
      }).fetchAll();

      if (toAccounts.resources.length > 0) {
        toDoc = toAccounts.resources.find((a) => (a.accountType || a.account_type || "").toLowerCase() === "savings") || toAccounts.resources[0];
      }
    }
  }

  const updatedFromBalance = fromBalance - amount;
  if (fromDoc.balance?.available !== undefined) {
    fromDoc.balance.available = updatedFromBalance;
  } else {
    fromDoc.account_balance = String(updatedFromBalance);
  }
  await getAccountsContainer().items.upsert(fromDoc);

  let recipientName = toUserPhoneOrName;
  if (targetUserDoc) {
    recipientName = `${targetUserDoc.personal?.firstName || targetUserDoc.first_name || ""} ${targetUserDoc.personal?.lastName || targetUserDoc.last_name || ""}`.trim();
  }

  if (toDoc) {
    const toBalance = Number(toDoc.balance?.available || toDoc.account_balance || toDoc.balance || 0);
    const updatedToBalance = toBalance + amount;
    if (toDoc.balance?.available !== undefined) {
      toDoc.balance.available = updatedToBalance;
    } else {
      toDoc.account_balance = String(updatedToBalance);
    }
    await getAccountsContainer().items.upsert(toDoc);
  }

  const timestamp = new Date().toISOString();
  
  const debitTx = {
    id: `tx_deb_${Date.now()}`,
    accountId: fromDoc.accountId || fromDoc.id,
    userId: userId.toString(),
    type: "debit",
    amount: amount,
    currency: "INR",
    description: `Send Money to ${recipientName}`,
    timestamp: timestamp,
    category: "Transfer"
  };
  await getTransactionsContainer().items.create(debitTx);

  if (toDoc) {
    const senderUser = await getUserById(userId);
    const senderName = senderUser ? `${senderUser.first_name} ${senderUser.last_name}`.trim() : "Finny User";
    const creditTx = {
      id: `tx_cred_${Date.now()}`,
      accountId: toDoc.accountId || toDoc.id,
      userId: toDoc.userId || toDoc.user_id,
      type: "credit",
      amount: amount,
      currency: "INR",
      description: `Receive Money from ${senderName}`,
      timestamp: timestamp,
      category: "Transfer"
    };
    await getTransactionsContainer().items.create(creditTx);
  }

  return {
    success: true,
    amount,
    recipientName,
    senderAccount: fromDoc.accountNumber || fromDoc.id,
    newBalance: updatedFromBalance
  };
}

/**
 * Normalize an Indian/standard phone number string into a canonical 10-digit string
 * (strips formatting, optional +91 / 91 / leading 0 country prefixes).
 */
function normalizePhoneNumber(phone) {
  const digits = String(phone || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

/**
 * Build deduplicated encrypted & plaintext phone format variants for deterministic Cosmos SQL lookup.
 */
function getPhoneLookupVariants(phone) {
  const digits = normalizePhoneNumber(phone);
  if (!digits || digits.length < 8) return [];
  const rawVariants = [digits, `+91${digits}`, `91${digits}`, `0${digits}`];
  const uniqueVariants = new Set();
  for (const variant of rawVariants) {
    uniqueVariants.add(encryptField(variant));
    uniqueVariants.add(variant);
  }
  return Array.from(uniqueVariants);
}

/**
 * Lookup an enriched user in Cosmos DB by normalized phone number (uses indexed equality predicates).
 */
async function findUserByPhoneInCosmos(phone) {
  const variants = getPhoneLookupVariants(phone);
  if (variants.length === 0) return undefined;

  const parameters = variants.map((v, idx) => ({ name: `@v${idx}`, value: v }));
  const personalClauses = parameters.map((p) => `c.personal.phone = ${p.name}`).join(" OR ");
  const normalizedClauses = parameters.map((p) => `c.personal.normalizedPhone = ${p.name}`).join(" OR ");
  const legacyClauses = parameters.map((p) => `c.phone = ${p.name}`).join(" OR ");

  const querySpec = {
    query: `SELECT TOP 1 * FROM c WHERE ${personalClauses} OR ${normalizedClauses} OR ${legacyClauses}`,
    parameters
  };

  const { resources } = await getUsersContainer().items.query(querySpec).fetchAll();
  if (!resources || resources.length === 0) {
    return undefined;
  }

  const mapped = mapToUser(resources[0]);
  return await enrichUserWithLoansAndBalance(mapped, mapped.user_id);
}

async function checkPhoneRegisteredInDb(phone) {
  const user = await findUserByPhoneInCosmos(phone);
  return Boolean(user);
}

async function findUserByIdOrPhone(identifier) {
  const numId = Number(identifier);
  if (!isNaN(numId)) {
    const user = await getUserById(numId);
    if (user) return await enrichUserWithLoansAndBalance(user, numId);
  }

  const cleanPhone = normalizePhoneNumber(identifier);
  if (cleanPhone.length >= 8) {
    return await findUserByPhoneInCosmos(cleanPhone);
  }
  return undefined;
}

async function findUserByIdOrPhoneOrEmail(identifier) {
  const user = await findUserByIdOrPhone(identifier);
  if (user) return user;

  if (identifier.includes("@")) {
    const allUsers = await getAllUsers();
    const matched = allUsers.find(u => (u.email || "").toLowerCase().trim() === identifier.toLowerCase().trim());
    if (matched) {
      return await enrichUserWithLoansAndBalance(matched, matched.user_id);
    }
  }
  return undefined;
}

async function incrementFailedAttempts(userId) {
  const container = getUsersContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) {
    throw new Error("User document not found.");
  }
  const rawUserDoc = resources[0];
  if (!rawUserDoc.auth) {
    rawUserDoc.auth = {};
  }
  
  const currentAttempts = rawUserDoc.auth.failed_login_attempts !== undefined 
    ? Number(rawUserDoc.auth.failed_login_attempts) 
    : (rawUserDoc.failed_login_attempts !== undefined ? Number(rawUserDoc.failed_login_attempts) : 0);
    
  const newAttempts = currentAttempts + 1;
  
  rawUserDoc.auth.failed_login_attempts = newAttempts;
  rawUserDoc.failed_login_attempts = newAttempts;
  
  let newlyLocked = false;
  if (newAttempts >= 5) {
    rawUserDoc.auth.is_locked = true;
    rawUserDoc.is_locked = true;
    newlyLocked = true;
  }
  
  await container.items.upsert(rawUserDoc);
  return newlyLocked;
}

async function resetFailedAttempts(userId) {
  const container = getUsersContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) {
    throw new Error("User document not found.");
  }
  const rawUserDoc = resources[0];
  if (!rawUserDoc.auth) {
    rawUserDoc.auth = {};
  }
  
  rawUserDoc.auth.failed_login_attempts = 0;
  rawUserDoc.failed_login_attempts = 0;
  rawUserDoc.auth.is_locked = false;
  rawUserDoc.is_locked = false;
  
  await container.items.upsert(rawUserDoc);
}

async function checkEmailRegistered(email) {
  return await checkEmailRegisteredInDb(email);
}

/**
 * Allocate the next unused sequential numeric userId across users and accounts containers.
 */
async function allocateNextUserId() {
  let targetId = 50002;
  try {
    const { resources } = await getUsersContainer().items.query({
      query: "SELECT VALUE COUNT(1) FROM c"
    }).fetchAll();
    const count = resources[0] || 50000;
    targetId = count + 1;
  } catch (e) {
    targetId = 50002;
  }

  while (true) {
    const existing = await getUserById(targetId);
    if (existing) {
      targetId++;
      continue;
    }

    const userDocId = `user_${targetId}`;
    const { resources: userExists } = await getUsersContainer().items.query({
      query: "SELECT VALUE COUNT(1) FROM c WHERE c.id = @id",
      parameters: [{ name: "@id", value: userDocId }]
    }).fetchAll();
    if (userExists[0] && userExists[0] > 0) {
      targetId++;
      continue;
    }

    const accountDocId = `acct_${targetId}_savings`;
    const { resources: accountExists } = await getAccountsContainer().items.query({
      query: "SELECT VALUE COUNT(1) FROM c WHERE c.id = @id",
      parameters: [{ name: "@id", value: accountDocId }]
    }).fetchAll();
    if (accountExists[0] && accountExists[0] > 0) {
      targetId++;
      continue;
    }

    break;
  }

  return targetId;
}

/**
 * Shared builder for default Cosmos user document blocks.
 */
function buildUserDocument({ targetId, firstName, lastName, emailEncrypted, phoneEncrypted, normalizedPhoneEncrypted, phoneVerified, passwordHash, voiceAuthEnabled, profileStatus }) {
  const now = new Date().toISOString();
  return {
    id: `user_${targetId}`,
    userId: targetId.toString(),
    user_id: targetId,
    createdAt: now,
    financialProfile: {
      annualIncome: 0,
      riskProfile: ""
    },
    personal: {
      firstName,
      lastName,
      email: emailEncrypted,
      phone: phoneEncrypted,
      normalizedPhone: normalizedPhoneEncrypted,
      phoneVerified: Boolean(phoneVerified)
    },
    address: {
      city: "",
      state: "",
      fullAddress: null
    },
    auth: {
      passwordHash,
      biometricEnabled: false,
      faceIdEnabled: false,
      voiceAuthEnabled: Boolean(voiceAuthEnabled),
      phoneVerified: Boolean(phoneVerified),
      verifiedAt: phoneVerified ? now : null
    },
    employment: {
      occupation: null,
      companyName: null,
      annualIncome: 0,
      riskProfile: ""
    },
    kyc: {
      type: null,
      documentNumber: null,
      status: "pending",
      verifiedAt: null
    },
    nominee: {
      name: null,
      relationship: null,
      dob: null
    },
    family: {
      parentName: null,
      maritalStatus: null
    },
    documents: {
      photoUrl: null,
      signatureUrl: null
    },
    preferences: {
      currency: "INR",
      language: "en"
    },
    profileStatus,
    updatedAt: now
  };
}

async function createNewUserInCosmos(name, email, password) {
  const targetId = await allocateNextUserId();
  const nameParts = name.trim().split(/\s+/);
  const firstName = nameParts[0];
  const lastName = nameParts.slice(1).join(" ") || "";

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const rawUserDoc = buildUserDocument({
    targetId,
    firstName,
    lastName,
    emailEncrypted: encryptField(email.toLowerCase().trim()),
    phoneEncrypted: encryptField(""),
    normalizedPhoneEncrypted: encryptField(""),
    phoneVerified: false,
    passwordHash: hashedPassword,
    voiceAuthEnabled: false,
    profileStatus: "incomplete"
  });

  await getUsersContainer().items.create(rawUserDoc);

  // Note: Automatic creation of Primary Savings Account on user registration has been disabled.
  // Newly registered users will start with 0 accounts and can open one manually using the /accounts/open endpoint.

  return targetId;
}

/**
 * Create a new OTP-verified customer in Cosmos DB using normalized encrypted phone number.
 */
async function createVoiceUserInCosmos({ name, phone }) {
  const normalizedPhone = normalizePhoneNumber(phone);
  if (!/^[0-9]{10}$/.test(normalizedPhone)) {
    throw new Error("Invalid 10-digit phone number");
  }

  const existing = await findUserByPhoneInCosmos(normalizedPhone);
  if (existing) {
    const err = new Error("Phone number is already registered");
    err.code = "PHONE_ALREADY_EXISTS";
    throw err;
  }

  const targetId = await allocateNextUserId();
  const nameParts = String(name || "").trim().split(/\s+/);
  const firstName = nameParts[0] || "Customer";
  const lastName = nameParts.slice(1).join(" ") || "";
  const encryptedPhone = encryptField(normalizedPhone);

  const rawUserDoc = buildUserDocument({
    targetId,
    firstName,
    lastName,
    emailEncrypted: encryptField(""),
    phoneEncrypted: encryptedPhone,
    normalizedPhoneEncrypted: encryptedPhone,
    phoneVerified: true,
    passwordHash: null,
    voiceAuthEnabled: true,
    profileStatus: "voice_verified"
  });

  await getUsersContainer().items.create(rawUserDoc);
  return targetId;
}

async function updateUserProfileInCosmos(userId, updateData) {
  const container = getUsersContainer();
  
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  
  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) {
    throw new Error("User document not found.");
  }
  
  const rawUserDoc = resources[0];
  
  if (updateData.phone !== undefined) {
    const encPhone = encryptField(updateData.phone);
    if (!rawUserDoc.personal) {
      rawUserDoc.personal = {};
    }
    rawUserDoc.personal.phone = encPhone;
  }
  if (updateData.city !== undefined) {
    if (!rawUserDoc.address) {
      rawUserDoc.address = {};
    }
    rawUserDoc.address.city = updateData.city;
  }
  if (updateData.state !== undefined) {
    if (!rawUserDoc.address) {
      rawUserDoc.address = {};
    }
    rawUserDoc.address.state = updateData.state;
  }
  if (updateData.annualIncome !== undefined) {
    if (!rawUserDoc.employment) {
      rawUserDoc.employment = {};
    }
    rawUserDoc.employment.annualIncome = updateData.annualIncome;
    
    if (!rawUserDoc.financialProfile) {
      rawUserDoc.financialProfile = {};
    }
    rawUserDoc.financialProfile.annualIncome = updateData.annualIncome;
    rawUserDoc.annual_income = updateData.annualIncome;
  }
  
  if (updateData.electricity_provider !== undefined) {
    if (!rawUserDoc.utility_details) {
      rawUserDoc.utility_details = {};
    }
    rawUserDoc.utility_details.electricity_provider = updateData.electricity_provider;
    rawUserDoc.electricity_provider = updateData.electricity_provider;
  }
  if (updateData.electricity_consumer_id !== undefined) {
    if (!rawUserDoc.utility_details) {
      rawUserDoc.utility_details = {};
    }
    rawUserDoc.utility_details.electricity_consumer_id = updateData.electricity_consumer_id;
    rawUserDoc.electricity_consumer_id = updateData.electricity_consumer_id;
  }
  if (updateData.gas_provider !== undefined) {
    if (!rawUserDoc.utility_details) {
      rawUserDoc.utility_details = {};
    }
    rawUserDoc.utility_details.gas_provider = updateData.gas_provider;
    rawUserDoc.gas_provider = updateData.gas_provider;
  }
  if (updateData.gas_consumer_id !== undefined) {
    if (!rawUserDoc.utility_details) {
      rawUserDoc.utility_details = {};
    }
    rawUserDoc.utility_details.gas_consumer_id = updateData.gas_consumer_id;
    rawUserDoc.gas_consumer_id = updateData.gas_consumer_id;
  }
  
  await container.items.upsert(rawUserDoc);
  return await getUserInfoForUser(userId);
}

async function openNewBankAccount(userId, formData, photoUrl, signatureUrl) {
  const timeLabel = Date.now();
  const container = getUsersContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };

  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) {
    throw new Error("User document not found.");
  }

  const rawUserDoc = resources[0];

  const kycType = formData.kycType || "aadhaar";
  const kycNumber = formData[kycType] || "";
  
  rawUserDoc.kyc = {
    type: kycType,
    documentNumber: kycNumber ? encryptField(kycNumber) : null,
    status: "approved",
    verifiedAt: new Date().toISOString()
  };

  rawUserDoc.nominee = {
    name: formData.nomineeName || null,
    relationship: formData.nomineeRelation || null,
    dob: formData.nomineeDob || null
  };

  rawUserDoc.family = {
    parentName: formData.parentName || null,
    maritalStatus: formData.maritalStatus || null
  };

  const incomeVal = formData.income ? Number(formData.income) : 0;
  rawUserDoc.employment = {
    occupation: formData.occupation || null,
    companyName: formData.company || null,
    annualIncome: incomeVal,
    riskProfile: rawUserDoc.employment?.riskProfile || null
  };
  rawUserDoc.annual_income = incomeVal;
  if (!rawUserDoc.financialProfile) rawUserDoc.financialProfile = {};
  rawUserDoc.financialProfile.annualIncome = incomeVal;

  if (!rawUserDoc.documents) {
    rawUserDoc.documents = {};
  }
  if (photoUrl) rawUserDoc.documents.photoUrl = photoUrl;
  if (signatureUrl) rawUserDoc.documents.signatureUrl = signatureUrl;

  rawUserDoc.profileStatus = "complete";
  rawUserDoc.updatedAt = new Date().toISOString();

  await container.items.upsert(rawUserDoc);

  const accountType = (formData.accountType || "Savings").trim();
  const randomSuffix = Math.floor(100000 + Math.random() * 900000).toString();
  const accountNumberStr = `1000${randomSuffix}`;
  
  const rawAccountDoc = {
    id: `acct_${userId}_${accountType.toLowerCase()}_${timeLabel}`,
    accountId: `${accountType.toLowerCase()}_${timeLabel}`,
    userId: userId.toString(),
    user_id: userId,
    accountType: accountType.toLowerCase(),
    accountNumber: encryptField(accountNumberStr),
    account_name: `${accountType} Account`,
    balance: {
      currency: "INR",
      available: 0
    },
    createdAt: new Date().toISOString(),
    status: "Active"
  };

  await getAccountsContainer().items.create(rawAccountDoc);

  return {
    success: true,
    accountNumber: accountNumberStr,
    accountType: accountType,
    photoUrl,
    signatureUrl
  };
}

async function createLoanInService(userId, loanDoc) {
  await createLoanInDb(loanDoc);
}

async function payUtilityBill(params) {
  const { userId, fromAccountId, billerName, consumerId, amount } = params;

  if (amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  const fromAccounts = await getAccountsContainer().items.query({
    query: `SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid`,
    parameters: [
      { name: "@uid", value: userId }, { name: "@uidStr", value: userId.toString() }
    ]
  }).fetchAll();

  // Auto-pick helper: savings → primary → first available account
  const autoPickAccount = (accs) =>
    accs.find(a => (a.accountType || a.account_type || "").toLowerCase().includes("savings")) ||
    accs.find(a => !!(a.isPrimary)) ||
    accs[0] ||
    null;

  // 3-tier resolution: specified ID → resolveAccount fallback → auto-pick
  let fromDoc;
  if (!fromAccountId || !fromAccountId.trim()) {
    fromDoc = autoPickAccount(fromAccounts.resources);
    console.log(`[payBill] fromAccountId blank → auto-picked: ${fromDoc?.id}`);
  } else {
    fromDoc = resolveAccount(fromAccounts.resources, fromAccountId);
    if (!fromDoc) {
      console.log(`[payBill] resolveAccount("${fromAccountId}") returned null → falling back to auto-pick`);
      fromDoc = autoPickAccount(fromAccounts.resources);
    } else {
      console.log(`[payBill] resolveAccount("${fromAccountId}") → ${fromDoc?.id}`);
    }
  }

  if (!fromDoc) {
    throw new Error("Sender account not found. Please ensure you have at least one active account.");
  }

  const fromBalance = Number(fromDoc.balance?.available || fromDoc.account_balance || fromDoc.balance || 0);

  if (fromBalance < amount) {
    throw new Error("Insufficient funds in sender account.");
  }

  const updatedFromBalance = fromBalance - amount;
  if (fromDoc.balance?.available !== undefined) {
    fromDoc.balance.available = updatedFromBalance;
  } else {
    fromDoc.account_balance = String(updatedFromBalance);
  }
  await getAccountsContainer().items.upsert(fromDoc);

  const timestamp = new Date().toISOString();
  const isInvestment = billerName === "INVESTMENT";
  const isInsurance = billerName === "INSURANCE";
  const billerUpper = billerName.toUpperCase();
  const isRecharge = ["JIO", "AIRTEL", "VI", "BSNL"].includes(billerUpper);
  const isWater = ["BWSSB", "DJB", "MCGM", "HMWS"].includes(billerUpper);
  const isBroadband = ["ACT", "AIRTEL_FIBER", "JIO_FIBER", "HATHWAY"].includes(billerUpper);
  const isDth = ["TATA_PLAY", "DISH_TV", "AIRTEL_DTH", "SUN_DIRECT"].includes(billerUpper);
  const isGas = ["IGL", "MGL", "ADANI_GAS", "HP_GAS"].includes(billerUpper);
  
  let category = "Bills";
  let description = `Electricity Bill - ${billerName} (ID: ${consumerId})`;
  if (isInvestment) {
    category = "Investments";
    description = `Investment in ${consumerId}`;
  } else if (isInsurance) {
    category = "Insurance";
    description = `Premium Payment - ${consumerId}`;
  } else if (isRecharge) {
    category = "Recharge";
    description = `Mobile Recharge - ${billerName} (${consumerId})`;
  } else if (isWater) {
    category = "Bills";
    description = `Water Bill - ${billerName} (ID: ${consumerId})`;
  } else if (isBroadband) {
    category = "Bills";
    description = `Broadband Bill - ${billerName} (ID: ${consumerId})`;
  } else if (isDth) {
    category = "Bills";
    description = `DTH Bill - ${billerName} (ID: ${consumerId})`;
  } else if (isGas) {
    category = "Bills";
    description = `Gas Bill - ${billerName} (ID: ${consumerId})`;
  }

  const debitTx = {
    id: `tx_bill_${Date.now()}`,
    accountId: fromDoc.accountId || fromDoc.id,
    userId: userId.toString(),
    type: "debit",
    amount: amount,
    currency: "INR",
    description: description,
    timestamp: timestamp,
    category: category
  };
  await getTransactionsContainer().items.create(debitTx);

  return {
    success: true,
    amount,
    billerName,
    consumerId,
    transactionId: debitTx.id,
    senderAccount: fromDoc.accountNumber || fromDoc.id,
    newBalance: updatedFromBalance,
    timestamp: timestamp
  };
}

async function resetUserPasswordInCosmos(userId, newPassword) {
  const container = getUsersContainer();
  
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };
  
  const { resources } = await container.items.query(querySpec).fetchAll();
  if (resources.length === 0) {
    throw new Error("User document not found.");
  }
  
  const rawUserDoc = resources[0];
  
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);
  
  if (!rawUserDoc.auth) {
    rawUserDoc.auth = {};
  }
  rawUserDoc.auth.passwordHash = hashedPassword;
  
  await container.items.upsert(rawUserDoc);
  return rawUserDoc;
}

async function depositMoneyToUser(userId, amount) {
  const container = getUsersContainer();
  const accountsContainer = getAccountsContainer();
  
  const querySpec = {
    query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
    parameters: [
      { name: "@uid", value: userId },
      { name: "@uidStr", value: userId.toString() }
    ]
  };

  const { resources: accounts } = await accountsContainer.items.query(querySpec).fetchAll();
  if (accounts.length === 0) {
    throw new Error("No bank accounts found for this user.");
  }

  const accountDoc = accounts[0];
  const currentBalance = Number(accountDoc.balance?.available || accountDoc.account_balance || 0);
  const newBalance = currentBalance + amount;

  if (accountDoc.balance?.available !== undefined) {
    accountDoc.balance.available = newBalance;
  } else {
    accountDoc.account_balance = String(newBalance);
  }

  await accountsContainer.items.upsert(accountDoc);

  const timestamp = new Date().toISOString();
  const creditTx = {
    id: `tx_cred_${Date.now()}`,
    accountId: accountDoc.accountId || accountDoc.id,
    userId: userId.toString(),
    type: "credit",
    amount: amount,
    currency: "INR",
    description: "Self Deposit / Add Cash",
    timestamp: timestamp,
    category: "Deposit"
  };
  await getTransactionsContainer().items.create(creditTx);

  return await getUserInfoForUser(userId);
}

module.exports = {
  PORT,
  ADK_BASE_URL,
  AZURE_SPEECH_KEY,
  AZURE_SPEECH_REGION,
  JWT_SECRET,
  initializeAuditLogsContainer,
  initializeMoneyRequestsContainer,
  getCosmosClient,
  getUsersContainer,
  getAccountsContainer,
  getTransactionsContainer,
  getBudgetsContainer,
  getLoansContainer,
  getAssetsContainer,
  getUserHistoryContainer,
  getInvestmentsContainer,
  getAuditLogsContainer,
  getUpiProfilesContainer,
  getUpiTransactionsContainer,
  getBeneficiariesContainer,
  getCardsContainer,
  getLoanApplicationsContainer,
  getLoanDocumentsContainer,
  getInsurancePoliciesContainer,
  getBillersContainer,
  getUserBillersContainer,
  getUserPreferencesContainer,
  getUserSecurityContainer,
  getKycDocumentsContainer,
  getLoginHistoryContainer,
  getActivityLogsContainer,
  getSupportTicketsContainer,
  getMoneyRequestsContainer,
  
  // Normalization Helpers
  mapToUser,
  mapToAccount,
  
  // DB Queries
  getUserById,
  getAllUsers,
  getAccountsByUser,
  getLoansByUser,
  getAssetsByUser,
  getUserHistory,
  getAccountByIdForUser,
  getTransactionsForAccount,
  performInternalTransfer,
  getInvestmentsByUser,
  searchUsersInDbByName,
  checkEmailRegisteredInDb,
  createLoanInDb,
  getCardsByUser,
  
  // Service Operations
  getUserInfoForUser,
  verifyUserPassword,
  searchUsersByName,
  listAccountsForUser,
  getAccountBalanceForUser,
  getRecentTransactionsForAccount,
  transferBetweenOwnAccounts,
  getUserHistoryForUser,
  getInvestmentsForUser,
  getStockIndices,
  sendMoneyToUser,
  findUserByIdOrPhone,
  findUserByIdOrPhoneOrEmail,
  checkEmailRegistered,
  createNewUserInCosmos,
  updateUserProfileInCosmos,
  resetUserPasswordInCosmos,
  depositMoneyToUser,
  openNewBankAccount,
  createLoanInService,
  payUtilityBill,
  updateCardControlsInCosmos,
  setCardPrimaryInCosmos,
  incrementFailedAttempts,
  resetFailedAttempts,
  resolveAccount,
  createLoanApplicationInDb,
  createLoanDocumentInDb,
  getLoanApplicationsByUser,
  getLoanDocumentsByApplication,
  getLoanApplicationById,
  updateLoanApplicationStatus,
  encryptField,
  decryptField,
  normalizePhoneNumber,
  findUserByPhoneInCosmos,
  checkPhoneRegisteredInDb,
  createVoiceUserInCosmos
};
