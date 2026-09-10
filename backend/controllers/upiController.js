const { sendMoneyToUser } = require("../config/cosmosClient");
const { logEvent } = require("./userController");
const { sendError } = require("./authController");

async function postSendMoney(req, res) {
  const userId = res.locals.userId;
  const { fromAccountId, toUserPhoneOrName, amount } = req.body;
  try {
    const result = await sendMoneyToUser({ userId, fromAccountId, toUserPhoneOrName, amount });
    logEvent({ userId, action: "send_money", status: "success", ip: req.ip, details: { fromAccountId, toUserPhoneOrName, amount } }).catch(console.error);
    return res.json(result);
  } catch (err) {
    logEvent({ userId, action: "send_money", status: "failure", ip: req.ip, details: { error: err.message, fromAccountId, toUserPhoneOrName, amount } }).catch(console.error);
    return sendError(res, err, 400);
  }
}

module.exports = {
  postSendMoney
};
