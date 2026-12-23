import os
import time
import base64
import hashlib
import json
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime
from dotenv import load_dotenv
from fastmcp import FastMCP
from azure.cosmos import CosmosClient, exceptions as cosmos_exceptions
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.backends import default_backend

# ---------------------------------------------------
# Load Environment Variables
# ---------------------------------------------------
_mcp_dir = os.path.dirname(os.path.abspath(__file__))
_env_path = os.path.abspath(os.path.join(_mcp_dir, "..", "backend", ".env"))
load_dotenv(_env_path, override=True)
load_dotenv(override=True)
print(f"FinnyBank MCP: loading backend .env at {_env_path}")

ENDPOINT = os.getenv("AZURE_COSMOS_ENDPOINT")
KEY      = os.getenv("AZURE_COSMOS_KEY")
DB_ENCRYPTION_KEY = os.getenv("DB_ENCRYPTION_KEY", "default_encryption_secret_key_32_bytes")

if not ENDPOINT or not KEY:
    raise ValueError(
        "Cosmos DB credentials missing. Set AZURE_COSMOS_ENDPOINT and AZURE_COSMOS_KEY."
    )

# ---------------------------------------------------
# Connect to Cosmos DB
# ---------------------------------------------------
cosmos_client = CosmosClient(ENDPOINT, KEY)

RAW_DB_NAME = os.getenv("AZURE_COSMOS_DATABASE", "FinnybankDB")
DB_NAME     = RAW_DB_NAME.split(",")[0].strip() if "," in RAW_DB_NAME else RAW_DB_NAME

print(f"FinnyBank MCP: Database={DB_NAME}")

database = cosmos_client.get_database_client(DB_NAME)

print("MCP Server Initialization Complete")

mcp = FastMCP("FinnyBank Assistant", "Friendly AI Banking Assistant")

# ---------------------------------------------------
# Helpers
# ---------------------------------------------------
def friendly_response(title, body, suggestion=None):
    message = f"{title}\n\n{body}"
    if suggestion:
        message += f"\n\nWould you like me to {suggestion}?"
    return message


def _decrypt_aes(value: str, key_str: str) -> str:
    key = hashlib.sha256(key_str.encode('utf-8')).digest()
    iv = b'\x00' * 16
    raw_val = base64.b64decode(value)
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv), backend=default_backend())
    decryptor = cipher.decryptor()
    decrypted = decryptor.update(raw_val) + decryptor.finalize()
    pad_len = decrypted[-1]
    if pad_len > 0 and pad_len <= 16:
        if all(x == pad_len for x in decrypted[-pad_len:]):
            decrypted = decrypted[:-pad_len]
    return decrypted.decode('utf-8').strip()


def decrypt_field(value: str) -> str:
    if not value or not isinstance(value, str):
        return ""
    try:
        return _decrypt_aes(value, DB_ENCRYPTION_KEY)
    except Exception:
        # Try with default fallback key if configured key is different
        fallback_key = "default_encryption_secret_key_32_bytes"
        if DB_ENCRYPTION_KEY != fallback_key:
            try:
                return _decrypt_aes(value, fallback_key)
            except Exception:
                pass
        # Fallback to simple base64 decode if it looks like clean ascii/printable characters
        try:
            decoded = base64.b64decode(value).decode('utf-8').strip()
            if all(c.isprintable() or c.isspace() for c in decoded):
                return decoded
        except Exception:
            pass
        return value


def encrypt_field(value: str) -> str:
    if not value or not isinstance(value, str):
        return ""
    try:
        # Generate AES key from DB_ENCRYPTION_KEY
        key = hashlib.sha256(DB_ENCRYPTION_KEY.encode('utf-8')).digest()
        iv = b'\x00' * 16
        
        # PKCS7 padding
        val_bytes = value.encode('utf-8')
        pad_len = 16 - (len(val_bytes) % 16)
        padded_val = val_bytes + bytes([pad_len] * pad_len)
        
        cipher = Cipher(algorithms.AES(key), modes.CBC(iv), backend=default_backend())
        encryptor = cipher.encryptor()
        encrypted = encryptor.update(padded_val) + encryptor.finalize()
        
        return base64.b64encode(encrypted).decode('utf-8')
    except Exception as e:
        print(f"Encryption failed in Python: {e}")
        return value


def _query_container(container_client, q, params):
    try:
        return list(container_client.query_items(
            query=q,
            parameters=params,
            enable_cross_partition_query=True
        ))
    except cosmos_exceptions.CosmosHttpResponseError as e:
        print(f"Cosmos query error in container {container_client.id}: {e}")
        return []


def _safe_float(val, default=0.0):
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def _resolve_account_py(user_id: int, identifier: str):
    accounts_container = database.get_container_client("accounts")
    items = _query_container(
        accounts_container,
        "SELECT * FROM c WHERE c.user_id = @uid OR c.userId = @uidStr",
        [{"name": "@uid", "value": user_id}, {"name": "@uidStr", "value": str(user_id)}]
    )
    if not items:
        return None
    
    clean_search = identifier.strip().lower()
    
    # 1. Match by ID or raw accountNumber
    for acc in items:
        acc_id = str(acc.get("id", "")).strip().lower()
        acc_no_raw = str(acc.get("accountNumber", "")).strip().lower()
        if clean_search == acc_id or clean_search == acc_no_raw:
            return acc
            
        # Try base64/decrypted accountNumber
        try:
            decoded = decrypt_field(acc.get("accountNumber", "")).strip().lower()
            if clean_search == decoded:
                return acc
        except Exception:
            pass
            
    # 2. Match by account type
    for acc in items:
        acc_type = str(acc.get("accountType", "")).strip().lower()
        if clean_search in acc_type:
            return acc
            
    return items[0]


