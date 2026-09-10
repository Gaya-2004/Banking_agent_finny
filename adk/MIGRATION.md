# Migration from Custom to Google ADK

This document explains the migration from the custom agent implementation to the actual Google ADK framework.

## What Changed?

### Before (Custom Implementation)

The previous implementation (`Custom-adk/`) was a **custom-built agent** that:
- Used `google.generativeai` directly for LLM calls
- Manually parsed JSON responses to determine tool calls
- Implemented custom session and state management
- Required manual prompt engineering for tool selection
- Had ~810 lines of custom agent logic

### After (Google ADK)

The new implementation (`adk/`) uses the **official Google ADK framework**:
- Uses `google.adk.Agent` for agent orchestration
- Automatic tool discovery from Python functions
- Built-in session management via `Runner`
- Framework handles tool calling and state
- Reduced to ~150 lines of configuration code

## Key Benefits

### 1. Less Code, More Features
- **810 lines → 150 lines** (80% reduction)
- Framework handles complexity
- Focus on business logic, not infrastructure

### 2. Automatic Tool Calling
```python
# Before: Manual JSON parsing and dispatch
action = json.loads(llm_response)
if action.get("action") == "balance":
    account_id = action.get("account_id")
    result = await banking_tools.get_account_balance(...)
    
# After: Automatic via ADK
agent = Agent(
    model="gemini-2.0-flash",
    tools=[FunctionTool(func=get_account_balance)]
)
```

### 3. Better Session Management
```python
# Before: Manual session tracking
_SESSIONS: Dict[Tuple[int, str], _Session] = {}
session = _SESSIONS.get(key) or _Session()

# After: Built-in via Runner
runner = Runner(agent=agent)
result = await runner.run(session_id=session_id, ...)
```

### 4. Production-Ready Features
- **Tracing & Monitoring**: Built-in OpenTelemetry support
- **Multi-Agent**: Compose agents into hierarchies
- **Tool Ecosystem**: Pre-built tools for common tasks
- **Deployment**: Ready for Cloud Run, GKE, Vertex AI

## Architecture Comparison

### Custom Implementation
```
User Message
    ↓
FastAPI Endpoint
    ↓
Custom Agent Logic (810 lines)
    ├─ Manual prompt building
    ├─ LLM call (google.generativeai)
    ├─ JSON parsing
    ├─ Tool dispatch (if/elif chain)
    ├─ Manual state management
    └─ Response generation
    ↓
Banking Tools (HTTP calls to backend)
    ↓
Response
```

### Google ADK Implementation
```
User Message
    ↓
FastAPI Endpoint
    ↓
ADK Runner
    ├─ Agent (configuration)
    ├─ Automatic tool selection
    ├─ Built-in state management
    └─ Session handling
    ↓
FunctionTools (auto-discovered)
    ↓
Banking Tools (HTTP calls to backend)
    ↓
Response
```

## File Structure Comparison

### Custom-adk/ (Old)
```
Custom-adk/
├── agent.py          # 810 lines of custom logic
├── main.py           # 107 lines
├── config.py         # 20 lines
└── tools/
    └── banking_tools.py  # 109 lines
```

### adk/ (New)
```
adk/
├── agent.py          # 150 lines (ADK configuration)
├── main.py           # 100 lines (FastAPI service)
├── config.py         # 20 lines
├── tools.py          # 120 lines (ADK FunctionTools)
├── start.py          # Startup script
├── test_agent.py     # Test suite
├── requirements.txt  # Dependencies
└── README.md         # Documentation
```

## Code Examples

### Tool Definition

**Before (Custom):**
```python
async def get_account_balance(*, account_id: int, user_id: int):
    headers = await _with_demo_user_header(user_id)
    url = f"{BACKEND_BASE_URL}/api/accounts/{account_id}"
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        return resp.json()

# Then manually dispatch in 50+ line if/elif chain
if action.get("action") == "balance":
    account_id = action.get("account_id")
    if not account_id:
        # Ask for clarification...
    try:
        result = await banking_tools.get_account_balance(...)
        # Format response...
```

**After (Google ADK):**
```python
async def get_account_balance(account_id: int, user_id: int) -> Dict[str, Any]:
    """
    Get the balance and details for a specific bank account.
    
    Args:
        account_id: The ID of the account to check
        user_id: The ID of the user who owns the account
        
    Returns:
        Dictionary with account details including balance
    """
    headers = _get_demo_user_header(user_id)
    url = f"{BACKEND_BASE_URL}/api/accounts/{account_id}"
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        return resp.json()

# ADK automatically discovers and calls this tool!
banking_tools = [FunctionTool(func=get_account_balance)]
```

### Agent Creation

**Before (Custom):**
```python
async def run_agent(message, user_id, history, dialog_state):
    # 500+ lines of custom logic
    prompt = _build_prompt(message, history)
    model = genai.GenerativeModel(GEMINI_MODEL, ...)
    resp = model.generate_content(prompt)
    action = json.loads(resp.text)
    
    # Giant if/elif chain for tool dispatch
    if action.get("action") == "list_accounts":
        # ...
    elif action.get("action") == "balance":
        # ...
    # ... 400 more lines
```

**After (Google ADK):**
```python
def create_banking_agent() -> Agent:
    agent = Agent(
        model=GEMINI_MODEL,
        name="Finny",
        description="Banking assistant",
        instruction="You are a helpful banking assistant...",
        tools=banking_tools,
    )
    return agent

async def run_agent(message, user_id, session_id):
    agent = create_banking_agent()
    runner = Runner(agent=agent)
    result = await runner.run(
        session_id=session_id,
        user_message=message,
        context={"user_id": user_id}
    )
    return result
```

## Performance & Reliability

| Metric | Custom | Google ADK |
|--------|--------|------------|
| Lines of Code | 810 | 150 |
| Tool Dispatch | Manual if/elif | Automatic |
| State Management | Custom dict | Built-in |
| Error Handling | Manual try/catch | Framework-level |
| Observability | None | OpenTelemetry |
| Testing | Manual | Framework support |
| Deployment | Custom | Cloud-native |

## Migration Checklist

- [x] Install `google-adk` package
- [x] Convert tools to `FunctionTool` format
- [x] Create `Agent` with configuration
- [x] Replace custom logic with `Runner`
- [x] Update FastAPI endpoints
- [x] Test basic functionality
- [ ] Test with backend integration
- [ ] Deploy to production

## Next Steps

1. **Test the Integration**
   ```bash
   cd adk
   python test_agent.py
   ```

2. **Start the Service**
   ```bash
   python start.py
   ```

3. **Verify Backend Connection**
   - Ensure Node.js backend is running
   - Test the `/adk/chat` endpoint

4. **Deploy**
   - Follow Google ADK deployment guides
   - Deploy to Cloud Run or GKE

## Resources

- [Google ADK Documentation](https://google.github.io/adk-docs/)
- [Google ADK GitHub](https://github.com/google/adk-python)
- [ADK Quickstart](https://google.github.io/adk-docs/get-started/python/)

