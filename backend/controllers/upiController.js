const { sendMoneyToUser } = require("../config/cosmosClient");
const { executeMoneyTransfer } = require("../services/dummyBankingService");
const { logEvent } = require("./userController");
const { sendError } = require("./authController");

async function postSendMoney(req, res) {
  const userId = res.locals.userId;
  const { fromAccountId, toUserPhoneOrName, amount, idempotencyKey } = req.body;
  try {
    let result;
    try {
      result = await executeMoneyTransfer({
        userId,
        fromAccountId,
        toRecipient: toUserPhoneOrName,
        amount,
        idempotencyKey: req.headers["idempotency-key"] || idempotencyKey,
        requireAccountSelectionWhenMultiple: false
      });
    } catch (benErr) {
      if (benErr.code === "RECIPIENT_NOT_FOUND") {
        result = await sendMoneyToUser({ userId, fromAccountId, toUserPhoneOrName, amount });
      } else {
        throw benErr;
      }
    }
    logEvent({ userId, action: "send_money", status: "success", ip: req.ip, details: { fromAccountId, toUserPhoneOrName, amount } }).catch(console.error);
    return res.json(result);
  } catch (err) {
    logEvent({ userId, action: "send_money", status: "failure", ip: req.ip, details: { error: err.message, fromAccountId, toUserPhoneOrName, amount } }).catch(console.error);
    if (err.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message, code: err.code });
    }
    return sendError(res, err, 400);
  }
}

module.exports = {
  postSendMoney
};