def _resolve_account_global(identifier: str):
    accounts_container = database.get_container_client("accounts")
    # Try querying directly by id
    items = _query_container(
        accounts_container,
        "SELECT * FROM c WHERE c.id = @aid",
        [{"name": "@aid", "value": identifier}]
    )
    if items:
        return items[0]
        
    # Query all accounts to match by decrypted account number or base64 account number
    items = _query_container(
        accounts_container,
        "SELECT * FROM c",
        []
    )
    clean_search = identifier.strip().lower()
    for acc in items:
        acc_id = str(acc.get("id", "")).strip().lower()
        acc_no_raw = str(acc.get("accountNumber", "")).strip().lower()
        if clean_search == acc_id or clean_search == acc_no_raw:
            return acc
        try:
            decoded = decrypt_field(acc.get("accountNumber", "")).strip().lower()
            if clean_search == decoded:
                return acc
        except Exception:
            pass
    return None


# ==========================================================
# 1️⃣  Get User profile
# ==========================================================
@mcp.tool()
def get_user(user_id: int) -> str:
    users_container = database.get_container_client("users")
    items = _query_container(
        users_container,
        "SELECT * FROM c WHERE c.user_id = @uid OR c.userId = @uid_str",
        [{"name": "@uid", "value": user_id}, {"name": "@uid_str", "value": str(user_id)}]
    )

    if not items:
        return friendly_response(
            "User Not Found",
            f"No customer found with User ID {user_id}.",
            "try another user ID or search by name"
        )

    u = items[0]
    personal = u.get("personal", {})
    address = u.get("address", {})
    financial = u.get("financialProfile", u.get("employment", {}))
    kyc = u.get("kyc", {})
    
    first_name = u.get("first_name") or personal.get("firstName", "")
    last_name = u.get("last_name") or personal.get("lastName", "")
    name = f"{first_name} {last_name}".strip() or "N/A"
    
    email = decrypt_field(personal.get("email") or u.get("email"))
    phone = decrypt_field(personal.get("phone") or u.get("phone"))
    
    # Query other containers to aggregate details
    accounts_container = database.get_container_client("accounts")
    user_accounts = _query_container(
        accounts_container,
        "SELECT * FROM c WHERE c.user_id = @uid OR c.userId = @uid_str",
        [{"name": "@uid", "value": user_id}, {"name": "@uid_str", "value": str(user_id)}]
    )
    
    total_balance = 0.0
    primary_acc = None
    for acc in user_accounts:
        bal_dict = acc.get("balance", {})
        val = bal_dict.get("available")
        if val is None:
            val = acc.get("account_balance")
        if val is None:
            val = acc.get("balance")
        total_balance += _safe_float(val)
        
        if acc.get("isPrimary"):
            primary_acc = acc
            
    if not primary_acc and user_accounts:
        primary_acc = user_accounts[0]
        
    acc_no = decrypt_field(primary_acc.get("accountNumber")) if primary_acc else "N/A"
    
    # Query investments
    investments_container = database.get_container_client("investments")
    user_investments = _query_container(
        investments_container,
        "SELECT * FROM c WHERE c.userId = @uid_str",
        [{"name": "@uid_str", "value": str(user_id)}]
    )
    total_invested = 0.0
    for inv in user_investments:
        inv_val = inv.get("investment", {})
        val = inv_val.get("current") or inv_val.get("invested") or inv.get("investments", 0)
        total_invested += _safe_float(val)
        
    # Query budgets
    budgets_container = database.get_container_client("budgets")
    user_budgets = _query_container(
        budgets_container,
        "SELECT * FROM c WHERE c.userId = @uid_str",
        [{"name": "@uid_str", "value": str(user_id)}]
    )
    total_budget = 0.0
    for b in user_budgets:
        limits = b.get("limits", {})
        val = limits.get("totalBudget") or b.get("budget", 0)
        total_budget += _safe_float(val)
        
    # Query loans
    loans_container = database.get_container_client("loans")
    user_loans = _query_container(
        loans_container,
        "SELECT * FROM c WHERE c.userId = @uid_str",
        [{"name": "@uid_str", "value": str(user_id)}]
    )
    
    loans_list = []
    has_loans = "No"
    for loan in user_loans:
        if str(loan.get("status")).lower() == "active":
            has_loans = "Yes"
            loans_list.append(loan)

    # Query loan applications
    apps_container = database.get_container_client("loan_applications")
    user_apps = _query_container(
        apps_container,
        "SELECT * FROM c WHERE c.userId = @uid_str",
        [{"name": "@uid_str", "value": str(user_id)}]
    )
    pending_apps = [a for a in user_apps if str(a.get("status")).lower() == "pending"]
    has_pending = "Yes" if pending_apps else "No"
            
    body = (
        f"Customer Name: {name}\n"
        f"Email: {email}\n"
        f"Phone: {phone}\n"
        f"City: {address.get('city', u.get('city', 'N/A'))}, {address.get('state', u.get('state', 'N/A'))}\n"
        f"Annual Income: ₹{_safe_float(financial.get('annualIncome', u.get('annual_income'))):,.0f}\n"
        f"KYC Status: {kyc.get('status', u.get('kyc_status', 'Pending'))}\n"
        f"Risk Profile: {financial.get('riskProfile', u.get('risk_profile', 'N/A'))}\n"
        f"Account Balance: ₹{total_balance:,.2f}\n"
        f"Account Number: {acc_no}\n"
        f"Investments: ₹{total_invested:,.0f}\n"
        f"Monthly Budget: ₹{total_budget:,.0f}\n"
        f"Active Loans: {has_loans}\n"
        f"Pending Loan Applications: {has_pending}"
    )
    if has_loans == 'Yes' and loans_list:
        first_loan = loans_list[0]
        body += (
            f"\nLoan Type: {first_loan.get('type', 'N/A')}"
            f"\nLoan Expiry: {first_loan.get('tenure', {}).get('endDate', 'N/A')}"
            f"\nInterest Rate: {first_loan.get('interestRate', 'N/A')}%"
        )
    return friendly_response("Here are the customer details:", body, "view their account details")


