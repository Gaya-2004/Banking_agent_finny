const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../config/cosmosClient");

const tokenBlacklist = new Set();
const activeSessions = new Map();

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(";").forEach((cookie) => {
    const parts = cookie.split("=");
    const key = parts.shift()?.trim();
    if (key) {
      list[key] = decodeURIComponent(parts.join("="));
    }
  });
  return list;
}

/**
 * Middleware to authenticate requests using JWT tokens.
 */
function authenticateJWT(req, res, next) {
  let token = undefined;

  // 1. Try to read token from HTTP-only cookie
  const cookies = parseCookies(req.headers.cookie);
  if (cookies["token"]) {
    token = cookies["token"];
  }

  // 2. Try to read token from Authorization header
  const authHeader = req.header("Authorization");
  if (authHeader) {
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Invalid authorization header format." });
    }
    const tokenPart = authHeader.split(" ")[1];
    const jwtRegex = /^[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*$/;
    if (!tokenPart || !jwtRegex.test(tokenPart)) {
      return res.status(401).json({ error: "Invalid authorization token format." });
    }
    if (!token) {
      token = tokenPart;
    }
  }

  // 3. Try to read token from query parameter (for file downloads)
  if (!token && req.query.token) {
    const jwtRegex = /^[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*$/;
    if (!jwtRegex.test(req.query.token)) {
      return res.status(401).json({ error: "Invalid token query parameter format." });
    }
    token = req.query.token;
  }

  if (token) {
    if (tokenBlacklist.has(token)) {
      return res.status(401).json({ error: "Session has been invalidated. Please log in again." });
    }
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      
      // Verify active session registry
      if (decoded.sessionId) {
        const sessions = activeSessions.get(decoded.userId);
        if (!sessions || !sessions.has(decoded.sessionId)) {
          return res.status(401).json({ error: "Session is inactive or has been invalidated." });
        }
      }

      res.locals.userId = decoded.userId;
      res.locals.role = decoded.role || "user";
      return next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired token." });
    }
  }

  // Fallback / legacy support (only allowed in non-production environments)
  const legacyHeader = req.header("x-demo-user");
  if (legacyHeader) {
    if (!/^\d+$/.test(legacyHeader)) {
      return res.status(400).json({ error: "Invalid x-demo-user header format." });
    }
    if (process.env.NODE_ENV !== "production") {
      const slot = Number(legacyHeader);
      res.locals.userId = Number.isNaN(slot) ? 1 : slot;
      res.locals.role = "user";
      return next();
    }
  }

  return res.status(401).json({ error: "Authentication required." });
}

// -------------------------------------------------------------
// Sanitization & Validation Middlewares (from validation.ts)
// -------------------------------------------------------------
function sanitizeString(str) {
  if (typeof str !== "string") return "";
  let clean = str.trim();
  clean = clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
  return clean;
}

function validateEmail(email) {
  if (typeof email !== "string") return false;
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email.toLowerCase().trim());
}

function validatePhone(phone) {
  if (typeof phone !== "string") return false;
  const clean = phone.replace(/[^0-9+\-()\s]/g, "");
  return clean.length >= 8 && clean.length <= 20;
}

function validateOtp(otp) {
  if (typeof otp !== "string" && typeof otp !== "number") return false;
  const str = String(otp).trim();
  return /^[0-9]{6}$/.test(str);
}

function validateLogin(req, res, next) {
  const { payload, captchaInput, captchaExpected, isBiometric, isVoice } = req.body;
  if (!payload || typeof payload !== "string" || !payload.trim()) {
    return res.status(400).json({ error: "Payload is required and must be a valid string." });
  }
  req.body.payload = payload.trim();

  const isBiometricLogin = isBiometric === true || isBiometric === "true" || isBiometric === 1 || isBiometric === "1";
  const isVoiceLogin = isVoice === true || isVoice === "true" || isVoice === 1 || isVoice === "1";

  if (!isBiometricLogin && !isVoiceLogin) {
    if (!captchaInput || !captchaExpected) {
      return res.status(400).json({ error: "Captcha verification is required." });
    }
    const cleanCaptchaInput = sanitizeString(captchaInput).toUpperCase();
    const cleanCaptchaExpected = sanitizeString(captchaExpected).toUpperCase();
    if (cleanCaptchaInput !== cleanCaptchaExpected) {
      return res.status(400).json({ error: "Captcha verification failed. Please try again." });
    }
  }

  next();
}

