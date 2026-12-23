const crypto = require("crypto");
const {
  getUsersContainer,
  getAccountsContainer,
  getTransactionsContainer,
  getBeneficiariesContainer,
  getUserById,
  mapToAccount,
  resolveAccount,
  encryptField,
  decryptField
} = require("../config/cosmosClient");

const DEMO_BANK_NAME = "Finny Demo Bank";
const DEMO_IFSC_CODE = "FINY0001234";
const DEMO_OPENING_BALANCE = 50000;

const SAMPLE_BENEFICIARIES = [
  {
    id: "demo_ben_mano",
    customerId: "DEMO_MANO",
    name: "Mano",
    accountNumber: "620010000101",
    bankName: DEMO_BANK_NAME,
    ifscCode: DEMO_IFSC_CODE,
    upiId: "mano@finny",
    demoAccountId: "demo_acct_mano",
    initialDemoBalance: 10000
  },
  {
    id: "demo_ben_rahul",
    customerId: "DEMO_RAHUL",
    name: "Rahul",
    accountNumber: "620010000102",
    bankName: DEMO_BANK_NAME,
    ifscCode: DEMO_IFSC_CODE,
    upiId: "rahul@finny",
    demoAccountId: "demo_acct_rahul",
    initialDemoBalance: 10000
  },
  {
    id: "demo_ben_priya",
    customerId: "DEMO_PRIYA",
    name: "Priya",
    accountNumber: "620010000103",
    bankName: DEMO_BANK_NAME,
    ifscCode: DEMO_IFSC_CODE,
    upiId: "priya@finny",
    demoAccountId: "demo_acct_priya",
    initialDemoBalance: 10000
  },
  {
    id: "demo_ben_arjun",
    customerId: "DEMO_ARJUN",
    name: "Arjun",
    accountNumber: "620010000104",
    bankName: DEMO_BANK_NAME,
    ifscCode: DEMO_IFSC_CODE,
    upiId: "arjun@finny",
    demoAccountId: "demo_acct_arjun",
    initialDemoBalance: 10000
  }
];

const inFlightIdempotency = new Map();
let sampleSeedPromise = null;

