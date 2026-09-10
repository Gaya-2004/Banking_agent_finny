# Banking Agent: Architecture & Scaling Strategy

## 1. Project Overview
The Banking Agent is a multi-tier AI-powered application designed to provide users with a conversational interface for banking operations (checking balances, transactions, transfers). It uses **Google ADK (Agent Development Kit)** and the **Gemini** model to interpret user intent and execute banking tools.

---

## 2. Current Request Flow
When a user asks a question, the following flow occurs:

1.  **Frontend (React Native)**
    - Captures user input (text or voice).
    - Sends a `POST` request to the Node.js backend (`/api/chat`).
2.  **Backend (Node.js/Express)**
    - Validates the user session (Demo User Middleware).
    - Forwards the payload to the **ADK Service** (`/adk/chat`).
3.  **ADK Service (FastAPI)**
    - Uses the **Google ADK Framework** to orchestrate the agent.
    - Decides which tool (if any) to call using the **Gemini** LLM.
4.  **Tools (Python)**
    - If a banking operation is needed (e.g., `list_accounts`), the tool makes an HTTP call back to the Node.js backend.
    - The Node.js backend queries the database (currently `mockdata.json`).
5.  **LLM Reasoning**
    - The ADK agent receives the tool output, generates a natural language response, and returns it through the chain (ADK -> Node.js -> Frontend).

---

## 3. Solution Architect Analysis: Handling 400k Dataset in Azure

### Is the current way right?
The current "forwarding" architecture is solid for **orchestration**. However, scaling to **400k records** in Azure requires moving away from local JSON files and simple tool calls. 

### Why MCP (Model Context Protocol)?
Bringing in an **MCP Server** is an excellent architectural decision for the following reasons:
-   **Standardization**: MCP provides a unified way to expose your Azure data as "Context" or "Tools" to any agent.
-   **Decoupling**: The data retrieval logic (SQL queries, vector search) lives in the MCP server, keeping the ADK Agent logic lean.
-   **Resource Efficiency**: The agent only "sees" the data it needs for the current query, rather than trying to process a massive dataset.

---

## 4. Proposed Solid Architecture (Scalable)

To handle 400k records efficiently, we should implement a **RAG (Retrieval-Augmented Generation)** pattern exposed via **MCP**.

### Architectural Layers:
1.  **Data Layer (Azure)**: 
    - Store the 400k records in **Azure AI Search** (for documents/FAQs) or **Azure SQL** (for structured transactions).
2.  **Access Layer (MCP Server)**:
    - Build a dedicated **MCP Server** (Python) that connects to Azure.
    - **Capabilities**:
        - `search_transactions(query)`: High-performance vector/keyword search.
        - `get_customer_insights(id)`: Direct lookup.
3.  **Orchestration Layer (ADK Service)**:
    - Update the ADK Agent to register the **MCP Tools**.
    - The agent calls the MCP server to fetch relevant context before responding.

### Visual Representation of Proposed Flow:
`User` -> `Backend` -> `ADK Agent` -> `MCP Server (Azure Bridge)` -> `Azure AI Search (400k records)`

---

## 5. Recommendation Summary
-   **Action 1**: Replace the `mockdata.json` dependency in the tools with a connection to an **MCP Server**.
-   **Action 2**: Host the dataset in **Azure AI Search** to support semantic search across 400k records.
-   **Action 3**: Use **Semantic Kernel** or **Azure OpenAI's On Your Data** features within the MCP server to ensure high-speed retrieval.

**Outcome**: This architecture transforms the proof-of-concept into a production-grade, enterprise-scale banking AI.