function validateSendOTP(req, res, next) {
  const { userIdOrPhone } = req.body;
  if (!userIdOrPhone) {
    return res.status(400).json({ error: "User ID or phone number is required." });
  }
  req.body.userIdOrPhone = sanitizeString(String(userIdOrPhone));
  next();
}

function validateVerifyOTP(req, res, next) {
  const { userId, otp } = req.body;
  if (!userId) {
    return res.status(400).json({ error: "User ID is required." });
  }
  const uId = Number(userId);
  if (isNaN(uId) || uId <= 0) {
    return res.status(400).json({ error: "Invalid User ID format." });
  }
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Incorrect or invalid OTP format. Must be a 6-digit code." });
  }
  req.body.userId = uId;
  req.body.otp = String(otp).trim();
  next();
}

function validateSendUnlockOTP(req, res, next) {
  const { identifier } = req.body;
  if (!identifier) {
    return res.status(400).json({ error: "User ID, email, or phone number is required." });
  }
  req.body.identifier = sanitizeString(String(identifier));
  next();
}

function validateVerifyUnlockOTP(req, res, next) {
  const { userId, otp } = req.body;
  if (!userId) {
    return res.status(400).json({ error: "User ID is required." });
  }
  const uId = Number(userId);
  if (isNaN(uId) || uId <= 0) {
    return res.status(400).json({ error: "Invalid User ID format." });
  }
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Incorrect or invalid OTP format. Must be a 6-digit code." });
  }
  req.body.userId = uId;
  req.body.otp = String(otp).trim();
  next();
}

function validateSendRegisterOTP(req, res, next) {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }

  req.body.name = sanitizeString(String(name));
  req.body.email = String(email).toLowerCase().trim();
  req.body.password = String(password);

  if (!req.body.name) {
    return res.status(400).json({ error: "Valid name is required." });
  }
  if (!validateEmail(req.body.email)) {
    return res.status(400).json({ error: "Valid email address is required." });
  }
  next();
}

function validateVerifyRegisterOTP(req, res, next) {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ error: "Email and OTP are required." });
  }
  req.body.email = String(email).toLowerCase().trim();
  req.body.otp = String(otp).trim();

  if (!validateEmail(req.body.email)) {
    return res.status(400).json({ error: "Valid email address is required." });
  }
  if (!validateOtp(req.body.otp)) {
    return res.status(400).json({ error: "Incorrect or invalid OTP format. Must be a 6-digit code." });
  }
  next();
}

function validateUpdateProfileDirect(req, res, next) {
  const { phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id } = req.body;

  if (phone !== undefined) {
    if (phone !== "" && !validatePhone(phone)) {
      return res.status(400).json({ error: "Invalid phone number format." });
    }
    req.body.phone = sanitizeString(phone);
  }
  if (city !== undefined) {
    req.body.city = sanitizeString(city);
  }
  if (state !== undefined) {
    req.body.state = sanitizeString(state);
  }
  if (annualIncome !== undefined) {
    const amt = Number(annualIncome);
    if (isNaN(amt) || amt < 0) {
      return res.status(400).json({ error: "Annual income must be a valid positive number." });
    }
    req.body.annualIncome = amt;
  }
  if (electricity_provider !== undefined) {
    req.body.electricity_provider = sanitizeString(electricity_provider);
  }
  if (electricity_consumer_id !== undefined) {
    req.body.electricity_consumer_id = sanitizeString(electricity_consumer_id);
  }
  if (gas_provider !== undefined) {
    req.body.gas_provider = sanitizeString(gas_provider);
  }
  if (gas_consumer_id !== undefined) {
    req.body.gas_consumer_id = sanitizeString(gas_consumer_id);
  }
  next();
}

