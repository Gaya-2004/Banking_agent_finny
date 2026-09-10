# Google ADK Banking Agent - Setup Guide

Complete guide to set up and run the Google ADK-powered banking agent.

## Prerequisites

- Python 3.11+ installed
- Node.js backend running (see backend/ folder)
- Google API key from Google AI Studio

## Step 1: Install Dependencies

```bash
cd adk
pip install -r requirements.txt
```

This installs:
- `google-adk` - The ADK framework
- `google-generativeai` - Gemini API client
- `fastapi` - Web framework
- `uvicorn` - ASGI server
- `httpx` - HTTP client for backend calls
- Other dependencies

## Step 2: Configure Environment

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and add your Google API key:
   ```env
   GOOGLE_API_KEY=your_actual_api_key_here
   GEMINI_MODEL=gemini-2.0-flash
   BACKEND_BASE_URL=http://localhost:3000
   ```

3. Get your Google API key:
   - Visit: https://aistudio.google.com/app/apikey
   - Create a new API key
   - Copy and paste into `.env`

## Step 3: Start the Backend

The ADK agent calls the Node.js backend for all data operations.

```bash
# In a separate terminal
cd backend
npm install
npm run dev
```

The backend should be running at `http://localhost:3000`

## Step 4: Test the Agent (Optional)

Test the agent without starting the full service:

```bash
cd adk
python test_agent.py
```

This runs a test suite with sample queries to verify everything works.

## Step 5: Start the ADK Service

```bash
cd adk
python start.py
```

Or use uvicorn directly:

```bash
uvicorn main:app --reload --port 8000
```

The service will be available at:
- **Service**: http://localhost:8000
- **API Docs**: http://localhost:8000/docs
- **Health Check**: http://localhost:8000/health

## Step 6: Test the API

### Using curl

```bash
# Health check
curl http://localhost:8000/health

# Chat with the agent
curl -X POST http://localhost:8000/adk/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What are my accounts?",
    "user_id": 1
  }'
```

### Using the API docs

1. Open http://localhost:8000/docs
2. Click on `POST /adk/chat`
3. Click "Try it out"
4. Enter a test message and user_id
5. Click "Execute"

## Architecture Overview

```
Mobile App (Expo)
    ↓ HTTP
Node.js Backend (port 3000)
    ↓ HTTP
Python ADK Service (port 8000)
    ├─ Google ADK Agent
    ├─ FunctionTools
    └─ Runner
    ↓ HTTP
Node.js Backend CRUD Endpoints
    ↓
Mock Database
```

## API Endpoints

### POST /adk/chat

Main endpoint for agent interaction.

**Request:**
```json
{
  "message": "Show my balance",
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

**Response:**
```json
{
  "status": "ok",
  "framework": "google-adk"
}
```

## Available Banking Tools

The agent has access to these tools:

1. **list_accounts** - List all user accounts
2. **get_account_balance** - Get balance for a specific account
3. **get_recent_transactions** - Show recent transactions
4. **transfer_between_accounts** - Transfer money between accounts

## Example Queries

Try these queries with the agent:

- "Hello! What can you help me with?"
- "List my accounts"
- "What's my balance?"
- "Show me recent transactions for account 101"
- "Transfer 100 from account 101 to 102"
- "What's the balance of both my accounts?"

## Troubleshooting

### Error: "Google API key is not configured"

**Solution:** Set `GOOGLE_API_KEY` in your `.env` file.

### Error: "I couldn't reach the banking backend"

**Solution:** Make sure the Node.js backend is running at the URL specified in `BACKEND_BASE_URL`.

```bash
# Check if backend is running
curl http://localhost:3000/health
```

### Error: "ImportError: cannot import name 'Tool'"

**Solution:** This means you're using the wrong import. The correct import is:
```python
from google.adk.tools import FunctionTool
```

### Agent responses are slow

**Solution:** 
- Use a faster model: `GEMINI_MODEL=gemini-2.0-flash`
- Check your internet connection
- Verify Gemini API quota

### Tools are not being called

**Solution:**
- Check that tool docstrings are clear and descriptive
- Verify tool function signatures have proper type hints
- Check agent instruction includes tool usage guidance

## Development Tips

### Adding New Tools

1. Add a new async function to `tools.py`:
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

2. Add it to `banking_tools` in `agent.py`:
   ```python
   banking_tools = [
       FunctionTool(func=tools.list_accounts),
       FunctionTool(func=tools.get_account_balance),
       FunctionTool(func=tools.get_recent_transactions),
       FunctionTool(func=tools.transfer_between_accounts),
       FunctionTool(func=tools.get_account_statement),  # New tool
   ]
   ```

3. The ADK framework will automatically make it available to the agent!

### Customizing Agent Behavior

Edit the `instruction` in `agent.py`:

```python
instruction = """
You are Finny, a helpful banking assistant.

Your capabilities:
- Check account balances
- Show recent transactions
- Transfer money between accounts
- List all user accounts

Guidelines:
1. Be conversational and friendly
2. Use emojis sparingly
3. Ask clarifying questions when needed
4. Format financial data clearly
...
"""
```

### Debugging

Enable detailed logging:

```python
import logging
logging.basicConfig(level=logging.DEBUG)
```

Check the agent's decision-making:

```python
result = await runner.run(...)
print(result.events)  # See all events including tool calls
```

## Deployment

### Docker

Create a `Dockerfile`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

Build and run:

```bash
docker build -t banking-adk .
docker run -p 8000:8000 --env-file .env banking-adk
```

### Cloud Run

```bash
gcloud run deploy banking-adk \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars GOOGLE_API_KEY=your_key,BACKEND_BASE_URL=your_backend_url
```

### Kubernetes

See Google ADK documentation for GKE deployment guides.

## Next Steps

1. ✅ Set up and test the agent locally
2. ✅ Integrate with your Node.js backend
3. ✅ Test with your mobile app
4. 📝 Add custom tools for your use case
5. 📝 Customize agent personality and behavior
6. 📝 Deploy to production

## Resources

- [Google ADK Documentation](https://google.github.io/adk-docs/)
- [Google ADK GitHub](https://github.com/google/adk-python)
- [Gemini API Documentation](https://ai.google.dev/gemini-api/docs)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)

## Support

For issues with:
- **Google ADK**: Check [ADK GitHub Issues](https://github.com/google/adk-python/issues)
- **This implementation**: Check your project's issue tracker
- **Gemini API**: Check [Google AI Studio](https://aistudio.google.com/)

