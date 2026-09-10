const crypto = require("crypto");
const axios = require("axios");
const { BlobServiceClient, generateBlobSASQueryParameters, BlobSASPermissions, StorageSharedKeyCredential } = require("@azure/storage-blob");

const {
  getUserInfoForUser,
  updateUserProfileInCosmos,
  getInvestmentsForUser,
  getStockIndices,
  searchUsersByName,
  openNewBankAccount,
  createLoanInService,
  getUserHistoryForUser,
  getAuditLogsContainer,
  getUsersContainer,
  encryptField,
  decryptField,
  ADK_BASE_URL,
  AZURE_SPEECH_KEY,
  AZURE_SPEECH_REGION,
  getCardsByUser,
  updateCardControlsInCosmos,
  setCardPrimaryInCosmos,
  createLoanApplicationInDb,
  createLoanDocumentInDb,
  getLoanApplicationsByUser,
  getLoanDocumentsByApplication,
  getLoanApplicationById,
  updateLoanApplicationStatus
} = require("../config/cosmosClient");

const { sendError, sendOTPEmail } = require("./authController");

// Memory OTP Stores for update profile & kyc
const updateProfileOtpStore = {}; // key: userId, value: { otp, phone, city, state, annualIncome, expiresAt }
const kycOtpStore = {};           // key: userId, value: { otp, kycType, kycNumber, nameOnDocument, expiresAt }

// -------------------------------------------------------------
// Azure Storage Client Setup
// -------------------------------------------------------------
const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
if (!connectionString) {
  console.warn("WARNING: AZURE_STORAGE_CONNECTION_STRING must be set in .env to use Azure Blob uploads.");
}

const blobServiceClient = connectionString ? BlobServiceClient.fromConnectionString(connectionString) : null;
const containerClient = blobServiceClient ? blobServiceClient.getContainerClient("new-accounts") : null;

let sharedKeyCredential = null;
if (connectionString) {
  const matchName = connectionString.match(/AccountName=([^;]+)/);
  const matchKey = connectionString.match(/AccountKey=([^;]+)/);
  if (matchName && matchKey) {
    sharedKeyCredential = new StorageSharedKeyCredential(matchName[1], matchKey[1]);
  }
}

async function uploadBufferToAzure(buffer, fileName, mimeType) {
  if (!containerClient) {
    throw new Error("Azure Blob Storage client is not initialized. Please verify AZURE_STORAGE_CONNECTION_STRING in your .env.");
  }

  await containerClient.createIfNotExists();
  const blockBlobClient = containerClient.getBlockBlobClient(fileName);
  
  await blockBlobClient.upload(buffer, buffer.length, {
    blobHTTPHeaders: { blobContentType: mimeType }
  });

  let url = blockBlobClient.url;

  if (sharedKeyCredential) {
    const sasToken = generateBlobSASQueryParameters({
      containerName: "new-accounts",
      blobName: fileName,
      permissions: BlobSASPermissions.parse("r"),
      startsOn: new Date(),
      expiresOn: new Date(Date.now() + 86400 * 1000 * 365 * 10), // 10 years
    }, sharedKeyCredential).toString();
    url = `${url}?${sasToken}`;
  }

  return url;
}

// -------------------------------------------------------------
// File Validation Helpers (from fileValidator.ts)
// -------------------------------------------------------------
const BLOCKED_EXTENSIONS = [
  "exe", "dll", "bat", "cmd", "sh", "bash", "pl", "py", "js", "ts",
  "html", "htm", "php", "jsp", "asp", "aspx", "cgi", "vbs", "scr",
  "msi", "jar", "phtml", "shtml", "com", "bin", "elf"
];

function validateImageFile(buffer, originalname, mimetype) {
  if (!buffer || buffer.length === 0) return { isValid: false, error: "File buffer is empty" };
  if (buffer.length > 5 * 1024 * 1024) return { isValid: false, error: "Image file is too large (max 5MB)" };

  const ext = originalname.split(".").pop()?.toLowerCase() || "";
  if (BLOCKED_EXTENSIONS.includes(ext)) return { isValid: false, error: "Dangerous or executable file extension is blocked" };

  const allowedImageExtensions = ["jpg", "jpeg", "png", "gif", "webp"];
  if (!allowedImageExtensions.includes(ext)) return { isValid: false, error: "Only image extensions (.jpg, .jpeg, .png, .gif, .webp) are allowed" };

  const allowedImageMimeTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  if (!allowedImageMimeTypes.includes(mimetype.toLowerCase())) return { isValid: false, error: "Invalid image mimetype" };

  const header = buffer.slice(0, 12).toString("hex").toUpperCase();
  const isJpeg = header.startsWith("FFD8FF");
  const isPng = header.startsWith("89504E470D0A1A0A");
  const isGif = header.startsWith("474946383761") || header.startsWith("474946383961");
  const isWebp = header.startsWith("52494646") && header.slice(16, 24) === "57454250";

  if (!isJpeg && !isPng && !isGif && !isWebp) return { isValid: false, error: "Invalid image file signatures (Magic Bytes check failed)" };
  return { isValid: true };
}