function validateSendUpdateProfileOTP(req, res, next) {
  const { phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id } = req.body;
  if (!phone || !validatePhone(phone)) {
    return res.status(400).json({ error: "A valid phone number is required to send verification OTP." });
  }
  req.body.phone = sanitizeString(phone);
  if (city !== undefined) req.body.city = sanitizeString(city);
  if (state !== undefined) req.body.state = sanitizeString(state);
  if (annualIncome !== undefined) {
    const amt = Number(annualIncome);
    if (!isNaN(amt) && amt >= 0) req.body.annualIncome = amt;
  }
  if (electricity_provider !== undefined) req.body.electricity_provider = sanitizeString(electricity_provider);
  if (electricity_consumer_id !== undefined) req.body.electricity_consumer_id = sanitizeString(electricity_consumer_id);
  if (gas_provider !== undefined) req.body.gas_provider = sanitizeString(gas_provider);
  if (gas_consumer_id !== undefined) req.body.gas_consumer_id = sanitizeString(gas_consumer_id);
  next();
}

function validateVerifyUpdateProfileOTP(req, res, next) {
  const { otp, phone, city, state, annualIncome, electricity_provider, electricity_consumer_id, gas_provider, gas_consumer_id } = req.body;
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Verification OTP is required and must be a 6-digit code." });
  }
  if (!phone || !validatePhone(phone)) {
    return res.status(400).json({ error: "A valid phone number is required." });
  }
  if (!city || !state) {
    return res.status(400).json({ error: "City and state are required." });
  }
  const amt = Number(annualIncome);
  if (isNaN(amt) || amt < 0) {
    return res.status(400).json({ error: "Annual income must be a valid positive number." });
  }

  req.body.otp = String(otp).trim();
  req.body.phone = sanitizeString(phone);
  req.body.city = sanitizeString(city);
  req.body.state = sanitizeString(state);
  req.body.annualIncome = amt;
  
  if (electricity_provider !== undefined) req.body.electricity_provider = sanitizeString(electricity_provider);
  if (electricity_consumer_id !== undefined) req.body.electricity_consumer_id = sanitizeString(electricity_consumer_id);
  if (gas_provider !== undefined) req.body.gas_provider = sanitizeString(gas_provider);
  if (gas_consumer_id !== undefined) req.body.gas_consumer_id = sanitizeString(gas_consumer_id);
  
  next();
}

function validateSendKycOTP(req, res, next) {
  const { kycType, kycNumber, nameOnDocument, captchaInput, captchaExpected } = req.body;

  if (!kycType || !kycNumber || !nameOnDocument || !captchaInput || !captchaExpected) {
    return res.status(400).json({ error: "All fields including Captcha are required." });
  }

  const cleanKycType = sanitizeString(kycType).toLowerCase();
  const cleanKycNumber = sanitizeString(kycNumber).replace(/\s/g, "");
  const cleanNameOnDocument = sanitizeString(nameOnDocument);
  const cleanCaptchaInput = sanitizeString(captchaInput);
  const cleanCaptchaExpected = sanitizeString(captchaExpected);

  if (!["aadhaar", "pan", "passport"].includes(cleanKycType)) {
    return res.status(400).json({ error: "Invalid KYC identification type." });
  }

  if (cleanKycType === "aadhaar" && cleanKycNumber.length !== 12) {
    return res.status(400).json({ error: "Aadhaar number must be exactly 12 digits." });
  } else if (cleanKycType === "pan" && cleanKycNumber.length !== 10) {
    return res.status(400).json({ error: "PAN Card number must be exactly 10 characters." });
  } else if (cleanKycType === "passport" && (cleanKycNumber.length < 8 || cleanKycNumber.length > 9)) {
    return res.status(400).json({ error: "Passport number must be 8 or 9 characters." });
  }

  req.body.kycType = cleanKycType;
  req.body.kycNumber = cleanKycNumber;
  req.body.nameOnDocument = cleanNameOnDocument;
  req.body.captchaInput = cleanCaptchaInput;
  req.body.captchaExpected = cleanCaptchaExpected;
  next();
}

