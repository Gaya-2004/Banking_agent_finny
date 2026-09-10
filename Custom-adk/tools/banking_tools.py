"""
Banking tools used by the ADK agent.

IMPORTANT ARCHITECTURE RULE:
- These tools are the ONLY place where the ADK service touches banking data.
- They never read any database file; instead, they call the Node backend's
  HTTP endpoints, which own all CRUD operations.

Tool → Backend mapping (v1 scope):
- list_accounts              → GET /api/accounts
- get_account_balance        → GET /api/accounts/{account_id}
- get_recent_transactions    → GET /api/transactions?accountId=...&limit=...
- transfer_between_accounts  → POST /api/transfer
"""

from typing import Any, Dict

import httpx

from config import BACKEND_BASE_URL


async def _with_demo_user_header(user_id: int) -> Dict[str, str]:
  """
  Helper to build the x-demo-user header that simulates a logged-in user.
  """
  return {"x-demo-user": str(user_id)}


async def list_accounts(*, user_id: int) -> Dict[str, Any]:
  """
  Fetch all accounts for the current user via backend CRUD endpoint.
  - READ operation
  - Maps to: GET /api/accounts
  """
  headers = await _with_demo_user_header(user_id)
  url = f"{BACKEND_BASE_URL}/api/accounts"

  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(url, headers=headers)
    resp.raise_for_status()
    return resp.json()


async def get_account_balance(*, account_id: int, user_id: int) -> Dict[str, Any]:
  """
  Fetch balance for a single account via backend CRUD endpoint.

  - READ operation
  - Maps to: GET /api/accounts/{id}
  """
  headers = await _with_demo_user_header(user_id)
  url = f"{BACKEND_BASE_URL}/api/accounts/{account_id}"

  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(url, headers=headers)
    resp.raise_for_status()
    return resp.json()


async def get_recent_transactions(
  *, account_id: int, limit: int | None, user_id: int
) -> Dict[str, Any]:
  """
  Fetch recent transactions for an account via backend CRUD endpoint.

  - READ operation
  - Maps to: GET /api/transactions?accountId=...&limit=...
  """
  headers = await _with_demo_user_header(user_id)
  url = f"{BACKEND_BASE_URL}/api/transactions"
  params = {"accountId": str(account_id)}
  if limit is not None:
    params["limit"] = str(limit)

  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(url, params=params, headers=headers)
    resp.raise_for_status()
    return resp.json()


async def transfer_between_accounts(
  *,
  from_account_id: int,
  to_account_id: int,
  amount: float,
  user_id: int,
) -> Dict[str, Any]:
  """
  Perform an internal transfer between the user's own accounts.

  - UPDATE operation (U in CRUD)
  - Maps to: POST /api/transfer
  """
  headers = await _with_demo_user_header(user_id)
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


