const {
  createDummyBankAccountForUser,
  listLinkedAccountsForCustomer,
  getAccountBalanceOwned,
  getBeneficiariesForCustomer,
  addBeneficiaryForCustomer,
  executeMoneyTransfer,
  getTransactionsForCustomer,
  getTransactionStatusForCustomer
} = require("../services/dummyBankingService");

const { logEvent } = require("./userController");
const { sendError } = require("./authController");

function handleControllerError(res, err) {
  if (err && err.statusCode && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code || "BAD_REQUEST",
      ...(err.existingAccounts ? { existingAccounts: err.existingAccounts } : {}),
      ...(err.candidates ? { candidates: err.candidates } : {}),
      ...(err.accounts ? { accounts: err.accounts } : {}),
      ...(err.availableBalance !== undefined ? { availableBalance: err.availableBalance } : {})
    });
  }
  return sendError(res, err, 500);
}

async function postCreateDummyAccount(req, res) {
  const userId = res.locals.userId;
  const { accountType, initialBalance, bankName, allowMultiple } = req.body || {};

  try {
    const account = await createDummyBankAccountForUser({
      userId,
      accountType: accountType || "Savings",
      initialBalance: initialBalance !== undefined ? initialBalance : 50000,
      bankName: bankName || "Finny Demo Bank",
      allowMultiple: allowMultiple === true || allowMultiple === "true"
    });

    logEvent({
      userId,
      action: "create_dummy_bank_account",
      status: "success",
      ip: req.ip,
      details: { accountId: account.id, accountType: account.accountType, bankName: account.bankName }
    }).catch(console.error);

    return res.status(201).json({
      success: true,
      message: `Your ${account.bankName} ${account.accountType} account has been created and successfully linked. Your available balance is ₹${Number(account.availableBalance).toLocaleString("en-IN")}.`,
      account
    });
  } catch (err) {
    logEvent({ userId, action: "create_dummy_bank_account", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return handleControllerError(res, err);
  }
}

async function getLinkedAccounts(req, res) {
  const userId = res.locals.userId;
  try {
    const accounts = await listLinkedAccountsForCustomer(userId);
    return res.json({ accounts, count: accounts.length });
  } catch (err) {
    return handleControllerError(res, err);
  }
}

async function getAccountBalanceOwnedHandler(req, res) {
  const userId = res.locals.userId;
  const accountId = req.params.accountId || req.params.id;
  try {
    const account = await getAccountBalanceOwned(userId, accountId);
    return res.json({ account });
  } catch (err) {
    return handleControllerError(res, err);
  }
}

async function getBeneficiariesHandler(req, res) {
  const userId = res.locals.userId;
  const search = req.query.search || "";
  try {
    const beneficiaries = await getBeneficiariesForCustomer(userId, search);
    return res.json({ beneficiaries });
  } catch (err) {
    return handleControllerError(res, err);
  }
}

async function postAddBeneficiary(req, res) {
  const userId = res.locals.userId;
  const { name, accountNumber, bankName, ifscCode, upiId } = req.body || {};
  try {
    const beneficiary = await addBeneficiaryForCustomer({
      userId,
      name,
      accountNumber,
      bankName,
      ifscCode,
      upiId
    });
    logEvent({
      userId,
      action: "add_dummy_beneficiary",
      status: "success",
      ip: req.ip,
      details: { beneficiaryId: beneficiary.id, name: beneficiary.name }
    }).catch(console.error);
    return res.status(201).json({
      success: true,
      message: `Dummy beneficiary '${beneficiary.name}' (${beneficiary.bankName}) added successfully.`,
      beneficiary
    });
  } catch (err) {
    return handleControllerError(res, err);
  }
}

async function postTransferMoney(req, res) {
  const userId = res.locals.userId;
  const body = req.body || {};
  const idempotencyKey = req.headers["idempotency-key"] || body.idempotencyKey;
  const recipientInput = body.toRecipient || body.recipient || body.toUserPhoneOrName;

  try {
    const result = await executeMoneyTransfer({
      userId,
      fromAccountId: body.fromAccountId,
      toRecipient: recipientInput,
      toBeneficiaryId: body.toBeneficiaryId,
      amount: body.amount,
      idempotencyKey,
      description: body.description,
      requireAccountSelectionWhenMultiple: body.requireAccountSelectionWhenMultiple !== false
    });

    logEvent({
      userId,
      action: "dummy_transfer",
      status: "success",
      ip: req.ip,
      details: {
        transactionId: result.transaction?.transactionId,
        recipient: result.recipientName,
        amount: body.amount,
        duplicatePrevented: Boolean(result.duplicatePrevented)
      }
    }).catch(console.error);

    return res.json(result);
  } catch (err) {
    logEvent({
      userId,
      action: "dummy_transfer",
      status: "failure",
      ip: req.ip,
      details: { error: err.message, recipient: recipientInput, amount: body.amount }
    }).catch(console.error);
    return handleControllerError(res, err);
  }
}

async function getTransactionsHandler(req, res) {
  const userId = res.locals.userId;
  const { accountId, beneficiaryName, limit } = req.query || {};
  try {
    const transactions = await getTransactionsForCustomer(userId, {
      accountId: accountId || null,
      beneficiaryName: beneficiaryName || null,
      limit: limit ? Number(limit) : 25
    });
    return res.json({
      ...(accountId ? { accountId } : {}),
      transactions
    });
  } catch (err) {
    return handleControllerError(res, err);
  }
}

async function getTransactionStatusHandler(req, res) {
  const userId = res.locals.userId;
  const { transactionId } = req.params;
  try {
    const transaction = await getTransactionStatusForCustomer(userId, transactionId);
    return res.json({ transaction });
  } catch (err) {
    return handleControllerError(res, err);
  }
}

module.exports = {
  postCreateDummyAccount,
  getLinkedAccounts,
  getAccountBalanceOwnedHandler,
  getBeneficiariesHandler,
  postAddBeneficiary,
  postTransferMoney,
  getTransactionsHandler,
  getTransactionStatusHandler
};
