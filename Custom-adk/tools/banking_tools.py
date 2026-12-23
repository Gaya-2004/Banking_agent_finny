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


async def create_dummy_bank_account(
  *,
  user_id: int,
  account_type: str = "Savings",
  allow_multiple: bool = False,
) -> Dict[str, Any]:
  """Create and link a simulated Finny Demo Bank account via POST /api/accounts/dummy/create."""
  headers = await _with_demo_user_header(user_id)
  url = f"{BACKEND_BASE_URL}/api/accounts/dummy/create"
  payload = {
    "accountType": account_type,
    "initialBalance": 50000,
    "bankName": "Finny Demo Bank",
    "allowMultiple": allow_multiple,
  }
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.post(url, json=payload, headers=headers)
    return resp.json()


async def get_linked_bank_accounts(*, user_id: int) -> Dict[str, Any]:
  """Fetch linked dummy bank accounts via GET /api/accounts/linked."""
  headers = await _with_demo_user_header(user_id)
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(f"{BACKEND_BASE_URL}/api/accounts/linked", headers=headers)
    resp.raise_for_status()
    return resp.json()


async def add_dummy_beneficiary(
  *,
  user_id: int,
  name: str,
  account_number: str = "",
  bank_name: str = "Finny Demo Bank",
  ifsc_code: str = "FINY0001234",
) -> Dict[str, Any]:
  """Add a simulated beneficiary via POST /api/beneficiaries."""
  headers = await _with_demo_user_header(user_id)
  payload = {
    "name": name,
    "accountNumber": account_number,
    "bankName": bank_name,
    "ifscCode": ifsc_code,
  }
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.post(f"{BACKEND_BASE_URL}/api/beneficiaries", json=payload, headers=headers)
    return resp.json()


async def get_beneficiaries(*, user_id: int, search: str = "") -> Dict[str, Any]:
  """List beneficiaries via GET /api/beneficiaries."""
  headers = await _with_demo_user_header(user_id)
  params = {"search": search} if search else None
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(f"{BACKEND_BASE_URL}/api/beneficiaries", params=params, headers=headers)
    resp.raise_for_status()
    return resp.json()


async def transfer_money(
  *,
  user_id: int,
  to_recipient: str,
  amount: float,
  from_account_id: str = "",
  idempotency_key: str = "",
) -> Dict[str, Any]:
  """Execute an atomic dummy transfer via POST /api/transfers."""
  headers = await _with_demo_user_header(user_id)
  if idempotency_key:
    headers["Idempotency-Key"] = idempotency_key
  payload = {
    "fromAccountId": from_account_id,
    "toRecipient": to_recipient,
    "amount": amount,
    "idempotencyKey": idempotency_key,
  }
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.post(f"{BACKEND_BASE_URL}/api/transfers", json=payload, headers=headers)
    return resp.json()


async def get_transaction_history(
  *,
  user_id: int,
  account_id: str = "",
  beneficiary_name: str = "",
  limit: int = 10,
) -> Dict[str, Any]:
  """Fetch persisted simulated transactions via GET /api/transactions."""
  headers = await _with_demo_user_header(user_id)
  params = {"limit": str(limit)}
  if account_id:
    params["accountId"] = account_id
  if beneficiary_name:
    params["beneficiaryName"] = beneficiary_name
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(f"{BACKEND_BASE_URL}/api/transactions", params=params, headers=headers)
    resp.raise_for_status()
    return resp.json()


async def get_transaction_status(*, user_id: int, transaction_id: str = "latest") -> Dict[str, Any]:
  """Check status of a transaction via GET /api/transactions/{transactionId}."""
  headers = await _with_demo_user_header(user_id)
  async with httpx.AsyncClient(timeout=10) as client:
    resp = await client.get(f"{BACKEND_BASE_URL}/api/transactions/{transaction_id}", headers=headers)
    return resp.json()