function validateAudioFile(buffer, originalname, mimetype) {
  if (!buffer || buffer.length === 0) return { isValid: false, error: "File buffer is empty" };
  if (buffer.length > 10 * 1024 * 1024) return { isValid: false, error: "Audio file is too large (max 10MB)" };

  const ext = originalname.split(".").pop()?.toLowerCase() || "";
  if (BLOCKED_EXTENSIONS.includes(ext)) return { isValid: false, error: "Dangerous file extension is blocked" };

  const allowedAudioExtensions = ["wav", "wave", "mp3", "aac", "m4a", "mp4"];
  if (!allowedAudioExtensions.includes(ext)) return { isValid: false, error: "Only audio extensions (.wav, .wave, .mp3, .aac, .m4a, .mp4) are allowed" };

  const allowedAudioMimeTypes = [
    "audio/wav", "audio/wave", "audio/x-wav", 
    "audio/mpeg", "audio/mp3", 
    "audio/aac", "audio/x-aac", 
    "audio/m4a", "audio/x-m4a", 
    "audio/mp4", "audio/x-mp4",
    "application/octet-stream"
  ];
  if (!allowedAudioMimeTypes.includes(mimetype.toLowerCase())) return { isValid: false, error: "Invalid audio mimetype" };

  const header = buffer.slice(0, 16).toString("hex").toUpperCase();
  const isWav = header.startsWith("52494646") && header.slice(16, 24) === "57415645";
  const isMp3 = header.startsWith("494433") || header.startsWith("FFF3") || header.startsWith("FFFB") || header.startsWith("FFF2");
  const isAac = header.startsWith("FFF1") || header.startsWith("FFF9");
  const isMp4 = header.slice(8, 24) === "66747970" || header.startsWith("0000001866747970") || header.startsWith("0000001C66747970") || header.includes("667479704D3441");

  if (!isWav && !isMp3 && !isAac && !isMp4) return { isValid: false, error: "Invalid audio file signatures (Magic Bytes check failed)" };
  return { isValid: true };
}

function validateDocumentFile(buffer, originalname, mimetype) {
  if (!buffer || buffer.length === 0) return { isValid: false, error: "File buffer is empty" };
  if (buffer.length > 10 * 1024 * 1024) return { isValid: false, error: "File is too large (max 10MB)" };

  const ext = originalname.split(".").pop()?.toLowerCase() || "";
  if (BLOCKED_EXTENSIONS.includes(ext)) return { isValid: false, error: "Dangerous file extension is blocked" };

  const allowedExtensions = ["pdf", "jpg", "jpeg", "png", "webp"];
  if (!allowedExtensions.includes(ext)) return { isValid: false, error: "Only PDF and image files (.pdf, .jpg, .jpeg, .png, .webp) are allowed" };

  const allowedMimeTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
  if (!allowedMimeTypes.includes(mimetype.toLowerCase())) return { isValid: false, error: "Invalid document mimetype" };

  const header = buffer.slice(0, 12).toString("hex").toUpperCase();
  const isPdf = header.startsWith("25504446");
  const isJpeg = header.startsWith("FFD8FF");
  const isPng = header.startsWith("89504E470D0A1A0A");
  const isWebp = header.startsWith("52494646") && header.slice(16, 24) === "57454250";

  if (!isPdf && !isJpeg && !isPng && !isWebp) return { isValid: false, error: "Invalid file header signatures (Magic Bytes check failed)" };
  return { isValid: true };
}

// -------------------------------------------------------------
// Security Audit Logging (from auditLogService.ts)
// -------------------------------------------------------------
function sortObjectKeys(obj) {
  if (obj === null || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sortObjectKeys);
  const sortedKeys = Object.keys(obj).sort();
  const sortedObj = {};
  for (const key of sortedKeys) {
    sortedObj[key] = sortObjectKeys(obj[key]);
  }
  return sortedObj;
}

function computeLogHash(log) {
  const data = `${log.sequenceNumber}|${log.timestamp}|${log.userId}|${log.action}|${log.status}|${log.details}|${log.previousHash}`;
  return crypto.createHash("sha256").update(data).digest("hex");
}

function computeLogSignature(hash) {
  const DB_ENCRYPTION_KEY = process.env.DB_ENCRYPTION_KEY || "default_encryption_secret_key_32_bytes";
  return crypto.createHmac("sha256", DB_ENCRYPTION_KEY).update(hash).digest("hex");
}

async function logEvent(params) {
  const container = getAuditLogsContainer();
  const timestamp = new Date().toISOString();

  let sequenceNumber = 1;
  let previousHash = "0000000000000000000000000000000000000000000000000000000000000000";

  try {
    const querySpec = { query: "SELECT TOP 1 * FROM c ORDER BY c.sequenceNumber DESC" };
    const { resources } = await container.items.query(querySpec).fetchAll();
    if (resources && resources.length > 0) {
      const prev = resources[0];
      sequenceNumber = (prev.sequenceNumber || 0) + 1;
      previousHash = prev.hash || "";
    }
  } catch (err) {
    console.error("[AUDIT LOG] Failed to fetch previous log, starting new chain:", err);
  }

  const sortedDetails = sortObjectKeys(params.details);
  const detailsStr = JSON.stringify(sortedDetails);
  const logDocCandidate = {
    sequenceNumber,
    timestamp,
    userId: params.userId,
    action: params.action,
    status: params.status,
    details: detailsStr,
    previousHash
  };

  const hash = computeLogHash(logDocCandidate);
  const signature = computeLogSignature(hash);

  const finalLogDoc = {
    id: crypto.randomUUID(),
    sequenceNumber,
    timestamp,
    userId: params.userId,
    action: params.action,
    status: params.status,
    details: params.details,
    previousHash,
    hash,
    signature,
    ip: params.ip || "unknown"
  };

  try {
    await container.items.create(finalLogDoc);
    console.log(`[AUDIT LOG] Logged action: ${params.action} (${params.status}) for user ${params.userId}`);

    if (params.action !== "anomaly_alert") {
      await detectAnomalies(params.userId, params.action, params.status, params.details, params.ip);
    }
  } catch (err) {
    console.error("[AUDIT LOG] Failed to save log entry or run anomaly check:", err);
  }
}

