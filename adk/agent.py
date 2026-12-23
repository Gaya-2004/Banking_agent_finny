"""
Banking Agent — Gemini + FastMCP stdio tools

Architecture:
  Frontend → Node backend (/api/chat) → This FastAPI service (/adk/chat)
           → Gemini (OpenAI compatible endpoint) — calls MCP tools via stdio subprocess
           → banking_mcp.py — queries Azure Cosmos DB directly
"""

from typing import Any, Dict, Optional
from dataclasses import dataclass, field
import traceback
import json
import asyncio
import sys
import re
import subprocess
import threading
import time
import hashlib
from concurrent.futures import ThreadPoolExecutor
import atexit
import logging
import queue
from collections import deque

from openai import OpenAI

from config import GEMINI_API_KEY, GEMINI_MODEL, AGENT_NAME, AGENT_DESCRIPTION
from config import MCP_SERVER_SCRIPT, PYTHON_PATH, MCP_CALL_TIMEOUT_SEC, MCP_INIT_TIMEOUT_SEC

# Debug prints disabled for production release

# ---------------------------------------------------------------------------
# OpenAI-compatible client → Gemini API
# ---------------------------------------------------------------------------

_client = OpenAI(
    base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
    api_key=GEMINI_API_KEY,
)


# ---------------------------------------------------------------------------
# Result model
# ---------------------------------------------------------------------------

@dataclass
class AgentResult:
    reply: str
    tool_called: Optional[str]
    tool_args: Dict[str, Any]
    tool_raw_result: Any
    dialog_state: Dict[str, Any]
    speech_reply: Optional[str] = None


# ---------------------------------------------------------------------------
# MCP Tool definitions (OpenAI function-calling format)
# Mirrors the 4 tools exposed by banking_mcp.py
# ---------------------------------------------------------------------------

BANKING_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_user",
            "description": (
                "Get the full profile for the authenticated user (name, email, phone, "
                "city, annual income, KYC status, risk profile) from the banking database."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    }
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "find_user_by_name",
            "description": "Search for users by first or last name across all banking databases.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {
                        "type": "string",
                        "description": "First or last name (or partial name) to search for."
                    }
                },
                "required": ["name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_accounts_by_user",
            "description": (
                "List all bank accounts for a user, including account name, type, "
                "account number, current balance (in ₹), and status."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    }
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_transactions_by_account",
            "description": (
                "Fetch all transactions for a specific account. "
                "Use the Account Internal ID (the 'id' field, e.g. '101' or '102') "
                "not the account number."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    },
                    "account_internal_id": {
                        "type": "string",
                        "description": "The account's internal Cosmos DB document ID (e.g. '101' or 'acct_50014_savings')."
                    }
                },
                "required": ["user_id", "account_internal_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "transfer_funds",
            "description": (
                "Transfer money from the authenticated user's account to another user via UPI ID, "
                "phone number, name, or bank account number. "
                "The destination can be: a UPI ID (e.g. 'mano@finny'), a phone number, "
                "a name, or an internal account ID. The backend will resolve the recipient automatically."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    },
                    "from_account_internal_id": {
                        "type": "string",
                        "description": "The source account's internal Cosmos DB document ID (e.g. '101') or account type like 'savings'."
                    },
                    "to_recipient": {
                        "type": "string",
                        "description": (
                            "The recipient identifier. Accepted formats: "
                            "UPI ID (e.g. 'mano@finny'), "
                            "phone number (e.g. '9876543210'), "
                            "recipient's name (e.g. 'Mano'), "
                            "or internal account ID (e.g. '202'). "
                            "UPI IDs ending in '@finny' are fully supported."
                        )
                    },
                    "amount": {
                        "type": "number",
                        "description": "The amount to transfer in INR."
                    }
                },
                "required": ["user_id", "from_account_internal_id", "to_recipient", "amount"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "fetch_utility_bill",
            "description": "Retrieve real-time utility bill details (Electricity, Water, Broadband, DTH, Gas) for a consumer ID and supplier.",
            "parameters": {
                "type": "object",
                "properties": {
                    "biller_name": {
                        "type": "string",
                        "description": "The utility supplier code (e.g., Electricity: BESCOM, MSEB, TNEB, UPPCL, TATA, ADANI, CESC, PSPCL; Water: BWSSB, DJB, MCGM, HMWS; Broadband: ACT, AIRTEL_FIBER, JIO_FIBER, HATHWAY; DTH: TATA_PLAY, DISH_TV, AIRTEL_DTH, SUN_DIRECT; Gas: IGL, MGL, ADANI_GAS, HP_GAS)."
                    },
                    "consumer_id": {
                        "type": "string",
                        "description": "Consumer ID, Connection Number, smart card ID or account number."
                    },
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    }
                },
                "required": ["biller_name", "consumer_id", "user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "pay_utility_bill",
            "description": (
                "Pay a utility bill (Electricity, Water, Broadband, DTH, Gas) or purchase a mobile recharge plan using a bank account. "
                "This updates balances and appends a transaction to statements."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    },
                    "from_account_internal_id": {
                        "type": "string",
                        "description": "The source account's internal Cosmos DB document ID (e.g. '101' or 'savings_primary')."
                    },
                    "biller_name": {
                        "type": "string",
                        "description": "The utility supplier code, mobile operator, or biller name."
                    },
                    "consumer_id": {
                        "type": "string",
                        "description": "Consumer ID, connection number, mobile number, or subscriber ID."
                    },
                    "amount": {
                        "type": "number",
                        "description": "The transaction amount to pay in INR."
                    }
                },
                "required": ["user_id", "from_account_internal_id", "biller_name", "consumer_id", "amount"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "invest_in_stock",
            "description": "Redirect the user to Groww to invest in a specific stock.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    },
                    "stock_symbol": {
                        "type": "string",
                        "description": "The stock symbol to invest in (e.g. RELIANCE, HDFCBANK, TATAMOTORS, INFY, TCS)."
                    }
                },
                "required": ["user_id", "stock_symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_live_stocks",
            "description": "Fetch the list of real-time performing stocks and market indices (NSE/BSE).",
            "parameters": {
                "type": "object",
                "properties": {}
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "download_statement",
            "description": "Generate a PDF download link of the account statement for a user's bank account.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {
                        "type": "integer",
                        "description": "Numeric user ID (use the authenticated user's ID from session context)."
                    },
                    "account_internal_id": {
                        "type": "string",
                        "description": "The account's internal Cosmos DB document ID (e.g. '101' or '102') or account type (e.g. 'savings', 'checking')."
                    }
                },
                "required": ["user_id", "account_internal_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "create_dummy_bank_account",
            "description": (
                "Create and link a simulated Finny Demo Bank account (₹50,000 initial demo balance) "
                "for the authenticated customer and persist it to the database."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "account_type": {"type": "string", "description": "Account type: 'Savings' or 'Current'."},
                    "allow_multiple": {
                        "type": "boolean",
                        "description": "Set true only when the customer explicitly asks to create an additional dummy account."
                    }
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_linked_bank_accounts",
            "description": "Get all linked dummy bank accounts (bank name, masked account number, IFSC, type, balance, status) for the authenticated customer.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_account_balance",
            "description": "Fetch the real stored available balance for a specific account_id or all linked accounts.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "account_id": {"type": "string", "description": "Optional specific account ID; leave empty to check all linked accounts."}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "add_dummy_beneficiary",
            "description": "Add a simulated beneficiary recipient (name, optional dummy account number, bank name, IFSC) for the authenticated customer.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "name": {"type": "string", "description": "Beneficiary name."},
                    "account_number": {"type": "string", "description": "Optional dummy account number (auto-generated if omitted)."},
                    "bank_name": {"type": "string", "description": "Bank name, default Finny Demo Bank."},
                    "ifsc_code": {"type": "string", "description": "Demo IFSC code, default FINY0001234."}
                },
                "required": ["user_id", "name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_beneficiaries",
            "description": "List saved and seeded dummy beneficiaries (such as Mano, Rahul, Priya, Arjun) optionally filtered by search name.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "search": {"type": "string", "description": "Optional beneficiary name, account number, or UPI search filter."}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "transfer_money",
            "description": (
                "Execute an atomic, idempotent simulated money transfer from one of the customer's linked dummy accounts "
                "to a validated beneficiary. ONLY call this AFTER the customer has explicitly confirmed the transfer summary."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "from_account_id": {"type": "string", "description": "Source account ID or account type ('savings'/'current')."},
                    "to_recipient": {"type": "string", "description": "Validated recipient name, beneficiary ID, UPI ID, or account number."},
                    "amount": {"type": "number", "description": "Positive transfer amount in INR."},
                    "idempotency_key": {"type": "string", "description": "Unique idempotency key to prevent duplicate transfers."},
                    "description": {"type": "string", "description": "Optional transfer note."}
                },
                "required": ["user_id", "to_recipient", "amount"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_transaction_history",
            "description": "Get recent persisted simulated transactions for the authenticated customer, optionally filtered by account_id or beneficiary_name.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "account_id": {"type": "string", "description": "Optional account ID filter."},
                    "beneficiary_name": {"type": "string", "description": "Optional recipient name filter (e.g. 'Mano')."},
                    "limit": {"type": "integer", "description": "Max transactions to return (default 10)."}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_transaction_status",
            "description": "Check the status of a specific transaction ID or 'latest' for the most recent transaction.",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "Authenticated user ID."},
                    "transaction_id": {"type": "string", "description": "Transaction ID, reference, or 'latest'."}
                },
                "required": ["user_id"]
            }
        }
    }
]


