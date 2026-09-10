from typing import Any, Dict, Optional, Tuple

from dataclasses import dataclass, field

from fastapi import FastAPI
from pydantic import BaseModel

from agent import run_agent


class ChatRequest(BaseModel):
  message: str
  user_id: int
  # Optional client-provided session id (web/localStorage or mobile install id).
  # If omitted, we fall back to a per-user session.
  session_id: Optional[str] = None


class ChatResponse(BaseModel):
  reply: str
  state: Dict[str, Any]

@dataclass
class _Session:
  # A small rolling transcript so we can resolve follow-ups like "both" or "yes that one".
  history: list[dict[str, str]] = field(default_factory=list)  # [{role, text}]
  # Minimal dialog state (kept intentionally tiny and deterministic).
  dialog: Dict[str, Any] = field(default_factory=dict)


_SESSIONS: Dict[Tuple[int, str], _Session] = {}


app = FastAPI(
  title="Banking ADK Service",
  description=(
    "FastAPI service that hosts an ADK-style agent. "
    "The agent never touches the database directly; "
    "it calls the Node backend's HTTP endpoints via tools."
  ),
)


@app.get("/health")
async def health() -> Dict[str, str]:
  return {"status": "ok"}


@app.post("/adk/chat", response_model=ChatResponse)
async def adk_chat(req: ChatRequest) -> ChatResponse:
  """
  Main entrypoint used by the Node backend's /api/chat endpoint.

  Flow:
  - Backend → POST /adk/chat with { message, user_id }
  - Agent parses intent and calls banking tools
  - Tools call backend CRUD endpoints (/api/accounts, /api/transactions, /api/transfer)
  - Agent builds a natural-language reply and returns it with some structured state
  """
  try:
    key = (req.user_id, req.session_id or "default")
    session = _SESSIONS.get(key) or _Session()

    # Append user turn
    session.history.append({"role": "user", "text": req.message})
    # Keep the transcript bounded
    session.history = session.history[-20:]

    result = await run_agent(
      message=req.message,
      user_id=req.user_id,
      history=session.history,
      dialog_state=session.dialog,
    )

    # Update dialog state and store assistant turn
    session.dialog = result.dialog_state
    session.history.append({"role": "assistant", "text": result.reply})
    session.history = session.history[-20:]
    _SESSIONS[key] = session
  except Exception as exc:
    # Never let agent failures bubble to a 500; return a safe payload so callers
    # (backend/frontend) can display a helpful message.
    return ChatResponse(
      reply=(
        "I ran into an internal error while processing your request. "
        "Please try again in a moment."
      ),
      state={
        "tool_called": None,
        "tool_args": {},
        "tool_raw_result": {"error": str(exc)},
      },
    )

  return ChatResponse(
    reply=result.reply,
    state={
      "tool_called": result.tool_called,
      "tool_args": result.tool_args,
      "tool_raw_result": result.tool_raw_result,
      "dialog_state": result.dialog_state,
    },
  )


