const { Router } = require("express");

const {
  listAccounts,
  getAccountBalance,
  getRecentTransactions,
  postInternalTransfer,
  postPayBill,
  getUtilityBillDetail,
  downloadStatementPdf
} = require("../controllers/transactionController");

const {
  authenticateJWT,
  validateTransfer,
  validatePayBill,
  validateTransactionQuery,
  validateDownloadStatementQuery,
  validateAccountIdParam,
  validateUtilityBillParams
} = require("../middleware/authMiddleware");

const transactionRouter = Router();

transactionRouter.get("/accounts", authenticateJWT, listAccounts);
transactionRouter.get("/accounts/:id", authenticateJWT, validateAccountIdParam, getAccountBalance);
transactionRouter.get("/transactions", authenticateJWT, validateTransactionQuery, getRecentTransactions);
transactionRouter.get("/transactions/download-statement", authenticateJWT, validateDownloadStatementQuery, downloadStatementPdf);
transactionRouter.post("/transfer", authenticateJWT, validateTransfer, postInternalTransfer);
transactionRouter.post("/pay-bill", authenticateJWT, validatePayBill, postPayBill);
transactionRouter.get("/bills/:billerName/:consumerId", authenticateJWT, validateUtilityBillParams, getUtilityBillDetail);

module.exports = transactionRouter;