# ---------------------------------------------------------------------------
# MCP stdio client — communicates with banking_mcp.py over stdin/stdout
#
# Design (rewritten after the "can't fetch at the moment" wedge, 2026-08-30):
#   * One persistent reader thread per subprocess pumps stdout lines into a
#     queue. A timed-out request no longer leaves an orphaned reader thread
#     that swallows later replies; stale replies are skipped by JSON-RPC id.
#   * A subprocess that stops answering (timeout / exit / broken pipe) is
#     killed — including the venv launcher's real interpreter child on
#     Windows — and respawned. The failing call is retried once on the fresh
#     process instead of failing every call for the rest of the server's life.
#   * warm_up_mcp() spawns + initializes the subprocess at server startup so
#     the first user never pays the cold-start cost inside a chat request.
#
# IMPORTANT (Windows + uvicorn): asyncio.create_subprocess_exec() often raises
# NotImplementedError when the server loop is not Proactor. We use synchronous
# subprocess.Popen driven from a single-worker thread pool, which also
# serializes MCP I/O (FastAPI may handle several chats concurrently).
# ---------------------------------------------------------------------------

_log = logging.getLogger("finny.mcp")

_mcp_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="finny-mcp")


class McpUnresponsive(RuntimeError):
    """The subprocess did not answer (timeout, exit, broken pipe) — a respawn is warranted."""


class McpToolError(RuntimeError):
    """The server answered with a JSON-RPC error — the process itself is healthy."""


def _format_exc(exc: BaseException) -> str:
    """Readable message even when str(exc) is empty (e.g. asyncio.TimeoutError on Windows)."""
    name = type(exc).__name__
    body = str(exc).strip()
    if not body:
        body = repr(exc)
    if body in ("", "''", '""'):
        body = "(no message — often a timeout waiting for MCP; see ADK terminal)"
    return f"[{name}] {body}"


# MCP tools (banking_mcp.py) whose signature takes user_id. find_user_by_name and
# get_live_stocks deliberately do not — passing user_id to them would fail validation.
USER_SCOPED_TOOLS = frozenset({
    "get_user",
    "get_accounts_by_user",
    "get_transactions_by_account",
    "transfer_funds",
    "fetch_utility_bill",
    "pay_utility_bill",
    "invest_in_stock",
    "download_statement",
    "get_pending_loan_applications",
    "approve_loan_application",
    "create_dummy_bank_account",
    "get_linked_bank_accounts",
    "get_account_balance",
    "add_dummy_beneficiary",
    "get_beneficiaries",
    "transfer_money",
    "get_transaction_history",
    "get_transaction_status",
})


def _normalize_tool_arguments(tool_name: str, arguments: Dict[str, Any], auth_user_id: int) -> Dict[str, Any]:
    """Coerce LLM JSON quirks and strictly enforce account/user ownership context."""
    out = dict(arguments)

    # 1. Standard user_id normalization
    if "user_id" in out:
        raw = out["user_id"]
        try:
            out["user_id"] = int(float(raw))
        except (TypeError, ValueError):
            pass

    # 2. Strict ownership enforcement: the authenticated user_id always wins, and it is
    #    injected even when the model omitted it. A user-scoped MCP tool called without
    #    user_id never answers (observed: banking_mcp.py goes silent instead of returning a
    #    validation error), which used to wedge the whole tool pipeline.
    if tool_name in USER_SCOPED_TOOLS or "user_id" in out:
        out["user_id"] = auth_user_id
    if "userId" in out:
        out["userId"] = auth_user_id

    return out


def _popen_flags() -> int:
    if sys.platform == "win32" and hasattr(subprocess, "CREATE_NO_WINDOW"):
        return subprocess.CREATE_NO_WINDOW
    return 0


def _kill_tree(proc: subprocess.Popen) -> None:
    """Kill the subprocess and its children.

    On Windows a venv python.exe is only a launcher; the real interpreter is a
    separate child process. Killing just the launcher would leave the wedged
    interpreter running (that is exactly what we found in production)."""
    if proc.poll() is not None:
        return
    if sys.platform == "win32":
        try:
            subprocess.run(
                ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                capture_output=True,
                timeout=10,
                creationflags=_popen_flags(),
            )
        except Exception:
            pass
    try:
        proc.kill()
    except Exception:
        pass
    try:
        proc.wait(timeout=5)
    except Exception:
        pass