async function detectAnomalies(userId, action, status, details, ip) {
  if (userId <= 0) return;
  const container = getAuditLogsContainer();

  if (action === "login" && status === "failure") {
    try {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const querySpec = {
        query: "SELECT VALUE COUNT(1) FROM c WHERE c.userId = @uid AND c.action = 'login' AND c.status = 'failure' AND c.timestamp >= @time",
        parameters: [
          { name: "@uid", value: userId },
          { name: "@time", value: tenMinutesAgo }
        ]
      };
      const { resources } = await container.items.query(querySpec).fetchAll();
      const failedCount = resources[0] || 0;
      if (failedCount >= 3) {
        console.warn(`[SECURITY ALERT] ⚠️ Multiple failed logins detected for user: ${userId}`);
        await logEvent({
          userId,
          action: "anomaly_alert",
          status: "failure",
          ip,
          details: {
            type: "multiple_failed_logins",
            message: `Detected ${failedCount} failed login attempts in the last 10 minutes.`,
            failedCount
          }
        });
      }
    } catch (err) {
      console.error("[AUDIT LOG] failed logins velocity check failed:", err);
    }
  }

  if ((action === "transfer" || action === "send_money") && status === "success") {
    const amount = Number(details?.amount);

    if (amount && amount >= 50000) {
      console.warn(`[SECURITY ALERT] ⚠️ High-value transaction detected for user: ${userId}, Amount: ${amount}`);
      await logEvent({
        userId,
        action: "anomaly_alert",
        status: "failure",
        ip,
        details: {
          type: "high_value_transaction",
          message: `Transaction value of ${amount} INR exceeds threshold.`,
          amount,
          action
        }
      });
    }

    try {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const querySpec = {
        query: "SELECT VALUE COUNT(1) FROM c WHERE c.userId = @uid AND c.action IN ('transfer', 'send_money') AND c.status = 'success' AND c.timestamp >= @time",
        parameters: [
          { name: "@uid", value: userId },
          { name: "@time", value: fiveMinutesAgo }
        ]
      };
      const { resources } = await container.items.query(querySpec).fetchAll();
      const txCount = resources[0] || 0;
      if (txCount >= 5) {
        console.warn(`[SECURITY ALERT] ⚠️ Transaction velocity anomaly detected for user: ${userId}`);
        await logEvent({
          userId,
          action: "anomaly_alert",
          status: "failure",
          ip,
          details: {
            type: "high_frequency_transactions",
            message: `Detected ${txCount} successful transactions in the last 5 minutes.`,
            transactionCount: txCount
          }
        });
      }
    } catch (err) {
      console.error("[AUDIT LOG] transaction velocity anomaly check failed:", err);
    }
  }
}

