const {
  getMoneyRequestsContainer,
  getUpiProfilesContainer,
  getAccountsContainer,
  getUsersContainer,
  sendMoneyToUser
} = require("../config/cosmosClient");
const { encryptField, decryptField } = require("../utils/encryption");
const { logEvent } = require("./userController");

// Helper to resolve full names
async function resolveUserName(userId) {
  try {
    const querySpec = {
      query: "SELECT * FROM c WHERE c.userId = @uidStr OR c.user_id = @uid",
      parameters: [
        { name: "@uid", value: Number(userId) },
        { name: "@uidStr", value: String(userId) }
      ]
    };
    const { resources } = await getUsersContainer().items.query(querySpec).fetchAll();
    if (resources.length > 0) {
      const u = resources[0];
      const firstName = u.personal?.firstName || u.first_name || "";
      const lastName = u.personal?.lastName || u.last_name || "";
      return `${firstName} ${lastName}`.trim();
    }
  } catch (e) {
    console.error("resolveUserName failed for ID:", userId, e);
  }
  return `User #${userId}`;
}

// 1. Create a request
async function createRequest(req, res) {
  const requesterId = res.locals.userId;
  const { type, target, amount, notes } = req.body;

  if (!type || !target || !amount) {
    return res.status(400).json({ error: "Type, target (UPI ID/Account Number), and amount are required." });
  }

  const parseAmt = Number(amount);
  if (isNaN(parseAmt) || parseAmt <= 0) {
    return res.status(400).json({ error: "Requested amount must be greater than zero." });
  }

  try {
    let requesteeId = null;

    if (type === "upi") {
      const normTarget = target.trim().toLowerCase();
      const upiQuery = {
        query: "SELECT * FROM c WHERE LOWER(c.upiId) = @upiId",
        parameters: [{ name: "@upiId", value: normTarget }]
      };
      const { resources: upiProfiles } = await getUpiProfilesContainer().items.query(upiQuery).fetchAll();
      if (upiProfiles.length === 0) {
        return res.status(400).json({ error: "The recipient UPI ID is not registered in our system." });
      }
      requesteeId = Number(upiProfiles[0].userId);
    } else if (type === "bank") {
      const normTarget = target.trim().toLowerCase();
      // Scan accounts to find matching number
      const aesEnc = encryptField(target.trim());
      
      const querySpec = {
        query: `SELECT * FROM c WHERE c.id = @rec OR c.accountId = @rec OR c.accountNumber = @rec OR c.account_number = @rec OR c.accountNumber = @aes OR c.account_number = @aes`,
        parameters: [
          { name: "@rec", value: target.trim() },
          { name: "@aes", value: aesEnc }
        ]
      };
      const { resources: targetAccounts } = await getAccountsContainer().items.query(querySpec).fetchAll();
      const matchedAccount = targetAccounts.find(acc => {
        const decryptedAccNum = decryptField(acc.accountNumber || acc.account_number || "").toLowerCase();
        const accId = String(acc.accountId || acc.id || "").toLowerCase();
        return decryptedAccNum === normTarget || accId === normTarget;
      });

      if (!matchedAccount) {
        return res.status(400).json({ error: "The Bank Account Number is not registered in our system." });
      }
      requesteeId = Number(matchedAccount.userId || matchedAccount.user_id);
    } else {
      return res.status(400).json({ error: "Invalid request type. Must be 'upi' or 'bank'." });
    }

    if (requesteeId === Number(requesterId)) {
      return res.status(400).json({ error: "You cannot request money from yourself." });
    }

    // Save request document
    const timeLabel = Date.now();
    const newRequest = {
      id: `request_${requesterId}_${timeLabel}`,
      userId: requesterId.toString(), // partition key
      requesterId: Number(requesterId),
      requesteeId: Number(requesteeId),
      type,
      target,
      amount: parseAmt,
      notes: notes || "",
      status: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const container = getMoneyRequestsContainer();
    await container.items.create(newRequest);

    logEvent({
      userId: requesterId,
      action: "create_money_request",
      status: "success",
      ip: req.ip,
      details: { type, target, amount: parseAmt, requesteeId }
    }).catch(console.error);

    return res.json({
      success: true,
      message: "Payment request sent successfully.",
      request: newRequest
    });
  } catch (err) {
    console.error("Error creating money request:", err);
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
}

// 2. List requests (Incoming & Outgoing)
async function listRequests(req, res) {
  const userId = Number(res.locals.userId);
  try {
    const container = getMoneyRequestsContainer();
    const querySpec = {
      query: "SELECT * FROM c WHERE c.requesterId = @uid OR c.requesteeId = @uid",
      parameters: [{ name: "@uid", value: userId }]
    };
    const { resources: reqs } = await container.items.query(querySpec).fetchAll();

    const enrichedReqs = [];
    for (const r of reqs) {
      const otherUserId = r.requesterId === userId ? r.requesteeId : r.requesterId;
      const otherName = await resolveUserName(otherUserId);
      enrichedReqs.push({
        ...r,
        otherName
      });
    }

    return res.json({ success: true, requests: enrichedReqs });
  } catch (err) {
    console.error("Error listing money requests:", err);
    return res.status(500).json({ error: err.message || "Internal server error." });
  }
}

// 3. Respond to request (Pay / Decline)
async function respondToRequest(req, res) {
  const userId = Number(res.locals.userId);
  const { requestId, action } = req.body; // action: 'pay' | 'decline'

  if (!requestId || !action) {
    return res.status(400).json({ error: "requestId and action ('pay' or 'decline') are required." });
  }

  try {
    const container = getMoneyRequestsContainer();
    const querySpec = {
      query: "SELECT * FROM c WHERE c.id = @rid",
      parameters: [{ name: "@rid", value: requestId }]
    };
    const { resources } = await container.items.query(querySpec).fetchAll();
    if (resources.length === 0) {
      return res.status(404).json({ error: "Payment request not found." });
    }

    const requestDoc = resources[0];

    if (Number(requestDoc.requesteeId) !== userId) {
      return res.status(403).json({ error: "Access denied. You are not authorized to answer this request." });
    }

    if (requestDoc.status !== "pending") {
      return res.status(400).json({ error: "This request has already been resolved." });
    }

    if (action === "decline") {
      requestDoc.status = "declined";
      requestDoc.updatedAt = new Date().toISOString();
      await container.items.upsert(requestDoc);

      logEvent({
        userId,
        action: "decline_money_request",
        status: "success",
        ip: req.ip,
        details: { requestId, requesterId: requestDoc.requesterId }
      }).catch(console.error);

      return res.json({ success: true, message: "Request declined successfully." });
    } else if (action === "pay") {
      // Execute the ledger transfer from requestee (userId) to requester (requestDoc.requesterId)
      // We pass the requester ID string to automatically resolve their primary account
      const transferResult = await sendMoneyToUser({
        userId, // requestee (paying user)
        fromAccountId: "", // automatically picked
        toUserPhoneOrName: String(requestDoc.requesterId), // receiving user
        amount: requestDoc.amount
      });

      requestDoc.status = "paid";
      requestDoc.updatedAt = new Date().toISOString();
      await container.items.upsert(requestDoc);

      logEvent({
        userId,
        action: "pay_money_request",
        status: "success",
        ip: req.ip,
        details: { requestId, amount: requestDoc.amount, transferResult }
      }).catch(console.error);

      return res.json({
        success: true,
        message: "Payment request paid and transferred successfully.",
        transfer: transferResult
      });
    } else {
      return res.status(400).json({ error: "Invalid action. Must be 'pay' or 'decline'." });
    }
  } catch (err) {
    console.error("Error responding to request:", err);
    return res.status(500).json({ error: err.message || "Internal transfer failed." });
  }
}

module.exports = {
  createRequest,
  listRequests,
  respondToRequest
};