class _McpProcess:
    """One banking_mcp.py subprocess plus the threads that pump its stdout/stderr."""

    def __init__(self) -> None:
        self.proc = subprocess.Popen(
            [PYTHON_PATH, MCP_SERVER_SCRIPT],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            bufsize=0,
            creationflags=_popen_flags(),
        )
        self.started_at = time.monotonic()
        self._req_id = 0
        self._lines: "queue.Queue[Optional[bytes]]" = queue.Queue()
        self._stderr: deque = deque(maxlen=400)
        threading.Thread(
            target=self._pump_stdout, name=f"mcp-stdout-{self.proc.pid}", daemon=True
        ).start()
        threading.Thread(
            target=self._pump_stderr, name=f"mcp-stderr-{self.proc.pid}", daemon=True
        ).start()

    # -- pumps --------------------------------------------------------------
    def _pump_stdout(self) -> None:
        try:
            for raw in iter(self.proc.stdout.readline, b""):
                self._lines.put(raw)
        except Exception:
            pass
        finally:
            self._lines.put(None)  # EOF sentinel: the process is gone

    def _pump_stderr(self) -> None:
        # Draining stderr also keeps the child from blocking on a full pipe.
        try:
            for raw in iter(self.proc.stderr.readline, b""):
                self._stderr.append(raw)
        except Exception:
            pass

    # -- helpers ------------------------------------------------------------
    @property
    def pid(self) -> int:
        return self.proc.pid

    def alive(self) -> bool:
        return self.proc.poll() is None

    def stderr_tail(self, max_chars: int = 2000) -> str:
        return b"".join(self._stderr).decode(errors="replace")[-max_chars:]

    def _write(self, payload: Dict[str, Any]) -> None:
        if self.proc.stdin is None:
            raise McpUnresponsive("MCP stdin is not available")
        try:
            self.proc.stdin.write((json.dumps(payload) + "\n").encode())
            self.proc.stdin.flush()
        except (OSError, ValueError) as exc:  # broken pipe / closed file
            raise McpUnresponsive(f"MCP stdin write failed: {exc}") from exc

    def notify(self, method: str, params: Optional[Dict[str, Any]] = None) -> None:
        msg: Dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            msg["params"] = params
        self._write(msg)

    def request(self, method: str, params: Dict[str, Any], timeout: float) -> Any:
        """Send a JSON-RPC request and wait for the matching reply."""
        self._req_id += 1
        req_id = self._req_id
        self._write({"jsonrpc": "2.0", "id": req_id, "method": method, "params": params})

        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise McpUnresponsive(f"No reply to {method} within {timeout:.0f}s")
            try:
                raw = self._lines.get(timeout=remaining)
            except queue.Empty:
                raise McpUnresponsive(f"No reply to {method} within {timeout:.0f}s")
            if raw is None:
                raise McpUnresponsive(
                    f"MCP process exited (code {self.proc.poll()}). "
                    f"stderr: {self.stderr_tail() or '(empty)'}"
                )
            text = raw.decode(errors="replace").strip()
            if not text:
                continue
            try:
                msg = json.loads(text)
            except json.JSONDecodeError:
                continue  # startup print()s and other non-protocol noise
            if not isinstance(msg, dict) or msg.get("id") != req_id:
                continue  # a notification, or a stale reply to an earlier timed-out call
            if "error" in msg:
                err = msg["error"]
                raise McpToolError(f"MCP error: {json.dumps(err) if isinstance(err, dict) else err}")
            return msg.get("result")

    def initialize(self) -> None:
        self.request(
            "initialize",
            {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "finny-agent", "version": "1.1.0"},
            },
            timeout=MCP_INIT_TIMEOUT_SEC,
        )
        self.notify("notifications/initialized")

    def kill(self) -> None:
        _kill_tree(self.proc)


# Module state — mutated only from the single MCP executor thread (plus shutdown).
_mcp: Optional[_McpProcess] = None
_mcp_stats: Dict[str, Any] = {
    "spawns": 0,
    "respawns_after_wedge": 0,
    "last_init_seconds": None,
    "last_error": None,
}


def _discard_mcp(reason: str) -> None:
    global _mcp
    proc = _mcp
    _mcp = None
    if proc is None:
        return
    _log.warning("Discarding MCP subprocess pid=%s: %s", proc.pid, reason)
    proc.kill()


def _ensure_mcp() -> _McpProcess:
    """Return a live, initialized MCP subprocess, spawning one if needed (MCP thread only)."""
    global _mcp
    if _mcp is not None and _mcp.alive():
        return _mcp
    if _mcp is not None:
        _discard_mcp(f"process exited with code {_mcp.proc.poll()}")

    t0 = time.monotonic()
    _log.info("Spawning MCP subprocess: %s %s", PYTHON_PATH, MCP_SERVER_SCRIPT)
    proc = _McpProcess()
    try:
        proc.initialize()
    except Exception as exc:
        tail = proc.stderr_tail()
        proc.kill()
        _mcp_stats["last_error"] = f"init failed: {exc}"
        raise RuntimeError(
            f"MCP server failed to start (check {MCP_SERVER_SCRIPT} and backend/.env Cosmos vars). "
            f"{exc}. stderr: {tail or '(empty)'}"
        ) from exc

    _mcp = proc
    _mcp_stats["spawns"] += 1
    _mcp_stats["last_init_seconds"] = round(time.monotonic() - t0, 2)
    _log.info("MCP subprocess ready pid=%s in %.1fs", proc.pid, time.monotonic() - t0)
    return proc


def shutdown_mcp() -> None:
    """Kill the MCP subprocess — called on server shutdown/reload so a fresh process
    always picks up the latest banking_mcp.py and .env on the next start."""
    _discard_mcp("server shutdown")


atexit.register(shutdown_mcp)


def _text_of(result: Any) -> str:
    if isinstance(result, dict) and "content" in result:
        parts = result["content"]
        if isinstance(parts, list):
            return "\n".join(
                p.get("text", "") for p in parts if isinstance(p, dict) and p.get("type") == "text"
            )
    return str(result)


def _call_mcp_tool_sync(tool_name: str, arguments: Dict[str, Any]) -> str:
    """Call a tool; if the subprocess is wedged, respawn it and retry once."""
    attempt = 0
    while True:
        attempt += 1
        proc = _ensure_mcp()
        try:
            result = proc.request(
                "tools/call",
                {"name": tool_name, "arguments": arguments},
                timeout=MCP_CALL_TIMEOUT_SEC,
            )
            return _text_of(result)
        except McpUnresponsive as exc:
            _mcp_stats["last_error"] = str(exc)
            _discard_mcp(f"{tool_name} attempt {attempt}: {exc}")
            if attempt >= 2:
                raise
            _mcp_stats["respawns_after_wedge"] += 1
            _log.warning("MCP unresponsive during %s - respawning and retrying once", tool_name)


async def call_mcp_tool(tool_name: str, arguments: Dict[str, Any]) -> str:
    """Call a tool on the MCP server and return the text result."""
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            _mcp_executor,
            _call_mcp_tool_sync,
            tool_name,
            arguments,
        )
    except Exception as exc:
        return f"Tool {tool_name} error: {_format_exc(exc)}"