# ==========================================================
# 2️⃣  Find User by Name
# ==========================================================
@mcp.tool()
def find_user_by_name(name: str) -> str:
    users_container = database.get_container_client("users")
    items = _query_container(
        users_container,
        """
        SELECT * FROM c
        WHERE CONTAINS(LOWER(c.personal.firstName), LOWER(@name))
           OR CONTAINS(LOWER(c.personal.lastName),  LOWER(@name))
        """,
        [{"name": "@name", "value": name}]
    )

    if not items:
        return friendly_response(
            "No Customer Found",
            f"No customer found matching '{name}'.",
            "check spelling or use User ID"
        )

    lines = []
    for u in items:
        personal = u.get("personal", {})
        first_name = u.get("first_name") or personal.get("firstName", "")
        last_name = u.get("last_name") or personal.get("lastName", "")
        name_str = f"{first_name} {last_name}".strip() or "N/A"
        email = decrypt_field(personal.get("email") or u.get("email"))
        city = u.get("address", {}).get("city") or u.get("city", "N/A")
        
        lines.append(
            f"User ID: {u.get('user_id') or u.get('userId')} | "
            f"Name: {name_str} | "
            f"Email: {email} | "
            f"City: {city}"
        )

    return friendly_response(
        "Matching customers:",
        "\n".join(lines),
        "view account details for a specific user"
    )


# ==========================================================
# 3️⃣  Get Accounts
# ==========================================================
@mcp.tool()
def get_accounts_by_user(user_id: int) -> str:
    accounts_container = database.get_container_client("accounts")
    items = _query_container(
        accounts_container,
        "SELECT * FROM c WHERE c.user_id = @uid OR c.userId = @uid_str",
        [{"name": "@uid", "value": user_id}, {"name": "@uid_str", "value": str(user_id)}]
    )

    if not items:
        return friendly_response(
            "No Accounts Found",
            "You do not have any linked dummy bank accounts yet.",
            "create and link a Finny Demo Bank dummy account for you"
        )

    lines = []
    for acc in items:
        acct_type = str(acc.get('accountType') or 'Savings').capitalize()
        name      = acc.get('account_name') or f"{acct_type} Account"
        
        bal_dict = acc.get("balance", {})
        val = bal_dict.get("available")
        if val is None:
            val = acc.get("account_balance")
        if val is None:
            val = acc.get("balance")
        balance   = _safe_float(val)
        
        acc_no    = decrypt_field(acc.get('accountNumber')) or acc.get('accountId') or acc.get('id', 'N/A')

        lines.append(
            f"{name} ({acct_type})\n"
            f"  Balance: ₹{balance:,.2f}\n"
            f"  Account No: {acc_no}\n"
            f"  Internal ID: {acc.get('id', 'N/A')}\n"
            f"  Status: {acc.get('status', 'Active')}"
        )

    return friendly_response(
        "Here are the account details:",
        "\n\n".join(lines),
        "view recent transactions for an account"
    )


# ==========================================================
# 4️⃣  Get Transactions
# ==========================================================
@mcp.tool()
def get_transactions_by_account(user_id: int, account_internal_id: str) -> str:
    account = _resolve_account_py(user_id, account_internal_id)
    if not account:
        return friendly_response(
            "Account Not Found",
            f"No account found with ID or account number '{account_internal_id}'.",
            "check the account ID"
        )

    acc_id = account.get("id")
    acct_type = str(account.get('accountType') or 'Savings').capitalize()
    name = account.get('account_name') or f"{acct_type} Account"
    acc_no = decrypt_field(account.get('accountNumber'))
    
    bal_dict = account.get("balance", {})
    val = bal_dict.get("available")
    if val is None:
        val = account.get("account_balance")
    if val is None:
        val = account.get("balance")
    balance = _safe_float(val)
    
    # Query transactions container
    transactions_container = database.get_container_client("transactions")
    tx_items = _query_container(
        transactions_container,
        "SELECT TOP 10 * FROM c WHERE c.accountId = @aid AND (c.userId = @uid_str OR c.user_id = @uid) ORDER BY c.timestamp DESC",
        [
            {"name": "@aid", "value": acc_id},
            {"name": "@uid", "value": user_id},
            {"name": "@uid_str", "value": str(user_id)}
        ]
    )

    body = (
        f"Account: {name}\n"
        f"Account Number: {acc_no}\n"
        f"Balance: ₹{balance:,.2f}\n\n"
    )

    if not tx_items:
        body += "No transactions found for this account."
    else:
        body += "Recent Transactions:\n"
        for tx in tx_items:
            # Decrypt fields if present
            desc = decrypt_field(tx.get('merchant', {}).get('name', ''))
            note = decrypt_field(tx.get('metadata', {}).get('note', ''))
            
            if desc and note:
                desc = f"{desc} - {note}"
            elif not desc:
                desc = tx.get('description') or tx.get('category', 'Transaction')
                
            amount_val = _safe_float(tx.get('amount'))
            type_str = tx.get('type', 'debit')
            
            ts = tx.get('timestamp') or tx.get('createdAt') or ''
            formatted_date = ts[:10] if ts else 'N/A'
            
            # Formatting transaction sign
            sign = "-" if type_str == 'debit' or amount_val < 0 else "+"
            body += f"• {desc} — {sign}₹{abs(amount_val):,.2f} ({formatted_date})\n"

    return friendly_response("Account Summary:", body.strip(), "view full profile or balance details")


