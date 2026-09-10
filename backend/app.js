const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const { PORT, initializeAuditLogsContainer, initializeMoneyRequestsContainer, getUserInfoForUser } = require("./config/cosmosClient");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const upiRoutes = require("./routes/upiRoutes");
const adminRoutes = require("./routes/adminRoutes");
const requestRoutes = require("./routes/requestRoutes");
const { validateUserIdParam } = require("./middleware/authMiddleware");

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        sandbox: ["allow-forms", "allow-same-origin"]
      }
    },
    hsts: {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: true
    }
  })
);

// Extra origins (e.g. the deployed frontend URL) come from the ALLOWED_ORIGINS
// env var as a comma-separated list.
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:8081",
  "http://localhost:19006",
  ...(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean)
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== "production") {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true
}));

app.use(express.json());

// Apply rate limiting to all /api requests
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", limiter);

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/", (_req, res) => {
  res.send("Banking Agent Backend is Running! Cosmos DB API is active.");
});

// Share Contact Web Page Route
app.get("/share-contact/:userId", validateUserIdParam, async (req, res) => {
  try {
    const { userId } = req.params;
    const parsedId = Number(userId) || userId;
    const user = await getUserInfoForUser(parsedId);
    if (!user) {
      return res.status(404).send("User not found");
    }
    const fullName = `${user.first_name} ${user.last_name}`;
    const initials = `${user.first_name ? user.first_name[0] : ''}${user.last_name ? user.last_name[0] : ''}`.toUpperCase() || 'U';

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${fullName} - Finny Card</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0A1120;
      --card-bg: rgba(21, 28, 48, 0.7);
      --primary: #8F55FF;
      --secondary: #2BD1D1;
      --text: #FFFFFF;
      --text-secondary: #8E9BAE;
      --border: rgba(255, 255, 255, 0.06);
    }
    
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      background-color: var(--bg);
      font-family: 'Outfit', sans-serif;
      color: var(--text);
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      padding: 24px;
      overflow-x: hidden;
      position: relative;
    }
    
    /* Background gradients */
    body::before {
      content: "";
      position: absolute;
      width: 320px;
      height: 320px;
      background: radial-gradient(circle, rgba(143, 85, 255, 0.15) 0%, rgba(0,0,0,0) 70%);
      top: -40px;
      left: -40px;
      z-index: 0;
    }
    body::after {
      content: "";
      position: absolute;
      width: 320px;
      height: 320px;
      background: radial-gradient(circle, rgba(43, 209, 209, 0.12) 0%, rgba(0,0,0,0) 70%);
      bottom: -40px;
      right: -40px;
      z-index: 0;
    }
    
    .card {
      background: var(--card-bg);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid var(--border);
      border-radius: 28px;
      padding: 40px 28px;
      width: 100%;
      max-width: 420px;
      text-align: center;
      z-index: 10;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.45);
      animation: slideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1);
    }
    
    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(30px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    
    .avatar-wrapper {
      position: relative;
      width: 90px;
      height: 90px;
      margin: 0 auto 24px;
    }
    
    .avatar {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 36px;
      font-weight: 700;
      color: #FFFFFF;
      box-shadow: 0 10px 20px rgba(143, 85, 255, 0.25);
    }
    
    .name {
      font-size: 26px;
      font-weight: 700;
      margin-bottom: 8px;
      letter-spacing: -0.5px;
      background: linear-gradient(135deg, #FFFFFF 0%, #DCE7FF 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    
    .badge {
      display: inline-block;
      font-size: 12px;
      color: var(--secondary);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      background: rgba(43, 209, 209, 0.08);
      border: 1px solid rgba(43, 209, 209, 0.15);
      border-radius: 20px;
      padding: 4px 14px;
      margin-bottom: 32px;
    }
    
    .details-list {
      background: rgba(255, 255, 255, 0.02);
      border-radius: 20px;
      border: 1px solid rgba(255, 255, 255, 0.04);
      padding: 8px 20px;
      margin-bottom: 32px;
      text-align: left;
    }
    
    .detail-item {
      display: flex;
      align-items: center;
      padding: 16px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.04);
    }
    
    .detail-item:last-child {
      border-bottom: none;
    }
    
    .detail-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.04);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-right: 16px;
      color: var(--secondary);
      flex-shrink: 0;
    }
    
    .detail-content {
      flex: 1;
      min-width: 0;
    }
    
    .detail-label {
      font-size: 11px;
      color: var(--text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-bottom: 4px;
      font-weight: 500;
    }
    
    .detail-value {
      font-size: 15px;
      font-weight: 600;
      color: var(--text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    
    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      padding: 16px;
      border: none;
      border-radius: 16px;
      font-size: 16px;
      font-weight: 600;
      color: #FFFFFF;
      background: linear-gradient(135deg, var(--primary) 0%, #6A52FC 100%);
      cursor: pointer;
      box-shadow: 0 10px 24px rgba(143, 85, 255, 0.25);
      transition: all 0.3s ease;
      text-decoration: none;
    }
    
    .btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 14px 32px rgba(143, 85, 255, 0.45);
    }
    
    .btn:active {
      transform: translateY(1px);
    }
    
    .btn svg {
      margin-right: 10px;
      flex-shrink: 0;
    }
    
    .footer {
      margin-top: 28px;
      font-size: 11px;
      color: var(--text-secondary);
      letter-spacing: 0.5px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="avatar-wrapper">
      <div class="avatar">${initials}</div>
    </div>
    <div class="name">${fullName}</div>
    <div class="badge">Verified Contact</div>
    
    <div class="details-list">
      <div class="detail-item">
        <div class="detail-icon">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
        <div class="detail-content">
          <div class="detail-label">Name</div>
          <div class="detail-value">${fullName}</div>
        </div>
      </div>
      <div class="detail-item">
        <div class="detail-icon">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 01-.321.988l-1.305.98a10.582 10.582 0 004.872 4.872l.98-1.305a1 1 0 01.988-.321l2.2.548a1 1 0 01.725.94V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
          </svg>
        </div>
        <div class="detail-content">
          <div class="detail-label">Phone</div>
          <div class="detail-value">${user.phone ? String(user.phone) : '—'}</div>
        </div>
      </div>
      <div class="detail-item">
        <div class="detail-icon">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>
        <div class="detail-content">
          <div class="detail-label">Email</div>
          <div class="detail-value">${user.email || '—'}</div>
        </div>
      </div>
    </div>
    
    <a href="/api/share-contact/${user.user_id}/vcard" class="btn">
      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
      </svg>
      Add to Contacts
    </a>
    
    <div class="footer">
      Powered by Finny Bank • Secure Sharing
    </div>
  </div>
</body>
</html>
    `;
    res.send(html);
  } catch (err) {
    console.error(err);
    res.status(500).send("Error generating contact card");
  }
});

// Share Contact vCard Download Route
app.get("/api/share-contact/:userId/vcard", validateUserIdParam, async (req, res) => {
  try {
    const { userId } = req.params;
    const parsedId = Number(userId) || userId;
    const user = await getUserInfoForUser(parsedId);
    if (!user) {
      return res.status(404).send("User not found");
    }
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
    const vcard = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      ["N", [user.last_name || "", user.first_name || "", "", "", ""].join(";")].join(":"),
      ["FN", fullName].join(":"),
      ["TEL;TYPE=CELL", user.phone || ""].join(":"),
      ["EMAIL;TYPE=PREF,INTERNET", user.email || ""].join(":"),
      "END:VCARD"
    ].join("\r\n");
    
    res.setHeader('Content-Type', 'text/vcard');
    res.setHeader('Content-Disposition', ["attachment; filename=\"", fullName, ".vcf\""].join(""));
    res.send(vcard);
  } catch (err) {
    console.error(err);
    res.status(500).send("Error generating vCard");
  }
});

// Bind all routes under /api
app.use("/api", authRoutes);
app.use("/api", userRoutes);
app.use("/api", transactionRoutes);
app.use("/api", upiRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/requests", requestRoutes);

// Global unhandled error handler middleware
app.use((err, req, res, next) => {
  console.error("[GLOBAL UNHANDLED EXCEPTION] 💥:", err);
  const status = err.status || err.statusCode || 500;
  const isProd = process.env.NODE_ENV === "production";

  return res.status(status).json({
    error: isProd ? "An unexpected error occurred on the server. Please try again later." : (err.message || "Internal Server Error"),
    ...(isProd ? {} : { details: err.stack })
  });
});

app.listen(PORT, () => {
  console.log(`Backend server listening on http://localhost:${PORT}`);
  initializeAuditLogsContainer().catch(err => {
    console.error("Failed to initialize audit logs container:", err);
  });
  initializeMoneyRequestsContainer().catch(err => {
    console.error("Failed to initialize money requests container:", err);
  });
});

module.exports = app;
