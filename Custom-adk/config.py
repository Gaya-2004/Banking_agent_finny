import os
from dotenv import load_dotenv

# Load .env from the project root (adk/.env)
load_dotenv()

# Base URL of the Node.js backend that owns all CRUD.
# The ADK tools will call these URLs for accounts, transactions and transfers.
BACKEND_BASE_URL = os.getenv("BACKEND_BASE_URL", "http://localhost:3000")

# Google API key (set this in your environment when running the ADK service)
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

# Gemini model name (default to a widely available pro model)
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")