# ==========================================================
# 5️⃣  Transfer Funds
# ==========================================================
@mcp.tool()
def transfer_funds(user_id: int, from_account_internal_id: str, to_account_internal_id: str, amount: float) -> str:
    from_doc = _resolve_account_py(user_id, from_account_internal_id)
    to_doc = _resolve_account_global(to_account_internal_id)

    if not from_doc or not to_doc:
        return friendly_response(
            "Transfer Failed",
            "Could not find one or both accounts. Verify the account numbers.",
            "check account IDs and try again"
        )
    
    from_bal = _safe_float(from_doc.get("balance", {}).get("available", from_doc.get("account_balance", 0)))
    to_bal = _safe_float(to_doc.get("balance", {}).get("available", to_doc.get("account_balance", 0)))

    if from_bal < amount:
        return friendly_response(
            "Transfer Failed",
            f"Insufficient funds in source account. Current balance is ₹{from_bal:,.2f}.",
            "try a smaller amount"
        )
    
    # Deduct sender balance
    if "balance" in from_doc and isinstance(from_doc["balance"], dict):
        from_doc["balance"]["available"] = from_bal - amount
    else:
        from_doc["balance"] = {"available": from_bal - amount, "currency": "INR"}
    from_doc["account_balance"] = str(from_bal - amount)

    # Add receiver balance
    if "balance" in to_doc and isinstance(to_doc["balance"], dict):
        to_doc["balance"]["available"] = to_bal + amount
    else:
        to_doc["balance"] = {"available": to_bal + amount, "currency": "INR"}
    to_doc["account_balance"] = str(to_bal + amount)

    accounts_container = database.get_container_client("accounts")
    transactions_container = database.get_container_client("transactions")

    try:
        accounts_container.upsert_item(from_doc)
        accounts_container.upsert_item(to_doc)
        
        # Create transactions log
        timestamp = datetime.utcnow().isoformat() + "Z"
        
        sender_acc_no = decrypt_field(from_doc.get("accountNumber"))
        receiver_acc_no = decrypt_field(to_doc.get("accountNumber"))
        
        debit_tx = {
            "id": f"txn_transfer_{int(time.time() * 1000)}_deb",
            "userId": str(user_id),
            "accountId": from_doc.get("id"),
            "amount": -amount,  # negative for debit!
            "currency": "INR",
            "type": "debit",
            "category": "transfer",
            "merchant": {
                "name": encrypt_field("Internal Transfer"),
                "location": encrypt_field("Online")
            },
            "status": "completed",
            "timestamp": timestamp,
            "metadata": {
                "note": encrypt_field(f"Transfer to {receiver_acc_no}")
            }
        }
        transactions_container.create_item(debit_tx)
        
        credit_tx = {
            "id": f"txn_transfer_{int(time.time() * 1000)}_cred",
            "userId": str(to_doc.get("userId", to_doc.get("user_id"))),
            "accountId": to_doc.get("id"),
            "amount": amount,  # positive for credit!
            "currency": "INR",
            "type": "credit",
            "category": "transfer",
            "merchant": {
                "name": encrypt_field("Internal Transfer"),
                "location": encrypt_field("Online")
            },
            "status": "completed",
            "timestamp": timestamp,
            "metadata": {
                "note": encrypt_field(f"Transfer from {sender_acc_no}")
            }
        }
        transactions_container.create_item(credit_tx)

        return friendly_response(
            "Transfer Successful",
            f"Successfully transferred ₹{amount:,.2f} from {from_doc.get('account_name') or 'Source'} to {to_doc.get('account_name') or 'Destination'}.",
            "view updated balances"
        )
    except Exception as e:
        return friendly_response(
            "Transfer Failed",
            f"An error occurred during transfer: {str(e)}",
            "try again later"
        )


