const { Router } = require("express");
const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../config/cosmosClient");
const {
  authenticateJWT,
  authorizeRoles,
  validateAdminLogin,
  validateAdminLoanAction
} = require("../middleware/authMiddleware");
const {
  adminLogin,
  getAdminLoanApplications,
  approveAdminLoan,
  rejectAdminLoan
} = require("../controllers/adminController");

const adminRouter = Router();

// Routes
adminRouter.post("/login", validateAdminLogin, adminLogin);
adminRouter.get("/loans/applications", authenticateJWT, authorizeRoles("admin"), getAdminLoanApplications);
adminRouter.post("/loans/approve", authenticateJWT, authorizeRoles("admin"), validateAdminLoanAction, approveAdminLoan);
adminRouter.post("/loans/reject", authenticateJWT, authorizeRoles("admin"), validateAdminLoanAction, rejectAdminLoan);

module.exports = adminRouter;
