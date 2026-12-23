const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const axios = require("axios");
const dns = require("dns").promises;

const {
  verifyUserPassword,
  findUserByIdOrPhone,
  findUserByIdOrPhoneOrEmail,
  findUserByPhoneInCosmos,
  createVoiceUserInCosmos,
  normalizePhoneNumber,
  checkEmailRegistered,
  createNewUserInCosmos,
  resetFailedAttempts,
  getUserInfoForUser,
  resetUserPasswordInCosmos,
  JWT_SECRET
} = require("../config/cosmosClient");

const {
  activeSessions,
  tokenBlacklist,
  parseCookies
} = require("../middleware/authMiddleware");

// -------------------------------------------------------------
// In-Memory Storage for OTPs
// -------------------------------------------------------------
const otpStore = {};         // key: userId, value: { otp, expiresAt }
const unlockOtpStore = {};   // key: userId, value: { otp, expiresAt }
const registerStore = {};    // key: email, value: { name, email, password, otp, expiresAt }
const voiceRegisterStore = {}; // key: normalizedPhone, value: { name, phone, otp, expiresAt }
const forgotPasswordOtpStore = {}; // key: userId, value: { otp, expiresAt }

// -------------------------------------------------------------
// Reusable SMTP Transporter
// -------------------------------------------------------------
let transporterPromise = null;

async function getMailTransporter() {
  if (transporterPromise) return transporterPromise;

  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const secure = process.env.SMTP_SECURE === "true";
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass) {
    console.log(`[EMAIL SERVICE] Configuring custom SMTP transporter: Host=${host}, Port=${port}...`);
    const customTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass }
    });
    transporterPromise = Promise.resolve(customTransporter);
    return transporterPromise;
  }

  transporterPromise = (async () => {
    console.log("[EMAIL SERVICE] Ethereal SMTP coordinates... Creating Ethereal SMTP test account...");
    const testAccount = await nodemailer.createTestAccount();
    return nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });
  })();

  return transporterPromise;
}

// -------------------------------------------------------------
// SMS and Email Dispatch Helpers
// -------------------------------------------------------------
async function sendMSG91SMS(to, otp) {
  const authKey = process.env.MSG91_AUTH_KEY;
  const templateId = process.env.MSG91_TEMPLATE_ID;

  if (!authKey || !templateId || authKey === "your_msg91_auth_key_here" || templateId === "your_msg91_template_id_here") {
    console.warn("[MSG91 SERVICE] MSG91 credentials missing or not configured. Skipping SMS.");
    return;
  }

  let targetTo = to.trim().replace(/\+/g, "").replace(/[^0-9]/g, "");
  if (targetTo.length === 10) {
    targetTo = `91${targetTo}`;
  }

  const url = "https://control.msg91.com/api/v5/otp";
  const payload = {
    template_id: templateId,
    mobile: targetTo,
    otp: otp
  };

  try {
    const response = await axios.post(url, payload, {
      headers: {
        "Content-Type": "application/json",
        "authkey": authKey
      }
    });
    console.log(`[MSG91 SERVICE] OTP SMS sent successfully! Response:`, response.data);
  } catch (err) {
    console.error(`[MSG91 SERVICE] Failed to send OTP SMS via MSG91:`, err.response?.data || err.message);
  }
}