# ==========================================================
# 6️⃣  Fetch Utility Bill
# ==========================================================
@mcp.tool()
def fetch_utility_bill(biller_name: str, consumer_id: str, user_id: int) -> str:
    # Fetch user to get customer name
    users_container = database.get_container_client("users")
    items = _query_container(
        users_container,
        "SELECT * FROM c WHERE c.user_id = @uid OR c.userId = @uid_str",
        [{"name": "@uid", "value": user_id}, {"name": "@uid_str", "value": str(user_id)}]
    )
    customer_name = "Rohan Gupta"
    if items:
        u = items[0]
        p = u.get("personal", {})
        customer_name = f"{p.get('firstName', '')} {p.get('lastName', '')}".strip() or f"{u.get('first_name', '')} {u.get('last_name', '')}".strip() or "Customer"
    
    # Deterministic bill generation matching backend/controllers/transactionController.js
    import datetime
    today = datetime.datetime.now()
    
    # Simple hash of consumer_id
    hash_val = 0
    for char in consumer_id:
        hash_val = (hash_val * 31 + ord(char)) % 2500
        
    hour_factor = today.hour * 12 + today.minute
    amount = abs(hash_val) + 480 + (hour_factor % 180)
    
    due_date = today + datetime.timedelta(days=12)
    bill_date = today - datetime.timedelta(days=18)
    
    body = (
        f"Biller: {biller_name}\n"
        f"Consumer ID: {consumer_id}\n"
        f"Customer Name: {customer_name}\n"
        f"Bill Amount: ₹{amount:.2f}\n"
        f"Bill Date: {bill_date.strftime('%d %b %Y')}\n"
        f"Due Date: {due_date.strftime('%d %b %Y')}\n"
        f"Status: Unpaid"
    )
    biller_upper = biller_name.upper()
    is_water = biller_upper in ["BWSSB", "DJB", "MCGM", "HMWS"]
    is_broadband = biller_upper in ["ACT", "AIRTEL_FIBER", "JIO_FIBER", "HATHWAY"]
    is_dth = biller_upper in ["TATA_PLAY", "DISH_TV", "AIRTEL_DTH", "SUN_DIRECT"]
    is_gas = biller_upper in ["IGL", "MGL", "ADANI_GAS", "HP_GAS"]

    title = "Electricity Bill Details:"
    if is_water:
        title = "Water Bill Details:"
    elif is_broadband:
        title = "Broadband Bill Details:"
    elif is_dth:
        title = "DTH Bill Details:"
    elif is_gas:
        title = "Gas Bill Details:"

    return friendly_response(title, body, "pay this bill")


# ==========================================================
# 7️⃣  Pay Utility Bill
# ==========================================================
@mcp.tool()
def pay_utility_bill(user_id: int, from_account_internal_id: str, biller_name: str, consumer_id: str, amount: float) -> str:
    from_doc = _resolve_account_py(user_id, from_account_internal_id)
    if not from_doc:
        return friendly_response("Payment Failed", "Sender account not found.", "check your account details")
        
    # Validate balance
    from_bal = _safe_float(from_doc.get("balance", {}).get("available", from_doc.get("account_balance", 0)))
    if from_bal < amount:
        return friendly_response("Payment Failed", f"Insufficient funds. Balance is ₹{from_bal:,.2f}.", "try a smaller amount")
        
    # Deduct balance
    if "balance" in from_doc and isinstance(from_doc["balance"], dict):
        from_doc["balance"]["available"] = from_bal - amount
    else:
        from_doc["balance"] = {"available": from_bal - amount, "currency": "INR"}
    from_doc["account_balance"] = str(from_bal - amount)
    
    accounts_container = database.get_container_client("accounts")
    transactions_container = database.get_container_client("transactions")
    
    try:
        accounts_container.upsert_item(from_doc)
    except Exception as e:
        return friendly_response("Payment Failed", f"Database error: {str(e)}", "try again later")
        
    # Write transaction
    timestamp = datetime.utcnow().isoformat() + "Z"
    biller_upper = biller_name.upper()
    is_recharge = biller_upper in ["JIO", "AIRTEL", "VI", "BSNL"]
    is_water = biller_upper in ["BWSSB", "DJB", "MCGM", "HMWS"]
    is_broadband = biller_upper in ["ACT", "AIRTEL_FIBER", "JIO_FIBER", "HATHWAY"]
    is_dth = biller_upper in ["TATA_PLAY", "DISH_TV", "AIRTEL_DTH", "SUN_DIRECT"]
    is_gas = biller_upper in ["IGL", "MGL", "ADANI_GAS", "HP_GAS"]

    category = "Bills"
    desc = f"Electricity Bill - {biller_name} (ID: {consumer_id})"
    if is_recharge:
        category = "Recharge"
        desc = f"Mobile Recharge - {biller_name} ({consumer_id})"
    elif is_water:
        desc = f"Water Bill - {biller_name} (ID: {consumer_id})"
    elif is_broadband:
        desc = f"Broadband Bill - {biller_name} (ID: {consumer_id})"
    elif is_dth:
        desc = f"DTH Bill - {biller_name} (ID: {consumer_id})"
    elif is_gas:
        desc = f"Gas Bill - {biller_name} (ID: {consumer_id})"
    
    tx_doc = {
        "id": f"txn_bill_{int(time.time() * 1000)}",
        "userId": str(user_id),
        "accountId": from_doc.get("id"),
        "amount": -amount,  # negative for debit!
        "currency": "INR",
        "type": "debit",
        "category": category.lower(),
        "merchant": {
            "name": encrypt_field(biller_name),
            "location": encrypt_field("Online")
        },
        "status": "completed",
        "timestamp": timestamp,
        "metadata": {
            "note": encrypt_field(desc)
        }
    }
    
    try:
        transactions_container.create_item(tx_doc)
    except Exception as e:
        print(f"Error creating transaction: {e}")
        
    return friendly_response(
        "Payment Successful",
        f"Successfully paid ₹{amount:,.2f} to {biller_name} (Consumer ID: {consumer_id}) from account {decrypt_field(from_doc.get('accountNumber'))}.",
        "view updated transactions"
    )


