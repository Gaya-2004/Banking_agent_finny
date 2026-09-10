## ADK Service (Python + FastAPI)

This service hosts an **agent** that understands banking requests in natural
language and calls backend tools to execute them.

Key rules:

- The ADK service **never** reads or writes the database directly.
- All banking CRUD goes through the Node backend:
  - `GET /api/accounts/:id`
  - `GET /api/transactions?accountId=...&limit=...`
  - `POST /api/transfer`
- Tools in `adk/tools/banking_tools.py` are thin HTTP clients around those endpoints.

### Endpoint exposed to backend

- `POST /adk/chat`
  - Request body:
    ```json
    {
      "message": "Pay 500 from 101 to 102",
      "user_id": 1
    }
    ```
  - Response body:
    ```json
    {
      "reply": "Successfully transferred ₹500.00 from Everyday Checking to High Yield Savings.",
      "state": {
        "tool_called": "transfer_between_accounts",
        "tool_args": { "from_account_id": 101, "to_account_id": 102, "amount": 500 },
        "tool_raw_result": { "...": "raw backend JSON" }
      }
    }
    ```

### CRUD from the ADK point of view

- The agent itself does not do CRUD.
- Instead:
  - It **parses intent** from the user message (check balance, show transactions, transfer).
  - It **chooses a tool** from `banking_tools`.
  - The tool calls the backend HTTP endpoint that owns the CRUD.

Example mappings:

- `"What's the balance of account 101?"`
  - Agent → `get_account_balance(account_id=101, user_id=1)`
  - Tool → `GET /api/accounts/101` on backend.

- `"Show recent transactions for account 101"`
  - Agent → `get_recent_transactions(account_id=101, limit=5, user_id=1)`
  - Tool → `GET /api/transactions?accountId=101&limit=5` on backend.

- `"Transfer 500 from 101 to 102"`
  - Agent → `transfer_between_accounts(from_account_id=101, to_account_id=102, amount=500, user_id=1)`
  - Tool → `POST /api/transfer` on backend.

### Running the ADK service

```bash
cd adk
python -m venv .venv
source .venv/bin/activate  # on Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```

Make sure the backend is also running (default on `http://localhost:3000`), and
that the backend's `ADK_BASE_URL` matches the ADK port (`http://localhost:8001`).