function createHttpError(message, statusCode = 400, code = "BAD_REQUEST", extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

function getNumericBalance(doc) {
  return Number(
    doc?.balance?.available ??
    doc?.availableBalance ??
    doc?.account_balance ??
    doc?.balance ??
    0
  );
}

function applyBalanceToAccountDoc(doc, newBalance) {
  const rounded = Math.round(Number(newBalance) * 100) / 100;
  if (!doc.balance || typeof doc.balance !== "object") {
    doc.balance = { currency: "INR", available: rounded };
  } else {
    doc.balance.available = rounded;
  }
  doc.availableBalance = rounded;
  doc.account_balance = String(rounded);
  doc.updatedAt = new Date().toISOString();
  return rounded;
}

function maskAccountNumber(rawNum) {
  const clean = String(rawNum || "");
  if (!clean) return "XXXXXXXX0000";
  if (clean.length <= 4) return clean;
  return `${"X".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

function mapBeneficiaryDoc(raw) {
  const plainAcct = decryptField(raw.accountNumber) || raw.accountNumber || "";
  const plainName = decryptField(raw.name) || raw.name || "";
  return {
    id: raw.id,
    beneficiaryId: raw.beneficiaryId || raw.id,
    customerId: raw.customerId || String(raw.userId || ""),
    userId: String(raw.userId || ""),
    name: plainName,
    accountNumber: maskAccountNumber(plainAcct),
    fullAccountNumber: plainAcct,
    bankName: raw.bankName || DEMO_BANK_NAME,
    ifscCode: raw.ifscCode || raw.ifsc || DEMO_IFSC_CODE,
    upiId: raw.upiId || "",
    linkedAccountId: raw.linkedAccountId || null,
    active: raw.active !== undefined ? Boolean(raw.active) : true,
    isSimulated: raw.isSimulated !== undefined ? Boolean(raw.isSimulated) : true,
    isGlobalSeed: raw.userId === "GLOBAL_DEMO"
  };
}

function mapTransactionDoc(raw) {
  const merchantName = decryptField(raw.merchant?.name);
  const note = decryptField(raw.metadata?.note);
  let fallbackDesc = merchantName;
  if (note) fallbackDesc = fallbackDesc ? `${fallbackDesc} - ${note}` : note;

  const type = raw.type || (raw.transactionType === "Money Received" || raw.transactionType === "Deposit" ? "credit" : "debit");
  const defaultTxType = type === "credit" ? "Money Received" : "Money Transfer";

  return {
    id: raw.id,
    transactionId: raw.transactionId || raw.id,
    customerId: String(raw.customerId || raw.userId || raw.user_id || ""),
    accountId: raw.accountId || raw.account_id || raw.senderAccountId || "",
    senderAccountId: raw.senderAccountId || raw.accountId || "",
    receiverAccountId: raw.receiverAccountId || "",
    receiverName: raw.receiverName || raw.recipientName || "",
    type,
    transactionType: raw.transactionType || defaultTxType,
    amount: Math.abs(Number(raw.amount || 0)),
    currency: raw.currency || "INR",
    transactionStatus: raw.transactionStatus || raw.status || "Successful",
    status: raw.transactionStatus || raw.status || "Successful",
    transactionReference: raw.transactionReference || raw.reference || raw.id,
    description: raw.description || fallbackDesc || raw.category || "Demo Transaction",
    category: raw.category || "Transfer",
    isSimulated: raw.isSimulated !== undefined ? Boolean(raw.isSimulated) : true,
    timestamp: raw.createdAt || raw.timestamp || "",
    createdAt: raw.createdAt || raw.timestamp || ""
  };
}

async function generateUnique12DigitAccountNumber() {
  const container = getAccountsContainer();
  for (let i = 0; i < 8; i++) {
    const suffix = crypto.randomInt(1000000000, 9999999999).toString();
    const candidate = `62${suffix}`;
    const enc = encryptField(candidate);
    const { resources } = await container.items
      .query({
        query: "SELECT TOP 1 c.id FROM c WHERE c.accountNumber = @enc OR c.accountNumber = @plain",
        parameters: [
          { name: "@enc", value: enc },
          { name: "@plain", value: candidate }
        ]
      })
      .fetchAll();
    if (!resources || resources.length === 0) {
      return candidate;
    }
  }
  return `62${Date.now().toString().slice(-10)}`;
}

async function ensureSampleBeneficiariesSeeded() {
  if (!sampleSeedPromise) {
    sampleSeedPromise = (async () => {
      const benContainer = getBeneficiariesContainer();
      const acctContainer = getAccountsContainer();
      const now = new Date().toISOString();

      for (const sample of SAMPLE_BENEFICIARIES) {
        const benDoc = {
          id: sample.id,
          beneficiaryId: sample.id,
          userId: "GLOBAL_DEMO",
          customerId: sample.customerId,
          name: sample.name,
          accountNumber: encryptField(sample.accountNumber),
          bankName: sample.bankName,
          ifscCode: sample.ifscCode,
          upiId: sample.upiId,
          linkedAccountId: sample.demoAccountId,
          active: true,
          isSimulated: true,
          createdAt: now,
          updatedAt: now
        };
        try {
          const { resources: existingBen } = await benContainer.items
            .query({
              query: "SELECT TOP 1 * FROM c WHERE c.id = @id AND c.userId = 'GLOBAL_DEMO'",
              parameters: [{ name: "@id", value: sample.id }]
            })
            .fetchAll();
          if (!existingBen || existingBen.length === 0) {
            await benContainer.items.create(benDoc);
          }
        } catch (err) {
          console.warn(`[DUMMY SEED] Beneficiary ${sample.name} note:`, err.message);
        }

        const acctDoc = {
          id: sample.demoAccountId,
          accountId: sample.demoAccountId,
          userId: sample.customerId,
          customerId: sample.customerId,
          accountHolderName: sample.name,
          bankName: sample.bankName,
          accountNumber: encryptField(sample.accountNumber),
          ifscCode: sample.ifscCode,
          accountType: "savings",
          account_name: `${sample.bankName} Savings Account`,
          balance: { currency: "INR", available: sample.initialDemoBalance },
          availableBalance: sample.initialDemoBalance,
          account_balance: String(sample.initialDemoBalance),
          status: "Active",
          accountStatus: "Active",
          isSimulated: true,
          createdAt: now,
          updatedAt: now
        };
        try {
          const { resources: existingAcct } = await acctContainer.items
            .query({
              query: "SELECT TOP 1 c.id FROM c WHERE c.id = @id AND c.userId = @uid",
              parameters: [
                { name: "@id", value: sample.demoAccountId },
                { name: "@uid", value: sample.customerId }
              ]
            })
            .fetchAll();
          if (!existingAcct || existingAcct.length === 0) {
            await acctContainer.items.create(acctDoc);
          }
        } catch (err) {
          console.warn(`[DUMMY SEED] Demo account ${sample.name} note:`, err.message);
        }
      }
    })().catch((err) => {
      sampleSeedPromise = null;
      console.error("[DUMMY SEED] Failed:", err);
    });
  }
  await sampleSeedPromise;
}

async function listLinkedAccountsForCustomer(userId) {
  const container = getAccountsContainer();
  const { resources } = await container.items
    .query({
      query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.customerId = @uidStr",
      parameters: [
        { name: "@uid", value: Number(userId) },
        { name: "@uidStr", value: String(userId) }
      ]
    })
    .fetchAll();
  return resources.map(mapToAccount);
}

async function getAccountBalanceOwned(userId, accountId) {
  const container = getAccountsContainer();
  const { resources } = await container.items
    .query({
      query: "SELECT * FROM c WHERE c.id = @aid OR c.accountId = @aid",
      parameters: [{ name: "@aid", value: String(accountId) }]
    })
    .fetchAll();

  if (!resources || resources.length === 0) {
    throw createHttpError("Bank account not found.", 404, "ACCOUNT_NOT_FOUND");
  }

  const owned = resources.find(
    (doc) => String(doc.userId || doc.user_id || doc.customerId) === String(userId)
  );
  if (!owned) {
    throw createHttpError(
      "Unauthorized: you cannot access another customer's bank account.",
      403,
      "FORBIDDEN_ACCOUNT_ACCESS"
    );
  }
  return mapToAccount(owned);
}

async function createDummyBankAccountForUser({
  userId,
  accountType = "Savings",
  initialBalance = DEMO_OPENING_BALANCE,
  bankName = DEMO_BANK_NAME,
  allowMultiple = false
}) {
  const cleanType = String(accountType || "Savings").trim().toLowerCase();
  const normalizedType = cleanType === "current" ? "Current" : cleanType === "savings" ? "Savings" : null;
  if (!normalizedType) {
    throw createHttpError("Account type must be Savings or Current.", 400, "INVALID_ACCOUNT_TYPE");
  }

  const parsedBalance = Number(initialBalance);
  if (isNaN(parsedBalance) || parsedBalance < 0 || parsedBalance > 10000000) {
    throw createHttpError("Initial simulated balance must be between 0 and 1,00,00,000.", 400, "INVALID_BALANCE");
  }

  const existing = await listLinkedAccountsForCustomer(userId);
  if (existing.length > 0 && !allowMultiple) {
    throw createHttpError(
      "A dummy bank account is already linked to your Finny profile. Confirm if you want to create another account.",
      409,
      "ACCOUNT_ALREADY_LINKED",
      { existingAccounts: existing }
    );
  }

  const user = await getUserById(Number(userId)).catch(() => null);
  const holderName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(" ").trim() || "Finny Customer"
    : `Customer ${userId}`;

  const accountNumber = await generateUnique12DigitAccountNumber();
  const now = new Date().toISOString();
  const uniqueStamp = `${Date.now()}${crypto.randomInt(100, 999)}`;
  const docId = `finny_acct_${userId}_${uniqueStamp}`;
  const cleanBankName = String(bankName || DEMO_BANK_NAME).trim() || DEMO_BANK_NAME;

  const rawAccountDoc = {
    id: docId,
    accountId: docId,
    customerId: String(userId),
    userId: String(userId),
    user_id: Number(userId),
    accountHolderName: holderName,
    bankName: cleanBankName,
    accountNumber: encryptField(accountNumber),
    ifscCode: DEMO_IFSC_CODE,
    accountType: normalizedType.toLowerCase(),
    account_name: `${cleanBankName} ${normalizedType} Account`,
    balance: {
      currency: "INR",
      available: parsedBalance
    },
    availableBalance: parsedBalance,
    account_balance: String(parsedBalance),
    status: "Active",
    accountStatus: "Active",
    isSimulated: true,
    createdAt: now,
    updatedAt: now
  };

  const { resource: createdDoc } = await getAccountsContainer().items.create(rawAccountDoc);

  if (parsedBalance > 0) {
    const txId = `TXN${Date.now()}${crypto.randomInt(1000, 9999)}`;
    await getTransactionsContainer().items.create({
      id: txId,
      transactionId: txId,
      customerId: String(userId),
      userId: String(userId),
      user_id: Number(userId),
      accountId: docId,
      senderAccountId: "DEMO_ISSUER",
      receiverAccountId: docId,
      receiverName: holderName,
      type: "credit",
      transactionType: "Deposit",
      amount: parsedBalance,
      currency: "INR",
      transactionStatus: "Successful",
      status: "Successful",
      transactionReference: `FINNYDEP${Date.now()}`,
      description: `Simulated opening balance (${cleanBankName} ${normalizedType})`,
      category: "Deposit",
      isSimulated: true,
      timestamp: now,
      createdAt: now
    });
  }

  return mapToAccount(createdDoc);
}

async function getBeneficiariesForCustomer(userId, search = "") {
  await ensureSampleBeneficiariesSeeded();
  const { resources } = await getBeneficiariesContainer().items
    .query({
      query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.userId = 'GLOBAL_DEMO'",
      parameters: [{ name: "@uidStr", value: String(userId) }]
    })
    .fetchAll();

  const mapped = resources
    .map(mapBeneficiaryDoc)
    .filter((b) => b.active);

  const q = String(search || "").trim().toLowerCase();
  if (!q) return mapped;

  return mapped.filter((b) =>
    b.name.toLowerCase().includes(q) ||
    b.fullAccountNumber.toLowerCase() === q ||
    (b.upiId && b.upiId.toLowerCase() === q)
  );
}

async function addBeneficiaryForCustomer({
  userId,
  name,
  accountNumber,
  bankName = DEMO_BANK_NAME,
  ifscCode = DEMO_IFSC_CODE,
  upiId = ""
}) {
  await ensureSampleBeneficiariesSeeded();
  const cleanName = String(name || "").trim();
  if (cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) {
    throw createHttpError("Beneficiary name must contain at least 2 letters.", 400, "INVALID_BENEFICIARY_NAME");
  }

  let cleanAcc = String(accountNumber || "").replace(/[^0-9]/g, "");
  if (cleanAcc && (cleanAcc.length < 8 || cleanAcc.length > 18)) {
    throw createHttpError("Dummy beneficiary account number must be 8 to 18 digits.", 400, "INVALID_ACCOUNT_NUMBER");
  }
  if (!cleanAcc) {
    cleanAcc = await generateUnique12DigitAccountNumber();
  }

  const existing = await getBeneficiariesForCustomer(userId);
  const dup = existing.find(
    (b) =>
      b.userId === String(userId) &&
      (b.fullAccountNumber === cleanAcc || b.name.toLowerCase() === cleanName.toLowerCase())
  );
  if (dup) {
    throw createHttpError(
      `Beneficiary '${cleanName}' (${dup.accountNumber}) is already saved.`,
      409,
      "DUPLICATE_BENEFICIARY"
    );
  }

  // Link to an internal dummy account if one already uses this account number
  const encAcct = encryptField(cleanAcc);
  const { resources: matchingAccounts } = await getAccountsContainer().items
    .query({
      query: "SELECT TOP 1 * FROM c WHERE c.accountNumber = @enc OR c.accountNumber = @plain",
      parameters: [
        { name: "@enc", value: encAcct },
        { name: "@plain", value: cleanAcc }
      ]
    })
    .fetchAll();

  const linkedAccountId = matchingAccounts?.[0]?.id || null;
  const now = new Date().toISOString();
  const id = `ben_${userId}_${Date.now()}${crypto.randomInt(100, 999)}`;

  const doc = {
    id,
    beneficiaryId: id,
    userId: String(userId),
    customerId: String(userId),
    name: cleanName,
    accountNumber: encAcct,
    bankName: String(bankName || DEMO_BANK_NAME).trim() || DEMO_BANK_NAME,
    ifscCode: String(ifscCode || DEMO_IFSC_CODE).trim().toUpperCase() || DEMO_IFSC_CODE,
    upiId: String(upiId || `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "")}@finny`),
    linkedAccountId,
    active: true,
    isSimulated: true,
    createdAt: now,
    updatedAt: now
  };

  await getBeneficiariesContainer().items.create(doc);
  return mapBeneficiaryDoc(doc);
}

async function resolveBeneficiaryMatches(userId, query) {
  const all = await getBeneficiariesForCustomer(userId);
  const clean = String(query || "").trim().toLowerCase();
  if (!clean) return [];

  // Prefer user's own added beneficiaries over global demo if identical match exists
  const exact = all.filter(
    (b) =>
      b.name.toLowerCase() === clean ||
      b.beneficiaryId.toLowerCase() === clean ||
      b.fullAccountNumber.toLowerCase() === clean ||
      (b.upiId && b.upiId.toLowerCase() === clean)
  );
  if (exact.length > 0) {
    const userOwnedExact = exact.filter((b) => !b.isGlobalSeed);
    return userOwnedExact.length === 1 ? userOwnedExact : exact;
  }

  const partial = all.filter(
    (b) =>
      b.name.toLowerCase().includes(clean) ||
      (b.upiId && b.upiId.toLowerCase().split("@")[0] === clean.split("@")[0])
  );
  return partial;
}

async function findReceiverDummyAccount(beneficiary) {
  const acctContainer = getAccountsContainer();
  if (beneficiary.linkedAccountId) {
    const { resources } = await acctContainer.items
      .query({
        query: "SELECT TOP 1 * FROM c WHERE c.id = @id OR c.accountId = @id",
        parameters: [{ name: "@id", value: beneficiary.linkedAccountId }]
      })
      .fetchAll();
    if (resources && resources.length > 0) return resources[0];
  }
  if (beneficiary.fullAccountNumber) {
    const enc = encryptField(beneficiary.fullAccountNumber);
    const { resources } = await acctContainer.items
      .query({
        query: "SELECT TOP 1 * FROM c WHERE c.accountNumber = @enc OR c.accountNumber = @plain",
        parameters: [
          { name: "@enc", value: enc },
          { name: "@plain", value: beneficiary.fullAccountNumber }
        ]
      })
      .fetchAll();
    if (resources && resources.length > 0) return resources[0];
  }
  return null;
}

async function updateAccountBalanceOptimistic(docId, partitionKey, computeNextBalance) {
  const acctContainer = getAccountsContainer();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { resources } = await acctContainer.items
      .query({
        query: "SELECT TOP 1 * FROM c WHERE c.id = @id",
        parameters: [{ name: "@id", value: docId }]
      })
      .fetchAll();

    if (!resources || resources.length === 0) {
      throw createHttpError("Account record missing during transaction.", 404, "ACCOUNT_NOT_FOUND");
    }

    const latest = resources[0];
    const currentBal = getNumericBalance(latest);
    const nextBal = computeNextBalance(currentBal, latest);
    applyBalanceToAccountDoc(latest, nextBal);

    try {
      const pk = latest.userId !== undefined ? latest.userId : partitionKey;
      const { resource: updated } = await acctContainer
        .item(latest.id, pk)
        .replace(latest, { accessCondition: { type: "IfMatch", condition: latest._etag } });
      return { updated, previousBalance: currentBal, newBalance: nextBal };
    } catch (err) {
      if (err.code === 412 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
  throw createHttpError("Concurrent update conflict. Please retry the transfer.", 409, "CONCURRENCY_CONFLICT");
}

async function executeMoneyTransfer({
  userId,
  fromAccountId,
  toRecipient,
  toBeneficiaryId,
  amount,
  idempotencyKey,
  description,
  requireAccountSelectionWhenMultiple = true
}) {
  const transferAmount = Math.round(Number(amount) * 100) / 100;
  if (!isFinite(transferAmount) || transferAmount <= 0) {
    throw createHttpError("Transfer amount must be greater than zero.", 400, "INVALID_AMOUNT");
  }

  const cleanIdemKey = idempotencyKey ? String(idempotencyKey).trim() : null;
  const inflightKey = cleanIdemKey ? `${userId}:${cleanIdemKey}` : null;

  if (inflightKey) {
    if (inFlightIdempotency.has(inflightKey)) {
      throw createHttpError(
        "This transfer request is already being processed.",
        409,
        "DUPLICATE_IN_FLIGHT"
      );
    }
    const { resources: existingTx } = await getTransactionsContainer().items
      .query({
        query: "SELECT TOP 1 * FROM c WHERE c.userId = @uidStr AND c.idempotencyKey = @ikey AND c.type = 'debit'",
        parameters: [
          { name: "@uidStr", value: String(userId) },
          { name: "@ikey", value: cleanIdemKey }
        ]
      })
      .fetchAll();

    if (existingTx && existingTx.length > 0) {
      const prevTx = mapTransactionDoc(existingTx[0]);
      const ownedAccs = await listLinkedAccountsForCustomer(userId);
      const src = ownedAccs.find((a) => a.id === prevTx.senderAccountId) || ownedAccs[0];
      return {
        success: true,
        duplicatePrevented: true,
        message: "Duplicate transfer prevented. This transaction was already completed.",
        transaction: prevTx,
        senderAccountId: prevTx.senderAccountId,
        newBalance: src ? src.availableBalance : undefined,
        isSimulated: true
      };
    }
    inFlightIdempotency.set(inflightKey, true);
  }

  try {
    // 1. Validate customer's linked accounts & strict ownership
    const acctContainer = getAccountsContainer();
    const { resources: ownedRawAccounts } = await acctContainer.items
      .query({
        query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid",
        parameters: [
          { name: "@uid", value: Number(userId) },
          { name: "@uidStr", value: String(userId) }
        ]
      })
      .fetchAll();

    let fromDoc = null;
    if (fromAccountId && String(fromAccountId).trim()) {
      const requested = String(fromAccountId).trim();
      fromDoc = resolveAccount(ownedRawAccounts || [], requested);
      if (!fromDoc) {
        const { resources: foreign } = await acctContainer.items
          .query({
            query: "SELECT TOP 1 c.id FROM c WHERE c.id = @aid OR c.accountId = @aid",
            parameters: [{ name: "@aid", value: requested }]
          })
          .fetchAll();
        if (foreign && foreign.length > 0) {
          throw createHttpError(
            "Unauthorized: you cannot transfer money from another customer's account.",
            403,
            "FORBIDDEN_ACCOUNT_ACCESS"
          );
        }
        if (!ownedRawAccounts || ownedRawAccounts.length === 0) {
          throw createHttpError(
            "You don't have any linked dummy bank accounts yet. Please create and link a dummy account first.",
            400,
            "NO_LINKED_ACCOUNTS"
          );
        }
        throw createHttpError("Selected source account was not found.", 404, "SOURCE_ACCOUNT_NOT_FOUND");
      }
    } else if (!ownedRawAccounts || ownedRawAccounts.length === 0) {
      throw createHttpError(
        "You don't have any linked dummy bank accounts yet. Please create and link a dummy account first.",
        400,
        "NO_LINKED_ACCOUNTS"
      );
    } else if (ownedRawAccounts.length === 1 || !requireAccountSelectionWhenMultiple) {
      fromDoc =
        ownedRawAccounts.find((a) => String(a.accountType || "").toLowerCase().includes("savings")) ||
        ownedRawAccounts[0];
    } else {
      throw createHttpError(
        "You have multiple linked accounts. Please specify which account to transfer from.",
        400,
        "ACCOUNT_SELECTION_REQUIRED",
        { accounts: ownedRawAccounts.map(mapToAccount) }
      );
    }

    if ((fromDoc.accountStatus || fromDoc.status || "Active").toLowerCase() !== "active") {
      throw createHttpError("Source account is not active.", 400, "ACCOUNT_INACTIVE");
    }

    // 2. Validate recipient / beneficiary
    let matchedBen = null;
    if (toBeneficiaryId) {
      const bens = await getBeneficiariesForCustomer(userId);
      matchedBen = bens.find((b) => b.beneficiaryId === toBeneficiaryId || b.id === toBeneficiaryId);
      if (!matchedBen) {
        throw createHttpError("Selected beneficiary was not found.", 404, "RECIPIENT_NOT_FOUND");
      }
    } else {
      const matches = await resolveBeneficiaryMatches(userId, toRecipient);
      if (matches.length === 0) {
        throw createHttpError(
          `Invalid or unknown beneficiary '${toRecipient}'. Please add them as a beneficiary or pick an existing one.`,
          404,
          "RECIPIENT_NOT_FOUND"
        );
      }
      if (matches.length > 1) {
        throw createHttpError(
          `Multiple recipients matched '${toRecipient}'. Please select the exact beneficiary.`,
          409,
          "AMBIGUOUS_RECIPIENT",
          { candidates: matches }
        );
      }
      matchedBen = matches[0];
    }

    if (!matchedBen.active) {
      throw createHttpError(`Beneficiary '${matchedBen.name}' is not active.`, 400, "BENEFICIARY_INACTIVE");
    }

    const toDoc = await findReceiverDummyAccount(matchedBen);
    if (toDoc && toDoc.id === fromDoc.id) {
      throw createHttpError("Sender and receiver accounts cannot be the same.", 400, "SELF_SAME_ACCOUNT");
    }

    // 3. Atomic optimistic-concurrency debit on sender account
    const { newBalance: updatedSenderBalance } = await updateAccountBalanceOptimistic(
      fromDoc.id,
      fromDoc.userId,
      (currentBal) => {
        if (currentBal < transferAmount) {
          throw createHttpError(
            `Insufficient funds. Available balance is ₹${currentBal.toLocaleString("en-IN")}.`,
            400,
            "INSUFFICIENT_FUNDS",
            { availableBalance: currentBal }
          );
        }
        return currentBal - transferAmount;
      }
    );

    // 4. Credit receiver dummy account if one exists (compensating rollback on failure)
    let updatedReceiverBalance = null;
    if (toDoc) {
      try {
        const creditRes = await updateAccountBalanceOptimistic(
          toDoc.id,
          toDoc.userId,
          (currentBal) => currentBal + transferAmount
        );
        updatedReceiverBalance = creditRes.newBalance;
      } catch (creditErr) {
        await updateAccountBalanceOptimistic(
          fromDoc.id,
          fromDoc.userId,
          (currentBal) => currentBal + transferAmount
        ).catch((rbErr) => console.error("[ROLLBACK CRITICAL FAILURE]:", rbErr));

        const failTxId = `TXN${Date.now()}${crypto.randomInt(1000, 9999)}`;
        const failNow = new Date().toISOString();
        await getTransactionsContainer().items.create({
          id: failTxId,
          transactionId: failTxId,
          customerId: String(userId),
          userId: String(userId),
          user_id: Number(userId),
          accountId: fromDoc.id,
          senderAccountId: fromDoc.id,
          receiverAccountId: toDoc.id,
          receiverName: matchedBen.name,
          type: "debit",
          transactionType: "Money Transfer",
          amount: transferAmount,
          currency: "INR",
          transactionStatus: "Failed",
          status: "Failed",
          transactionReference: `FINNYFAIL${Date.now()}`,
          description: `Failed demo transfer to ${matchedBen.name}`,
          category: "Transfer",
          isSimulated: true,
          timestamp: failNow,
          createdAt: failNow
        }).catch(() => {});

        throw createHttpError("Transfer failed while crediting recipient. Sender balance has been restored.", 500, "TRANSFER_ROLLBACK");
      }
    }

    // 5. Persist debit + optional credit transaction records
    const now = new Date().toISOString();
    const rand = crypto.randomInt(1000, 9999);
    const txId = `TXN${Date.now()}${rand}`;
    const txRef = `FINNYREF${Date.now()}${rand}`;
    const descText =
      description && String(description).trim()
        ? String(description).trim()
        : `Simulated transfer to ${matchedBen.name} (${matchedBen.bankName})`;

    const debitTxDoc = {
      id: txId,
      transactionId: txId,
      customerId: String(userId),
      userId: String(userId),
      user_id: Number(userId),
      accountId: fromDoc.id,
      senderAccountId: fromDoc.id,
      receiverAccountId: toDoc ? toDoc.id : matchedBen.fullAccountNumber || matchedBen.beneficiaryId,
      receiverName: matchedBen.name,
      type: "debit",
      transactionType: "Money Transfer",
      amount: transferAmount,
      currency: "INR",
      transactionStatus: "Successful",
      status: "Successful",
      transactionReference: txRef,
      description: descText,
      category: "Transfer",
      isSimulated: true,
      idempotencyKey: cleanIdemKey,
      timestamp: now,
      createdAt: now
    };

    await getTransactionsContainer().items.create(debitTxDoc);

    if (toDoc) {
      const senderUser = await getUserById(Number(userId)).catch(() => null);
      const senderName = senderUser
        ? [senderUser.first_name, senderUser.last_name].filter(Boolean).join(" ").trim() || `Customer ${userId}`
        : `Customer ${userId}`;
      const creditTxId = `TXN${Date.now()}${crypto.randomInt(1000, 9999)}`;
      await getTransactionsContainer().items.create({
        id: creditTxId,
        transactionId: creditTxId,
        customerId: String(toDoc.userId),
        userId: String(toDoc.userId),
        accountId: toDoc.id,
        senderAccountId: fromDoc.id,
        receiverAccountId: toDoc.id,
        receiverName: matchedBen.name,
        type: "credit",
        transactionType: "Money Received",
        amount: transferAmount,
        currency: "INR",
        transactionStatus: "Successful",
        status: "Successful",
        transactionReference: txRef,
        description: `Simulated transfer received from ${senderName}`,
        category: "Transfer",
        isSimulated: true,
        timestamp: now,
        createdAt: now
      });
    }

    return {
      success: true,
      message: `Your simulated transfer of ₹${transferAmount.toLocaleString("en-IN")} to ${matchedBen.name} was successful.`,
      transaction: mapTransactionDoc(debitTxDoc),
      senderAccountId: fromDoc.id,
      recipientName: matchedBen.name,
      receiverAccountCredited: Boolean(toDoc),
      receiverNewBalance: updatedReceiverBalance,
      newBalance: updatedSenderBalance,
      isSimulated: true
    };
  } finally {
    if (inflightKey) {
      inFlightIdempotency.delete(inflightKey);
    }
  }
}

async function getTransactionsForCustomer(userId, { accountId = null, beneficiaryName = null, limit = 25 } = {}) {
  const parsedLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  if (accountId) {
    // Strictly enforce account ownership
    await getAccountBalanceOwned(userId, accountId);
  }

  const parameters = [
    { name: "@uid", value: Number(userId) },
    { name: "@uidStr", value: String(userId) }
  ];
  let filter = "(c.userId = @uidStr OR c.user_id = @uid OR c.customerId = @uidStr)";
  if (accountId) {
    filter += " AND (c.accountId = @aid OR c.senderAccountId = @aid OR c.receiverAccountId = @aid)";
    parameters.push({ name: "@aid", value: String(accountId) });
  }

  const { resources } = await getTransactionsContainer().items
    .query({
      query: `SELECT * FROM c WHERE ${filter}`,
      parameters
    })
    .fetchAll();

  let mapped = resources.map(mapTransactionDoc);

  if (beneficiaryName) {
    const cleanBen = String(beneficiaryName).trim().toLowerCase();
    mapped = mapped.filter(
      (t) =>
        t.receiverName.toLowerCase().includes(cleanBen) ||
        t.description.toLowerCase().includes(cleanBen)
    );
  }

  mapped.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return mapped.slice(0, parsedLimit);
}

async function getTransactionStatusForCustomer(userId, transactionId) {
  if (transactionId === "latest") {
    const latestList = await getTransactionsForCustomer(userId, { limit: 1 });
    if (latestList.length === 0) {
      throw createHttpError("No transactions found for your account.", 404, "TRANSACTION_NOT_FOUND");
    }
    return latestList[0];
  }

  const { resources } = await getTransactionsContainer().items
    .query({
      query: "SELECT * FROM c WHERE c.id = @tid OR c.transactionId = @tid OR c.transactionReference = @tid",
      parameters: [{ name: "@tid", value: String(transactionId) }]
    })
    .fetchAll();

  if (!resources || resources.length === 0) {
    throw createHttpError("Transaction not found.", 404, "TRANSACTION_NOT_FOUND");
  }

  const owned = resources.find(
    (raw) => String(raw.userId || raw.user_id || raw.customerId) === String(userId)
  );
  if (!owned) {
    throw createHttpError(
      "Unauthorized: you cannot view another customer's transaction.",
      403,
      "FORBIDDEN_TRANSACTION_ACCESS"
    );
  }

  return mapTransactionDoc(owned);
}

module.exports = {
  DEMO_BANK_NAME,
  DEMO_IFSC_CODE,
  DEMO_OPENING_BALANCE,
  ensureSampleBeneficiariesSeeded,
  listLinkedAccountsForCustomer,
  getAccountBalanceOwned,
  createDummyBankAccountForUser,
  getBeneficiariesForCustomer,
  addBeneficiaryForCustomer,
  resolveBeneficiaryMatches,
  executeMoneyTransfer,
  getTransactionsForCustomer,
  getTransactionStatusForCustomer,
  mapTransactionDoc
};