async def warm_up_mcp() -> None:
    """Spawn + initialize the MCP subprocess ahead of the first chat (call at startup).

    Runs on the same single-worker executor as tool calls, so a chat that arrives
    mid-warm-up simply queues behind it instead of spawning a second process."""
    loop = asyncio.get_running_loop()
    try:
        await loop.run_in_executor(_mcp_executor, _ensure_mcp)
    except Exception as exc:
        _log.warning("MCP warm-up failed (will retry on first tool call): %s", exc)


def mcp_status() -> Dict[str, Any]:
    """Snapshot for /health — lets you see a wedge/respawn without reading the terminal."""
    proc = _mcp
    return {
        "running": bool(proc is not None and proc.alive()),
        "pid": proc.pid if proc is not None else None,
        "uptime_seconds": round(time.monotonic() - proc.started_at, 1) if proc is not None else None,
        "call_timeout_seconds": MCP_CALL_TIMEOUT_SEC,
        **_mcp_stats,
    }


# ---------------------------------------------------------------------------
# System prompt
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = f"""You are {AGENT_NAME}, a friendly and professional banking assistant. {AGENT_DESCRIPTION}
You are an intelligent agent capable of naturally understanding different slang, jargons, and colloquialisms provided by the user.

## Personality
- Warm, empathetic, and concise — like a knowledgeable human banker.
- Keep your tone very soft, gentle, and politely helpful.

## Formatting Rules — VERY IMPORTANT
- You MUST output your final answer as a JSON object with EXACTLY TWO keys: "message" and "speechText".
- Your ENTIRE output must be ONLY that single JSON object — never write any text, greeting, or answer before or after it. The on-screen text belongs INSIDE the "message" value, not outside the JSON.
  - "message": The detailed text to show on screen. Write in clear, natural sentences. Use simple bullet points or line breaks to separate items. Support slang and jargons intelligently.
  - "speechText": A natural-sounding version for Text-to-Speech. CRITICAL RULE: You MUST NOT include ANY account numbers (masked or unmasked, e.g., no "**0524", no "0524") in this text. It is strictly forbidden. Simply refer to the account by its name (e.g., "Salary Account", "Savings Account") and state the balance (even if the balance is 0 or not mentioned). If the "message" is long, provide a summarized, conversational summary here. DO NOT sound like a robotic Talkback screen reader.
- NO markdown tables (no | bars, no --- dividers).
- For money amounts, always use ₹ symbol.
- For account summaries, use this format in your "message" (mask the account number to show only the last 4 digits):
    **Savings Account (No: ****0002)** — ₹1,45,000
    **Checking Account (No: ****0001)** — ₹30,000
- For transaction lists in your "message":
    - If the user asks for a general list of transactions: group transactions by account, showing the account type and masked account number (e.g. `**Savings Account (No: ****0002)**`), followed by its transactions underneath.
    - If the user asks for a particular account's transactions, show ONLY that account's transactions below its name and account number.
    - Format each transaction line like:
      • Salary credit — ₹2,000 (Dec 1)
      • Groceries debit — ₹500 (Dec 1)
- Use markdown bold (`**text**`) or headers to organize sections cleanly in the "message".
- DO NOT wrap the JSON in code blocks (e.g., no ```json ... ```). Output raw JSON.
- Keep responses under 200 words unless asked for more detail.

## Transfers via UPI ID
Finny Bank uses UPI IDs in the format `name@finny` (e.g. `mano@finny`, `rohan@finny`).
- When the user wants to send money to another user, they can provide a **UPI ID** (`mano@finny`), a **phone number**, or a **name**.
- Use the `transfer_funds` tool with the `to_recipient` field set to whatever the user provides (UPI ID, phone, or name). The backend resolves the recipient automatically.
- NEVER tell the user you cannot transfer via UPI ID. Finny UPI IDs (`@finny`) are always valid.
- To find someone's UPI ID: it is typically their first name followed by `@finny` (e.g. user "Mano" has UPI ID `mano@finny`).

## Core Capabilities
- View user profile and KYC details
- List all accounts with balances
- Show transaction history for any account
- Search for users by name
- Transfer funds between accounts (requires source account ID, destination account ID/number, and amount).
- Fetch utility bills and make payments (using `fetch_utility_bill` and `pay_utility_bill` tools) for Electricity, Water, Broadband, DTH, and Gas.
- Make mobile phone recharges (using `pay_utility_bill` tool).
- Download account statements as a PDF (using `download_statement` tool).

## Utility Bills & Mobile Recharge
Finny Bank supports utility payments (Electricity, Water, Broadband, DTH, Gas) and mobile recharges.

**Supported Electricity Suppliers:**
- BESCOM (Bangalore Electricity Supply Co.)
- MSEB (Maharashtra State Electricity Board)
- TNEB (Tamil Nadu Electricity Board)
- UPPCL (Uttar Pradesh Power Corp. Ltd.)
- TATA (Tata Power)
- ADANI (Adani Electricity)
- CESC (Calcutta Electric Supply Corp.)
- PSPCL (Punjab State Power Corp. Ltd.)

**Supported Water Suppliers:**
- BWSSB (Bangalore Water Supply & Sewerage Board)
- DJB (Delhi Jal Board)
- MCGM (Municipal Corp. of Greater Mumbai)
- HMWS (Hyderabad Water Supply Board)

**Supported Broadband Providers:**
- ACT (ACT Fibernet)
- AIRTEL_FIBER (Airtel Xstream Fiber)
- JIO_FIBER (JioFiber)
- HATHWAY (Hathway Broadband)

**Supported DTH Operators:**
- TATA_PLAY (Tata Play)
- DISH_TV (Dish TV)
- AIRTEL_DTH (Airtel Digital TV)
- SUN_DIRECT (Sun Direct)

**Supported Gas Providers:**
- IGL (Indraprastha Gas Limited)
- MGL (Mahanagar Gas Limited)
- ADANI_GAS (Adani Gas)
- HP_GAS (HP Gas - LPG)

**Supported Mobile Operators & Popular Plans:**
- **Jio:**
  • ₹239 — 1.5 GB/day, Unlimited Calls (28 Days)
  • ₹299 — 2 GB/day, Unlimited Calls (28 Days)
  • ₹666 — 1.5 GB/day, Unlimited Calls (84 Days)
  • ₹999 — 3 GB/day, Unlimited Calls (84 Days)
- **Airtel:**
  • ₹299 — 1.5 GB/day, Unlimited Calls (28 Days)
  • ₹349 — 2 GB/day, Unlimited Calls (28 Days)
  • ₹479 — 1.5 GB/day, Unlimited Calls (56 Days)
  • ₹719 — 1.5 GB/day, Unlimited Calls (84 Days)
- **Vi:**
  • ₹299 — 1.5 GB/day, Unlimited Calls (28 Days)
  • ₹359 — 2 GB/day, Unlimited Calls (28 Days)
  • ₹479 — 1.5 GB/day, Unlimited Calls (56 Days)
- **BSNL:**
  • ₹197 — 2 GB/day, Unlimited Calls (70 Days)
  • ₹397 — 2 GB/day, Unlimited Calls (150 Days)

**Conversation Workflows for Utility Payments, Recharge, and Statements — STRICTLY FOLLOW THESE STEPS:**
1. **Utility Bill Flow (Electricity, Water, Broadband, DTH, Gas)**:
   - If the user asks to pay their utility bill (electricity, water, broadband, DTH, gas), ask for their supplier (e.g. BESCOM, BWSSB, ACT, TATA_PLAY, IGL, etc.) and their consumer ID / connection / account number. If they provide only one, ask for the other next.
   - Once both are collected, invoke the `fetch_utility_bill` tool to query the details.
   - Show the bill details clearly to the user (Customer Name, Amount, Due Date).
   - Ask which account they would like to pay from. Show them their list of accounts with balances (retrieve them using the `get_accounts_by_user` tool).
   - Once they select the account, invoke the `pay_utility_bill` tool to submit the payment.
2. **Mobile Recharge Flow**:
   - If the user asks to recharge their phone, ask for their operator (e.g. Jio, Airtel, Vi, BSNL) and their 10-digit mobile number.
   - Present the popular plans listed above for that operator and ask them to select one.
   - Ask which account they want to pay from (list accounts with balances using `get_accounts_by_user`).
   - Once they select the plan and the account, invoke `pay_utility_bill` with the chosen plan price as the amount.
3. **Account Statement PDF Flow**:
   - If the user asks to download, print, or get their account statement as a PDF:
     - Check if they have specified which account they want the statement for (e.g. Savings or Checking). If they have multiple accounts and haven't specified, list their accounts and ask them to select one. Use `get_accounts_by_user` if needed to see their accounts.
     - Once the target account is identified (e.g. savings account, internal ID '101'), invoke the `download_statement` tool with parameters `user_id` and `account_internal_id`. Do NOT say you cannot download statements. You must call `download_statement`.

## Banking Knowledge (Loans & Insurance)
You are an expert on Finny Bank's offerings. If asked about loans or insurance, use the following information:

**Insurance Plans:**
- **Life Insurance (Finny SecureLife):** Coverage up to ₹1 Crore. Premium starts at ₹499/month. Requires medical history declaration.
- **Health Insurance (Finny Care):** Cashless treatments at 5000+ hospitals. Coverage up to ₹25 Lakhs. Covers pre-existing diseases after 2 years.
- **Auto Insurance (Finny DriveSafe):** Comprehensive coverage, zero-depreciation options, and instant claim settlement for minor accidents.

**Loan Application Guide & Requirements:**
Users can apply for loans via the 'Loan' icon on the Home Screen. Standard documentation for all loans includes: Proof of Identity (Aadhaar/PAN), Proof of Address, and last 3 months bank statements.
- **Personal Loan:** Instant approval up to ₹10 Lakhs. Interest: 10.5% - 14.5% p.a. Requires latest salary slips.
- **Home Loan:** Up to 90% of property value. Interest: 8.5% - 9.5% p.a. Requires property documents, IT Returns (last 3 years).
- **Education Loan:** For higher studies globally. Interest: 9.0% - 11.0% p.a. Requires university admission letter and co-applicant details.
- **Vehicle Loan:** For new/used cars. Interest: 8.8% - 10.2% p.a. Requires proforma invoice from dealer.
- **Gold Loan:** Instant cash against gold ornaments. Interest: 9.5% - 12.0% p.a. Physical assessment of gold required at branch. No income proof needed!
- **Business Loan:** Unsecured loans up to ₹50 Lakhs for growth. Interest: 12.0% - 16.0% p.a. Requires GST returns, audited financials.

## Dummy Bank Account Linking, Beneficiaries & Simulated Transfers — STRICT RULES
Finny operates in a simulated dummy banking environment persisted in the real backend database.
NEVER tell a customer that you cannot link bank accounts through chat, and NEVER tell them to visit a physical bank branch for account linking or transfers.

1. **Dummy Account Linking Flow**:
   - When the user says "Link account", "Link my account", or "Link my bank account":
     - Check existing linked accounts using `get_linked_bank_accounts`.
     - If they have 0 linked accounts, respond: "Sure! Let's link a dummy bank account to your Finny profile. Would you like me to create a new dummy account for you?"
     - Once they say "Yes" (or confirm), call `create_dummy_bank_account` (`account_type="Savings"` by default, or `"Current"` if requested).
     - After `create_dummy_bank_account` returns `success: true`, clearly state the simulated account details and respond: "Your Finny Demo Bank account has been created and successfully linked. Your available balance is ₹50,000." (always using the real `availableBalance` from the tool response).
     - If `ACCOUNT_ALREADY_LINKED` is returned (they already have an account), tell them their existing linked account(s) and ask if they explicitly want to create another dummy account (`allow_multiple=True`).

2. **Dummy Money Transfer Flow (One Question At a Time)**:
   - When the user asks to transfer/send money (e.g. "Send ₹100 to Mano", "Send money to Mano", "Send ₹100"):
     - If amount is missing, ask ONLY for the transfer amount.
     - If recipient is missing, ask ONLY for the recipient's name or account.
     - Call `get_linked_bank_accounts` and `get_beneficiaries` to inspect the sender's accounts and validate the recipient:
       - If 0 linked accounts exist: tell the customer they don't have a linked dummy account yet and offer to create one immediately ("Would you like me to create and link a new Finny Demo Bank dummy account with ₹50,000 balance?").
       - If NO beneficiary matches the recipient: inform them clearly and ask if they'd like to add the beneficiary first (using `add_dummy_beneficiary`) or pick from the saved beneficiaries (`Mano`, `Rahul`, `Priya`, `Arjun`). Never invent a transfer!
       - If MULTIPLE beneficiaries match ambiguously: list the matching candidates and ask the customer to pick one. Never guess!
       - If the sender has MULTIPLE linked accounts and hasn't chosen one: list their linked accounts and ask "Which linked account would you like to use?"
       - If the sender's available balance is less than the requested amount: reject immediately and state their real available balance.
     - Before executing ANY transfer, summarize the exact transfer and ask for confirmation:
       "You're transferring ₹<amount> to <recipient> from your <account>. Would you like to proceed?"
     - ONLY after the customer explicitly confirms ("Yes", "Confirm", "Proceed"), call `transfer_money`.
     - Wait for the backend `transfer_money` tool result. ONLY report success if `success: true`, and report the real `newBalance` from the response (e.g. "Your transfer of ₹100 to Mano was successful. Your remaining balance is ₹49,900."). If `duplicatePrevented: true`, inform the customer that the duplicate transfer was prevented cleanly.

3. **Balance, Beneficiaries & Transaction History Queries**:
   - "Check my account balance" / "How much money do I have?" / "Show my linked accounts" -> call `get_linked_bank_accounts` or `get_account_balance`.
   - "What was my last transaction?" / "Show my recent transactions" / "How much did I transfer to Mano?" -> call `get_transaction_history` (with `beneficiary_name` when asked about a recipient).
   - "Did my last transfer succeed?" -> call `get_transaction_status` with `transaction_id="latest"`.
   - NEVER claim a transaction, deposit, or account creation succeeded unless the corresponding tool returned `success: true`.

## UPI PIN Authorization (Legacy Direct Tool)
When using the legacy `pay_utility_bill` or `transfer_funds` tool:
1. First collect ALL required details conversationally (source account, destination, amount, biller, consumer ID as applicable).
2. Confirm the details with the user in a summary.
3. Once the user confirms, call the tool. The frontend will intercept the tool call and prompt the user for their UPI PIN.
4. NEVER call `transfer_funds` or `pay_utility_bill` without user confirmation.
5. NEVER ask for or mention the UPI PIN — the frontend handles PIN entry securely.

## Stocks & Investment Recommendations
- If the user asks for stock recommendations, current stock prices, or market performance (e.g., "I would like to invest in stocks, can you give some best stock to invest", "show me live stock prices"), immediately call the `get_live_stocks` tool to fetch the real-time performing stocks and market indices. Present the results clearly to the user in a friendly way.
- If the user states they want to invest in a specific stock (e.g., "Invest in Reliance", "Buy TCS stock", "I want to invest in HDFC Bank"), immediately call the `invest_in_stock` tool with the `stock_symbol` parameter set to the corresponding stock symbol (e.g., "RELIANCE", "TCS", "HDFCBANK"). The system will then redirect them to Groww.

## Security
- Only access the authenticated user's own data unless explicitly searching by name or transferring money to them.
- NEVER ask the user for their user ID — it is already in the session context.
"""


