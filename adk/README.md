# Banking ADK Agent (Google ADK)

This is a banking agent built with the **actual Google ADK framework** (`google-adk`), not a custom implementation.

## Architecture

```
Mobile App (Expo)
    ↓
Node.js Backend (REST API)
    ↓
Python ADK Service (Google ADK LlmAgent)
    ↓
Backend CRUD Endpoints
    ↓
Mock Database (SQLite/JSON)
```

## What is Google ADK?

Google ADK (Agent Development Kit) is an open-source Python framework for building AI agents with:
- **LlmAgent**: LLM-powered agents with automatic tool calling
- **Tool ecosystem**: Easy function-to-tool conversion
- **Session management**: Built-in conversation state handling
- **Multi-agent support**: Compose agents into hierarchies
- **Production-ready**: Deploy to Cloud Run, GKE, or Vertex AI

## Features

✅ Uses `google.adk.agents.LlmAgent` for agent orchestration  
✅ Automatic tool discovery from Python functions  
✅ Built-in session and state management  
✅ Natural language understanding via Gemini  
✅ Tool calling for banking operations  
✅ FastAPI service for HTTP integration  

## Setup

### 1. Install Dependencies

```bash
cd adk
pip install -r requirements.txt
```

### 2. Configure Environment

Copy `.env.example` to `.env` and set your Google API key:

```bash
cp .env.example .env
```

Edit `.env`:
```
GOOGLE_API_KEY=your_actual_api_key_here
BACKEND_BASE_URL=http://localhost:3000
```

Get your Google API key from: https://aistudio.google.com/app/apikey

### 3. Run the Service

```bash
uvicorn main:app --reload --port 8000
```

The ADK service will be available at: http://localhost:8000

## Banking Tools

The agent has access to these tools (automatically discovered from `tools.py`):

1. **list_accounts** - List all user accounts
2. **get_account_balance** - Get balance for a specific account
3. **get_recent_transactions** - Show recent transactions
4. **transfer_between_accounts** - Transfer money between accounts

All tools call the Node.js backend's CRUD endpoints - they never touch the database directly.

## API Endpoints

### POST /adk/chat

Main endpoint for agent interaction.

**Request:**
```json
{
  "message": "What's my balance?",
  "user_id": 1,
  "session_id": "optional-session-id"
}
```

**Response:**
```json
{
  "reply": "Your Checking Account has a balance of ₹25,000.00",
  "state": {
    "tool_called": "get_account_balance",
    "tool_args": {"account_id": 101, "user_id": 1},
    "tool_raw_result": {...},
    "dialog_state": {...}
  }
}
```

### GET /health

Health check endpoint.

## How It Works

1. **User sends message** via mobile app
2. **Backend forwards** to ADK service: `POST /adk/chat`
3. **ADK LlmAgent** processes the message:
   - Understands intent using Gemini
   - Selects appropriate tool(s)
   - Calls tools with correct parameters
4. **Tools call backend** CRUD endpoints
5. **Agent generates** natural language response
6. **Response flows back** to mobile app

## Key Differences from Custom Implementation

| Feature | Custom (old) | Google ADK (new) |
|---------|-------------|------------------|
| Framework | Manual implementation | `google-adk` package |
| Agent | Custom logic | `LlmAgent` |
| Tools | Manual dispatch | Automatic discovery |
| State | Manual tracking | `InMemorySessionService` |
| Tool calling | Manual JSON parsing | Built-in orchestration |
| Multi-turn | Custom history | Session management |

## Development

### Project Structure

```
adk/
├── agent.py          # ADK LlmAgent configuration
├── tools.py          # Banking tools (ADK Tool format)
├── main.py           # FastAPI service
├── config.py         # Configuration
├── requirements.txt  # Dependencies
├── .env             # Environment variables (not in git)
└── README.md        # This file
```

### Adding New Tools

To add a new banking tool:

1. Add an async function to `tools.py` with clear docstring and type hints
2. Add it to the `banking_tools` list in `agent.py`
3. The ADK framework will automatically make it available to the agent

Example:
```python
async def get_account_statement(
    account_id: int,
    user_id: int,
    start_date: str,
    end_date: str
) -> Dict[str, Any]:
    """
    Get account statement for a date range.
    
    Args:
        account_id: Account to get statement for
        user_id: User who owns the account
        start_date: Start date (YYYY-MM-DD)
        end_date: End date (YYYY-MM-DD)
    
    Returns:
        Statement with transactions and summary
    """
    # Implementation...
```

## Deployment

The ADK agent can be deployed to:
- **Cloud Run** - Serverless containers
- **GKE** - Kubernetes clusters  
- **Vertex AI Agent Engine** - Managed agent hosting
- **Any Docker platform** - Standard containerization

See Google ADK documentation for deployment guides.

## Resources

- [Google ADK GitHub](https://github.com/google/adk-python)
- [Google ADK Documentation](https://google.github.io/adk-docs/)
- [Gemini API](https://ai.google.dev/gemini-api/docs)

## License

This project uses Google ADK, which is open-source under Apache 2.0 license.