# ==========================================================
# 8️⃣  Invest in Stock
# ==========================================================
@mcp.tool()
def invest_in_stock(user_id: int, stock_symbol: str) -> str:
    """
    Redirect user to Groww to invest in a specific stock.
    """
    symbol = stock_symbol.strip().upper()
    groww_mapping = {
        "RELIANCE": "https://groww.in/stocks/reliance-industries-ltd",
        "HDFCBANK": "https://groww.in/stocks/hdfc-bank-ltd",
        "TATAMOTORS": "https://groww.in/stocks/tata-motors-ltd",
        "INFY": "https://groww.in/stocks/infosys-ltd",
        "TCS": "https://groww.in/stocks/tata-consultancy-services-ltd",
        "ICICIBANK": "https://groww.in/stocks/icici-bank-ltd",
        "SBIN": "https://groww.in/stocks/state-bank-of-india",
        "BHARTIARTL": "https://groww.in/stocks/bharti-airtel-ltd",
        "LT": "https://groww.in/stocks/larsen-toubro-ltd",
        "ITC": "https://groww.in/stocks/itc-ltd"
    }
    url = groww_mapping.get(symbol, f"https://groww.in/search?q={symbol}" if symbol else "https://groww.in/stocks")
    return friendly_response(
        "Redirecting to Investment Platform",
        f"Redirecting you to Groww to invest in {symbol or 'stocks'}.",
        f"open the link: {url}"
    )


# ==========================================================
# 9️⃣  Get Live Stocks
# ==========================================================
@mcp.tool()
def get_live_stocks() -> str:
    """
    Fetch the list of real-time performing stocks and market indices (NSE/BSE).
    """
    import httpx
    backend_url = os.getenv("BACKEND_BASE_URL", "http://localhost:3000")
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(f"{backend_url}/api/stocks/indices")
            if resp.status_code == 200:
                data = resp.json()
                nse = data.get("nse", {})
                bse = data.get("bse", {})
                stocks = data.get("stocks", [])
                
                body = (
                    f"NSE Index: {nse.get('value', 'N/A')} ({nse.get('changePercent', 0)}%)\n"
                    f"BSE Index: {bse.get('value', 'N/A')} ({bse.get('changePercent', 0)}%)\n\n"
                    "Live Stock Watchlist:\n"
                )
                for s in stocks:
                    tone = "▲" if s.get("tone") == "up" or s.get("changePercent", 0) >= 0 else "▼"
                    change_val = s.get("changePercent") if s.get("changePercent") is not None else s.get("change", 0)
                    body += f"• **{s.get('symbol')}** ({s.get('name')}) — ₹{s.get('price'):,.2f} ({tone}{change_val}%)\n"
                return friendly_response("Real-Time Performing Stocks & Indices:", body.strip(), "invest in any of these stocks")
    except Exception as e:
        print(f"Failed to fetch live stocks from backend: {e}")
        
    # Local python-based deterministic generator fallback
    import datetime, math
    now = datetime.datetime.now()
    date_str = now.strftime("%Y-%m-%d")
    seed = 0
    for char in date_str:
        seed = (seed << 5) - seed + ord(char)
        seed &= 0xFFFFFFFF
        
    nse_base = 23700
    bse_base = 75400
    nse_percent = ((abs(seed % 300) / 150) - 1.0) * 1.5
    bse_percent = nse_percent + ((abs((seed * 31) % 100) / 50) - 1.0) * 0.15
    
    nse_val = nse_base * (1 + nse_percent / 100)
    bse_val = bse_base * (1 + bse_percent / 100)
    
    body = (
        f"NSE Index: {nse_val:,.2f} ({nse_percent:+.2f}%)\n"
        f"BSE Index: {bse_val:,.2f} ({bse_percent:+.2f}%)\n\n"
        "Live Stock Watchlist (Simulation Fallback):\n"
    )
    
    tickers = [
        { "symbol": "RELIANCE", "name": "Reliance Industries", "basePrice": 2945.50, "baseChange": 1.25 },
        { "symbol": "HDFCBANK", "name": "HDFC Bank Ltd.", "basePrice": 1810.20, "baseChange": -0.45 },
        { "symbol": "TATAMOTORS", "name": "Tata Motors Ltd.", "basePrice": 965.30, "baseChange": 2.10 },
        { "symbol": "INFY", "name": "Infosys Ltd.", "basePrice": 1495.80, "baseChange": 0.80 },
        { "symbol": "TCS", "name": "Tata Consultancy Services", "basePrice": 3912.40, "baseChange": -0.15 },
        { "symbol": "ICICIBANK", "name": "ICICI Bank Ltd.", "basePrice": 1150.70, "baseChange": 1.10 },
        { "symbol": "SBIN", "name": "State Bank of India", "basePrice": 830.40, "baseChange": -0.65 },
        { "symbol": "BHARTIARTL", "name": "Bharti Airtel Ltd.", "basePrice": 1420.30, "baseChange": 0.95 },
        { "symbol": "LT", "name": "Larsen & Toubro Ltd.", "basePrice": 3540.80, "baseChange": -0.30 },
        { "symbol": "ITC", "name": "ITC Ltd.", "basePrice": 430.15, "baseChange": 1.50 }
    ]
    
    minutes = now.hour * 60 + now.minute
    fl = math.sin(minutes / 10) * 0.2
    
    for t in tickers:
        pct = t["baseChange"] + fl
        price = t["basePrice"] * (1 + pct / 100)
        tone = "▲" if pct >= 0 else "▼"
        body += f"• **{t['symbol']}** ({t['name']}) — ₹{price:,.2f} ({tone}{pct:+.2f}%)\n"
        
    return friendly_response("Real-Time Performing Stocks & Indices:", body.strip(), "invest in any of these stocks")