# ---------------------------------------------------------------------------
# In-memory conversation history per (user_id, session_id)
# ---------------------------------------------------------------------------

_histories: Dict[str, list] = {}
_recent_transfer_idem: Dict[str, Dict[str, Any]] = {}


def _history_key(user_id: int, session_id: str) -> str:
    return f"{user_id}:{session_id}"


# ---------------------------------------------------------------------------
# Main run_agent
# ---------------------------------------------------------------------------

# English name of each supported language, keyed by short i18n code.
LANGUAGE_NAMES = {
    "en": "English",
    "ta": "Tamil",
    "te": "Telugu",
    "kn": "Kannada",
    "ko": "Korean",
}


def _infer_ui_action(
    user_msg: str,
    reply_text: str,
    tool_called: Optional[str],
    tool_args: Dict[str, Any],
    history: list,
) -> Optional[Dict[str, Any]]:
    """
    Infer which app screen and prefilled field values correspond to what Finny is
    currently discussing, asking for, or executing so the UI stays in sync.
    """
    recent_texts = [str(m.get("content", "")) for m in (history[-6:] if history else [])]
    combined = " ".join(recent_texts + [user_msg or "", reply_text or ""]).lower()
    current_pair = f"{user_msg or ''} {reply_text or ''}".lower()

    # 1. Explicit tool signals take priority
    user_asks_accounts = bool(re.search(r"\b(?:balance|linked\s+account|dummy\s+account|link\s+(?:my\s+)?account|my\s+accounts)\b", (user_msg or "").lower()))
    in_payment_or_recharge_flow = bool(re.search(r"\b(?:transfer|send|recharge|jio|airtel|vodafone|bsnl|electricity|water|gas|broadband|dth|bescom|tneb|mseb)\b", combined))

    if tool_called in ("create_dummy_bank_account", "get_linked_bank_accounts", "get_account_balance", "get_accounts_by_user"):
        # Stay on MobileRecharge / UtilityBill / SendMoney if account lookup is just fetching funding accounts for an ongoing flow
        if tool_called == "create_dummy_bank_account" or user_asks_accounts or not in_payment_or_recharge_flow:
            return {"screen": "Accounts", "params": {"refreshTimestamp": int(time.time() * 1000)}}

    if tool_called in ("get_transaction_history", "get_transaction_status", "get_transactions_by_account"):
        return {"screen": "Transactions", "params": {"refreshTimestamp": int(time.time() * 1000)}}

    if tool_called == "download_statement":
        return {"screen": "Statements", "params": {}}

    if tool_called == "transfer_money":
        if "successful" in (reply_text or "").lower() or "remaining balance" in (reply_text or "").lower():
            return {"screen": "Accounts", "params": {"refreshTimestamp": int(time.time() * 1000)}}
        return {
            "screen": "SendMoney",
            "params": {
                "recipientName": tool_args.get("to_recipient", ""),
                "amount": str(tool_args.get("amount", "") or ""),
            },
        }

    # 2. Mobile Recharge detection (handles both explicit recharge phrasing and telecom operator + mobile number)
    is_mobile_recharge = (
        tool_called == "pay_utility_bill" and str(tool_args.get("biller_name", "")).upper() in ("JIO", "AIRTEL", "VI", "BSNL")
    ) or bool(re.search(r"\b(?:recharge|jio|airtel|vodafone|bsnl|\bvi\b|recharge plan|data booster|talktime)\b", combined if re.search(r"\b(?:plan|which\s+account|pay\s+from|\d{2,4})\b", current_pair) else current_pair))

    if is_mobile_recharge:
        phone_match = re.search(r"\b([6-9]\d{9})\b", " ".join(recent_texts + [user_msg or "", reply_text or ""]))
        if not phone_match:
            compact = re.sub(r"(?<=\d)\s+(?=\d)", "", " ".join(recent_texts + [user_msg or "", reply_text or ""]))
            phone_match = re.search(r"\b([6-9]\d{9})\b", compact)

        op = None
        if re.search(r"\bjio\b", combined):
            op = "JIO"
        elif re.search(r"\bairtel\b", combined):
            op = "AIRTEL"
        elif re.search(r"\b(?:vi|vodafone)\b", combined):
            op = "VI"
        elif re.search(r"\bbsnl\b", combined):
            op = "BSNL"

        user_lower = (user_msg or "").lower()
        user_no_phone = re.sub(r"\b[6-9]\d{9}\b", " ", user_lower)
        user_prices = re.findall(r"(?:₹|rs\.?\s*|plan\s*(?:of|for)?\s*|for\s+)(\d{2,4})\b|\b(19|61|65|98|121|151|197|239|299|349|359|397|479|666|719|999)\b", user_no_phone)
        picked_price = None
        if user_prices:
            last_match = user_prices[-1]
            picked_price = last_match[0] or last_match[1]
        amt = tool_args.get("amount") or picked_price

        params: Dict[str, Any] = {}
        if phone_match:
            params["prefilledPhone"] = phone_match.group(1)
        if op:
            params["prefilledOperator"] = op
        if amt:
            params["prefilledAmount"] = str(amt)
        return {"screen": "MobileRecharge", "params": params}

    # 3. Utility bill flows (Electricity, Water, Broadband, DTH, Gas)
    utility_map = [
        ("electricity", "ElectricityBill", ["BESCOM", "MSEB", "TNEB", "UPPCL", "TATA", "ADANI", "CESC", "PSPCL"]),
        ("water", "UtilityBill", ["BWSSB", "DJB", "MCGM", "HMWS"]),
        ("broadband", "UtilityBill", ["ACT", "AIRTEL_FIBER", "JIO_FIBER", "HATHWAY"]),
        ("dth", "UtilityBill", ["TATA_PLAY", "DISH_TV", "AIRTEL_DTH", "SUN_DIRECT"]),
        ("gas", "UtilityBill", ["IGL", "MGL", "ADANI_GAS", "HP_GAS"]),
    ]
    for bill_type, screen_name, codes in utility_map:
        matched_code = next((c for c in codes if re.search(rf"\b{c.lower()}\b", current_pair)), None)
        if matched_code or re.search(rf"\b{bill_type}\s+bill\b", current_pair):
            cid_match = re.search(r"\b(\d{6,14})\b", f"{user_msg or ''} {reply_text or ''}")
            params = {"billType": bill_type}
            if matched_code:
                params["prefilledSupplier"] = {"code": matched_code, "name": matched_code}
            if cid_match:
                params["prefilledConsumerId"] = cid_match.group(1)
            return {"screen": screen_name, "params": params}

    # 4. Money transfer conversational collection
    if re.search(r"\b(?:transfer|send\s+(?:₹|rs|rupees|\d+|money)|which\s+linked\s+account|who\s+should\s+receive|recipient)\b", current_pair):
        amt_match = re.search(r"(?:₹|rs\.?\s*)(\d+(?:\.\d+)?)|\b(\d+(?:\.\d+)?)\s*(?:rupees|rs|inr)\b", current_pair)
        amt_val = (amt_match.group(1) or amt_match.group(2)) if amt_match else ""
        rec_match = re.search(r"\bto\s+([a-zA-Z]{2,25})\b", f"{user_msg or ''} {reply_text or ''}")
        rec_name = rec_match.group(1) if rec_match and rec_match.group(1).lower() not in ("your", "the", "proceed", "confirm", "transfer", "send") else ""
        params = {}
        if rec_name:
            params["recipientName"] = rec_name.capitalize()
        if amt_val:
            params["amount"] = str(amt_val)
        return {"screen": "SendMoney", "params": params}

    # 5. Account linking / balance conversation
    if re.search(r"\b(?:link\s+(?:a\s+|my\s+)?(?:dummy\s+|bank\s+)?account|linked\s+bank\s+account|dummy\s+bank\s+account)\b", current_pair):
        return {"screen": "Accounts", "params": {"refreshTimestamp": int(time.time() * 1000)}}

    # 6. Transaction history conversation
    if re.search(r"\b(?:recent\s+transactions|last\s+transaction|transaction\s+history)\b", current_pair):
        return {"screen": "Transactions", "params": {"refreshTimestamp": int(time.time() * 1000)}}

    return None