function validateVerifyKycOTP(req, res, next) {
  const { otp } = req.body;
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Verification OTP is required and must be a 6-digit code." });
  }
  req.body.otp = String(otp).trim();
  next();
}

function validateOpenAccount(req, res, next) {
  const { data } = req.body;
  if (!data) {
    return res.status(400).json({ error: "Form registration data is required." });
  }

  let parsed;
  try {
    parsed = typeof data === "string" ? JSON.parse(data) : data;
  } catch (e) {
    return res.status(400).json({ error: "Form data must be valid JSON." });
  }

  parsed.fullName = sanitizeString(parsed.fullName);
  parsed.parentName = sanitizeString(parsed.parentName);
  parsed.maritalStatus = sanitizeString(parsed.maritalStatus);
  parsed.occupation = sanitizeString(parsed.occupation);
  parsed.company = sanitizeString(parsed.company);
  parsed.nomineeName = sanitizeString(parsed.nomineeName);
  parsed.nomineeRelation = sanitizeString(parsed.nomineeRelation);

  if (!parsed.fullName) return res.status(400).json({ error: "Full name is required." });
  if (!parsed.dob) return res.status(400).json({ error: "Date of birth is required." });
  if (!parsed.gender) return res.status(400).json({ error: "Gender is required." });

  if (parsed.email && !validateEmail(parsed.email)) {
    return res.status(400).json({ error: "A valid email address is required." });
  }

  if (parsed.mobile && !validatePhone(parsed.mobile)) {
    return res.status(400).json({ error: "A valid mobile number is required." });
  }

  const incomeVal = Number(parsed.income);
  if (isNaN(incomeVal) || incomeVal < 0) {
    return res.status(400).json({ error: "Annual income must be a valid positive number." });
  }
  parsed.income = incomeVal;

  req.body.data = JSON.stringify(parsed);
  next();
}

function validateTransfer(req, res, next) {
  const { fromAccountId, toAccountId, amount } = req.body ?? {};

  if (!fromAccountId || !toAccountId || !amount) {
    return res.status(400).json({ error: "fromAccountId, toAccountId and amount are required." });
  }

  const amt = Number(amount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: "Transfer amount must be a valid positive number greater than zero." });
  }

  req.body.fromAccountId = sanitizeString(fromAccountId);
  req.body.toAccountId = sanitizeString(toAccountId);
  req.body.amount = amt;
  next();
}

function sanitizeRecipient(str) {
  // Light sanitization for recipient identifiers (UPI IDs, phone numbers, names).
  // We only strip potentially dangerous script/tag patterns, but preserve
  // valid characters including '@', '-', '+', '/', digits and letters.
  if (typeof str !== "string") return String(str ?? "").trim();
  return str
    .trim()
    .replace(/<[^>]*>/g, "") // strip HTML tags
    .replace(/javascript\s*:/gi, "") // strip JS protocol
    .slice(0, 256); // hard cap length
}

function validateSendMoney(req, res, next) {
  // Coerce fromAccountId to string to support numeric IDs passed from the agent
  const rawFrom = req.body?.fromAccountId;
  const fromAccountId = rawFrom !== undefined && rawFrom !== null ? String(rawFrom) : '';
  const { toUserPhoneOrName, amount } = req.body ?? {};

  // fromAccountId may be empty — backend will auto-resolve to primary/savings account
  if (!toUserPhoneOrName || !amount) {
    return res.status(400).json({ error: "toUserPhoneOrName and amount are required." });
  }

  const amt = Number(amount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: "Amount must be a valid positive number greater than zero." });
  }

  req.body.fromAccountId = fromAccountId ? sanitizeString(fromAccountId.trim()) : '';
  // Use light sanitization for recipient to preserve UPI IDs, phone numbers, etc.
  req.body.toUserPhoneOrName = sanitizeRecipient(toUserPhoneOrName);
  req.body.amount = amt;
  next();
}

