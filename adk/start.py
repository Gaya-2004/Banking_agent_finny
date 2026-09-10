"""
Startup script for the Google ADK Banking Agent service.

This script starts the FastAPI service that exposes the ADK agent.
"""

import os
import sys
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

def check_environment():
    """Check if required environment variables are set."""
    required_vars = {
        "GOOGLE_API_KEY": "Get your key from: https://aistudio.google.com/app/apikey",
        "BACKEND_BASE_URL": "URL of your Node.js backend (default: http://localhost:3000)",
    }
    
    missing = []
    for var, help_text in required_vars.items():
        if not os.getenv(var):
            if var == "BACKEND_BASE_URL":
                # This has a default, just warn
                print(f"⚠️  {var} not set, using default: http://localhost:3000")
            else:
                missing.append((var, help_text))
    
    if missing:
        print(" Missing required environment variables:")
        print()
        for var, help_text in missing:
            print(f"   {var}")
            print(f"   {help_text}")
            print()
        print("Please create a .env file in the adk/ directory with these variables.")
        return False
    
    return True


def main():
    """Start the ADK service."""
    print("=" * 60)
    print("Google ADK Banking Agent Service")
    print("=" * 60)
    print()
    
    # Check environment
    if not check_environment():
        sys.exit(1)
    
    print("Environment configured")
    print(f"   Gemini Model: {os.getenv('GEMINI_MODEL', 'gemini-1.5-flash')}")
    print(f"   Backend URL: {os.getenv('BACKEND_BASE_URL', 'http://localhost:3000')}")
    print()
    print(" Starting FastAPI service...")
    print("   Service will be available at: http://localhost:8000")
    print("   API docs at: http://localhost:8000/docs")
    print()
    print("Press Ctrl+C to stop the service")
    print("=" * 60)
    print()
    
    # Start uvicorn
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=False,
        log_level="info"
    )


if __name__ == "__main__":
    main()

