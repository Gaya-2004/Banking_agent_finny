"""
Banking tools for Google ADK agent.

IMPORTANT ADK RULE (automatic function calling):
`ToolContext` must be:
- named exactly `tool_context`
- the last parameter
- typed exactly `ToolContext` (NOT Optional/Union)
- have no default
"""

from typing import Any, Dict

import httpx
from google.adk.tools import ToolContext

from config import BACKEND_BASE_URL


def _get_demo_user_header(user_id: int) -> Dict[str, str]:
    """Build the x-demo-user header that simulates a logged-in user."""
    return {"x-demo-user": str(user_id)}


def _get_user_id(tool_context: ToolContext) -> int:
    """
    Extract user_id for backend auth.

    We inject `state_delta={"user_id": <int>}` when calling Runner.run_async.
    If that's not present, fall back to the ADK session user_id (string).
    """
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


async def list_accounts(tool_context: ToolContext) -> Dict[str, Any]:
    """
    List all bank accounts for the current user.

    Maps to: GET /api/accounts
    """
    user_id = _get_user_id(tool_context)
    headers = _get_demo_user_header(user_id)
    url = f"{BACKEND_BASE_URL}/api/accounts"

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        return resp.json()


async def get_account_balance(account_id: int, tool_context: ToolContext) -> Dict[str, Any]:
    """
    Get balance/details for a specific account.

    Maps to: GET /api/accounts/{id}
    """
    user_id = _get_user_id(tool_context)
    headers = _get_demo_user_header(user_id)
    url = f"{BACKEND_BASE_URL}/api/accounts/{account_id}"

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        return resp.json()


async def get_recent_transactions(
    account_id: int,
    limit: int = 5,
    *,
    tool_context: ToolContext,
) -> Dict[str, Any]:
    """
    Get recent transactions for an account.

    Maps to: GET /api/transactions?accountId=...&limit=...
    """
    user_id = _get_user_id(tool_context)
    headers = _get_demo_user_header(user_id)
    url = f"{BACKEND_BASE_URL}/api/transactions"
    params = {"accountId": str(account_id), "limit": str(limit)}

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, params=params, headers=headers)
        resp.raise_for_status()
        return resp.json()


async def transfer_between_accounts(
    from_account_id: int,
    to_account_id: int,
    amount: float,
    tool_context: ToolContext,
) -> Dict[str, Any]:
    """
    Transfer money between two accounts owned by the same user.

    Maps to: POST /api/transfer
    """
    user_id = _get_user_id(tool_context)
    headers = _get_demo_user_header(user_id)
    url = f"{BACKEND_BASE_URL}/api/transfer"
    payload = {
        "fromAccountId": from_account_id,
        "toAccountId": to_account_id,
        "amount": amount,
    }

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.post(url, json=payload, headers=headers)
        resp.raise_for_status()
        return resp.json()

