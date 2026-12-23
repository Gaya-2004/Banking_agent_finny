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
  postCreateDummyAccount,
  getLinkedAccounts,
  getAccountBalanceOwnedHandler,
  getBeneficiariesHandler,
  postAddBeneficiary,
  postTransferMoney,
  getTransactionsHandler,
  getTransactionStatusHandler
} = require("../controllers/dummyBankingController");

const {
  authenticateJWT,
  validateTransfer,
  validatePayBill,
  validateTransactionQuery,
  validateDownloadStatementQuery,
  validateAccountIdParam,
  validateUtilityBillParams,
  validateCreateDummyAccount,
  validateAddBeneficiary,
  validateDummyTransfer,
  validateTransactionIdParam
} = require("../middleware/authMiddleware");

const transactionRouter = Router();

// Account Management & Dummy Linking
transactionRouter.post("/accounts/dummy/create", authenticateJWT, validateCreateDummyAccount, postCreateDummyAccount);
transactionRouter.get("/accounts/linked", authenticateJWT, getLinkedAccounts);
transactionRouter.get("/accounts/:accountId/balance", authenticateJWT, validateAccountIdParam, getAccountBalanceOwnedHandler);
transactionRouter.get("/accounts", authenticateJWT, getLinkedAccounts);
transactionRouter.get("/accounts/:id", authenticateJWT, validateAccountIdParam, getAccountBalanceOwnedHandler);

// Beneficiaries
transactionRouter.get("/beneficiaries", authenticateJWT, getBeneficiariesHandler);
transactionRouter.post("/beneficiaries", authenticateJWT, validateAddBeneficiary, postAddBeneficiary);

// Transfers & Transactions (download-statement MUST stay before :transactionId)
transactionRouter.post("/transfers", authenticateJWT, validateDummyTransfer, postTransferMoney);
transactionRouter.post("/transfer", authenticateJWT, validateTransfer, postInternalTransfer);
transactionRouter.get("/transactions/download-statement", authenticateJWT, validateDownloadStatementQuery, downloadStatementPdf);
transactionRouter.get("/transactions", authenticateJWT, validateTransactionQuery, getTransactionsHandler);
transactionRouter.get("/transactions/:transactionId", authenticateJWT, validateTransactionIdParam, getTransactionStatusHandler);

// Utility Bills
transactionRouter.post("/pay-bill", authenticateJWT, validatePayBill, postPayBill);
transactionRouter.get("/bills/:billerName/:consumerId", authenticateJWT, validateUtilityBillParams, getUtilityBillDetail);

module.exports = transactionRouter;
