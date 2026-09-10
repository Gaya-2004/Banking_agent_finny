const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { activeSessions } = require("../middleware/authMiddleware");
const {
  JWT_SECRET,
  getLoanApplicationsContainer,
  getLoanDocumentsContainer,
  getLoansContainer
} = require("../config/cosmosClient");
const { decryptField, encryptField } = require("../utils/encryption");
const { logEvent } = require("./userController");

// Self-contained error response helper
function sendError(res, err, defaultStatus = 500) {
  console.error("[ADMIN CONTROLLER ERROR]:", err);
  const status = err.statusCode || err.status || defaultStatus;
  return res.status(status).json({
    error: err.message || "An unexpected error occurred on the admin service."
  });
}

// 1. Admin Login
async function adminLogin(req, res) {
  const { payload } = req.body;
  if (!payload) {
    return res.status(400).json({ error: "Payload is required" });
  }

  let username, password;
  try {
    const decoded = Buffer.from(payload, "base64").toString("utf-8");
    const parts = decoded.split(":");
    if (parts.length !== 2) throw new Error("Invalid format");
    username = parts[0];
    password = parts[1];
  } catch (e) {
    return res.status(400).json({ error: "Invalid payload format" });
  }

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  // Predefined administrator check
  if (username === "admin" && password === "admin123") {
    try {
      const sessionId = crypto.randomBytes(16).toString("hex");
      const adminUserId = 99999; // Predefined admin numeric ID

      // Sign JWT with role: "admin"
      const token = jwt.sign({ userId: adminUserId, sessionId, role: "admin" }, JWT_SECRET, { expiresIn: "2h" });

      // Track active session for middleware verification
      if (!activeSessions.has(adminUserId)) {
        activeSessions.set(adminUserId, new Set());
      }
      activeSessions.get(adminUserId).add(sessionId);

      res.clearCookie("token");
      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 7200000 // 2 hours
      });

      logEvent({ userId: adminUserId, action: "admin_login", status: "success", ip: req.ip, details: { message: "Successful admin login" } }).catch(console.error);

      return res.json({
        success: true,
        message: "Admin authentication successful",
        token,
        admin: {
          username: "admin",
          role: "admin",
          userId: adminUserId
        }
      });
    } catch (err) {
      return sendError(res, err, 500);
    }
  } else {
    logEvent({ userId: 0, action: "admin_login", status: "failure", ip: req.ip, details: { attemptedUsername: username, error: "Invalid credentials" } }).catch(console.error);
    return res.status(401).json({ error: "Invalid admin username or password" });
  }
}