async function sendOTPEmail(toEmail, name, otp, type = "register") {
  try {
    const transporter = await getMailTransporter();
    const fromAddress = process.env.SMTP_FROM || '"Finny Corporate Banking" <no-reply@finnybank.com>';
    
    let subject = "Finny Registration - Your Secure Verification OTP";
    let messageText = "Thank you for choosing Finny Corporate Banking. To complete opening your secure corporate account, please verify your email address using the secure 6-digit OTP code below:";
    let expiry = "10 minutes";

    if (type === "login") {
      subject = "Finny Login - Your Secure Verification OTP";
      messageText = "You requested a secure login OTP for Finny Corporate Banking. Please use the secure 6-digit code below to complete your login:";
      expiry = "5 minutes";
    } else if (type === "update_profile") {
      subject = "Finny Profile Update - Your Secure Verification OTP";
      messageText = "You requested to update your secure profile information for Finny Corporate Banking. Please use the secure 6-digit code below to authorize this change:";
      expiry = "10 minutes";
    } else if (type === "unlock") {
      subject = "Finny Account Unlock - Your Identity Verification OTP";
      messageText = "Your account has been locked due to multiple failed login attempts. To verify your identity and unlock your account, please use the secure 6-digit OTP code below:";
      expiry = "5 minutes";
    } else if (type === "forgot-password") {
      subject = "Finny Password Reset - Your Secure Verification OTP";
      messageText = "You requested to reset your account password for Finny Corporate Banking. Please use the secure 6-digit code below to authorize this change:";
      expiry = "5 minutes";
    }

    const mailOptions = {
      from: fromAddress,
      to: toEmail,
      subject: subject,
      html: `
        <div style="font-family: Arial, sans-serif; background-color: #0B0830; color: #FFFFFF; padding: 30px; border-radius: 12px; max-width: 600px; margin: 0 auto; border: 1px solid rgba(255,255,255,0.1);">
          <div style="text-align: center; margin-bottom: 24px;">
            <h2 style="color: #00D9A5; margin: 0; font-size: 28px; letter-spacing: 0.5px;">Finny Banking</h2>
            <p style="color: #8892A6; font-size: 14px; margin-top: 4px;">Your Intelligent Banking Agent</p>
          </div>
          <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin-bottom: 24px;">
          <h3 style="font-size: 20px; color: #FFFFFF; font-weight: 600; margin-bottom: 16px;">Hello ${name},</h3>
          <p style="color: #8892A6; font-size: 16px; line-height: 24px; margin-bottom: 24px;">
            ${messageText}
          </p>
          <div style="background-color: rgba(0, 217, 165, 0.1); border: 2px solid #00D9A5; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 24px;">
            <span style="font-size: 36px; font-weight: bold; color: #00D9A5; letter-spacing: 4px;">${otp}</span>
          </div>
          <p style="color: #FFB84D; font-size: 13px; line-height: 20px; margin-bottom: 24px;">
            ⚠️ This OTP code is confidential and will expire in ${expiry}. Do not share this code with anyone, including bank employees.
          </p>
          <hr style="border: 0; border-top: 1px solid rgba(255,255,255,0.1); margin-top: 24px; margin-bottom: 16px;">
          <p style="color: #5A6478; font-size: 12px; text-align: center; margin: 0;">
            This is an automated system email. Please do not reply directly to this message.
          </p>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    const isEthereal = !process.env.SMTP_HOST || process.env.SMTP_HOST.includes("ethereal.email");
    const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) : null;
    
    console.log(`
┌────────────────────────────────────────────────────────┐
│ [EMAIL SERVICE] Email Sent Successfully!                │
│                 Recipient: ${toEmail}                  │
│                 OTP CODE:  ${otp}                        │
│                 PREVIEW:   ${previewUrl || "N/A (Real SMTP)"}       │
└────────────────────────────────────────────────────────┘
`);
    return previewUrl || null;
  } catch (error) {
    console.error("[EMAIL SERVICE] Failed to send email:", error);
    return null;
  }
}

// -------------------------------------------------------------
// General Error Handler
// -------------------------------------------------------------
function sendError(res, err, defaultStatus = 500) {
  console.error("[ERROR]:", err);
  const status = err.statusCode || err.status || defaultStatus;
  const isProd = process.env.NODE_ENV === "production";
  let message = err.message || "An unexpected error occurred.";

  const isSys =
    err instanceof TypeError ||
    err instanceof ReferenceError ||
    err instanceof SyntaxError ||
    err instanceof RangeError ||
    err instanceof URIError ||
    (typeof err.code === "string" && /^[A-Z_]+$/.test(err.code)) ||
    err.isAxiosError ||
    err.name === "AxiosError" ||
    err.name?.includes("Cosmos") ||
    err.name?.includes("Azure") ||
    err.name?.includes("RestError") ||
    message.toLowerCase().includes("cosmos") ||
    message.toLowerCase().includes("database") ||
    message.toLowerCase().includes("container") ||
    message.toLowerCase().includes("blobstorage") ||
    message.toLowerCase().includes("connection string");

  if (isSys && isProd) {
    message = "An unexpected error occurred on the server. Please try again later.";
  }

  return res.status(status).json({
    error: message,
    ...(isProd ? {} : { details: err.stack })
  });
}

function getRegisteredEmail(email) {
  const normalizedEmail = String(email || "").trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ? normalizedEmail
    : null;
}

// -------------------------------------------------------------
// Controller Actions
// -------------------------------------------------------------
async function login(req, res) {
  const { payload, isBiometric } = req.body;
  
  if (!payload) {
    return res.status(400).json({ error: "Payload is required" });
  }

  let userId, password;
  try {
    const decoded = Buffer.from(payload, 'base64').toString('utf-8');
    const parts = decoded.split(':');
    if (parts.length !== 2) throw new Error("Invalid format");
    userId = parts[0];
    password = parts[1];
  } catch (e) {
    return res.status(400).json({ error: "Invalid payload format" });
  }

  if (!userId || !password) {
    return res.status(400).json({ error: "User ID and password are required" });
  }

  try {
    const user = await verifyUserPassword(Number(userId), String(password));
    
    if (isBiometric === true || isBiometric === "true") {
      const sessionId = crypto.randomBytes(16).toString("hex");
      const token = jwt.sign({ userId: user.user_id, sessionId }, JWT_SECRET, { expiresIn: '1h' });

      if (!activeSessions.has(user.user_id)) {
        activeSessions.set(user.user_id, new Set());
      }
      const userSessions = activeSessions.get(user.user_id);
      if (userSessions.size > 0) {
        console.warn(`[SECURITY ALERT] ⚠️ Multiple concurrent sessions detected for user ID: ${user.user_id}`);
      }
      userSessions.add(sessionId);

      res.clearCookie("token");
      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 3600000 // 1 hour
      });

      const { logEvent } = require("./userController");
      logEvent({ userId: user.user_id, action: "biometric_login", status: "success", ip: req.ip, details: { message: "Biometric login successful" } }).catch(console.error);

      return res.json({
        message: "Login successful",
        token,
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
    }

    const registeredEmail = getRegisteredEmail(user.email);
    if (!registeredEmail) {
      console.error(`[2FA SERVICE] Registered email is unavailable for user ID: ${user.user_id}`);
      return res.status(503).json({
        error: "We couldn't access your registered email. Please contact support."
      });
    }

    // Generate 2FA OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[user.user_id] = {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [2FA SERVICE] Sending Login 2FA OTP to Email: ${registeredEmail}     │
│               OTP CODE:  ${otp}                        │
│               EXPIRES:   In 5 minutes                  │
└────────────────────────────────────────────────────────┘
`);

    let previewUrl = null;
    previewUrl = await sendOTPEmail(registeredEmail, user.first_name || "User", otp, "login");

    let maskedPhone = "XXXXXX0000";
    if (user.phone) {
      const clean = user.phone.replace(/[^0-9]/g, "");
      maskedPhone = clean.length > 4 ? `XXXXXX${clean.slice(-4)}` : `XXXXXX${clean}`;
    }

    const [namePart, domainPart] = registeredEmail.split("@");
    const maskedEmail = namePart.length > 2
      ? `${namePart[0]}${"*".repeat(namePart.length - 2)}${namePart[namePart.length - 1]}@${domainPart}`
      : `${namePart[0]}*@${domainPart}`;

    const { logEvent } = require("./userController");
    logEvent({ userId: user.user_id, action: "send_2fa_otp", status: "success", ip: req.ip, details: { email: user.email } }).catch(console.error);

    return res.json({
      twoFactorRequired: true,
      userId: user.user_id,
      email: maskedEmail,
      phone: maskedPhone,
      previewUrl,
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined
    });
  } catch (err) {
    const targetUid = Number(userId) || 0;
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: targetUid, action: "login", status: "failure", ip: req.ip, details: { error: err.message, attemptedUserId: userId } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 401);
  }
}

