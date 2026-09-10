"""Configuration for the Banking Agent (Gemini + MCP tools)."""

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

# Load .env from project root (adk/.env)
load_dotenv(override=True)

_ADK_DIR = Path(__file__).resolve().parent
_REPO_ROOT = _ADK_DIR.parent
# banking_mcp.py moved to adk/ (commit 56988fe); older branches keep it under backend/src/MCP
_DEFAULT_MCP_SCRIPT = _ADK_DIR / "banking_mcp.py"
_LEGACY_MCP_SCRIPT = _REPO_ROOT / "backend" / "src" / "MCP" / "banking_mcp.py"


def _resolve_mcp_script() -> str:
    """Use MCP_SERVER_SCRIPT from env only if that file exists (avoids broken copy-paste paths)."""
    raw = (os.getenv("MCP_SERVER_SCRIPT") or "").strip()
    if raw and Path(raw).is_file():
        return str(Path(raw).resolve())
    for candidate in (_DEFAULT_MCP_SCRIPT, _LEGACY_MCP_SCRIPT):
        if candidate.is_file():
            return str(candidate.resolve())
    # Prefer repo layout even if missing, so error messages show the expected path
    return str(_DEFAULT_MCP_SCRIPT.resolve())


def _resolve_python_path() -> str:
    """Use PYTHON_PATH from env only if that executable exists; otherwise same venv as the ADK server."""
    raw = (os.getenv("PYTHON_PATH") or "").strip()
    if raw and Path(raw).is_file():
        return raw
    return sys.executable


# Base URL of the Node.js backend (used only for health/chat routing)
BACKEND_BASE_URL = os.getenv("BACKEND_BASE_URL", "http://localhost:3000")

# Gemini API Key
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# Gemini Model
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")

# MCP server path — banking_mcp.py (Cosmos tools). Needs backend/.env with AZURE_COSMOS_*.
MCP_SERVER_SCRIPT = _resolve_mcp_script()

# Python interpreter for the MCP subprocess (needs packages from backend or global install)
PYTHON_PATH = _resolve_python_path()

# MCP client timeouts (seconds). A tools/call with no reply within MCP_CALL_TIMEOUT_SEC
# marks the subprocess as wedged: it is killed, respawned, and the call retried once.
# Healthy Cosmos tool calls take 0.05-0.5s, so 15s is generous. Cold start (imports from
# the venv, ~20s warm on a OneDrive-hosted venv) is bounded separately by MCP_INIT_TIMEOUT_SEC.
def _env_float(name: str, default: float) -> float:
    raw = (os.getenv(name) or "").strip()
    try:
        return float(raw) if raw else default
    except ValueError:
        return default


MCP_CALL_TIMEOUT_SEC = _env_float("MCP_CALL_TIMEOUT_SEC", 15.0)
MCP_INIT_TIMEOUT_SEC = _env_float("MCP_INIT_TIMEOUT_SEC", 60.0)

# ADK Agent configuration
AGENT_NAME = "Finny"
AGENT_DESCRIPTION = (
    "A helpful banking assistant that can check balances, "
    "show transactions, and answer account questions."
)

# last updated: 2026-05-06 (TestDB/testdata connection)
# updated: 05/06/2026 11:37:30
