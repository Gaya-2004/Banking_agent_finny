const { Router } = require("express");
const rateLimit = require("express-rate-limit");

const {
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
  verifyVoiceRegister
} = require("../controllers/authController");

const {
  authenticateJWT,
  validateLogin,
  validateSendOTP,
  validateVerifyOTP,
  validateSendUnlockOTP,
  validateVerifyUnlockOTP,
  validateSendRegisterOTP,
  validateVerifyRegisterOTP,
  validateSendForgotPasswordOTP,
  validateVerifyForgotPasswordOTP,
  validateVerifyForgotPasswordOTPAndReset,
  validateAppSignature,
  validateVoiceLoginInitiate,
  validateVoiceLoginVerify,
  validateVoiceRegisterInitiate,
  validateVoiceRegisterVerify
} = require("../middleware/authMiddleware");

const authRouter = Router();

// Strict rate limiter for sending OTPs: 3 requests per 5 minutes per IP
const otpSendLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 3,
  message: { error: "Too many OTP requests from this IP. Please try again after 5 minutes." },
  standardHeaders: true,
  legacyHeaders: false
});

// Strict rate limiter for verifying OTPs: 5 attempts per 5 minutes per IP
const otpVerifyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 5,
  message: { error: "Too many failed verification attempts. Please try again after 5 minutes." },
  standardHeaders: true,
  legacyHeaders: false
});

const voiceOtpSendLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  skipFailedRequests: true,
  message: { error: "Too many OTP requests. Please wait a few minutes before trying again." },
  standardHeaders: true,
  legacyHeaders: false
});

const voiceOtpVerifyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  message: { error: "Too many OTP verification attempts. Please try again in a few minutes." },
  standardHeaders: true,
  legacyHeaders: false
});

authRouter.post("/login", validateLogin, login);
authRouter.post("/login/send-otp", otpSendLimiter, validateSendOTP, sendOTP);
authRouter.post("/login/verify-otp", otpVerifyLimiter, validateVerifyOTP, verifyOTP);
authRouter.post("/login/unlock/send-otp", otpSendLimiter, validateSendUnlockOTP, sendUnlockOTP);
authRouter.post("/login/unlock/verify-otp", otpVerifyLimiter, validateVerifyUnlockOTP, verifyUnlockOTP);

authRouter.post("/forgot-password/send-otp", otpSendLimiter, validateSendForgotPasswordOTP, sendForgotPasswordOTP);
authRouter.post("/forgot-password/verify-otp", otpVerifyLimiter, validateVerifyForgotPasswordOTP, verifyForgotPasswordOTP);
authRouter.post("/forgot-password/verify-and-reset", otpVerifyLimiter, validateVerifyForgotPasswordOTPAndReset, verifyForgotPasswordOTPAndReset);

authRouter.post("/register/send-otp", otpSendLimiter, validateSendRegisterOTP, sendRegisterOTP);
authRouter.post("/register/verify-otp", otpVerifyLimiter, validateVerifyRegisterOTP, verifyRegisterOTP);

authRouter.post("/voice-login/initiate", voiceOtpSendLimiter, validateVoiceLoginInitiate, initiateVoiceLogin);
authRouter.post("/voice-login/verify", voiceOtpVerifyLimiter, validateVoiceLoginVerify, verifyVoiceLogin);
authRouter.post("/voice-register/initiate", voiceOtpSendLimiter, validateVoiceRegisterInitiate, initiateVoiceRegister);
authRouter.post("/voice-register/verify", voiceOtpVerifyLimiter, validateVoiceRegisterVerify, verifyVoiceRegister);

authRouter.post("/logout", authenticateJWT, logout);
authRouter.post("/verify-signature", validateAppSignature, verifySignature);

module.exports = authRouter;
