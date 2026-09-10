const {
  listAccountsForUser,
  getAccountBalanceForUser,
  getRecentTransactionsForAccount,
  transferBetweenOwnAccounts,
  payUtilityBill,
  getUserInfoForUser
} = require("../config/cosmosClient");

const { logEvent } = require("./userController");
const { sendError } = require("./authController");

async function listAccounts(req, res) {
  const userId = res.locals.userId;
  try {
    const accounts = await listAccountsForUser(userId);
    return res.json({ accounts });
  } catch (err) {
    logEvent({ userId, action: "list_accounts", status: "failure", ip: req.ip, details: { error: err.message } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

async function getAccountBalance(req, res) {
  const userId = res.locals.userId;
  const { id } = req.params;
  try {
    const account = await getAccountBalanceForUser(userId, id);
    return res.json({ account });
  } catch (err) {
    logEvent({ userId, action: "get_account_balance", status: "failure", ip: req.ip, details: { error: err.message, accountId: id } }).catch(console.error);
    return sendError(res, err, 404);
  }
}

async function getRecentTransactions(req, res) {
  const userId = res.locals.userId;
  const { accountId, limit } = req.query;
  const parsedLimit = limit ? Number(limit) : 5;

  if (!accountId || typeof accountId !== "string") {
    return res.status(400).json({ error: "accountId query parameter is required" });
  }

  try {
    const txs = await getRecentTransactionsForAccount(userId, accountId, parsedLimit);
    return res.json({
      accountId,
      transactions: txs
    });
  } catch (err) {
    logEvent({ userId, action: "get_recent_transactions", status: "failure", ip: req.ip, details: { error: err.message, accountId } }).catch(console.error);
    return sendError(res, err, 404);
  }
}

async function postInternalTransfer(req, res) {
  const userId = res.locals.userId;
  const { fromAccountId, toAccountId, amount } = req.body;
  try {
    const result = await transferBetweenOwnAccounts({ userId, fromAccountId, toAccountId, amount });
    logEvent({ userId, action: "transfer", status: "success", ip: req.ip, details: { fromAccountId, toAccountId, amount } }).catch(console.error);
    return res.json({
      message: "Transfer successful",
      ...result
    });
  } catch (err) {
    logEvent({ userId, action: "transfer", status: "failure", ip: req.ip, details: { error: err.message, fromAccountId, toAccountId, amount } }).catch(console.error);
    return sendError(res, err, 400);
  }
}

async function postPayBill(req, res) {
  const userId = res.locals.userId;
  const { accountId, billerName, consumerId, amount } = req.body;
  try {
    const result = await payUtilityBill({ userId, fromAccountId: accountId, billerName, consumerId, amount });
    logEvent({ userId, action: "pay_bill", status: "success", ip: req.ip, details: { accountId, billerName, consumerId, amount } }).catch(console.error);
    return res.json(result);
  } catch (err) {
    logEvent({ userId, action: "pay_bill", status: "failure", ip: req.ip, details: { error: err.message, accountId, billerName, consumerId, amount } }).catch(console.error);
    return sendError(res, err, 400);
  }
}

async function getUtilityBillDetail(req, res) {
  const userId = res.locals.userId;
  const { billerName, consumerId } = req.params;

  try {
    const user = await getUserInfoForUser(userId);
    const customerName = user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : 'Rohan Gupta';

    const today = new Date();
    
    let hash = 0;
    for (let i = 0; i < consumerId.length; i++) {
      hash = (hash * 31 + consumerId.charCodeAt(i)) % 2500;
    }
    
    const hourFactor = today.getHours() * 12 + today.getMinutes();
    const amount = Math.abs(hash) + 480 + (hourFactor % 180);

    const dueDate = new Date();
    dueDate.setDate(today.getDate() + 12);

    const billDate = new Date();
    billDate.setDate(today.getDate() - 18);

    const billDetail = {
      success: true,
      billerName: billerName,
      consumerId: consumerId,
      customerName: customerName || 'Rohan Gupta',
      amount: amount,
      billDate: billDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      dueDate: dueDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      status: "Unpaid",
      timestamp: today.toISOString()
    };

    return res.json(billDetail);
  } catch (err) {
    return sendError(res, err, 500);
  }
}

async function downloadStatementPdf(req, res) {
  const userId = res.locals.userId;
  const { accountId } = req.query;

  if (!accountId || typeof accountId !== "string") {
    return res.status(400).json({ error: "accountId query parameter is required" });
  }

  try {
    const user = await getUserInfoForUser(userId);
    const account = await getAccountBalanceForUser(userId, accountId);
    const transactions = await getRecentTransactionsForAccount(userId, accountId, 50);

    // Generate PDF using pdfkit
    const PDFDocument = require("pdfkit");
    const doc = new PDFDocument({ margin: 50 });

    // Set headers
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="FINNY_Statement_${accountId}.pdf"`
    );

    doc.pipe(res);

    // Header styling
    doc.fillColor("#8875FF").fontSize(26).font("Helvetica-Bold").text("FINNY BANK", 50, 50);
    doc.fillColor("#6B7280").fontSize(9).font("Helvetica").text("INTELLIGENT CORPORATE BANKING", 50, 80);

    // Right-aligned header metadata
    doc.fillColor("#111827").fontSize(10).font("Helvetica-Bold").text("OFFICIAL ACCOUNT STATEMENT", 350, 50, { align: "right" });
    doc.fillColor("#4B5563").fontSize(8).font("Helvetica")
       .text(`Date Generated: ${new Date().toLocaleDateString("en-IN")}`, 350, 65, { align: "right" })
       .text(`Statement Period: All-time history (Last 50 txs)`, 350, 77, { align: "right" });

    // Divider line
    doc.moveTo(50, 95).lineTo(562, 95).strokeColor("#8875FF").lineWidth(2.5).stroke();

    // Customer & Account Details Boxes
    // Customer profile box
    const customerName = user ? `${user.first_name || ""} ${user.last_name || ""}`.trim() : "Valued Customer";
    const customerEmail = user ? user.email || "N/A" : "N/A";
    
    doc.fillColor("#111827").fontSize(11).font("Helvetica-Bold").text("Customer Profile", 50, 115);
    doc.fillColor("#F9FAFB").rect(50, 130, 240, 75).fillAndStroke("#E5E7EB", "#E5E7EB");
    doc.fillColor("#6B7280").fontSize(8.5).font("Helvetica")
       .text("Customer Name:", 60, 140)
       .text("Registered Email:", 60, 155)
       .text("Customer ID:", 60, 170);
    doc.fillColor("#111827").font("Helvetica-Bold")
       .text(customerName, 140, 140)
       .text(customerEmail, 140, 155)
       .text(String(userId), 140, 170);

    // Account Summary box
    const accName = account.account_name || `${account.account_type.toUpperCase()} Account`;
    const accNum = account.fullAccountNumber || account.account_number || "N/A";
    const closingBal = account.balance || 0;
    
    doc.fillColor("#111827").fontSize(11).font("Helvetica-Bold").text("Account Summary", 322, 115);
    doc.fillColor("#F9FAFB").rect(322, 130, 240, 75).fillAndStroke("#E5E7EB", "#E5E7EB");
    doc.fillColor("#6B7280").fontSize(8.5).font("Helvetica")
       .text("Account Name:", 332, 140)
       .text("Account Number:", 332, 155)
       .text("Current Balance:", 332, 170);
    doc.fillColor("#111827").font("Helvetica-Bold")
       .text(accName, 420, 140)
       .text(accNum, 420, 155)
       .text(`INR ${closingBal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, 420, 170);

    // Transaction List Header
    doc.fillColor("#111827").fontSize(12).font("Helvetica-Bold").text("Transaction Details", 50, 225);

    // Table Headers
    let y = 245;
    doc.fillColor("#F3F4F6").rect(50, y, 512, 20).fill();
    doc.fillColor("#374151").fontSize(8.5).font("Helvetica-Bold")
       .text("Date", 60, y + 6)
       .text("Description", 130, y + 6)
       .text("Category", 340, y + 6)
       .text("Type", 440, y + 6)
       .text("Amount", 480, y + 6, { width: 70, align: "right" });

    // Table divider
    doc.moveTo(50, y + 20).lineTo(562, y + 20).strokeColor("#E5E7EB").lineWidth(1).stroke();
    y += 20;

    // Table Rows
    doc.font("Helvetica").fontSize(8.5);
    
    if (transactions.length === 0) {
      doc.fillColor("#6B7280").text("No transactions found for this period.", 50, y + 15, { align: "center", width: 512 });
    } else {
      transactions.forEach((tx) => {
        // Page break check
        if (y > 700) {
          doc.addPage();
          y = 50;
          
          // Re-draw table headers on new page
          doc.fillColor("#F3F4F6").rect(50, y, 512, 20).fill();
          doc.fillColor("#374151").fontSize(8.5).font("Helvetica-Bold")
             .text("Date", 60, y + 6)
             .text("Description", 130, y + 6)
             .text("Category", 340, y + 6)
             .text("Type", 440, y + 6)
             .text("Amount", 480, y + 6, { width: 70, align: "right" });
          doc.moveTo(50, y + 20).lineTo(562, y + 20).strokeColor("#E5E7EB").lineWidth(1).stroke();
          y += 20;
          doc.font("Helvetica").fontSize(8.5);
        }

        const dateStr = tx.timestamp ? new Date(tx.timestamp).toLocaleDateString("en-IN") : "N/A";
        const desc = tx.description || "Transaction";
        const cat = tx.category || "Transfer";
        const isCredit = tx.type === "credit";
        const typeStr = isCredit ? "Credit" : "Debit";
        const amountStr = `${isCredit ? "+" : "-"}INR ${Math.abs(tx.amount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

        // Row background alternating shading
        if ((y / 20) % 2 === 0) {
          doc.fillColor("#F9FAFB").rect(50, y, 512, 20).fill();
        }

        doc.fillColor("#374151")
           .text(dateStr, 60, y + 6)
           .text(desc, 130, y + 6, { width: 200, height: 12, ellipsis: true })
           .text(cat, 340, y + 6, { width: 90, height: 12, ellipsis: true });

        // Highlight Type and Amount colors
        if (isCredit) {
          doc.fillColor("#10B981").text(typeStr, 440, y + 6);
          doc.fillColor("#10B981").text(amountStr, 480, y + 6, { width: 70, align: "right" });
        } else {
          doc.fillColor("#EF4444").text(typeStr, 440, y + 6);
          doc.fillColor("#374151").text(amountStr, 480, y + 6, { width: 70, align: "right" });
        }

        // Draw line divider
        doc.moveTo(50, y + 20).lineTo(562, y + 20).strokeColor("#E5E7EB").lineWidth(0.5).stroke();
        y += 20;
      });
    }

    // Disclaimer footer
    doc.fillColor("#9CA3AF").fontSize(7.5).font("Helvetica")
       .text("This statement is digitally generated by Finny Intelligent Banking Systems. It does not require a physical signature.", 50, 740, { align: "center", width: 512 })
       .text("© 2026 Finny Banking Corporation. All rights reserved.", 50, 752, { align: "center", width: 512 });

    doc.end();

  } catch (err) {
    console.error("PDF generation failed:", err);
    logEvent({ userId, action: "download_statement_pdf", status: "failure", ip: req.ip, details: { error: err.message, accountId } }).catch(console.error);
    return sendError(res, err, 500);
  }
}

module.exports = {
  listAccounts,
  getAccountBalance,
  getRecentTransactions,
  postInternalTransfer,
  postPayBill,
  getUtilityBillDetail,
  downloadStatementPdf
};
