"""
Banking Tools for Google ADK Agent.

These tools call the Node.js backend REST API for all banking operations.
The backend owns the database and all CRUD operations.

IMPORTANT ADK RULE:
`tool_context` must be the last parameter, named exactly `tool_context`,
typed exactly `ToolContext` (not Optional), with no default.
"""

from typing import Any, Dict
import httpx
from google.adk.tools import ToolContext
from config import BACKEND_BASE_URL


def _get_demo_user_header(user_id: int) -> Dict[str, str]:
    """Build the x-demo-user header for authentication."""
    return {"x-demo-user": str(user_id)}


def _get_user_id(tool_context: ToolContext) -> int:
    """Extract user_id from tool context."""
    try:
        user_state = getattr(tool_context.state, "user_state", None) or {}
        if "user_id" in user_state:
            return int(user_state["user_id"])
    except Exception:
        pass
    try:
        return int(tool_context.user_id)
    except Exception:
        return 1


def start_mcp_server() -> None:
    """No-op placeholder for compatibility."""
    pass


def stop_mcp_server() -> None:
    """No-op placeholder for compatibility."""
    pass


# =====================================================================
# Banking Tools - Call Node.js Backend REST API
# =====================================================================

async def get_user_info(user_id: int, tool_context: ToolContext) -> str:
    """
    Get generic profile information for the user from the /api/user endpoint.
    """
    uid = user_id or _get_user_id(tool_context)
    headers = _get_demo_user_header(uid)
    url = f"{BACKEND_BASE_URL}/api/user"

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            
            user = data.get("user")
            if not user:
                return "No user information available."
            
            response = f"""
**User Profile Summary:**
- **Name:** {user.get('first_name', '')} {user.get('last_name', '')}
- **Email:** {user.get('email', 'N/A')}
- **Phone:** {user.get('phone', 'N/A')}
- **Location:** {user.get('city', '')}, {user.get('state', '')}
- **KYC Status:** {user.get('kyc_status', 'N/A')}
- **Risk Profile:** {user.get('risk_profile', 'N/A')}
"""
            return response
    except Exception as e:
        return f"Error fetching user info: {str(e)}"


async def find_user_by_name(name: str, tool_context: ToolContext) -> str:
    """
    Find users by their first or last name.
    Maps to: GET /api/users/search?name=...
    """
    uid = _get_user_id(tool_context)
    headers = _get_demo_user_header(uid)
    url = f"{BACKEND_BASE_URL}/api/users/search"
    params = {"name": name}

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, params=params, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            
            users = data.get("users", [])
            if not users:
                return f"No users found matching '{name}'."
            
            response = f"**Users matching '{name}':**\n\n"
            for user in users:
                response += f"- **Name:** {user.get('first_name', '')} {user.get('last_name', '')}\n"
                response += f"  - Email: {user.get('email', 'N/A')}\n"
                response += f"  - Phone: {user.get('phone', 'N/A')}\n"
                response += f"  - City: {user.get('city', 'N/A')}\n"
                response += f"  - KYC Status: {user.get('kyc_status', 'N/A')}\n\n"
            
            return response
    except Exception as e:
        return f"Error searching for user: {str(e)}"


async def get_user_accounts(user_id: int, tool_context: ToolContext) -> str:
    """
    Get all accounts for a user.
    Maps to: GET /api/accounts
    """
    uid = user_id or _get_user_id(tool_context)
    headers = _get_demo_user_header(uid)
    url = f"{BACKEND_BASE_URL}/api/accounts"

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            
            accounts = data.get("accounts", [])
            if not accounts:
                return "You don't have any accounts yet."
            
            response = "**Your Accounts:**\n\n"
            for i, acc in enumerate(accounts, 1):
                response += f"{i}. **{acc.get('name', 'Account')}**\n"
                response += f"   - Type: {acc.get('type', 'N/A')}\n"
                response += f"   - Balance: {acc.get('currency', 'INR')} {acc.get('balance', 0):,.2f}\n"
                response += f"   - Account ID (use this ID for queries): {acc.get('id', 'N/A')}\n"
                response += f"   - Global Account No: {acc.get('accountId', 'N/A')}\n\n"
            
            return response
    except Exception as e:
        return f"Error fetching accounts: {str(e)}"


async def get_account_transactions(
    account_id: str,
    tool_context: ToolContext,
) -> str:
    """
    Get recent transactions for an account.
    Maps to: GET /api/transactions?accountId=...
    """
    uid = _get_user_id(tool_context)
    headers = _get_demo_user_header(uid)
    url = f"{BACKEND_BASE_URL}/api/transactions"
    params = {"accountId": account_id, "limit": "10"}

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, params=params, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            
            transactions = data.get("transactions", [])
            if not transactions:
                return f"No transactions found for account {account_id}"
            
            response = f"**Recent Transactions (Account {account_id}):**\n\n"
            for txn in transactions:
                response += f"- **{txn.get('type', 'Transfer').upper()}** - {txn.get('currency', 'INR')} {txn.get('amount', 0):,.2f}\n"
                response += f"  Description: {txn.get('description', 'N/A')}\n"
                response += f"  Date: {txn.get('timestamp', 'N/A')}\n\n"
            
            return response
    except Exception as e:
        return f"Error fetching transactions: {str(e)}"