function validateApplyLoan(req, res, next) {
  const { data } = req.body;
  if (!data) {
    return res.status(400).json({ error: "Form registration data is required." });
  }

  let parsed;
  try {
    parsed = typeof data === "string" ? JSON.parse(data) : data;
  } catch (e) {
    return res.status(400).json({ error: "Form data must be valid JSON." });
  }

  parsed.fullName = sanitizeString(parsed.fullName);
  parsed.dob = sanitizeString(parsed.dob);
  parsed.mobile = sanitizeString(parsed.mobile);
  parsed.email = sanitizeString(parsed.email);
  parsed.resAddress = sanitizeString(parsed.resAddress);
  parsed.permAddress = sanitizeString(parsed.permAddress);
  parsed.loanType = sanitizeString(parsed.loanType || parsed.typeOfLoan);

  if (!parsed.fullName) return res.status(400).json({ error: "Full name is required." });
  if (!parsed.dob) return res.status(400).json({ error: "Date of birth is required." });
  if (!parsed.mobile) return res.status(400).json({ error: "Mobile number is required." });
  if (!parsed.email) return res.status(400).json({ error: "Email address is required." });
  if (!parsed.loanType) return res.status(400).json({ error: "Loan type is required." });

  req.body.data = JSON.stringify(parsed);
  next();
}

function validatePayBill(req, res, next) {
  const rawAccount = req.body?.accountId;
  const accountId = rawAccount !== undefined && rawAccount !== null ? String(rawAccount) : '';
  const { billerName, consumerId, amount } = req.body ?? {};

  // accountId is optional — backend will auto-resolve to primary/savings account if blank
  if (!billerName || !consumerId || !amount) {
    return res.status(400).json({ error: "billerName, consumerId, and amount are required." });
  }

  const amt = Number(amount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: "Payment amount must be a valid positive number greater than zero." });
  }

  req.body.accountId = accountId ? sanitizeString(accountId.trim()) : '';
  req.body.billerName = sanitizeString(billerName);
  req.body.consumerId = sanitizeString(consumerId);
  req.body.amount = amt;
  next();
}

function validateSendForgotPasswordOTP(req, res, next) {
  const { identifier } = req.body;
  if (!identifier) {
    return res.status(400).json({ error: "User ID, email, or phone number is required." });
  }
  req.body.identifier = sanitizeString(String(identifier));
  next();
}

function validateVerifyForgotPasswordOTP(req, res, next) {
  const { userId, otp } = req.body;
  if (!userId) {
    return res.status(400).json({ error: "User ID is required." });
  }
  const uId = Number(userId);
  if (isNaN(uId) || uId <= 0) {
    return res.status(400).json({ error: "Invalid User ID format." });
  }
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Incorrect or invalid OTP format. Must be a 6-digit code." });
  }
  req.body.userId = uId;
  req.body.otp = String(otp).trim();
  next();
}

function validateVerifyForgotPasswordOTPAndReset(req, res, next) {
  const { userId, otp, newPassword } = req.body;
  if (!userId) {
    return res.status(400).json({ error: "User ID is required." });
  }
  const uId = Number(userId);
  if (isNaN(uId) || uId <= 0) {
    return res.status(400).json({ error: "Invalid User ID format." });
  }
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Incorrect or invalid OTP format. Must be a 6-digit code." });
  }
  if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
    return res.status(400).json({ error: "New password is required and must be at least 6 characters." });
  }
  req.body.userId = uId;
  req.body.otp = String(otp).trim();
  req.body.newPassword = String(newPassword);
  next();
}

function validateAdminLogin(req, res, next) {
  const { username, password } = req.body;
  if (!username || typeof username !== "string" || !username.trim()) {
    return res.status(400).json({ error: "Username is required." });
  }
  if (!password || typeof password !== "string" || !password.trim()) {
    return res.status(400).json({ error: "Password is required." });
  }
  req.body.username = sanitizeString(username);
  req.body.password = String(password);
  next();
}

