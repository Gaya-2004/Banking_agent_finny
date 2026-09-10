const { Router } = require("express");
const {
  authenticateJWT,
  validateCreateMoneyRequest,
  validateRespondToMoneyRequest
} = require("../middleware/authMiddleware");
const {
  createRequest,
  listRequests,
  respondToRequest
} = require("../controllers/requestController");

const requestRouter = Router();

requestRouter.post("/create", authenticateJWT, validateCreateMoneyRequest, createRequest);
requestRouter.get("/list", authenticateJWT, listRequests);
requestRouter.post("/respond", authenticateJWT, validateRespondToMoneyRequest, respondToRequest);

module.exports = requestRouter;