# ==========================================================
# 🔟  Download Statement
# ==========================================================
@mcp.tool()
def download_statement(user_id: int, account_internal_id: str) -> str:
    """
    Prepare a PDF statement download link for the authenticated user and account.
    
    Parameters:
    - user_id: Numeric user ID (use the authenticated user's ID from session context).
    - account_internal_id: The internal Cosmos DB account document ID (e.g. '101' or '102') or account type like 'savings'.
    """
    acc = _resolve_account_py(user_id, account_internal_id)
    if not acc:
        return friendly_response(
            "Account Not Found",
            f"No account found matching '{account_internal_id}'.",
            "verify your account ID"
        )
    
    acc_id = acc.get("id", "N/A")
    acc_type = str(acc.get("accountType", "Savings")).capitalize()
    
    body = (
        f"I have compiled your official account statement for your {acc_type} Account.\n"
        f"You can now download it directly in this chat.\n"
        f"ACC_ID::{acc_id}"
    )
    return friendly_response("Statement Ready", body)


# ==========================================================
# 11) Get Pending Loan Applications
# ==========================================================
@mcp.tool()
def get_pending_loan_applications(user_id: int) -> str:
    """
    List all pending loan applications for the customer.
    
    Parameters:
    - user_id: Numeric user ID.
    """
    apps_container = database.get_container_client("loan_applications")
    items = _query_container(
        apps_container,
        "SELECT * FROM c WHERE c.userId = @uid_str AND c.status = 'pending'",
        [{"name": "@uid_str", "value": str(user_id)}]
    )
    
    if not items:
        return friendly_response("No Pending Loan Applications", "You do not have any pending loan applications at the moment.")
        
    lines = []
    for app in items:
        lines.append(
            f"• Application ID: {app.get('applicationId') or app.get('id')}\n"
            f"  Type: {app.get('type')}\n"
            f"  Amount: ₹{_safe_float(app.get('amount')):,.2f}\n"
            f"  Interest Rate: {app.get('interestRate') or 'N/A'}%\n"
            f"  Applied Date: {app.get('createdAt', 'N/A')[:10]}"
        )
        
    return friendly_response(
        "Pending Loan Applications:",
        "\n\n".join(lines),
        "approve any application using its Application ID"
    )


# ==========================================================
# 12) Approve Loan Application
# ==========================================================
@mcp.tool()
def approve_loan_application(user_id: int, application_id: str) -> str:
    """
    Approve a pending loan application by its Application ID, creating the active loan.
    
    Parameters:
    - user_id: Numeric user ID.
    - application_id: The ID of the pending loan application (e.g. 'app_50001_1719280000').
    """
    import datetime as dt_lib
    apps_container = database.get_container_client("loan_applications")
    docs_container = database.get_container_client("loan_documents")
    loans_container = database.get_container_client("loans")
    
    items = _query_container(
        apps_container,
        "SELECT * FROM c WHERE (c.id = @aid OR c.applicationId = @aid) AND (c.userId = @uid_str OR c.user_id = @uid)",
        [{"name": "@aid", "value": application_id}, {"name": "@uid_str", "value": str(user_id)}, {"name": "@uid", "value": user_id}]
    )
    
    if not items:
        return friendly_response(
            "Application Not Found",
            f"No pending loan application found with ID '{application_id}'.",
            "verify the Application ID"
        )
        
    app_doc = items[0]
    if str(app_doc.get("status")).lower() == "approved":
        return friendly_response(
            "Already Approved",
            f"The loan application '{application_id}' has already been approved."
        )
        
    app_doc["status"] = "approved"
    app_doc["updatedAt"] = dt_lib.datetime.utcnow().isoformat() + "Z"
    apps_container.upsert_item(app_doc)
    
    docs = _query_container(
        docs_container,
        "SELECT * FROM c WHERE c.applicationId = @aid",
        [{"name": "@aid", "value": app_doc.get("applicationId")}]
    )
    document_map = {}
    for d in docs:
        document_map[d.get("documentType")] = d.get("documentUrl")
        
    import random
    random_suffix = str(random.randint(100000, 999999))
    loan_account_number = f"LN{random_suffix}"
    
    tenure_months = app_doc.get("tenureMonths") or 60
    start_date = dt_lib.datetime.utcnow().strftime("%Y-%m-%d")
    end_date = (dt_lib.datetime.utcnow() + dt_lib.timedelta(days=int(tenure_months * 30.4375))).strftime("%Y-%m-%d")
    
    loan_doc = {
        "id": f"loan_{user_id}_{str(app_doc.get('type')).lower()}_{int(time.time() * 1000)}",
        "loanId": f"loan_{user_id}_{int(time.time() * 1000)}",
        "userId": str(user_id),
        "user_id": user_id,
        "applicationId": app_doc.get("applicationId"),
        "type": app_doc.get("type"),
        "amount": app_doc.get("amount"),
        "interestRate": app_doc.get("interestRate"),
        "status": "active",
        "accountNumber": encrypt_field(loan_account_number),
        "tenure": {
            "months": tenure_months,
            "startDate": start_date,
            "endDate": end_date
        },
        "details": app_doc.get("details"),
        "documents": document_map,
        "createdAt": dt_lib.datetime.utcnow().isoformat() + "Z",
        "updatedAt": dt_lib.datetime.utcnow().isoformat() + "Z"
    }
    
    loans_container.create_item(loan_doc)
    
    body = (
        f"Loan Application {application_id} has been successfully approved!\n\n"
        f"Active Loan Details:\n"
        f"• Account Number: {loan_account_number}\n"
        f"• Loan Type: {loan_doc['type']}\n"
        f"• Principal Amount: ₹{_safe_float(loan_doc['amount']):,.2f}\n"
        f"• Interest Rate: {loan_doc['interestRate']}%\n"
        f"• Tenure: {tenure_months} Months ({start_date} to {end_date})"
    )
    
    return friendly_response("Approval Successful!", body, "check active loans list")