function validateAdminLoanAction(req, res, next) {
  const { applicationId } = req.body;
  if (!applicationId || typeof applicationId !== "string" || !applicationId.trim()) {
    return res.status(400).json({ error: "applicationId is required." });
  }
  req.body.applicationId = sanitizeString(applicationId);
  next();
}

function validateCreateMoneyRequest(req, res, next) {
  const { type, target, amount } = req.body;
  if (!type || !target || !amount) {
    return res.status(400).json({ error: "Type, target (UPI ID/Account Number), and amount are required." });
  }
  const cleanType = sanitizeString(type).toLowerCase();
  if (!["upi", "bank"].includes(cleanType)) {
    return res.status(400).json({ error: "Invalid request type. Must be 'upi' or 'bank'." });
  }
  const amt = Number(amount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: "Requested amount must be a positive number greater than zero." });
  }
  req.body.type = cleanType;
  req.body.target = sanitizeString(target);
  req.body.amount = amt;
  next();
}

function validateRespondToMoneyRequest(req, res, next) {
  const { requestId, action } = req.body;
  if (!requestId || !action) {
    return res.status(400).json({ error: "requestId and action ('pay' or 'decline') are required." });
  }
  const cleanAction = sanitizeString(action).toLowerCase();
  if (!["pay", "decline"].includes(cleanAction)) {
    return res.status(400).json({ error: "Invalid action. Must be 'pay' or 'decline'." });
  }
  req.body.requestId = sanitizeString(requestId);
  req.body.action = cleanAction;
  next();
}

function validateDeposit(req, res, next) {
  const { amount } = req.body;
  const amt = Number(amount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: "Invalid deposit amount." });
  }
  req.body.amount = amt;
  next();
}

function validateUserLoanAction(req, res, next) {
  const { applicationId } = req.body;
  if (!applicationId || typeof applicationId !== "string" || !applicationId.trim()) {
    return res.status(400).json({ error: "applicationId is required." });
  }
  req.body.applicationId = sanitizeString(applicationId);
  next();
}

function validateChat(req, res, next) {
  const { message } = req.body;
  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "message is required" });
  }
  req.body.message = sanitizeString(message);
  next();
}

function validateCardControls(req, res, next) {
  const { cardId, controls } = req.body;
  if (!cardId || typeof cardId !== "string" || !cardId.trim()) {
    return res.status(400).json({ error: "cardId is required." });
  }
  if (!controls || typeof controls !== "object") {
    return res.status(400).json({ error: "controls object is required." });
  }
  req.body.cardId = sanitizeString(cardId);
  next();
}

function validateCardPrimary(req, res, next) {
  const { cardId } = req.body;
  if (!cardId || typeof cardId !== "string" || !cardId.trim()) {
    return res.status(400).json({ error: "cardId is required." });
  }
  req.body.cardId = sanitizeString(cardId);
  next();
}

function validateTransactionQuery(req, res, next) {
  const { accountId, beneficiaryName, limit } = req.query;
  if (accountId !== undefined && typeof accountId === "string" && accountId.trim()) {
    req.query.accountId = sanitizeString(accountId);
  }
  if (beneficiaryName !== undefined && typeof beneficiaryName === "string" && beneficiaryName.trim()) {
    req.query.beneficiaryName = sanitizeString(beneficiaryName);
  }
  if (limit !== undefined) {
    const l = Number(limit);
    if (isNaN(l) || l <= 0) {
      return res.status(400).json({ error: "limit query parameter must be a positive integer." });
    }
    req.query.limit = l;
  }
  next();
}

function validateDownloadStatementQuery(req, res, next) {
  const { accountId } = req.query;
  if (!accountId || typeof accountId !== "string" || !accountId.trim()) {
    return res.status(400).json({ error: "accountId query parameter is required" });
  }
  req.query.accountId = sanitizeString(accountId);
  next();
}

