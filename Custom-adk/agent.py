"""
Simple ADK-style agent.

For v1 we keep the "LLM" logic very small and deterministic so that the
end-to-end pipeline works without requiring API keys:

    message → parse intent → call one of the banking_tools → build reply

Later you can swap the intent parsing with a real LLM call (Gemini, OpenAI,
etc.) while reusing the same tool functions.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Literal, List, Optional
import json
import os
import re

import google.genai as genai
import os

from config import GOOGLE_API_KEY, GEMINI_MODEL
from tools import banking_tools

# Set API key in environment so google.genai picks it up automatically
if GOOGLE_API_KEY:
    os.environ['GOOGLE_API_KEY'] = GOOGLE_API_KEY

# Ensure model name has the correct prefix for google.genai
_MODEL = GEMINI_MODEL
if not _MODEL.startswith("models/"):
    _MODEL = f"models/{_MODEL}"


ToolName = Literal[
  "list_accounts",
  "get_account_balance",
  "get_recent_transactions",
  "transfer_between_accounts",
  "show_capabilities",
]


@dataclass
class AgentResult:
  reply: str
  tool_called: ToolName | None
  tool_args: Dict[str, Any]
  tool_raw_result: Any | None
  # Minimal, deterministic dialog memory for follow-ups ("both", "that one", etc.)
  dialog_state: Dict[str, Any]


def _tool_error_reply(exc: Exception) -> str:
  """
  Friendly message for failures when calling backend-owned CRUD endpoints.

  Most common cause in deployments: BACKEND_BASE_URL is not set correctly for the ADK service.
  """
  return (
    "I couldn't reach the banking backend to complete that request. "
    "Please verify the ADK service environment variable BACKEND_BASE_URL points to the backend API."
  )


def _format_history_for_prompt(history: Optional[List[Dict[str, str]]]) -> str:
  if not history:
    return ""
  recent = history[-10:]
  lines = [f"{h.get('role','user')}: {h.get('text','')}" for h in recent]
  return "\n".join(lines)


def _build_nl_prompt(
  user_message: str,
  history: Optional[List[Dict[str, str]]],
  context: Dict[str, Any],
) -> str:
  """
  Build a natural-language response prompt for Gemini.

  NOTE: We keep tool-calling and state management deterministic, but let the LLM
  generate the user-facing text so it feels dynamic (WhatsApp-like).
  """
  transcript = _format_history_for_prompt(history)
  ctx_json = json.dumps(context, ensure_ascii=False)
  return f"""
You are Finny, a helpful banking assistant inside a mobile/web app.
Write a clear, friendly response to the user. Be concise and specific.
If you are asking a clarification question, ask exactly ONE question.
If you have transaction data, summarize it cleanly (bullets are fine).
Avoid inventing features; only use what is present in the context JSON.

Conversation (most recent last):
{transcript}

User: {user_message}