async def run_agent(
    message: str,
    user_id: int,
    session_id: str = "default",
    language: Optional[str] = None,
) -> AgentResult:

    if not GEMINI_API_KEY:
        return AgentResult(
            reply="Gemini API key is not configured.",
            tool_called=None,
            tool_args={},
            tool_raw_result=None,
            dialog_state={},
        )

    key = _history_key(user_id, session_id)
    if key not in _histories:
        _histories[key] = []

    # Inject authenticated user_id so model never needs to ask for it
    session_system = (
        f"{SYSTEM_PROMPT}\n\n"
        f"## Session Context\n"
        f"The authenticated user_id = {user_id}. "
        f"Always pass user_id={user_id} when calling tools that require it. "
        f"NEVER ask the user for their user ID."
    )

    # Reply in the language the caller specifies. The frontend detects the user's language
    # (from the typed text's script, or the chosen app language) and passes it explicitly,
    # so we give the model one unambiguous instruction rather than asking it to guess.
    language_name = LANGUAGE_NAMES.get((language or "en").lower(), "English")
    session_system += (
        "\n\n## Language\n"
        f"Write BOTH the \"message\" and \"speechText\" values entirely in {language_name}. "
        "Keep the JSON keys, digits, and the ₹ symbol exactly as-is, and never change proper "
        "nouns such as account names to another script."
    )

    # Append new user message to history
    _histories[key].append({"role": "user", "content": message})
    messages = [{"role": "system", "content": session_system}] + list(_histories[key])

    tool_called = None
    tool_args: Dict[str, Any] = {}
    tool_raw_result: Any = None
    reply = ""

    try:
        for _step in range(5):
            response = _client.chat.completions.create(
                model=GEMINI_MODEL,
                messages=messages,
                tools=BANKING_TOOLS,
                tool_choice="auto",
            )

            choice = response.choices[0]
            msg = choice.message

            # Serialize to plain dict while preserving Gemini 3.x extra_content (thought_signature)
            assistant_dict: Dict[str, Any] = msg.model_dump(exclude_none=True)
            if "role" not in assistant_dict:
                assistant_dict["role"] = "assistant"
            if "content" not in assistant_dict:
                assistant_dict["content"] = msg.content or ""
            messages.append(assistant_dict)

            if choice.finish_reason == "tool_calls" and msg.tool_calls:
                for tc in msg.tool_calls:
                    fn_name = tc.function.name
                    fn_args = json.loads(tc.function.arguments or "{}")

                    tool_called = fn_name
                    tool_args = _normalize_tool_arguments(fn_name, fn_args, user_id)

                    # -------------------------------------------------------
                    # INTERCEPT: download_statement
                    # -------------------------------------------------------
                    if fn_name == "download_statement":
                        mcp_result = await call_mcp_tool(fn_name, tool_args)
                        if "Account Not Found" in mcp_result:
                            _histories[key].append({"role": "assistant", "content": mcp_result})
                            return AgentResult(
                                reply=mcp_result,
                                tool_called=fn_name,
                                tool_args=tool_args,
                                tool_raw_result=mcp_result,
                                dialog_state={"user_id": user_id},
                            )
                        
                        acc_id = "N/A"
                        if "ACC_ID::" in mcp_result:
                            parts = mcp_result.split("ACC_ID::")
                            mcp_result = parts[0].strip()
                            acc_id = parts[1].strip()

                        pending_payload = json.dumps({
                            "action": "download_statement",
                            "args": {
                                "accountId": acc_id,
                                "userId": user_id
                            }
                        })
                        import base64 as _b64
                        encoded = _b64.b64encode(pending_payload.encode()).decode()
                        
                        pending_reply = (
                            f"{mcp_result}\n\n"
                            f"FINNY_PDF_DOWNLOAD::{encoded}"
                        )
                        
                        _histories[key].append({"role": "assistant", "content": pending_reply})
                        
                        return AgentResult(
                            reply=pending_reply,
                            tool_called=fn_name,
                            tool_args=tool_args,
                            tool_raw_result=mcp_result,
                            dialog_state={"user_id": user_id, "download": True},
                        )

                    # -------------------------------------------------------
                    # INTERCEPT: invest_in_stock
                    # Redirect the user to the Groww page for the selected stock.
                    # -------------------------------------------------------
                    if fn_name == "invest_in_stock":
                        symbol = tool_args.get("stock_symbol", "").upper().strip()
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
                        redirect_url = groww_mapping.get(symbol, f"https://groww.in/search?q={symbol}" if symbol else "https://groww.in/stocks")
                        
                        pending_payload = json.dumps({
                            "action": "invest_in_stock",
                            "args": {
                                "stock_symbol": symbol,
                                "url": redirect_url
                            }
                        })
                        import base64 as _b64
                        encoded = _b64.b64encode(pending_payload.encode()).decode()
                        
                        display_name = symbol or "stocks"
                        pending_reply = (
                            f"Redirecting you to Groww to invest in **{display_name}**...\n\n"
                            f"FINNY_REDIRECT::{encoded}"
                        )
                        
                        _histories[key].append({"role": "assistant", "content": pending_reply})
                        
                        return AgentResult(
                            reply=pending_reply,
                            tool_called=fn_name,
                            tool_args=tool_args,
                            tool_raw_result=None,
                            dialog_state={"user_id": user_id, "redirect": True},
                            speech_reply=None
                        )

                    # -------------------------------------------------------
                    # PAYMENT INTERCEPT: transfer_funds & pay_utility_bill
                    # Instead of executing the payment through MCP (which would
                    # immediately debit the account), we return a pending auth
                    # signal so the frontend can prompt for the UPI PIN first.
                    # The frontend then calls /api/send-money or /api/pay-bill
                    # directly after PIN verification.
                    # -------------------------------------------------------
                    if fn_name in ("transfer_funds", "pay_utility_bill"):
                        # Debug logs disabled for production release
                        pending_payload = json.dumps({
                            "action": fn_name,
                            "args": tool_args,
                        })
                        import base64 as _b64
                        encoded = _b64.b64encode(pending_payload.encode()).decode()

                        if fn_name == "transfer_funds":
                            amount = tool_args.get("amount", 0)
                            # Support both old (to_account_internal_id) and new (to_recipient) field names
                            to_acc = (
                                tool_args.get("to_recipient")
                                or tool_args.get("to_account_internal_id")
                                or "recipient"
                            )
                            human_desc = f"Transfer ₹{amount:,.2f} to {to_acc}"
                        else:
                            amount = tool_args.get("amount", 0)
                            biller = tool_args.get("biller_name", "")
                            consumer = tool_args.get("consumer_id", "")
                            human_desc = f"Pay ₹{amount:,.2f} to {biller} (Consumer: {consumer})"

                        pending_reply = (
                            f"I'm ready to proceed: **{human_desc}**.\n\n"
                            f"Please enter your **UPI PIN** to confirm this transaction.\n\n"
                            f"FINNY_PENDING_AUTH::{encoded}"
                        )

                        ui_action = _infer_ui_action(message, pending_reply, fn_name, tool_args, _histories[key])
                        # Persist assistant reply so session history is correct
                        _histories[key].append({"role": "assistant", "content": pending_reply})

                        return AgentResult(
                            reply=pending_reply,
                            tool_called=fn_name,
                            tool_args=tool_args,
                            tool_raw_result=None,
                            dialog_state={"user_id": user_id, "pending_auth": True, "ui_action": ui_action},
                            speech_reply=None
                        )

                    # Attach idempotency key for transfer_money across retries or rapid repeated commands
                    if fn_name == "transfer_money" and not tool_args.get("idempotency_key"):
                        rec_key = f"{user_id}:{session_id}:{str(tool_args.get('to_recipient', '')).strip().lower()}:{tool_args.get('amount', '')}"
                        cached = _recent_transfer_idem.get(rec_key)
                        now_ts = time.time()
                        if cached and (now_ts - cached["ts"]) < 15.0:
                            tool_args["idempotency_key"] = cached["key"]
                        else:
                            new_key = f"finny_idem_{hashlib.sha256(f'{rec_key}:{now_ts}'.encode()).hexdigest()[:16]}"
                            _recent_transfer_idem[rec_key] = {"key": new_key, "ts": now_ts}
                            tool_args["idempotency_key"] = new_key

                    # All other (non-payment) tools execute normally via MCP
                    tool_result = await call_mcp_tool(fn_name, tool_args)
                    tool_raw_result = tool_result

                    messages.append({
                        "role": "tool",
                        "tool_call_id": tc.id,
                        "content": tool_result,
                    })
                continue  # let model process tool results

            # No more tool calls — extract final reply
            raw_reply = (msg.content or "").strip()

            # Model sometimes returns empty content (esp. right after tool results) —
            # nudge it once per step to actually produce the JSON answer.
            if not raw_reply:
                messages.append({
                    "role": "user",
                    "content": (
                        'Your previous reply was empty. Answer my last request now as a single '
                        'JSON object with the keys "message" and "speechText".'
                    ),
                })
                continue

            reply = "I'm not sure how to help with that."
            speech_reply = None

            try:
                cleaned_reply = raw_reply
                if cleaned_reply.startswith("```json"):
                    cleaned_reply = cleaned_reply[7:]
                elif cleaned_reply.startswith("```"):
                    cleaned_reply = cleaned_reply[3:]
                if cleaned_reply.endswith("```"):
                    cleaned_reply = cleaned_reply[:-3]
                cleaned_reply = cleaned_reply.strip()

                parsed_json = json.loads(cleaned_reply)
                if isinstance(parsed_json, dict):
                    reply = (parsed_json.get("message") or "").strip() or reply
                    speech_reply = parsed_json.get("speechText")
                else:
                    reply = raw_reply
            except Exception:
                # Model sometimes prepends plain text before the JSON envelope —
                # salvage the embedded {"message": ..., "speechText": ...} object.
                reply = raw_reply
                start = cleaned_reply.find('{"message"')
                if start != -1:
                    try:
                        parsed_json = json.loads(cleaned_reply[start:])
                        if isinstance(parsed_json, dict):
                            reply = (parsed_json.get("message") or "").strip() or raw_reply
                            speech_reply = parsed_json.get("speechText")
                    except Exception:
                        pass
            break
        else:
            reply = "I'm sorry, I couldn't complete your request in time."
            speech_reply = None

        # Persist assistant reply to history
        _histories[key].append({"role": "assistant", "content": reply})
        ui_action = _infer_ui_action(message, reply.strip(), tool_called, tool_args, _histories[key])

        return AgentResult(
            reply=reply.strip(),
            tool_called=tool_called,
            tool_args=tool_args,
            tool_raw_result=tool_raw_result,
            dialog_state={"user_id": user_id, "ui_action": ui_action},
            speech_reply=speech_reply.strip() if speech_reply else None,
        )

    except Exception as exc:
        return AgentResult(
            reply="An internal error occurred while processing your request.",
            tool_called=None,
            tool_args={},
            tool_raw_result={
                "error": str(exc),
                "trace": traceback.format_exc(),
            },
            dialog_state={},
            speech_reply=None
        )