function validateSearchUsersQuery(req, res, next) {
  const { q } = req.query;
  if (!q || typeof q !== "string" || !q.trim()) {
    return res.status(400).json({ error: "Query parameter 'q' is required" });
  }
  req.query.q = sanitizeString(q);
  next();
}

function validateAppSignature(req, res, next) {
  const { signatureHash } = req.body ?? {};
  if (!signatureHash || typeof signatureHash !== "string" || !/^[a-fA-F0-9]{64}$/.test(signatureHash)) {
    return res.status(400).json({ error: "Invalid signature format." });
  }
  next();
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    const role = res.locals.role || "user";
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ error: "Access denied. Insufficient permissions." });
    }
    next();
  };
}

function validateUserIdParam(req, res, next) {
  const { userId } = req.params;
  if (!userId || !/^\d+$/.test(userId)) {
    return res.status(400).send("Invalid User ID format.");
  }
  next();
}

function validateAccountIdParam(req, res, next) {
  const id = req.params.accountId || req.params.id;
  if (!id || typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) {
    return res.status(400).json({ error: "Invalid account ID format." });
  }
  next();
}

function validateUtilityBillParams(req, res, next) {
  const { billerName, consumerId } = req.params;
  if (!billerName || typeof billerName !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(billerName)) {
    return res.status(400).json({ error: "Invalid biller name format." });
  }
  if (!consumerId || typeof consumerId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(consumerId)) {
    return res.status(400).json({ error: "Invalid consumer ID format." });
  }
  next();
}

function normalizeAndValidateTenDigitPhone(phone) {
  if (typeof phone !== "string" && typeof phone !== "number") return null;
  if (!validatePhone(String(phone))) return null;
  let digits = String(phone).replace(/[^0-9]/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[0-9]{10}$/.test(digits)) return null;
  if (/^([0-9])\1{9}$/.test(digits)) return null;
  return digits;
}

function validateVoiceInitiatePayload(req, res, next) {
  const { name, phone } = req.body;
  if (!name || typeof name !== "string") {
    return res.status(400).json({ error: "Customer name is required." });
  }
  const cleanName = sanitizeString(name).replace(/\s+/g, " ").trim();
  if (cleanName.length < 2 || cleanName.length > 80 || !/[a-zA-Z]/.test(cleanName)) {
    return res.status(400).json({ error: "Please provide a valid customer name (at least 2 letters)." });
  }
  const normalizedPhone = normalizeAndValidateTenDigitPhone(phone);
  if (!normalizedPhone) {
    return res.status(400).json({ error: "Please provide a valid 10-digit phone number." });
  }
  req.body.name = cleanName;
  req.body.phone = normalizedPhone;
  next();
}

const validateVoiceLoginInitiate = validateVoiceInitiatePayload;
const validateVoiceRegisterInitiate = validateVoiceInitiatePayload;

function validateVoiceLoginVerify(req, res, next) {
  return validateVerifyOTP(req, res, next);
}

function validateVoiceRegisterVerify(req, res, next) {
  const { phone, otp } = req.body;
  const normalizedPhone = normalizeAndValidateTenDigitPhone(phone);
  if (!normalizedPhone) {
    return res.status(400).json({ error: "Please provide a valid 10-digit phone number." });
  }
  if (!otp || !validateOtp(otp)) {
    return res.status(400).json({ error: "Incorrect or invalid OTP format. Must be a 6-digit code." });
  }
  req.body.phone = normalizedPhone;
  req.body.otp = String(otp).trim();
  next();
}

function validateCreateDummyAccount(req, res, next) {
  const { accountType, initialBalance, bankName } = req.body || {};
  if (accountType !== undefined && typeof accountType !== "string") {
    return res.status(400).json({ error: "accountType must be Savings or Current." });
  }
  if (accountType) {
    const clean = sanitizeString(accountType);
    if (!/^(savings|current)$/i.test(clean)) {
      return res.status(400).json({ error: "accountType must be Savings or Current." });
    }
    req.body.accountType = clean;
  }
  if (initialBalance !== undefined) {
    const b = Number(initialBalance);
    if (isNaN(b) || b < 0 || b > 10000000) {
      return res.status(400).json({ error: "initialBalance must be between 0 and 1,00,00,000." });
    }
    req.body.initialBalance = b;
  }
  if (bankName !== undefined) {
    req.body.bankName = sanitizeString(String(bankName));
  }
  next();
}