async function sendOTP(req, res) {
  const { userIdOrPhone } = req.body;

  if (!userIdOrPhone) {
    return res.status(400).json({ error: "User ID or phone number is required" });
  }

  try {
    const user = await findUserByIdOrPhone(String(userIdOrPhone).trim());
    if (!user) {
      return res.status(404).json({ error: "User not found with the provided details." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[user.user_id] = {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [SMS SERVICE] Sending OTP to Phone Number: ${user.phone || "N/A"}     │
│               OTP CODE:  ${otp}                        │
│               EXPIRES:   In 5 minutes                  │
└────────────────────────────────────────────────────────┘
`);

    if (user.phone) {
      await sendMSG91SMS(user.phone, otp);
    }

    let previewUrl = null;
    if (user.email) {
      previewUrl = await sendOTPEmail(user.email, user.first_name || "User", otp, "login");
    }

    let maskedPhone = "XXXXXX0000";
    if (user.phone) {
      const clean = user.phone.replace(/[^0-9]/g, "");
      maskedPhone = clean.length > 4 ? `XXXXXX${clean.slice(-4)}` : `XXXXXX${clean}`;
    }

    let maskedEmail = undefined;
    if (user.email) {
      const parts = user.email.split("@");
      if (parts.length === 2) {
        const namePart = parts[0];
        const domainPart = parts[1];
        maskedEmail = namePart.length > 2 
          ? `${namePart[0]}${"*".repeat(namePart.length - 2)}${namePart[namePart.length - 1]}@${domainPart}`
          : `${namePart[0]}*@${domainPart}`;
      } else {
        maskedEmail = "X***X@domain.com";
      }
    }

    const { logEvent } = require("./userController");
    logEvent({ userId: user.user_id, action: "send_otp", status: "success", ip: req.ip, details: { phone: user.phone, email: user.email } }).catch(console.error);

    return res.json({
      message: "OTP sent successfully",
      userId: user.user_id,
      phone: maskedPhone,
      email: maskedEmail,
      previewUrl,
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: 0, action: "send_otp", status: "failure", ip: req.ip, details: { error: err.message, identifier: userIdOrPhone } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function verifyOTP(req, res) {
  const { userId, otp } = req.body;

  if (!userId || !otp) {
    return res.status(400).json({ error: "User ID and OTP are required" });
  }

  const uId = Number(userId);
  if (isNaN(uId)) {
    return res.status(400).json({ error: "Invalid User ID format" });
  }

  const record = otpStore[uId];
  if (!record) {
    return res.status(400).json({ error: "No active OTP request found for this user. Please send a new OTP." });
  }

  if (record.expiresAt < Date.now()) {
    delete otpStore[uId];
    return res.status(400).json({ error: "OTP has expired. Please request a new one." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  delete otpStore[uId];

  try {
    const user = await getUserInfoForUser(uId);

    const sessionId = crypto.randomBytes(16).toString("hex");
    const token = jwt.sign({ userId: user.user_id, sessionId }, JWT_SECRET, { expiresIn: '1h' });

    if (!activeSessions.has(user.user_id)) {
      activeSessions.set(user.user_id, new Set());
    }
    const userSessions = activeSessions.get(user.user_id);
    if (userSessions.size > 0) {
      console.warn(`[SECURITY ALERT] ⚠️ Multiple concurrent sessions detected for user ID: ${user.user_id}`);
    }
    userSessions.add(sessionId);

    res.clearCookie("token");
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: 3600000 // 1 hour
    });

    const { logEvent } = require("./userController");
    logEvent({ userId: user.user_id, action: "verify_otp", status: "success", ip: req.ip, details: { message: "OTP login successful" } }).catch(console.error);

    return res.json({
      message: "Login successful",
      token,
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
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: Number(userId) || 0, action: "verify_otp", status: "failure", ip: req.ip, details: { error: err.message, attemptedUserId: userId } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function sendUnlockOTP(req, res) {
  const { identifier } = req.body;

  if (!identifier) {
    return res.status(400).json({ error: "User ID, email, or phone number is required" });
  }

  try {
    const user = await findUserByIdOrPhoneOrEmail(String(identifier).trim());
    if (!user) {
      return res.status(404).json({ error: "User not found with the provided details." });
    }

    if (!user.is_locked) {
      return res.status(400).json({ error: "This account is not locked." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    unlockOtpStore[user.user_id] = {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [SMS SERVICE] Sending Unlock OTP to Phone: ${user.phone || "N/A"}        │
│               OTP CODE:  ${otp}                        │
│               EXPIRES:   In 5 minutes                  │
└────────────────────────────────────────────────────────┘
`);

    if (user.phone) {
      await sendMSG91SMS(user.phone, otp);
    }

    let previewUrl = null;
    if (user.email) {
      previewUrl = await sendOTPEmail(user.email, user.first_name, otp, "unlock");
    }

    let maskedPhone = "XXXXXX0000";
    if (user.phone) {
      const clean = user.phone.replace(/[^0-9]/g, "");
      maskedPhone = clean.length > 4 ? `XXXXXX${clean.slice(-4)}` : `XXXXXX${clean}`;
    }

    let maskedEmail = "X***X@domain.com";
    if (user.email) {
      const parts = user.email.split("@");
      if (parts.length === 2) {
        const namePart = parts[0];
        const domainPart = parts[1];
        maskedEmail = namePart.length > 2 
          ? `${namePart[0]}${"*".repeat(namePart.length - 2)}${namePart[namePart.length - 1]}@${domainPart}`
          : `${namePart[0]}*@${domainPart}`;
      }
    }

    const { logEvent } = require("./userController");
    logEvent({ userId: user.user_id, action: "send_unlock_otp", status: "success", ip: req.ip, details: { phone: user.phone, email: user.email } }).catch(console.error);

    return res.json({
      message: "Unlock OTP sent successfully",
      userId: user.user_id,
      phone: maskedPhone,
      email: maskedEmail,
      previewUrl,
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: 0, action: "send_unlock_otp", status: "failure", ip: req.ip, details: { error: err.message, identifier } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function verifyUnlockOTP(req, res) {
  const { userId, otp } = req.body;

  if (!userId || !otp) {
    return res.status(400).json({ error: "User ID and OTP are required" });
  }

  const uId = Number(userId);
  if (isNaN(uId)) {
    return res.status(400).json({ error: "Invalid User ID format" });
  }

  const record = unlockOtpStore[uId];
  if (!record) {
    return res.status(400).json({ error: "No active unlock OTP request found for this user. Please request a new OTP." });
  }

  if (record.expiresAt < Date.now()) {
    delete unlockOtpStore[uId];
    return res.status(400).json({ error: "OTP has expired. Please request a new one." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  delete unlockOtpStore[uId];

  try {
    await resetFailedAttempts(uId);

    const { logEvent } = require("./userController");
    logEvent({ userId: uId, action: "unlock_account", status: "success", ip: req.ip, details: { message: "Account successfully unlocked" } }).catch(console.error);

    return res.json({
      message: "Account successfully unlocked. You can now login with your password."
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: uId || 0, action: "unlock_account", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function validateEmailDomain(email) {
  const domain = email.split("@")[1];
  if (!domain) return false;

  // Bypass DNS check for common trusted domains to ensure speed and reliability
  const commonDomains = new Set([
    "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", 
    "icloud.com", "aol.com", "zoho.com", "proton.me", "protonmail.com",
    "yandex.com", "mail.com", "gmx.com"
  ]);
  if (commonDomains.has(domain)) {
    return true;
  }

  const dnsCheck = (async () => {
    try {
      const mxRecords = await dns.resolveMx(domain);
      if (mxRecords && mxRecords.length > 0) return true;
    } catch (err) {
      console.warn(`[DNS VALIDATION] MX lookup failed for ${domain}: ${err.message}`);
    }
    try {
      const aRecords = await dns.resolve4(domain);
      return aRecords && aRecords.length > 0;
    } catch (err) {
      console.warn(`[DNS VALIDATION] A lookup failed for ${domain}: ${err.message}`);
      // Default to true on resolution errors (e.g., network issues) to avoid blocking users
      return true;
    }
  })();

  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 3000));
  const result = await Promise.race([dnsCheck, timeout]);

  if (result === null) {
    console.warn(`[DNS VALIDATION] DNS lookup timed out for domain: ${domain}. Defaulting to valid.`);
    return true;
  }
  return result;
}

async function sendRegisterOTP(req, res) {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required" });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const domain = cleanEmail.split("@")[1];
  if (!domain) {
    return res.status(400).json({ error: "Invalid email address format." });
  }

  const isDomainValid = await validateEmailDomain(cleanEmail);
  if (!isDomainValid) {
    return res.status(400).json({ error: `The email domain '@${domain}' is invalid or does not exist.` });
  }

  const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  if (!strongPasswordRegex.test(password)) {
    return res.status(400).json({
      error: "Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one digit, and one special character (@$!%*?&)."
    });
  }

  try {
    const isRegistered = await checkEmailRegistered(String(email));
    if (isRegistered) {
      return res.status(400).json({ error: "This email is already registered." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    registerStore[email.toLowerCase().trim()] = {
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      password: String(password),
      otp,
      expiresAt: Date.now() + 10 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [OTP SERVICE] Registration OTP for: ${name}            │
│               Email: ${email.toLowerCase().trim()}     │
│               OTP CODE:  ${otp}                        │
│               EXPIRES:   In 10 minutes                 │
└────────────────────────────────────────────────────────┘
`);

    const previewUrl = await sendOTPEmail(email.toLowerCase().trim(), name, otp, "register");

    const { logEvent } = require("./userController");
    logEvent({ userId: 0, action: "send_register_otp", status: "success", ip: req.ip, details: { email } }).catch(console.error);

    return res.json({
      message: "OTP sent successfully to your email",
      email: email.toLowerCase().trim(),
      previewUrl
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: 0, action: "send_register_otp", status: "failure", ip: req.ip, details: { error: err.message, email } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function verifyRegisterOTP(req, res) {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ error: "Email and OTP are required" });
  }

  const emailKey = String(email).toLowerCase().trim();
  const record = registerStore[emailKey];
  if (!record) {
    return res.status(400).json({ error: "No active registration request found for this email. Please submit the form again." });
  }

  if (record.expiresAt < Date.now()) {
    delete registerStore[emailKey];
    return res.status(400).json({ error: "OTP has expired. Please submit the form again." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  try {
    const targetUserId = await createNewUserInCosmos(record.name, record.email, record.password);
    delete registerStore[emailKey];

    const { logEvent } = require("./userController");
    logEvent({ userId: targetUserId, action: "register_user", status: "success", ip: req.ip, details: { email: record.email } }).catch(console.error);

    return res.json({
      success: true,
      message: "Registration successful. Your account has been created.",
      userId: targetUserId
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: 0, action: "register_user", status: "failure", ip: req.ip, details: { error: err.message, email } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function logout(req, res) {
  let token = undefined;

  const cookies = parseCookies(req.headers.cookie);
  if (cookies["token"]) {
    token = cookies["token"];
  }

  const authHeader = req.header("Authorization");
  if (!token && authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.split(" ")[1];
  }

  if (token) {
    tokenBlacklist.add(token);
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.userId && decoded.sessionId) {
        const userSessions = activeSessions.get(decoded.userId);
        if (userSessions) {
          userSessions.delete(decoded.sessionId);
          if (userSessions.size === 0) {
            activeSessions.delete(decoded.userId);
          }
        }
        const { logEvent } = require("./userController");
        logEvent({ userId: decoded.userId, action: "logout", status: "success", ip: req.ip, details: { message: "Successful logout" } }).catch(console.error);
      }
    } catch (e) {}
  }

  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict"
  });

  return res.json({ message: "Logout successful" });
}

async function sendForgotPasswordOTP(req, res) {
  const { identifier } = req.body;

  if (!identifier) {
    return res.status(400).json({ error: "User ID, email, or phone number is required" });
  }

  try {
    const user = await findUserByIdOrPhoneOrEmail(String(identifier).trim());
    if (!user) {
      return res.status(404).json({ error: "User not found with the provided details." });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    forgotPasswordOtpStore[user.user_id] = {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [SMS SERVICE] Sending Forgot Password OTP to: ${user.phone || "N/A"}     │
│               OTP CODE:  ${otp}                        │
│               EXPIRES:   In 5 minutes                  │
└────────────────────────────────────────────────────────┘
`);

    if (user.phone) {
      await sendMSG91SMS(user.phone, otp);
    }

    let previewUrl = null;
    if (user.email) {
      previewUrl = await sendOTPEmail(user.email, user.first_name, otp, "forgot-password");
    }

    let maskedPhone = "XXXXXX0000";
    if (user.phone) {
      const clean = user.phone.replace(/[^0-9]/g, "");
      maskedPhone = clean.length > 4 ? `XXXXXX${clean.slice(-4)}` : `XXXXXX${clean}`;
    }

    let maskedEmail = "X***X@domain.com";
    if (user.email) {
      const parts = user.email.split("@");
      if (parts.length === 2) {
        const namePart = parts[0];
        const domainPart = parts[1];
        maskedEmail = namePart.length > 2 
          ? `${namePart[0]}${"*".repeat(namePart.length - 2)}${namePart[namePart.length - 1]}@${domainPart}`
          : `${namePart[0]}*@${domainPart}`;
      }
    }

    const { logEvent } = require("./userController");
    logEvent({ userId: user.user_id, action: "send_forgot_password_otp", status: "success", ip: req.ip, details: { phone: user.phone, email: user.email } }).catch(console.error);

    return res.json({
      message: "Forgot password OTP sent successfully",
      userId: user.user_id,
      phone: maskedPhone,
      email: maskedEmail,
      previewUrl,
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: 0, action: "send_forgot_password_otp", status: "failure", ip: req.ip, details: { error: err.message, identifier } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function verifyForgotPasswordOTP(req, res) {
  const { userId, otp } = req.body;

  if (!userId || !otp) {
    return res.status(400).json({ error: "User ID and OTP are required" });
  }

  const uId = Number(userId);
  if (isNaN(uId)) {
    return res.status(400).json({ error: "Invalid User ID format" });
  }

  const record = forgotPasswordOtpStore[uId];
  if (!record) {
    return res.status(400).json({ error: "No active password reset request found. Please request a new OTP." });
  }

  if (record.expiresAt < Date.now()) {
    delete forgotPasswordOtpStore[uId];
    return res.status(400).json({ error: "OTP has expired. Please request a new one." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  record.verified = true;

  try {
    const { logEvent } = require("./userController");
    logEvent({ userId: uId, action: "verify_forgot_password_otp", status: "success", ip: req.ip, details: { message: "OTP verified successfully" } }).catch(console.error);

    return res.json({
      message: "OTP verified successfully. You can now reset your password."
    });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

async function verifyForgotPasswordOTPAndReset(req, res) {
  const { userId, otp, newPassword } = req.body;

  if (!userId || !otp || !newPassword) {
    return res.status(400).json({ error: "User ID, OTP, and new password are required" });
  }

  const uId = Number(userId);
  if (isNaN(uId)) {
    return res.status(400).json({ error: "Invalid User ID format" });
  }

  const record = forgotPasswordOtpStore[uId];
  if (!record) {
    return res.status(400).json({ error: "No active password reset request found. Please request a new OTP." });
  }

  if (record.expiresAt < Date.now()) {
    delete forgotPasswordOtpStore[uId];
    return res.status(400).json({ error: "OTP has expired. Please request a new one." });
  }

  if (record.otp !== String(otp).trim()) {
    return res.status(400).json({ error: "Incorrect OTP. Please try again." });
  }

  const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
  if (!strongPasswordRegex.test(newPassword)) {
    return res.status(400).json({
      error: "Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one digit, and one special character (@$!%*?&)."
    });
  }

  delete forgotPasswordOtpStore[uId];

  try {
    await resetUserPasswordInCosmos(uId, newPassword);

    const { logEvent } = require("./userController");
    logEvent({ userId: uId, action: "reset_password", status: "success", ip: req.ip, details: { message: "Password reset successfully" } }).catch(console.error);

    return res.json({
      message: "Password reset successfully. You can now login with your new password."
    });
  } catch (err) {
    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: uId || 0, action: "reset_password", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    } catch (e) {}
    return sendError(res, err, 500);
  }
}

async function verifySignature(req, res) {
  const { signatureHash } = req.body;
  const EXPECTED_HASH = process.env.EXPECTED_APP_SIGNATURE || "8f3b2075791c107ab2374ac8258b387e8b082531cd8085fcbe2b8112c3f7d195";

  if (signatureHash !== EXPECTED_HASH) {
    return res.status(403).json({
      valid: false,
      error: "Application spoofing detected. Modified or unverified application binary."
    });
  }

  return res.json({ valid: true });
}

function formatMaskedPhone(phone) {
  const clean = String(phone || "").replace(/[^0-9]/g, "");
  return clean.length > 4 ? `XXXXXX${clean.slice(-4)}` : `XXXXXX${clean}`;
}

function normalizeNameForCompare(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function doesCustomerNameMatch(spokenName, user) {
  const spokenNorm = normalizeNameForCompare(spokenName);
  const storedFirst = normalizeNameForCompare(user?.first_name);
  const storedLast = normalizeNameForCompare(user?.last_name);
  const storedFull = [storedFirst, storedLast].filter(Boolean).join(" ").trim();

  if (!spokenNorm || !storedFirst) return false;
  if (spokenNorm === storedFull || spokenNorm === storedFirst) return true;
  if (storedFull && storedFull.startsWith(`${spokenNorm} `)) return true;

  const spokenTokens = spokenNorm.split(" ");
  if (spokenTokens[0] === storedFirst) {
    if (!storedLast || spokenTokens.length === 1) return true;
    const spokenRest = spokenTokens.slice(1).join(" ");
    if (spokenRest === storedLast || storedLast.startsWith(spokenRest)) return true;
  }
  return false;
}

function consumeOtpRecord(store, key, submittedOtp) {
  const record = store[key];
  if (!record) {
    return { ok: false, error: "No active OTP request found. Please request a new OTP." };
  }
  if (record.expiresAt < Date.now()) {
    delete store[key];
    return { ok: false, error: "OTP has expired. Please request a new one." };
  }
  if (record.otp !== String(submittedOtp || "").trim()) {
    return { ok: false, error: "Incorrect OTP. Please try again." };
  }
  delete store[key];
  return { ok: true, record };
}

async function issueVoiceAuthSession(req, res, { user, action, message, statusCode = 200 }) {
  const sessionId = crypto.randomBytes(16).toString("hex");
  const token = jwt.sign({ userId: user.user_id, sessionId }, JWT_SECRET, { expiresIn: "1h" });

  if (!activeSessions.has(user.user_id)) {
    activeSessions.set(user.user_id, new Set());
  }
  activeSessions.get(user.user_id).add(sessionId);

  res.clearCookie("token");
  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 3600000
  });

  try {
    const { logEvent } = require("./userController");
    logEvent({ userId: user.user_id, action, status: "success", ip: req.ip, details: { message } }).catch(console.error);
  } catch (e) {}

  return res.status(statusCode).json({
    message,
    token,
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
}

/**
 * Voice-first Login Step 1: Verify customer name + phone exist and match in Cosmos DB, then dispatch OTP.
 */
async function initiateVoiceLogin(req, res) {
  const { name, phone } = req.body;
  const normalizedPhone = normalizePhoneNumber(phone);

  try {
    const user = await findUserByPhoneInCosmos(normalizedPhone);
    if (!user) {
      return res.status(404).json({
        code: "ACCOUNT_NOT_FOUND",
        error: "We couldn't find an account with these details. Would you like to register?"
      });
    }

    if (user.is_locked) {
      return res.status(403).json({
        code: "ACCOUNT_LOCKED",
        error: "Your account is currently locked due to multiple failed attempts. Please unlock it or contact support."
      });
    }

    if (!doesCustomerNameMatch(name, user)) {
      return res.status(401).json({
        code: "NAME_MISMATCH",
        error: "The customer name did not match our records for that phone number. Please check your details and try again."
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[user.user_id] = {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000,
      channel: "voice_login"
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [VOICE LOGIN OTP] Customer: ${user.first_name || name}
│                   Phone:    ${normalizedPhone}
│                   OTP CODE: ${otp}
│                   EXPIRES:  In 5 minutes
└────────────────────────────────────────────────────────┘
`);

    await sendMSG91SMS(normalizedPhone, otp);

    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: user.user_id, action: "voice_login_initiate", status: "success", ip: req.ip, details: { phone: normalizedPhone } }).catch(console.error);
    } catch (e) {}

    return res.json({
      message: "OTP sent to your registered phone number.",
      twoFactorRequired: true,
      userId: user.user_id,
      customerName: [user.first_name, user.last_name].filter(Boolean).join(" ").trim() || name,
      phone: formatMaskedPhone(normalizedPhone),
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined
    });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

/**
 * Voice-first Login Step 2: Verify 6-digit OTP and issue authenticated JWT session.
 */
async function verifyVoiceLogin(req, res) {
  const { userId, otp } = req.body;
  const uId = Number(userId);
  const check = consumeOtpRecord(otpStore, uId, otp);
  if (!check.ok) {
    return res.status(400).json({ error: check.error });
  }

  try {
    await resetFailedAttempts(uId).catch(() => {});
    const user = await getUserInfoForUser(uId);
    if (!user) {
      return res.status(404).json({ error: "Customer account not found." });
    }
    const displayName = user.first_name || "Customer";
    return await issueVoiceAuthSession(req, res, {
      user,
      action: "voice_login_verify",
      message: `Welcome back, ${displayName}!`
    });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

/**
 * Voice-first Registration Step 1: Ensure phone is not already registered, then dispatch verification OTP.
 * Never persists unverified customer records to Cosmos DB.
 */
async function initiateVoiceRegister(req, res) {
  const { name, phone } = req.body;
  const normalizedPhone = normalizePhoneNumber(phone);

  try {
    const existing = await findUserByPhoneInCosmos(normalizedPhone);
    if (existing) {
      return res.status(409).json({
        code: "PHONE_ALREADY_REGISTERED",
        error: "This phone number is already registered. Please log in instead."
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    voiceRegisterStore[normalizedPhone] = {
      name: String(name).trim(),
      phone: normalizedPhone,
      otp,
      expiresAt: Date.now() + 10 * 60 * 1000
    };

    console.log(`
┌────────────────────────────────────────────────────────┐
│ [VOICE REGISTER OTP] Customer: ${name}
│                      Phone:    ${normalizedPhone}
│                      OTP CODE: ${otp}
│                      EXPIRES:  In 10 minutes
└────────────────────────────────────────────────────────┘
`);

    await sendMSG91SMS(normalizedPhone, otp);

    try {
      const { logEvent } = require("./userController");
      logEvent({ userId: 0, action: "voice_register_initiate", status: "success", ip: req.ip, details: { phone: normalizedPhone } }).catch(console.error);
    } catch (e) {}

    return res.json({
      message: "OTP sent successfully to verify your phone number.",
      phone: formatMaskedPhone(normalizedPhone),
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined
    });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

/**
 * Voice-first Registration Step 2: Verify OTP, create customer record in Cosmos DB, and issue JWT session.
 */
async function verifyVoiceRegister(req, res) {
  const { phone, otp } = req.body;
  const normalizedPhone = normalizePhoneNumber(phone);
  const check = consumeOtpRecord(voiceRegisterStore, normalizedPhone, otp);
  if (!check.ok) {
    return res.status(400).json({ error: check.error });
  }

  try {
    const newUserId = await createVoiceUserInCosmos({
      name: check.record.name,
      phone: normalizedPhone
    });
    const user = await getUserInfoForUser(newUserId);
    return await issueVoiceAuthSession(req, res, {
      user,
      action: "voice_register_verify",
      message: "Your registration was successful! Welcome to the application.",
      statusCode: 201
    });
  } catch (err) {
    if (err.code === "PHONE_ALREADY_REGISTERED") {
      return res.status(409).json({
        code: "PHONE_ALREADY_REGISTERED",
        error: "This phone number is already registered. Please log in instead."
      });
    }
    return sendError(res, err, 500);
  }
}

module.exports = {
  login,
  sendOTP,
  verifyOTP,
  sendUnlockOTP,
  verifyUnlockOTP,
  sendRegisterOTP,
  verifyRegisterOTP,
  logout,
  sendForgotPasswordOTP,
  verifyForgotPasswordOTP,
  verifyForgotPasswordOTPAndReset,
  verifySignature,
  initiateVoiceLogin,
  verifyVoiceLogin,
  initiateVoiceRegister,
  verifyVoiceRegister,
  sendOTPEmail,
  sendMSG91SMS,
  sendError
};