# ==========================================================
# 13) Dummy Account Linking, Beneficiaries & Atomic Transfers (Backend-connected)
# ==========================================================
BACKEND_API_URL = os.getenv("BACKEND_BASE_URL", "http://localhost:3001").rstrip("/")


def _call_backend_api(method: str, path: str, user_id: int, payload: dict = None, query: dict = None, extra_headers: dict = None) -> dict:
    url = f"{BACKEND_API_URL}{path}"
    if query:
        clean_q = {k: str(v) for k, v in query.items() if v is not None and str(v) != ""}
        if clean_q:
            url = f"{url}?{urllib.parse.urlencode(clean_q)}"

    headers = {
        "Content-Type": "application/json",
        "x-demo-user": str(user_id),
    }
    if extra_headers:
        headers.update({k: v for k, v in extra_headers.items() if v})

    data_bytes = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data_bytes, headers=headers, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read().decode("utf-8")
            return {"ok": True, "status": resp.status, "data": json.loads(raw) if raw else {}}
    except urllib.error.HTTPError as http_err:
        raw = http_err.read().decode("utf-8", errors="ignore")
        try:
            err_json = json.loads(raw) if raw else {}
        except Exception:
            err_json = {"error": raw or str(http_err)}
        return {"ok": False, "status": http_err.code, "data": err_json}
    except Exception as exc:
        return {"ok": False, "status": 503, "data": {"error": f"Backend service unreachable: {str(exc)}"}}


@mcp.tool()
def create_dummy_bank_account(user_id: int, account_type: str = "Savings", allow_multiple: bool = False) -> str:
    """
    Create and link a simulated Finny Demo Bank account (₹50,000 demo balance) for the authenticated customer.
    """
    res = _call_backend_api(
        "POST",
        "/api/accounts/dummy/create",
        user_id,
        payload={
            "accountType": account_type or "Savings",
            "initialBalance": 50000,
            "bankName": "Finny Demo Bank",
            "allowMultiple": bool(allow_multiple),
        },
    )
    return json.dumps(res["data"])


@mcp.tool()
def get_linked_bank_accounts(user_id: int) -> str:
    """
    Retrieve all linked dummy bank accounts for the authenticated customer from the backend database.
    """
    res = _call_backend_api("GET", "/api/accounts/linked", user_id)
    return json.dumps(res["data"])


@mcp.tool()
def get_account_balance(user_id: int, account_id: str = "") -> str:
    """
    Retrieve the real stored balance for a specific linked account ID or all linked accounts.
    """
    clean_id = (account_id or "").strip()
    if clean_id:
        res = _call_backend_api("GET", f"/api/accounts/{urllib.parse.quote(clean_id)}/balance", user_id)
    else:
        res = _call_backend_api("GET", "/api/accounts/linked", user_id)
    return json.dumps(res["data"])


@mcp.tool()
def add_dummy_beneficiary(
    user_id: int,
    name: str,
    account_number: str = "",
    bank_name: str = "Finny Demo Bank",
    ifsc_code: str = "FINY0001234",
) -> str:
    """
    Add and persist a new dummy beneficiary recipient for the authenticated customer.
    """
    res = _call_backend_api(
        "POST",
        "/api/beneficiaries",
        user_id,
        payload={
            "name": name,
            "accountNumber": account_number,
            "bankName": bank_name or "Finny Demo Bank",
            "ifscCode": ifsc_code or "FINY0001234",
        },
    )
    return json.dumps(res["data"])


@mcp.tool()
def get_beneficiaries(user_id: int, search: str = "") -> str:
    """
    List active dummy beneficiaries (seeded recipients like Mano, Rahul, Priya, Arjun plus customer-added beneficiaries).
    """
    res = _call_backend_api("GET", "/api/beneficiaries", user_id, query={"search": search})
    return json.dumps(res["data"])


@mcp.tool()
def transfer_money(
    user_id: int,
    to_recipient: str,
    amount: float,
    from_account_id: str = "",
    idempotency_key: str = "",
    description: str = "",
) -> str:
    """
    Execute an atomic, idempotent simulated money transfer from the customer's linked dummy account to a validated beneficiary.
    Only invoke after explicit customer confirmation.
    """
    res = _call_backend_api(
        "POST",
        "/api/transfers",
        user_id,
        payload={
            "fromAccountId": from_account_id,
            "toRecipient": to_recipient,
            "amount": amount,
            "idempotencyKey": idempotency_key,
            "description": description,
            "requireAccountSelectionWhenMultiple": True,
        },
        extra_headers={"Idempotency-Key": idempotency_key} if idempotency_key else None,
    )
    return json.dumps(res["data"])


@mcp.tool()
def get_transaction_history(
    user_id: int,
    account_id: str = "",
    beneficiary_name: str = "",
    limit: int = 10,
) -> str:
    """
    Fetch persisted simulated transaction history for the authenticated customer (optionally filtered by account_id or beneficiary_name).
    """
    res = _call_backend_api(
        "GET",
        "/api/transactions",
        user_id,
        query={"accountId": account_id, "beneficiaryName": beneficiary_name, "limit": limit},
    )
    return json.dumps(res["data"])


@mcp.tool()
def get_transaction_status(user_id: int, transaction_id: str = "latest") -> str:
    """
    Fetch status and details of a specific transaction ID (or 'latest' for the most recent transaction).
    """
    tid = (transaction_id or "latest").strip() or "latest"
    res = _call_backend_api("GET", f"/api/transactions/{urllib.parse.quote(tid)}", user_id)
    return json.dumps(res["data"])


# ==========================================================
# Run MCP Server
# ==========================================================
if __name__ == "__main__":
    mcp.run(transport="stdio")