// 2. Fetch all Loan Applications (for Admin review)
async function getAdminLoanApplications(req, res) {
  try {
    const container = getLoanApplicationsContainer();
    const querySpec = {
      query: "SELECT * FROM c ORDER BY c.createdAt DESC"
    };
    const { resources: apps } = await container.items.query(querySpec).fetchAll();

    const docContainer = getLoanDocumentsContainer();
    const enrichedApps = [];

    for (const app of apps) {
      // Fetch associated verification documents
      const docQuery = {
        query: "SELECT * FROM c WHERE c.applicationId = @aid",
        parameters: [{ name: "@aid", value: app.applicationId }]
      };
      const { resources: docs } = await docContainer.items.query(docQuery).fetchAll();

      const documentMap = {};
      docs.forEach(d => {
        documentMap[d.documentType] = d.documentUrl;
      });

      // Decrypt sensitive information for verification check
      const details = { ...(app.details || {}) };
      if (details.pan) details.pan = decryptField(details.pan);
      if (details.aadhaar) details.aadhaar = decryptField(details.aadhaar);
      if (details.passport) details.passport = decryptField(details.passport);
      if (details.coApplicantAadhaar) details.coApplicantAadhaar = decryptField(details.coApplicantAadhaar);
      if (details.coApplicantPan) details.coApplicantPan = decryptField(details.coApplicantPan);

      enrichedApps.push({
        ...app,
        details,
        documents: documentMap
      });
    }

    return res.json({ success: true, applications: enrichedApps });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

// Helper to retrieve single application by ID
async function findApplicationByIdDirect(applicationId) {
  const container = getLoanApplicationsContainer();
  const querySpec = {
    query: "SELECT * FROM c WHERE c.id = @aid OR c.applicationId = @aid",
    parameters: [{ name: "@aid", value: applicationId }]
  };
  const { resources } = await container.items.query(querySpec).fetchAll();
  return resources.length > 0 ? resources[0] : null;
}

// 3. Approve Loan Application
async function approveAdminLoan(req, res) {
  const { applicationId } = req.body;
  if (!applicationId) {
    return res.status(400).json({ error: "applicationId is required." });
  }

  try {
    const app = await findApplicationByIdDirect(applicationId);
    if (!app) {
      return res.status(404).json({ error: "Loan application not found." });
    }

    if (app.status === "approved") {
      return res.status(400).json({ error: "This loan application is already approved." });
    }

    // Update status to approved
    const appContainer = getLoanApplicationsContainer();
    app.status = "approved";
    app.updatedAt = new Date().toISOString();
    await appContainer.items.upsert(app);

    // Fetch documents to bind to the active loan
    const docContainer = getLoanDocumentsContainer();
    const docQuery = {
      query: "SELECT * FROM c WHERE c.applicationId = @aid",
      parameters: [{ name: "@aid", value: applicationId }]
    };
    const { resources: docs } = await docContainer.items.query(docQuery).fetchAll();
    const documentMap = {};
    docs.forEach(d => {
      documentMap[d.documentType] = d.documentUrl;
    });

    // Create Active Loan Account record
    const randomSuffix = Math.floor(100000 + Math.random() * 900000).toString();
    const loanAccountNumber = `LN${randomSuffix}`;
    const tenureMonths = app.tenureMonths || 60;
    const startDate = new Date().toISOString().split("T")[0];
    const endDate = new Date(Date.now() + tenureMonths * 30.4375 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    const loanDoc = {
      id: `loan_${app.userId}_${app.type.toLowerCase()}_${Date.now()}`,
      loanId: `loan_${app.userId}_${Date.now()}`,
      userId: app.userId.toString(),
      user_id: Number(app.userId),
      applicationId: applicationId,
      type: app.type,
      amount: app.amount,
      interestRate: app.interestRate,
      status: "active",
      accountNumber: encryptField(loanAccountNumber),
      tenure: { months: tenureMonths, startDate, endDate },
      details: app.details,
      documents: documentMap,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const loansContainer = getLoansContainer();
    await loansContainer.items.create(loanDoc);

    logEvent({
      userId: 99999,
      action: "admin_approve_loan",
      status: "success",
      ip: req.ip,
      details: { applicationId, targetUserId: app.userId, loanAccountNumber, amount: app.amount }
    }).catch(console.error);

    return res.json({
      success: true,
      message: "Loan application approved and active loan generated successfully.",
      loan: {
        loanId: loanDoc.loanId,
        accountNumber: loanAccountNumber,
        status: loanDoc.status,
        amount: loanDoc.amount
      }
    });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

// 4. Reject Loan Application
async function rejectAdminLoan(req, res) {
  const { applicationId, reason } = req.body;
  if (!applicationId) {
    return res.status(400).json({ error: "applicationId is required." });
  }

  try {
    const app = await findApplicationByIdDirect(applicationId);
    if (!app) {
      return res.status(404).json({ error: "Loan application not found." });
    }

    if (app.status === "rejected") {
      return res.status(400).json({ error: "This loan application is already rejected." });
    }

    // Update status to rejected
    const appContainer = getLoanApplicationsContainer();
    app.status = "rejected";
    app.rejectionReason = reason || "Rejection by administrator";
    app.updatedAt = new Date().toISOString();
    await appContainer.items.upsert(app);

    logEvent({
      userId: 99999,
      action: "admin_reject_loan",
      status: "success",
      ip: req.ip,
      details: { applicationId, targetUserId: app.userId, reason: app.rejectionReason }
    }).catch(console.error);

    return res.json({
      success: true,
      message: "Loan application has been rejected successfully.",
      application: {
        applicationId,
        status: "rejected",
        rejectionReason: app.rejectionReason
      }
    });
  } catch (err) {
    return sendError(res, err, 500);
  }
}

module.exports = {
  adminLogin,
  getAdminLoanApplications,
  approveAdminLoan,
  rejectAdminLoan
};
