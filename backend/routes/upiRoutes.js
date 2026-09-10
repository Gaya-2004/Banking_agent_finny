const { Router } = require("express");

const { postSendMoney } = require("../controllers/upiController");
const { authenticateJWT, validateSendMoney } = require("../middleware/authMiddleware");

const upiRouter = Router();

upiRouter.post("/send-money", authenticateJWT, validateSendMoney, postSendMoney);

module.exports = upiRouter;