function validateAddBeneficiary(req, res, next) {
  const { name, accountNumber, bankName, ifscCode } = req.body || {};
  if (!name || typeof name !== "string" || sanitizeString(name).length < 2) {
    return res.status(400).json({ error: "Beneficiary name is required (at least 2 characters)." });
  }
  req.body.name = sanitizeString(name);
  if (accountNumber !== undefined && String(accountNumber).trim()) {
    const cleanNum = String(accountNumber).replace(/[^0-9]/g, "");
    if (cleanNum.length < 8 || cleanNum.length > 18) {
      return res.status(400).json({ error: "Account number must contain 8 to 18 digits." });
    }
    req.body.accountNumber = cleanNum;
  }
  if (bankName !== undefined) req.body.bankName = sanitizeString(String(bankName));
  if (ifscCode !== undefined) req.body.ifscCode = sanitizeString(String(ifscCode)).toUpperCase();
  next();
}

function validateDummyTransfer(req, res, next) {
  const body = req.body || {};
  const recipient = body.toRecipient || body.recipient || body.toUserPhoneOrName || body.toBeneficiaryId;
  if (!recipient || typeof recipient !== "string" || !recipient.trim()) {
    return res.status(400).json({ error: "Recipient or beneficiary is required." });
  }
  const amt = Number(body.amount);
  if (!isFinite(amt) || amt <= 0) {
    return res.status(400).json({ error: "Transfer amount must be greater than zero." });
  }
  req.body.amount = amt;
  if (body.fromAccountId !== undefined) {
    req.body.fromAccountId = sanitizeString(String(body.fromAccountId));
  }
  if (body.description !== undefined) {
    req.body.description = sanitizeString(String(body.description));
  }
  next();
}

function validateTransactionIdParam(req, res, next) {
  const { transactionId } = req.params;
  if (!transactionId || typeof transactionId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(transactionId)) {
    return res.status(400).json({ error: "Invalid transaction ID format." });
  }
  next();
}

module.exports = {
  tokenBlacklist,
  activeSessions,
  parseCookies,
  authenticateJWT,
  authorizeRoles,
  
  // Validation Exports
  validateLogin,
  validateSendOTP,
  validateVerifyOTP,
  validateSendUnlockOTP,
  validateVerifyUnlockOTP,
  validateSendRegisterOTP,
  validateVerifyRegisterOTP,
  validateUpdateProfileDirect,
  validateSendUpdateProfileOTP,
  validateVerifyUpdateProfileOTP,
  validateSendKycOTP,
  validateVerifyKycOTP,
  validateOpenAccount,
  validateTransfer,
  validateSendMoney,
  validateApplyLoan,
  validatePayBill,
  
  // New Validation Exports
  validateSendForgotPasswordOTP,
  validateVerifyForgotPasswordOTP,
  validateVerifyForgotPasswordOTPAndReset,
  validateAdminLogin,
  validateAdminLoanAction,
  validateCreateMoneyRequest,
  validateRespondToMoneyRequest,
  validateDeposit,
  validateUserLoanAction,
  validateChat,
  validateCardControls,
  validateCardPrimary,
  validateTransactionQuery,
  validateDownloadStatementQuery,
  validateSearchUsersQuery,
  validateAppSignature,
  validateUserIdParam,
  validateAccountIdParam,
  validateUtilityBillParams,
  validateVoiceLoginInitiate,
  validateVoiceLoginVerify,
  validateVoiceRegisterInitiate,
  validateVoiceRegisterVerify,
  validateCreateDummyAccount,
  validateAddBeneficiary,
  validateDummyTransfer,
  validateTransactionIdParam
};
