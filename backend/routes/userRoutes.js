const { Router } = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");

const {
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
  getLoanApplications,
  approveLoan,
  uploadAvatar,
  postSpeechToText,
  postChat,
  getAdminAuditLogs,
  verifyAdminAuditLogs,
  getUserCards,
  postUpdateCardControls,
  postSetCardPrimary,
  depositMoney
} = require("../controllers/userController");

const {
  authenticateJWT,
  authorizeRoles,
  validateUpdateProfileDirect,
  validateSendUpdateProfileOTP,
  validateVerifyUpdateProfileOTP,
  validateSendKycOTP,
  validateVerifyKycOTP,
  validateOpenAccount,
  validateApplyLoan,
  validateDeposit,
  validateUserLoanAction,
  validateChat,
  validateCardControls,
  validateCardPrimary,
  validateSearchUsersQuery
} = require("../middleware/authMiddleware");

const userRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

const otpSendLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 3,
  message: { error: "Too many OTP requests from this IP. Please try again after 5 minutes." },
  standardHeaders: true,
  legacyHeaders: false
});

const otpVerifyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 5,
  message: { error: "Too many failed verification attempts. Please try again after 5 minutes." },
  standardHeaders: true,
  legacyHeaders: false
});

userRouter.get("/user", authenticateJWT, getUserInfo);

userRouter.post("/user/update-profile", authenticateJWT, validateUpdateProfileDirect, updateUserProfile);
userRouter.post("/user/update-profile/send-otp", authenticateJWT, otpSendLimiter, validateSendUpdateProfileOTP, sendUpdateProfileOTP);
userRouter.post("/user/update-profile/verify-otp", authenticateJWT, otpVerifyLimiter, validateVerifyUpdateProfileOTP, verifyUpdateProfileOTP);

userRouter.post("/user/deposit", authenticateJWT, validateDeposit, depositMoney);

userRouter.post("/user/kyc/send-otp", authenticateJWT, otpSendLimiter, validateSendKycOTP, sendKycOTP);
userRouter.post("/user/kyc/verify-otp", authenticateJWT, otpVerifyLimiter, validateVerifyKycOTP, verifyKycOTP);

userRouter.get("/user/history", authenticateJWT, getUserHistory);
userRouter.get("/user/investments", authenticateJWT, getUserInvestments);
userRouter.get("/stocks/indices", authenticateJWT, getStockIndicesData);
userRouter.get("/users/search", authenticateJWT, validateSearchUsersQuery, searchUsers);

userRouter.post(
  "/accounts/open",
  authenticateJWT,
  upload.fields([
    { name: "photo", maxCount: 1 },
    { name: "signature", maxCount: 1 }
  ]),
  validateOpenAccount,
  openAccount
);

userRouter.post(
  "/loans/apply",
  authenticateJWT,
  upload.any(),
  validateApplyLoan,
  applyLoan
);

userRouter.get("/loans/applications", authenticateJWT, getLoanApplications);
userRouter.post("/loans/approve", authenticateJWT, validateUserLoanAction, approveLoan);

userRouter.post(
  "/user/avatar",
  authenticateJWT,
  upload.single("avatar"),
  uploadAvatar
);

userRouter.post("/chat", authenticateJWT, validateChat, postChat);
userRouter.post("/speech/stt", authenticateJWT, upload.single("audio"), postSpeechToText);

userRouter.get("/cards", authenticateJWT, getUserCards);
userRouter.post("/cards/controls", authenticateJWT, validateCardControls, postUpdateCardControls);
userRouter.post("/cards/primary", authenticateJWT, validateCardPrimary, postSetCardPrimary);

userRouter.get("/admin/audit-logs", authenticateJWT, authorizeRoles("admin"), getAdminAuditLogs);
userRouter.get("/admin/audit-logs/verify", authenticateJWT, authorizeRoles("admin"), verifyAdminAuditLogs);

module.exports = userRouter;
