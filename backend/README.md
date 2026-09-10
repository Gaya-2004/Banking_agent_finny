## Backend (TypeScript + Express)

This backend is the **single source of truth** for all banking data.

- **Owns all CRUD** operations on the mock database (`src/db/mockdata.json`).
- Exposes REST APIs for:
  - `POST /api/chat` – forwards chat messages to the ADK service.
  - `POST /api/speech/stt` – speech-to-text (used by mobile voice input).
  - `GET /api/accounts/:id` – **READ** balance for one account.
  - `GET /api/transactions?accountId=...&limit=...` – **READ** recent transactions.
  - `POST /api/transfer` – **UPDATE** balances by performing an internal transfer.
- React Native app and ADK tools both call these HTTP endpoints.

### CRUD responsibilities (v1)

- **Create**: Not needed in v1 (no new accounts or transactions created directly by user).
- **Read**:
  - `GET /api/accounts/:id` reads from `mockdata.json` via `mockDb.ts`.
  - `GET /api/transactions` reads recent transactions for an account.
- **Update**:
  - `POST /api/transfer`:
    - Decreases balance in the source account.
    - Increases balance in the target account.
    - Appends 2 transaction records to the mock DB.
- **Delete**: Not needed in v1.

### High-level request flows

- **Frontend chat**:
  - React Native → `POST /api/chat` (backend)
  - Backend → `POST /adk/chat` (ADK service)
  - ADK service → calls `/api/accounts`, `/api/transactions`, `/api/transfer` as needed
  - Backend → returns final reply to React Native

- **Direct data reads** (if you call backend APIs directly):
  - `GET /api/accounts/:id` → returns account name, currency and balance.
  - `GET /api/transactions?accountId=101&limit=5` → returns recent transactions.

### Running the backend

```bash
cd backend
npm install
npm run dev
```

The server listens on `http://localhost:3000` by default.

### Environment variables

- `PORT` (default `3000`): port the Express server listens on.
- `ADK_BASE_URL` (default `http://localhost:8000`): base URL of the ADK FastAPI service.
  - Used by `POST /api/chat` → backend forwards to `POST /adk/chat` on the ADK service.
- `AZURE_SPEECH_KEY`: Azure Speech subscription key (required for `POST /api/speech/stt`).
- `AZURE_SPEECH_REGION`: Azure Speech region (required for `POST /api/speech/stt`), e.g. `eastus`.

An example file is provided at `backend/env.example`. For local development you can copy it
to `backend/.env` (do not commit secrets).