// -------------------------------------------------------------
// Controller Actions
// -------------------------------------------------------------
async function getUserInfo(req, res) {
  const userId = res.locals.userId;
  try {
    const user = await getUserInfoForUser(userId);
    return res.json({ 
      user: {
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        annual_income: user.annual_income,
        city: user.city,
        state: user.state,
        kyc_status: user.kyc_status,
        user_id: user.user_id,
        phone: user.phone,
        risk_profile: user.risk_profile,
        loans: user.loans,
        type_of_loan: user.type_of_loan,
        loan_expiry_date: user.loan_expiry_date,
        rate_of_interest_for_loans: user.rate_of_interest_for_loans,
        all_loans: user.all_loans,
        assets: user.assets,
        balance: user.account_balance,
        avatar_url: user.avatar_url
      }
    });
  } catch (err) {
    logEvent({ userId, action: "get_user_info", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 404);
  }
}

async function updateUserProfile(req, res) {
  const userId = res.locals.userId;
  const { phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id } = req.body;
  try {
    const updated = await updateUserProfileInCosmos(userId, { phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id });
    logEvent({ userId, action: "update_profile", status: "success", ip: req.ip, details: { phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id } }).catch(console.error);
    return res.json({ message: "Profile updated successfully", user: updated });
  } catch (err) {
    logEvent({ userId, action: "update_profile", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function sendUpdateProfileOTP(req, res) {
  const userId = res.locals.userId;
  const { phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id } = req.body;
  try {
    const user = await getUserInfoForUser(userId);
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    updateProfileOtpStore[userId] = {
      otp,
      phone,
      city,
      state,
      annualIncome,
      electricity_provider,
      electricity_consumer_id,
      gas_provider,
      gas_consumer_id,
      expiresAt: Date.now() + 10 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [OTP SERVICE] Profile Update OTP code: ${otp}         │
│               User ID: ${userId}                        │
└────────────────────────────────────────────────────────┘
`);

    let previewUrl = null;
    if (user.email) {
      previewUrl = await sendOTPEmail(user.email, user.first_name, otp, "update_profile");
    }

    logEvent({ userId, action: "send_update_profile_otp", status: "success", ip: req.ip, details: { phone } }).catch(console.error);
    return res.json({
      message: "OTP sent successfully to your email",
      previewUrl
    });
  } catch (err) {
    logEvent({ userId, action: "send_update_profile_otp", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function verifyUpdateProfileOTP(req, res) {
  const userId = res.locals.userId;
  const { otp } = req.body;

  const record = updateProfileOtpStore[userId];
  if (!record) {
    return res.status(400).json({ error: "No active profile update request found. Please try again." });
  }

  if (record.expiresAt < Date.now()) {
    delete updateProfileOtpStore[userId];
    return res.status(400).json({ error: "Verification OTP has expired." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  try {
    const updated = await updateUserProfileInCosmos(userId, {
      phone: record.phone,
      city: record.city,
      state: record.state,
      annualIncome: record.annualIncome,
      electricity_provider: record.electricity_provider,
      electricity_consumer_id: record.electricity_consumer_id,
      gas_provider: record.gas_provider,
      gas_consumer_id: record.gas_consumer_id
    });

    delete updateProfileOtpStore[userId];
    logEvent({ userId, action: "verify_update_profile_otp", status: "success", ip: req.ip, details: { phone: record.phone } }).catch(console.error);

    return res.json({
      message: "Profile verification successful. Profile updated.",
      user: updated
    });
  } catch (err) {
    logEvent({ userId, action: "verify_update_profile_otp", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function sendKycOTP(req, res) {
  const userId = res.locals.userId;
  const { kycType, kycNumber, nameOnDocument, captchaInput, captchaExpected } = req.body;

  if (captchaInput !== captchaExpected) {
    return res.status(400).json({ error: "Captcha verification failed. Please try again." });
  }

  try {
    const user = await getUserInfoForUser(userId);
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    kycOtpStore[userId] = {
      otp,
      kycType,
      kycNumber,
      nameOnDocument,
      expiresAt: Date.now() + 10 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [OTP SERVICE] KYC OTP code: ${otp}                      │
│               User ID: ${userId}                        │
└────────────────────────────────────────────────────────┘
`);

    let previewUrl = null;
    if (user.email) {
      previewUrl = await sendOTPEmail(user.email, user.first_name, otp, "update_profile");
    }

    logEvent({ userId, action: "send_kyc_otp", status: "success", ip: req.ip, details: { kycType } }).catch(console.error);
    return res.json({
      message: "KYC verification OTP sent successfully to your email",
      previewUrl
    });
  } catch (err) {
    logEvent({ userId, action: "send_kyc_otp", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function verifyKycOTP(req, res) {
  const userId = res.locals.userId;
  const { otp } = req.body;

  const record = kycOtpStore[userId];
  if (!record) {
    return res.status(400).json({ error: "No active KYC verification request found." });
  }

  if (record.expiresAt < Date.now()) {
    delete kycOtpStore[userId];
    return res.status(400).json({ error: "KYC verification OTP has expired." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  try {
    const userContainer = getUsersContainer();
    const querySpec = {
      query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
      parameters: [
        { name: "@uid", value: userId },
        { name: "@uidStr", value: userId.toString() }
      ]
    };
    const { resources } = await userContainer.items.query(querySpec).fetchAll();
    if (resources.length === 0) throw new Error("User document not found.");

    const rawUserDoc = resources[0];
    rawUserDoc.kyc = {
      type: record.kycType,
      documentNumber: encryptField(record.kycNumber),
      status: "approved",
      verifiedAt: new Date().toISOString()
    };
    await userContainer.items.upsert(rawUserDoc);

    delete kycOtpStore[userId];
    logEvent({ userId, action: "verify_kyc_otp", status: "success", ip: req.ip, details: { kycType: record.kycType } }).catch(console.error);

    return res.json({
      message: "KYC verification successful.",
      kycStatus: "Approved"
    });
  } catch (err) {
    logEvent({ userId, action: "verify_kyc_otp", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function getUserHistory(req, res) {
  const userId = res.locals.userId;
  try {
    const history = await getUserHistoryForUser(userId);
    return res.json({ history });
  } catch (err) {
    logEvent({ userId, action: "get_user_history", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function getUserInvestments(req, res) {
  const userId = res.locals.userId;
  try {
    const investments = await getInvestmentsForUser(userId);
    return res.json({ investments });
  } catch (err) {
    logEvent({ userId, action: "get_user_investments", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function getStockIndicesData(req, res) {
  const userId = res.locals.userId;
  try {
    const indices = await getStockIndices();
    return res.json(indices);
  } catch (err) {
    logEvent({ userId, action: "get_stocks_indices", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function searchUsers(req, res) {
  const userId = res.locals.userId;
  const { q } = req.query;
  if (!q || typeof q !== "string") {
    return res.status(400).json({ error: "Query parameter 'q' is required" });
  }

  try {
    const matched = await searchUsersByName(q);
    return res.json({ users: matched });
  } catch (err) {
    logEvent({ userId, action: "search_users", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function openAccount(req, res) {
  const userId = res.locals.userId;
  const { data } = req.body;
  
  let photoFile = null;
  let signatureFile = null;
  
  if (req.files) {
    if (req.files.photo) photoFile = req.files.photo[0];
    if (req.files.signature) signatureFile = req.files.signature[0];
  }

  try {
    const parsedData = typeof data === "string" ? JSON.parse(data) : data;

    // Validate files if present
    if (photoFile) {
      const val = validateImageFile(photoFile.buffer, photoFile.originalname, photoFile.mimetype);
      if (!val.isValid) return res.status(400).json({ error: `Photo: ${val.error}` });
    }
    if (signatureFile) {
      const val = validateImageFile(signatureFile.buffer, signatureFile.originalname, signatureFile.mimetype);
      if (!val.isValid) return res.status(400).json({ error: `Signature: ${val.error}` });
    }

    // Upload to Azure Blob Storage
    let photoUrl = "";
    let signatureUrl = "";
    const timeLabel = Date.now();

    if (photoFile) {
      const ext = photoFile.originalname.split(".").pop() || "jpg";
      photoUrl = await uploadBufferToAzure(photoFile.buffer, `user_${userId}_photo_${timeLabel}.${ext}`, photoFile.mimetype);
    }
    if (signatureFile) {
      const ext = signatureFile.originalname.split(".").pop() || "jpg";
      signatureUrl = await uploadBufferToAzure(signatureFile.buffer, `user_${userId}_sig_${timeLabel}.${ext}`, signatureFile.mimetype);
    }

    const result = await openNewBankAccount(userId, parsedData, photoUrl, signatureUrl);
    logEvent({ userId, action: "open_account", status: "success", ip: req.ip, details: { accountType: result.accountType } }).catch(console.error);
    return res.json(result);
  } catch (err) {
    logEvent({ userId, action: "open_account", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function applyLoan(req, res) {
  const userId = res.locals.userId;
  const { data } = req.body;
  const reqFiles = req.files || [];

  try {
    const parsedData = typeof data === "string" ? JSON.parse(data) : data;

    // Validate uploaded files
    const filesArray = [];
    for (const f of reqFiles) {
      const val = validateDocumentFile(f.buffer, f.originalname, f.mimetype);
      if (!val.isValid) {
        return res.status(400).json({ error: `File ${f.originalname}: ${val.error}` });
      }
      filesArray.push(f);
    }

    // Upload to Azure Blob Storage
    const uploadedUrls = {};
    const timeLabel = Date.now();
    for (const file of filesArray) {
      const ext = file.originalname.split(".").pop() || "png";
      const fileName = `user_${userId}_loan_${parsedData.loanType || "general"}_${file.fieldname}_${timeLabel}.${ext}`;
      const url = await uploadBufferToAzure(file.buffer, fileName, file.mimetype);
      uploadedUrls[file.fieldname] = url;
    }

    // Process loan in db
    const interestRates = {
      personal: 10.5, home: 8.5, education: 9.2, vehicle: 7.8, gold: 11.0, business: 12.5, lap: 9.5
    };
    const lType = (parsedData.loanType || "personal").toLowerCase();
    const interestRate = interestRates[lType] || 9.5;

    const tenureMonths = parsedData.courseDuration ? Number(parsedData.courseDuration.replace(/[^0-9]/g, "")) * 12 : 60;
    const loanAmount = Number(parsedData.loanAmount || parsedData.expectedLoanAmount || 500000);

    const applicationDoc = {
      id: `application_${userId}_${lType}_${timeLabel}`,
      applicationId: `app_${userId}_${timeLabel}`,
      userId: userId.toString(),
      user_id: userId,
      type: parsedData.loanType || "Personal",
      amount: loanAmount,
      interestRate: interestRate,
      status: "pending",
      tenureMonths: tenureMonths,
      details: {
        fullName: parsedData.fullName,
        dob: parsedData.dob,
        mobile: parsedData.mobile,
        email: parsedData.email,
        resAddress: parsedData.resAddress,
        permAddress: parsedData.permAddress,
        kycType: parsedData.kycType,
        pan: parsedData.pan ? encryptField(parsedData.pan) : undefined,
        aadhaar: parsedData.aadhaar ? encryptField(parsedData.aadhaar) : undefined,
        passport: parsedData.passport ? encryptField(parsedData.passport) : undefined,
        employmentType: parsedData.employmentType,
        company: parsedData.company,
        experience: parsedData.experience,
        goldWeight: parsedData.goldWeight,
        expectedLoanAmount: parsedData.expectedLoanAmount,
        courseDuration: parsedData.courseDuration,
        coApplicantName: parsedData.coApplicantName,
        coApplicantAadhaar: parsedData.coApplicantAadhaar ? encryptField(parsedData.coApplicantAadhaar) : undefined,
        coApplicantPan: parsedData.coApplicantPan ? encryptField(parsedData.coApplicantPan) : undefined,
        businessName: parsedData.businessName,
        businessType: parsedData.businessType,
        existingEmis: parsedData.existingEmis,
        cibilScore: parsedData.cibilScore
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await createLoanApplicationInDb(applicationDoc);

    // Save uploaded documents mapping to loan_documents
    for (const [fieldname, url] of Object.entries(uploadedUrls)) {
      const docRecord = {
        id: `doc_${userId}_${fieldname}_${timeLabel}`,
        userId: userId.toString(),
        user_id: userId,
        applicationId: applicationDoc.applicationId,
        documentType: fieldname,
        documentUrl: url,
        createdAt: new Date().toISOString()
      };
      await createLoanDocumentInDb(docRecord);
    }

    logEvent({ userId, action: "apply_loan", status: "success", ip: req.ip, details: { loanType: applicationDoc.type, amount: loanAmount } }).catch(console.error);

    return res.json({
      success: true,
      applicationId: applicationDoc.applicationId,
      type: applicationDoc.type,
      amount: applicationDoc.amount,
      interestRate: applicationDoc.interestRate,
      status: applicationDoc.status,
      documents: uploadedUrls,
      message: "Loan application submitted successfully and is pending approval."
    });
  } catch (err) {
    logEvent({ userId, action: "apply_loan", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function getLoanApplications(req, res) {
  const userId = res.locals.userId;
  try {
    const apps = await getLoanApplicationsByUser(userId);
    const enrichedApps = [];
    for (const app of apps) {
      const docs = await getLoanDocumentsByApplication(app.applicationId);
      const documentMap = {};
      docs.forEach(d => {
        documentMap[d.documentType] = d.documentUrl;
      });
      enrichedApps.push({
        ...app,
        documents: documentMap
      });
    }
    return res.json({ success: true, applications: enrichedApps });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

async function approveLoan(req, res) {
  const userId = res.locals.userId;
  const { applicationId } = req.body;

  if (!applicationId) {
    return res.status(400).json({ error: "applicationId is required." });
  }

  try {
    const app = await getLoanApplicationById(userId, applicationId);
    if (!app) {
      return res.status(404).json({ error: "Loan application not found." });
    }

    if (app.status === "approved") {
      return res.status(400).json({ error: "This loan application has already been approved." });
    }

    await updateLoanApplicationStatus(userId, applicationId, "approved");

    const docs = await getLoanDocumentsByApplication(applicationId);
    const documentMap = {};
    docs.forEach(d => {
      documentMap[d.documentType] = d.documentUrl;
    });

    const randomSuffix = Math.floor(100000 + Math.random() * 900000).toString();
    const loanAccountNumber = `LN${randomSuffix}`;
    const tenureMonths = app.tenureMonths || 60;
    const startDate = new Date().toISOString().split("T")[0];
    const endDate = new Date(Date.now() + tenureMonths * 30.4375 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    const loanDoc = {
      id: `loan_${userId}_${app.type.toLowerCase()}_${Date.now()}`,
      loanId: `loan_${userId}_${Date.now()}`,
      userId: userId.toString(),
      user_id: userId,
      applicationId: applicationId,
      type: app.type,
      amount: app.amount,
      interestRate: app.interestRate,
      status: "active",
      accountNumber: encryptField(loanAccountNumber),
      tenure: { months: tenureMonths, startDate, endDate },
      details: app.details,
      documents: documentMap,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await createLoanInService(userId, loanDoc);
    logEvent({ userId, action: "approve_loan", status: "success", ip: req.ip, details: { loanId: loanDoc.loanId, type: loanDoc.type, amount: loanDoc.amount } }).catch(console.error);

    return res.json({
      success: true,
      message: "Loan application approved and active loan generated successfully.",
      loan: {
        loanId: loanDoc.loanId,
        accountNumber: loanAccountNumber,
        type: loanDoc.type,
        amount: loanDoc.amount,
        interestRate: loanDoc.interestRate,
        status: loanDoc.status,
        documents: documentMap
      }
    });
  } catch (err) {
    logEvent({ userId, action: "approve_loan", status: "failure", ip: req.ip, details: { error: err.message, applicationId } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function uploadAvatar(req, res) {
  const userId = res.locals.userId;
  const file = req.file;

  if (!file) return res.status(400).json({ error: "avatar image file is required" });

  const val = validateImageFile(file.buffer, file.originalname, file.mimetype);
  if (!val.isValid) return res.status(400).json({ error: val.error });

  try {
    const ext = file.originalname.split(".").pop() || "jpg";
    const fileName = `user_${userId}_avatar_${Date.now()}.${ext}`;
    const avatarUrl = await uploadBufferToAzure(file.buffer, fileName, file.mimetype);

    const userContainer = getUsersContainer();
    const querySpec = {
      query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid OR c.user_id = @uidStr",
      parameters: [
        { name: "@uid", value: userId },
        { name: "@uidStr", value: userId.toString() }
      ]
    };
    const { resources } = await userContainer.items.query(querySpec).fetchAll();
    if (resources.length === 0) throw new Error("User document not found.");

    const rawUserDoc = resources[0];
    rawUserDoc.avatar_url = avatarUrl;
    if (!rawUserDoc.documents) rawUserDoc.documents = {};
    rawUserDoc.documents.photoUrl = avatarUrl;
    
    await userContainer.items.upsert(rawUserDoc);
    logEvent({ userId, action: "upload_avatar", status: "success", ip: req.ip, details: { avatarUrl } }).catch(console.error);

    return res.json({ success: true, avatarUrl });
  } catch (err) {
    logEvent({ userId, action: "upload_avatar", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

// -------------------------------------------------------------
// STT & Chat Handling (from speechController/chatController)
// -------------------------------------------------------------
function inferAzureContentType(file) {
  const mimetype = (file.mimetype || "").toLowerCase();
  const original = (file.originalname || "").toLowerCase();

  const looksLikeWav = mimetype.includes("wav") || original.endsWith(".wav") || original.endsWith(".wave");
  if (looksLikeWav) return "audio/wav; codecs=audio/pcm; samplerate=16000";

  const looksLikeAac = mimetype.includes("aac") || mimetype.includes("x-aac") || original.endsWith(".aac") || original.endsWith(".m4a") || original.endsWith(".mp4");
  if (looksLikeAac) return "audio/aac";

  const looksLikeMp3 = mimetype.includes("mpeg") || original.endsWith(".mp3");
  if (looksLikeMp3) return "audio/mpeg";

  return file.mimetype || "application/octet-stream";
}

async function transcribeWithAzureSpeech(args) {
  const { audioBuffer, contentType, language } = args;

  if (!AZURE_SPEECH_KEY || !AZURE_SPEECH_REGION) {
    throw new Error("Azure Speech is not configured. Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION.");
  }

  const endpoint = `https://${AZURE_SPEECH_REGION}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1`;
  const url = `${endpoint}?language=${encodeURIComponent(language || "en-IN")}`;

  const response = await axios.post(url, audioBuffer, {
    headers: {
      "Ocp-Apim-Subscription-Key": AZURE_SPEECH_KEY,
      "Content-Type": contentType,
      Accept: "application/json"
    },
    timeout: 30000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    responseType: "json"
  });

  const data = response.data ?? {};
  const text =
    (typeof data?.DisplayText === "string" && data.DisplayText) ||
    (typeof data?.displayText === "string" && data.displayText) ||
    (typeof data?.text === "string" && data.text) ||
    (typeof data?.NBest?.[0]?.Display === "string" && data.NBest[0].Display) ||
    (typeof data?.combinedRecognizedPhrases?.[0]?.display === "string" && data.combinedRecognizedPhrases[0].display);

  if (!text || typeof text !== "string" || !text.trim()) {
    const status = data?.RecognitionStatus ?? data?.recognitionStatus ?? "unknown";
    throw new Error(`Azure STT returned no text (status: ${status})`);
  }

  return text.trim();
}

async function postSpeechToText(req, res) {
  const userId = res.locals.userId;
  const file = req.file;
  const languageRaw = req.body?.language ?? req.query?.language ?? "en-IN";
  const language = typeof languageRaw === "string" && languageRaw.trim() ? languageRaw.trim() : "en-IN";

  if (!file) return res.status(400).json({ error: "audio file is required (field name: audio)" });
  if (!file.buffer || file.buffer.length === 0) return res.status(400).json({ error: "audio file was empty" });

  const val = validateAudioFile(file.buffer, file.originalname, file.mimetype);
  if (!val.isValid) {
    console.log(`[BACKEND] ❌ Audio Validation Failed: ${val.error}`);
    return res.status(400).json({ error: val.error });
  }

  try {
    const contentType = inferAzureContentType(file);
    const text = await transcribeWithAzureSpeech({
      audioBuffer: file.buffer,
      contentType,
      language
    });

    logEvent({ userId, action: "speech_to_text", status: "success", ip: req.ip, details: { language, fileSize: file.size } }).catch(console.error);
    return res.json({ text });
  } catch (err) {
    console.error("Speech STT error:", err.message);
    logEvent({ userId, action: "speech_to_text", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 502);
  }
}

async function postChat(req, res) {
  const userId = res.locals.userId;
  const { message, language } = req.body ?? {};

  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "message is required" });
  }

  // Short i18n language code (en/ta/te/kn/ko); the ADK agent replies in this language.
  const replyLanguage = typeof language === "string" && language.trim() ? language.trim() : "en";

  try {
    const response = await axios.post(`${ADK_BASE_URL}/adk/chat`, {
      message,
      user_id: userId,
      language: replyLanguage
    });

    logEvent({ userId, action: "chat", status: "success", ip: req.ip, details: { messageLength: message.length } }).catch(console.error);
    return res.json(response.data);
  } catch (err) {
    console.error("Error calling ADK service:", err);
    logEvent({ userId, action: "chat", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return res.status(502).json({
      error: "Failed to reach ADK service",
      ...(process.env.NODE_ENV === "production" ? {} : { details: err.message ?? "Check that the ADK FastAPI server is running" })
    });
  }
}

// -------------------------------------------------------------
// Admin Audit Logging
// -------------------------------------------------------------
async function getAuditLogsList(userIdVal) {
  const container = getAuditLogsContainer();
  try {
    let querySpec;
    if (userIdVal) {
      querySpec = {
        query: "SELECT * FROM c WHERE c.userId = @uid ORDER BY c.sequenceNumber DESC",
        parameters: [{ name: "@uid", value: userIdVal }]
      };
    } else {
      querySpec = { query: "SELECT * FROM c ORDER BY c.sequenceNumber DESC" };
    }
    const { resources } = await container.items.query(querySpec).fetchAll();
    return resources;
  } catch (err) {
    console.error("[AUDIT LOG] Failed to fetch logs:", err);
    return [];
  }
}

async function verifyAuditLogsIntegrity() {
  const container = getAuditLogsContainer();
  const corruptedLogIds = [];

  try {
    const querySpec = { query: "SELECT * FROM c ORDER BY c.sequenceNumber ASC" };
    const { resources: logs } = await container.items.query(querySpec).fetchAll();

    let expectedPreviousHash = "0000000000000000000000000000000000000000000000000000000000000000";

    for (const log of logs) {
      if (log.previousHash !== expectedPreviousHash) {
        console.warn(`[AUDIT INTEGRITY] Hash chain broken at seq ${log.sequenceNumber}`);
        corruptedLogIds.push(log.id);
      }

      const sortedDetails = sortObjectKeys(log.details);
      const detailsStr = JSON.stringify(sortedDetails);
      const logDocCandidate = {
        sequenceNumber: log.sequenceNumber,
        timestamp: log.timestamp,
        userId: log.userId,
        action: log.action,
        status: log.status,
        details: detailsStr,
        previousHash: log.previousHash
      };
      
      const calculatedHash = computeLogHash(logDocCandidate);
      if (log.hash !== calculatedHash) {
        console.warn(`[AUDIT INTEGRITY] Hash mismatch at seq ${log.sequenceNumber}`);
        if (!corruptedLogIds.includes(log.id)) corruptedLogIds.push(log.id);
      }

      const calculatedSignature = computeLogSignature(log.hash);
      if (log.signature !== calculatedSignature) {
        console.warn(`[AUDIT INTEGRITY] Signature mismatch at seq ${log.sequenceNumber}`);
        if (!corruptedLogIds.includes(log.id)) corruptedLogIds.push(log.id);
      }

      expectedPreviousHash = log.hash;
    }
  } catch (err) {
    console.error("[AUDIT INTEGRITY] Verification failed:", err);
    return { isValid: false, corruptedLogIds };
  }

  return { isValid: corruptedLogIds.length === 0, corruptedLogIds };
}

async function getAdminAuditLogs(req, res) {
  const userId = res.locals.userId;
  try {
    const logs = await getAuditLogsList();
    return res.json({ logs });
  } catch (err) {
    logEvent({ userId, action: "get_admin_audit_logs", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function verifyAdminAuditLogs(req, res) {
  const userId = res.locals.userId;
  try {
    const verification = await verifyAuditLogsIntegrity();
    return res.json(verification);
  } catch (err) {
    logEvent({ userId, action: "verify_admin_audit_logs", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function getUserCards(req, res) {
  const userId = res.locals.userId;
  try {
    const cards = await getCardsByUser(userId);
    return res.json({ cards });
  } catch (err) {
    logEvent({ userId, action: "get_user_cards", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function postUpdateCardControls(req, res) {
  const userId = res.locals.userId;
  const { cardId, controls } = req.body;
  try {
    const updatedCard = await updateCardControlsInCosmos(userId, cardId, controls);
    logEvent({ userId, action: "update_card_controls", status: "success", ip: req.ip, details: { cardId, controls } }).catch(console.error);
    return res.json({ success: true, card: updatedCard });
  } catch (err) {
    logEvent({ userId, action: "update_card_controls", status: "failure", ip: req.ip, details: { error: err.message, cardId } }).catch(console.error);
    return sendError(res, err, 400);
  }
}

async function postSetCardPrimary(req, res) {
  const userId = res.locals.userId;
  const { cardId } = req.body;
  try {
    const updatedCard = await setCardPrimaryInCosmos(userId, cardId);
    logEvent({ userId, action: "set_card_primary", status: "success", ip: req.ip, details: { cardId } }).catch(console.error);
    return res.json({ success: true, card: updatedCard });
  } catch (err) {
    logEvent({ userId, action: "set_card_primary", status: "failure", ip: req.ip, details: { error: err.message, cardId } }).catch(console.error);
    return sendError(res, err, 400);
  }
}

async function depositMoney(req, res) {
  const userId = res.locals.userId;
  const { amount } = req.body;

  if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
    return res.status(400).json({ error: "Invalid deposit amount." });
  }

  try {
    const { depositMoneyToUser } = require("../config/cosmosClient");
    const updatedUser = await depositMoneyToUser(userId, Number(amount));
    
    logEvent({ userId, action: "deposit_money", status: "success", ip: req.ip, details: { amount: Number(amount) } }).catch(console.error);
    
    return res.json({ 
      success: true, 
      user: {
        first_name: updatedUser.first_name,
        last_name: updatedUser.last_name,
        email: updatedUser.email,
        annual_income: updatedUser.annual_income,
        city: updatedUser.city,
        state: updatedUser.state,
        kyc_status: updatedUser.kyc_status,
        user_id: updatedUser.user_id,
        phone: updatedUser.phone,
        risk_profile: updatedUser.risk_profile,
        loans: updatedUser.loans,
        type_of_loan: updatedUser.type_of_loan,
        loan_expiry_date: updatedUser.loan_expiry_date,
        rate_of_interest_for_loans: updatedUser.rate_of_interest_for_loans,
        all_loans: updatedUser.all_loans,
        assets: updatedUser.assets,
        balance: updatedUser.account_balance,
        avatar_url: updatedUser.avatar_url
      }
    });
  } catch (err) {
    logEvent({ userId, action: "deposit_money", status: "failure", ip: req.ip, details: { error: err.message, amount } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

module.exports = {
  logEvent,
  getUserInfo,
  updateUserProfile,
  sendUpdateProfileOTP,
  verifyUpdateProfileOTP,
  sendKycOTP,
  verifyKycOTP,
  getUserHistory,
  getUserInvestments,
  getStockIndicesData,
  searchUsers,
  openAccount,
  applyLoan,
  uploadAvatar,
  postSpeechToText,
  postChat,
  getAdminAuditLogs,
  verifyAdminAuditLogs,
  getUserCards,
  postUpdateCardControls,
  postSetCardPrimary,
  depositMoney,
  getLoanApplications,
  approveLoan,
  sendError
};
