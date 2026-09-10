# MCP Banking Agent Integration Guide

This document explains how the MCP (Model Context Protocol) tools are now properly connected to the chatbot.

## Architecture Overview

```
Frontend (React Native)
    ↓
Backend Node.js (port 3000)
    ├─→ Chat Endpoint: POST /api/chat
    │   ↓
    └─→ ADK Service (FastAPI, port 8000)
        ├─→ Uses MCP Integration
        │   ↓
        └─→ MCP Server (subprocess)
            └─→ Cosmos DB Banking Tools
```

## What's Connected

### 1. **MCP Banking Tools** (`backend/src/MCP/banking_mcp.py`)
The MCP server provides these tools:
- `get_user(user_id)` - Get user information
- `find_user_by_name(name)` - Search users by name
- `get_accounts_by_user(user_id)` - Get all accounts
- `get_transactions_by_account(account_id)` - Get transactions

### 2. **ADK Agent Integration** (`adk/mcp_integration.py`)
Bridges MCP tools with Google ADK:
- Starts MCP server as subprocess on agent initialization
- Wraps MCP tools with ADK-compatible adapters
- Handles tool invocation and response parsing

### 3. **Updated Agent** (`adk/agent.py`)
Now uses MCP tools instead of local tools.py:
- Imports `mcp_integration` instead of `tools`
- Creates banking tools from MCP wrappers
- Initializes MCP server on startup

## Setup Instructions

### Prerequisites
```bash
# Backend requirements
cd backend
npm install

# ADK requirements (updated with MCP dependencies)
cd ../adk
pip install -r requirements.txt
```

### Environment Variables

Create `.env` file in the `adk/` directory:
```
BACKEND_BASE_URL=http://localhost:3000
GOOGLE_API_KEY=your_google_api_key_here
GEMINI_MODEL=gemini-2.0-flash
AZURE_COSMOS_ENDPOINT=your_cosmos_endpoint
AZURE_COSMOS_KEY=your_cosmos_key
```

Create `.env` file in the `backend/src/MCP/` directory:
```
AZURE_COSMOS_ENDPOINT=your_cosmos_endpoint
AZURE_COSMOS_KEY=your_cosmos_key
```

### Running the Services

#### Option 1: Manual Startup (Development)

**Terminal 1 - Backend Node.js Server:**
```bash
cd backend
npm run dev        # Runs on port 3000
```

**Terminal 2 - ADK Service:**
```bash
cd adk
python -m uvicorn main:app --reload --port 8000
```

The MCP server will automatically start as a subprocess when ADK initializes.

#### Option 2: Docker Compose (Production)

Create `docker-compose.yml` in the project root:

```yaml
version: '3.8'

services:
  backend:
    build: ./backend
    ports:
      - "3000:3000"
    environment:
      - BACKEND_BASE_URL=http://localhost:3000
    depends_on:
      - adk
    networks:
      - banking

  adk:
    build: ./adk
    ports:
      - "8000:8000"
    environment:
      - BACKEND_BASE_URL=http://backend:3000
      - GOOGLE_API_KEY=${GOOGLE_API_KEY}
      - AZURE_COSMOS_ENDPOINT=${AZURE_COSMOS_ENDPOINT}
      - AZURE_COSMOS_KEY=${AZURE_COSMOS_KEY}
    depends_on:
      - cosmos  # If running locally
    networks:
      - banking

networks:
  banking:
    driver: bridge
```

Run with:
```bash
docker-compose up
```

### Testing the Integration

#### Test MCP Tools Directly
```bash
# Start the MCP server manually
cd backend/src/MCP
python banking_mcp.py

# Test tool calls via stdin (MCP protocol)
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | python banking_mcp.py
```

#### Test Chat Endpoint
```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -H "x-demo-user: 1" \
  -d '{
    "message": "What accounts do I have?"
  }'
```

#### Test ADK Directly
```bash
curl -X POST http://localhost:8000/adk/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Show me my transactions",
    "user_id": 1
  }'
```

## Data Flow Example

**User asks:** "What's my account balance?"

1. Frontend sends message to Backend: `POST /api/chat`
2. Backend forwards to ADK: `POST /adk/chat`
3. ADK Agent (with Gemini LLM):
   - Analyzes the message
   - Decides to call `get_user_accounts` tool
   - Calls MCP-wrapped tool via `mcp_integration`
4. MCP Integration:
   - Spawns/communicates with MCP server subprocess
   - MCP server queries Cosmos DB
   - Returns user's accounts
5. ADK Agent:
   - Formats response naturally
   - Sends back to backend
6. Backend returns to frontend for display

## Troubleshooting

### MCP Server Not Starting
```bash
# Check if Python can run the MCP server
python backend/src/MCP/banking_mcp.py

# If Cosmos DB credentials missing:
# Verify .env files in:
# - backend/src/MCP/.env
# - adk/.env
```

### Tool Not Found Errors
```bash
# Ensure all tools in banking_mcp.py are exported
# and wrapped in mcp_integration.py
python -c "import sys; sys.path.insert(0, 'adk'); import mcp_integration"
```

### Connection Issues
```bash
# Verify services are running
curl http://localhost:3000/health
curl http://localhost:8000/health

# Check ports are available
netstat -ano | grep 3000
netstat -ano | grep 8000
```

## Key Files Modified

- **New:** `adk/mcp_integration.py` - MCP-to-ADK bridge
- **Modified:** `adk/agent.py` - Uses MCP tools instead of tools.py
- **Modified:** `adk/requirements.txt` - Added fastmcp and azure-cosmos
- **Existing:** `backend/src/MCP/banking_mcp.py` - Core MCP tools

## Next Steps

1. ✅ Install dependencies: `pip install -r adk/requirements.txt`
2. ✅ Set up environment variables
3. ✅ Start backend: `npm run dev`
4. ✅ Start ADK: `python -m uvicorn adk/main:app --reload`
5. ✅ Test via chat endpoint

The chatbot can now use all MCP banking tools!