Context JSON (authoritative):
{ctx_json}
"""


def _llm_generate_text(
  user_message: str,
  history: Optional[List[Dict[str, str]]],
  context: Dict[str, Any],
) -> str:
  """
  Ask Gemini to generate a user-facing response (free-text).
  Falls back to a minimal deterministic string if generation fails.
  """
  try:
    client = genai.Client()
    resp = client.models.generate_content(
      model=_MODEL,
      contents=_build_nl_prompt(user_message, history, context),
      config=genai.types.GenerateContentConfig(
        temperature=0.4,
      )
    )
    text = (resp.text or "").strip()
    return text or "Okay."
  except Exception:
    # Keep callers safe; don't crash the request on NL generation issues.
    return "Okay."


def _looks_like_multi_account(text: str) -> bool:
  t = text.lower()
  return any(k in t for k in ["both", "all accounts", "all my accounts", "my accounts", "all of them"])


def _extract_ints(text: str) -> List[int]:
  return [int(x) for x in re.findall(r"\d+", text)]


async def _handle_pending_selection(
  message: str,
  user_id: int,
  dialog_state: Dict[str, Any],
) -> Optional[AgentResult]:
  """
  Resolve follow-ups when the assistant previously asked "Which account ...?"
  """
  pending = (dialog_state or {}).get("pending")
  if pending not in ("transactions", "balance"):
    return None

  # Always refresh accounts to avoid stale ids/names.
  accounts = await banking_tools.list_accounts(user_id=user_id)
  acct_list = accounts.get("accounts", [])
  acct_ids = [a.get("id") for a in acct_list if a.get("id") is not None]

  if not acct_ids:
    return AgentResult(
      reply="You don't have any accounts yet.",
      tool_called="list_accounts",
      tool_args={},
      tool_raw_result=accounts,
      dialog_state={"pending": None},
    )

  # "both/all" => all accounts
  if _looks_like_multi_account(message):
    if pending == "balance":
      # For balance, reply with both balances (best UX for "both").
      lines = []
      for acct_id in acct_ids:
        try:
          b = await banking_tools.get_account_balance(account_id=acct_id, user_id=user_id)
          name = b.get("name", str(acct_id))
          currency = b.get("currency", "INR")
          bal = b.get("balance")
          try:
            bal_num = float(bal)
            lines.append(f"- {name}: {currency} ₹{bal_num:.2f}")
          except Exception:
            lines.append(f"- {name}: {currency} ₹{bal}")
        except Exception as exc:
          lines.append(f"- account {acct_id}: {_tool_error_reply(exc)}")
      return AgentResult(
        reply="Here are the balances for your accounts:\n" + "\n".join(lines),
        tool_called="get_account_balance",
        tool_args={"account_id": "multiple"},
        tool_raw_result={"accounts": acct_ids},
        dialog_state={"pending": None},
      )

    # pending == "transactions"
    limit = int((dialog_state or {}).get("pending_limit") or 5)
    blocks = []
    for acct_id in acct_ids:
      try:
        tx = await banking_tools.get_recent_transactions(account_id=acct_id, limit=limit, user_id=user_id)
        name = next((a.get("name") for a in acct_list if a.get("id") == acct_id), f"account {acct_id}")
        txs = tx.get("transactions", [])
        if not txs:
          blocks.append(f"{name}: (no recent transactions)")
        else:
          lines = []
          for t in txs:
            direction = "spent" if t.get("type") == "debit" else "received"
            amount = t.get("amount")
            desc = t.get("description")
            try:
              amt_num = float(amount)
              amt_str = f"₹{amt_num:.2f}"
            except Exception:
              amt_str = f"₹{amount}"
            lines.append(f"  - {direction} {amt_str} for {desc}")
          blocks.append(f"{name}:\n" + "\n".join(lines))
      except Exception as exc:
        blocks.append(f"account {acct_id}: {_tool_error_reply(exc)}")

    return AgentResult(
      reply="Here are your recent transactions for both accounts:\n\n" + "\n\n".join(blocks),
      tool_called="get_recent_transactions",
      tool_args={"account_id": "multiple", "limit": limit},
      tool_raw_result={"accounts": acct_ids},
      dialog_state={"pending": None},
    )

  # If user provided an account id, use it.
  nums = _extract_ints(message)
  chosen = next((n for n in nums if n in acct_ids), None)
  if chosen is None:
    # Still ambiguous; keep pending.
    names = [f"{a.get('id')}: {a.get('name')}" for a in acct_list]
    q = "Which account should I use? Options: " + ", ".join(names)
    return AgentResult(
      reply=q,
      tool_called="list_accounts",
      tool_args={},
      tool_raw_result=accounts,
      dialog_state=dialog_state,
    )

  if pending == "balance":
    try:
      result = await banking_tools.get_account_balance(account_id=chosen, user_id=user_id)
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="get_account_balance",
        tool_args={"account_id": chosen},
        tool_raw_result={"error": str(exc)},
        dialog_state={"pending": None},
      )
    balance = result.get("balance")
    currency = result.get("currency", "INR")
    name = result.get("name", f"account {chosen}")
    try:
      balance_num = float(balance)
      reply = f"The balance of {name} is {currency} ₹{balance_num:.2f}."
    except Exception:
      reply = f"The balance of {name} is {currency} ₹{balance}."
    return AgentResult(
      reply=reply,
      tool_called="get_account_balance",
      tool_args={"account_id": chosen},
      tool_raw_result=result,
      dialog_state={"pending": None},
    )

  # pending == "transactions"
  limit = int((dialog_state or {}).get("pending_limit") or 5)
  try:
    result = await banking_tools.get_recent_transactions(account_id=chosen, limit=limit, user_id=user_id)
  except Exception as exc:
    return AgentResult(
      reply=_tool_error_reply(exc),
      tool_called="get_recent_transactions",
      tool_args={"account_id": chosen, "limit": limit},
      tool_raw_result={"error": str(exc)},
      dialog_state={"pending": None},
    )
  txs = result.get("transactions", [])
  if not txs:
    reply = f"There are no recent transactions for account {chosen}."
  else:
    lines = []
    for tx in txs:
      direction = "spent" if tx.get("type") == "debit" else "received"
      amount = tx.get("amount")
      desc = tx.get("description")
      try:
        amt_num = float(amount)
        amt_str = f"₹{amt_num:.2f}"
      except Exception:
        amt_str = f"₹{amount}"
      lines.append(f"- {direction} {amt_str} for {desc}")
    reply = "Here are your recent transactions:\n" + "\n".join(lines)
  return AgentResult(
    reply=reply,
    tool_called="get_recent_transactions",
    tool_args={"account_id": chosen, "limit": limit},
    tool_raw_result=result,
    dialog_state={"pending": None},
  )


async def run_agent(
  message: str,
  user_id: int,
  history: Optional[List[Dict[str, str]]] = None,
  dialog_state: Optional[Dict[str, Any]] = None,
) -> AgentResult:
  """
  LLM-driven agent:
  1. Ask Gemini to return a structured action (JSON) for one of the tools:
     - list_accounts()
     - balance(account_id)
     - transactions(account_id, limit=5)
     - transfer(from_account_id, to_account_id, amount)
     - capabilities() → describe what the assistant can do
  2. Validate the action payload.
  3. Call the appropriate backend tool.
  """
  if not GOOGLE_API_KEY:
    # Safety fallback if key is not set
    return AgentResult(
      reply=(
        "Google API key is not configured. Please set GOOGLE_API_KEY in the "
        "environment and restart the ADK service."
      ),
      tool_called=None,
      tool_args={},
      tool_raw_result=None,
      dialog_state=dialog_state or {},
    )

  # Deterministic memory handling for follow-ups like "both" after we asked a question.
  if dialog_state:
    try:
      pending_result = await _handle_pending_selection(message=message, user_id=user_id, dialog_state=dialog_state)
      if pending_result is not None:
        return pending_result
    except Exception:
      # If memory handler fails, fall through to LLM path.
      pass

  # Deterministic multi-account handling for "my accounts / both / all" requests.
  # This avoids relying on the LLM to infer that plural implies multiple account_ids.
  msg_lower = message.lower()
  if _looks_like_multi_account(message) and ("transaction" in msg_lower or "transactions" in msg_lower):
    try:
      accounts = await banking_tools.list_accounts(user_id=user_id)
      acct_list = accounts.get("accounts", [])
      acct_ids = [a.get("id") for a in acct_list if a.get("id") is not None]
      limit = 5
      blocks = []
      for acct_id in acct_ids:
        tx = await banking_tools.get_recent_transactions(account_id=acct_id, limit=limit, user_id=user_id)
        name = next((a.get("name") for a in acct_list if a.get("id") == acct_id), f"account {acct_id}")
        txs = tx.get("transactions", [])
        blocks.append({"account_id": acct_id, "account_name": name, "transactions": txs})

      reply = _llm_generate_text(
        user_message=message,
        history=history,
        context={
          "intent": "transactions_multi",
          "limit": limit,
          "accounts": acct_list,
          "results": blocks,
        },
      )
      return AgentResult(
        reply=reply,
        tool_called="get_recent_transactions",
        tool_args={"account_id": "multiple", "limit": limit},
        tool_raw_result={"accounts": acct_ids, "results": blocks},
        dialog_state={"pending": None},
      )
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="get_recent_transactions",
        tool_args={"account_id": "multiple", "limit": 5},
        tool_raw_result={"error": str(exc)},
        dialog_state={"pending": None},
      )

  if _looks_like_multi_account(message) and "balance" in msg_lower:
    try:
      accounts = await banking_tools.list_accounts(user_id=user_id)
      acct_list = accounts.get("accounts", [])
      acct_ids = [a.get("id") for a in acct_list if a.get("id") is not None]
      results = []
      for acct_id in acct_ids:
        b = await banking_tools.get_account_balance(account_id=acct_id, user_id=user_id)
        results.append(b)

      reply = _llm_generate_text(
        user_message=message,
        history=history,
        context={
          "intent": "balance_multi",
          "accounts": acct_list,
          "results": results,
        },
      )
      return AgentResult(
        reply=reply,
        tool_called="get_account_balance",
        tool_args={"account_id": "multiple"},
        tool_raw_result={"accounts": acct_ids, "results": results},
        dialog_state={"pending": None},
      )
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="get_account_balance",
        tool_args={"account_id": "multiple"},
        tool_raw_result={"error": str(exc)},
        dialog_state={"pending": None},
      )

  prompt = _build_prompt(message, history=history)

  try:
    client = genai.Client()
    resp = client.models.generate_content(
      model=_MODEL,
      contents=prompt,
      config=genai.types.GenerateContentConfig(
        response_mime_type="application/json",
      )
    )
  except Exception as exc:  # Model / key / quota issues
    return AgentResult(
      reply=(
        "I couldn't reach the Google service. Please check GOOGLE_API_KEY and "
        f"model access ({GEMINI_MODEL})."
      ),
      tool_called=None,
      tool_args={},
      tool_raw_result={"error": str(exc)},
      dialog_state=dialog_state or {},
    )
  raw = resp.text

  try:
    action = json.loads(raw)
  except Exception:
    return AgentResult(
      reply="I couldn't understand that. Please try rephrasing your request.",
      tool_called=None,
      tool_args={},
      tool_raw_result=None,
      dialog_state=dialog_state or {},
    )

  # Validate and dispatch
  if action.get("action") == "capabilities":
    # Let the LLM generate a dynamic capabilities/help response.
    reply = _llm_generate_text(
      user_message=message,
      history=history,
      context={
        "intent": "capabilities",
        "available_actions": [
          "list_accounts",
          "balance(account_id)",
          "transactions(account_id, limit=5)",
          "transfer(from_account_id, to_account_id, amount)",
        ],
      },
    )
    return AgentResult(
      reply=reply,
      tool_called="show_capabilities",
      tool_args={},
      tool_raw_result=None,
      dialog_state={"pending": None},
    )

  if action.get("action") == "list_accounts":
    try:
      accounts = await banking_tools.list_accounts(user_id=user_id)
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="list_accounts",
        tool_args={},
        tool_raw_result={"error": str(exc)},
      )
    acct_list = accounts.get("accounts", [])
    reply = _llm_generate_text(
      user_message=message,
      history=history,
      context={
        "intent": "list_accounts",
        "accounts": acct_list,
      },
    )
    return AgentResult(
      reply=reply,
      tool_called="list_accounts",
      tool_args={},
      tool_raw_result=accounts,
      dialog_state={"pending": None},
    )

  if action.get("action") == "balance":
    account_id = action.get("account_id")
    if not account_id:
      try:
        accounts = await banking_tools.list_accounts(user_id=user_id)
      except Exception as exc:
        return AgentResult(
          reply=_tool_error_reply(exc),
          tool_called="list_accounts",
          tool_args={},
          tool_raw_result={"error": str(exc)},
          dialog_state=dialog_state or {},
        )
      acct_list = accounts.get("accounts", [])
      reply = _llm_generate_text(
        user_message=message,
        history=history,
        context={
          "intent": "clarify_balance_account",
          "accounts": acct_list,
        },
      )
      return AgentResult(
        reply=reply,
        tool_called="list_accounts",
        tool_args={},
        tool_raw_result=accounts,
        dialog_state={"pending": "balance"},
      )
    try:
      result = await banking_tools.get_account_balance(
        account_id=account_id, user_id=user_id
      )
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="get_account_balance",
        tool_args={"account_id": account_id},
        tool_raw_result={"error": str(exc)},
        dialog_state={"pending": None},
      )
    balance = result.get("balance")
    currency = result.get("currency", "INR")
    name = result.get("name", f"account {account_id}")
    reply = _llm_generate_text(
      user_message=message,
      history=history,
      context={
        "intent": "balance",
        "account": {"id": account_id, "name": name},
        "currency": currency,
        "balance": balance,
      },
    )
    return AgentResult(
      reply=reply,
      tool_called="get_account_balance",
      tool_args={"account_id": account_id},
      tool_raw_result=result,
      dialog_state={"pending": None},
    )

  if action.get("action") == "transactions":
    account_id = action.get("account_id")
    limit = action.get("limit") or 5
    if not account_id:
      # If user asked for "all/both/my accounts", fetch for all accounts directly.
      if _looks_like_multi_account(message):
        try:
          accounts = await banking_tools.list_accounts(user_id=user_id)
          acct_list = accounts.get("accounts", [])
          acct_ids = [a.get("id") for a in acct_list if a.get("id") is not None]
          blocks = []
          for acct_id in acct_ids:
            tx = await banking_tools.get_recent_transactions(account_id=acct_id, limit=limit, user_id=user_id)
            name = next((a.get("name") for a in acct_list if a.get("id") == acct_id), f"account {acct_id}")
            txs = tx.get("transactions", [])
            if not txs:
              blocks.append(f"{name}: (no recent transactions)")
            else:
              lines = []
              for t in txs:
                direction = "spent" if t.get("type") == "debit" else "received"
                amount = t.get("amount")
                desc = t.get("description")
                try:
                  amt_num = float(amount)
                  amt_str = f"₹{amt_num:.2f}"
                except Exception:
                  amt_str = f"₹{amount}"
                lines.append(f"  - {direction} {amt_str} for {desc}")
              blocks.append(f"{name}:\n" + "\n".join(lines))
          return AgentResult(
            reply="Here are your recent transactions for your accounts:\n\n" + "\n\n".join(blocks),
            tool_called="get_recent_transactions",
            tool_args={"account_id": "multiple", "limit": limit},
            tool_raw_result={"accounts": acct_ids},
            dialog_state={"pending": None},
          )
        except Exception as exc:
          return AgentResult(
            reply=_tool_error_reply(exc),
            tool_called="get_recent_transactions",
            tool_args={"account_id": "multiple", "limit": limit},
            tool_raw_result={"error": str(exc)},
            dialog_state={"pending": None},
          )

      try:
        accounts = await banking_tools.list_accounts(user_id=user_id)
      except Exception as exc:
        return AgentResult(
          reply=_tool_error_reply(exc),
          tool_called="list_accounts",
          tool_args={},
          tool_raw_result={"error": str(exc)},
          dialog_state=dialog_state or {},
        )
      acct_list = accounts.get("accounts", [])
      reply = _llm_generate_text(
        user_message=message,
        history=history,
        context={
          "intent": "clarify_transactions_account",
          "accounts": acct_list,
          "limit": int(limit),
        },
      )
      return AgentResult(
        reply=reply,
        tool_called="list_accounts",
        tool_args={},
        tool_raw_result=accounts,
        dialog_state={"pending": "transactions", "pending_limit": int(limit)},
      )
    try:
      result = await banking_tools.get_recent_transactions(
        account_id=account_id, limit=limit, user_id=user_id
      )
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="get_recent_transactions",
        tool_args={"account_id": account_id, "limit": limit},
        tool_raw_result={"error": str(exc)},
        dialog_state={"pending": None},
      )
    txs = result.get("transactions", [])
    reply = _llm_generate_text(
      user_message=message,
      history=history,
      context={
        "intent": "transactions",
        "account_id": account_id,
        "limit": int(limit),
        "transactions": txs,
      },
    )
    return AgentResult(
      reply=reply,
      tool_called="get_recent_transactions",
      tool_args={"account_id": account_id, "limit": limit},
      tool_raw_result=result,
      dialog_state={"pending": None},
    )

  if action.get("action") == "transfer":
    from_id = action.get("from_account_id")
    to_id = action.get("to_account_id")
    amount = action.get("amount")
    if not (from_id and to_id and amount):
      return AgentResult(
        reply=(
          "To transfer, I need from_account_id, to_account_id, and amount. "
          "Please specify them."
        ),
        tool_called=None,
        tool_args={},
        tool_raw_result=None,
        dialog_state=dialog_state or {},
      )
    try:
      result = await banking_tools.transfer_between_accounts(
        from_account_id=from_id,
        to_account_id=to_id,
        amount=amount,
        user_id=user_id,
      )
    except Exception as exc:
      return AgentResult(
        reply=_tool_error_reply(exc),
        tool_called="transfer_between_accounts",
        tool_args={
          "from_account_id": from_id,
          "to_account_id": to_id,
          "amount": amount,
        },
        tool_raw_result={"error": str(exc)},
        dialog_state={"pending": None},
      )
    from_acct = result.get("from", {})
    to_acct = result.get("to", {})
    try:
      amount_str = f"₹{float(amount):.2f}"
    except Exception:
      amount_str = f"₹{amount}"
    reply = (
      f"Successfully transferred {amount_str} from "
      f"{from_acct.get('name', from_acct.get('id'))} "
      f"to {to_acct.get('name', to_acct.get('id'))}."
    )
    return AgentResult(
      reply=reply,
      tool_called="transfer_between_accounts",
      tool_args={
        "from_account_id": from_id,
        "to_account_id": to_id,
        "amount": amount,
      },
      tool_raw_result=result,
      dialog_state={"pending": None},
    )

  # Fallback if action not recognized
  return AgentResult(
    reply=(
      "I can check balances, show transactions, or transfer between your "
      "accounts. Try: 'What's the balance of account 101?' or "
      "'Show recent transactions for account 102.'"
    ),
    tool_called=None,
    tool_args={},
    tool_raw_result=None,
    dialog_state=dialog_state or {},
  )


def _extract_number(text: str) -> float:
  """
  Find the first number in the text (handles punctuation like "101?" or "$500.00").
  """
  match = re.search(r"\d+(?:\.\d+)?", text)
  if not match:
    raise ValueError("No numeric amount found.")
  return float(match.group())


def _extract_account_id(text: str) -> int:
  """
  Find the first integer in the text and treat it as the account id.
  Handles punctuation (e.g., "101?" or "account 101, please").
  """
  match = re.search(r"\d+", text)
  if not match:
    raise ValueError("No account id found.")
  return int(match.group())


def _extract_account_ids_for_transfer(text: str) -> tuple[int, int]:
  """
  Extract from/to account ids from text like:
  - "transfer 500 from 101 to 102"
  Allows punctuation around numbers.
  """
  nums = re.findall(r"\d+", text)
  if len(nums) < 3:
    raise ValueError("Not enough numbers to infer amount and account ids.")

  # Assuming [amount, from_id, to_id, ...]
  amount_num, from_id, to_id = nums[0:3]
  return int(from_id), int(to_id)


def _build_prompt(user_message: str, history: Optional[List[Dict[str, str]]] = None) -> str:
  """
  Build a JSON-only instruction prompt for Gemini to decide the tool and args.
  """
  transcript = ""
  if history:
    # Keep it short and structured; the deterministic dialog_state handles most follow-ups.
    recent = history[-8:]
    lines = [f"{h.get('role', 'user')}: {h.get('text', '')}" for h in recent]
    transcript = "\n\nConversation so far:\n" + "\n".join(lines) + "\n\n"
  return f"""
You are a banking assistant. You must respond with JSON only, no prose.
Choose exactly one action: list_accounts, balance, transactions, transfer, or capabilities.

Allowed actions:
- list_accounts: no params, use when the user asks about available accounts or
  doesn't provide an account id.
- capabilities: no params, use when the user asks what you can do or says help.
- balance:   requires account_id (int)
- transactions: requires account_id (int), optional limit (int, default 5)
- transfer: requires from_account_id (int), to_account_id (int), amount (number)

User: {user_message}
{transcript}

Return JSON ONLY in this shape:
{{ 
  "action": "list_accounts" | "capabilities" | "balance" | "transactions" | "transfer",
  "account_id": 101,          // for balance or transactions
  "limit": 5,                 // optional, for transactions
  "from_account_id": 101,     // for transfer
  "to_account_id": 102,       // for transfer
  "amount": 500               // for transfer
}}
If data is missing, still return an action with nulls for missing fields.
"""


