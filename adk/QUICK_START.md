# Google ADK Banking Agent - Quick Start

Get up and running in 5 minutes!

## Prerequisites

- Python 3.11+
- Node.js backend running
- Google API key

## Quick Setup

### 1. Install Dependencies (1 min)

```bash
cd adk
pip install -r requirements.txt
```

### 2. Configure Environment (1 min)

```bash
# Create .env file
cp .env.example .env

# Edit .env and add your Google API key
# Get key from: https://aistudio.google.com/app/apikey
```

Your `.env` should look like:
```env
GOOGLE_API_KEY=your_actual_api_key_here
GEMINI_MODEL=gemini-2.0-flash
BACKEND_BASE_URL=http://localhost:3000
```

### 3. Start Backend (1 min)

```bash
# In a separate terminal
cd backend
npm install
npm run dev
```

### 4. Start ADK Service (1 min)

```bash
cd adk
python start.py
```

### 5. Test It! (1 min)

```bash
# In another terminal
curl -X POST http://localhost:8000/adk/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What are my accounts?",
    "user_id": 1
  }'
```

## That's It! 🎉

Your Google ADK-powered banking agent is now running!

## What You Get

✅ **Google ADK Framework** - Production-ready agent orchestration  
✅ **Automatic Tool Calling** - No manual dispatch needed  
✅ **Built-in Session Management** - Multi-turn conversations  
✅ **80% Less Code** - 810 lines → 150 lines  
✅ **Cloud-Ready** - Deploy to Cloud Run, GKE, etc.  

## Quick Commands

```bash
# Start the service
cd adk && python start.py

# Run tests
cd adk && python test_agent.py

# Check health
curl http://localhost:8000/health

# Chat with agent
curl -X POST http://localhost:8000/adk/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Show my balance", "user_id": 1}'

# View API docs
open http://localhost:8000/docs
```

## Example Queries

Try these with your agent:

- "Hello! What can you help me with?"
- "List my accounts"
- "What's my balance?"
- "Show recent transactions for account 101"
- "Transfer 100 from account 101 to 102"

## Troubleshooting

**Error: "Google API key is not configured"**
→ Set `GOOGLE_API_KEY` in `.env`

**Error: "I couldn't reach the banking backend"**
→ Start the backend: `cd backend && npm run dev`

**Agent is slow**
→ Use faster model: `GEMINI_MODEL=gemini-2.0-flash`

## Next Steps

1. ✅ Agent is running
2. 📱 Connect your mobile app to `http://localhost:8000/adk/chat`
3. 🎨 Customize agent personality in `agent.py`
4. 🔧 Add custom tools in `tools.py`
5. 🚀 Deploy to production

## Documentation

- **Full Setup**: `SETUP_GUIDE.md`
- **Migration Details**: `MIGRATION.md`
- **API Reference**: http://localhost:8000/docs
- **Google ADK Docs**: https://google.github.io/adk-docs/

## Architecture

```
Mobile App
    ↓
Node.js Backend (port 3000)
    ↓
ADK Service (port 8000) ← You are here!
    ├─ Google ADK Agent
    ├─ FunctionTools
    └─ Runner
```

---

**Need Help?** Check `SETUP_GUIDE.md` for detailed instructions.

