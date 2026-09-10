"""
FastAPI service for Google ADK Banking Agent.

This service exposes the ADK agent via HTTP endpoints that the Node.js backend
can call. It uses the actual Google ADK framework for agent orchestration.
"""

import asyncio
import logging
import sys
from contextlib import asynccontextmanager

# Windows: SelectorEventLoop does not implement subprocess support; MCP stdio uses
# asyncio.create_subprocess_exec in agent.py. Proactor is the default on 3.8+ but
# some runners still pick Selector — force Proactor before any event loop exists.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

from typing import Any, Dict, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from agent import run_agent, warm_up_mcp, shutdown_mcp, mcp_status

# Make the agent's own log lines (MCP spawn / wedge / respawn) visible in the
# uvicorn terminal. Uvicorn only configures its own loggers, not ours.
_finny_log = logging.getLogger("finny")
if not _finny_log.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)s:     [%(name)s] %(message)s"))
    _finny_log.addHandler(_handler)
    _finny_log.setLevel(logging.INFO)
    _finny_log.propagate = False


class ChatRequest(BaseModel):
    """Request model for chat endpoint."""
    message: str
    user_id: int
    session_id: Optional[str] = None
    # Short i18n language code (en/ta/te/kn/ko). The agent replies in this language.
    language: Optional[str] = None


class ChatResponse(BaseModel):
    """Response model for chat endpoint."""
    reply: str
    speech_reply: Optional[str] = None
    state: Dict[str, Any]


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Pre-warm the MCP tool subprocess so the first chat does not pay its cold
    # start (~20s of imports). Runs in the background; a chat arriving mid-warm-up
    # queues behind it on the single MCP worker instead of spawning a second copy.
    app.state.mcp_warmup = asyncio.create_task(warm_up_mcp())
    try:
        yield
    finally:
        shutdown_mcp()


app = FastAPI(
    title="Banking ADK Service (Google ADK)",
    description=(
        "FastAPI service that hosts a Google ADK-powered banking agent. "
        "The agent uses LlmAgent for natural language understanding and tool calling. "
        "It never touches the database directly; it calls the Node backend's HTTP endpoints."
    ),
    version="2.0.0",
    lifespan=lifespan,
)


@app.get("/health")
async def health() -> Dict[str, Any]:
    """Health check endpoint — includes MCP subprocess state (running, pid, wedge/respawn counts)."""
    return {"status": "ok", "framework": "google-adk", "mcp": mcp_status()}


@app.post("/adk/chat", response_model=ChatResponse)
async def adk_chat(req: ChatRequest) -> ChatResponse:
    """
    Main chat endpoint for the ADK agent.

    Flow:
    1. Node backend receives user message from mobile app
    2. Backend forwards to this endpoint: POST /adk/chat
    3. ADK agent processes message using LlmAgent
    4. Agent calls banking tools (which call backend CRUD endpoints)
    5. Agent generates natural language response
    6. Response returned to backend, then to mobile app

    Args:
        req: ChatRequest with message, user_id, and optional session_id

    Returns:
        ChatResponse with agent's reply and state information
    """
    try:
        # Use session_id if provided, otherwise use user_id as session key
        session_id = req.session_id or f"user_{req.user_id}"

        # Run the ADK agent
        result = await run_agent(
            message=req.message,
            user_id=req.user_id,
            session_id=session_id,
            language=req.language,
        )

        return ChatResponse(
            reply=result.reply,
            speech_reply=result.speech_reply,
            state={
                "tool_called": result.tool_called,
                "tool_args": result.tool_args,
                "tool_raw_result": result.tool_raw_result,
                "dialog_state": result.dialog_state,
            },
        )

    except Exception as exc:
        # Never let agent failures bubble to a 500
        # Return a safe payload so callers can display a helpful message
        return ChatResponse(
            reply=(
                "I ran into an internal error while processing your request. "
                "Please try again in a moment."
            ),
            state={
                "tool_called": None,
                "tool_args": {},
                "tool_raw_result": {"error": str(exc)},
                "dialog_state": {},
            },
        )


@app.get("/")
async def root() -> Dict[str, Any]:
    """Root endpoint with service information."""
    return {
        "service": "Banking ADK Agent",
        "framework": "Google ADK (google-adk)",
        "version": "2.0.0",
        "endpoints": {
            "health": "GET /health",
            "chat": "POST /adk/chat",
        },
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
