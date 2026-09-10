"""
Test script for the Google ADK Banking Agent.

This script tests the agent locally without needing the full FastAPI service.
"""

import asyncio
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

import sys
import io

# Fix encoding issues on Windows console when printing Unicode characters like Rupee symbol
if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

from agent import run_agent


async def test_agent():
    """Test the banking agent with sample queries."""
    
    print("=" * 60)
    print("Google ADK Banking Agent - Test Suite")
    print("=" * 60)
    print()
    
    # Test user ID
    test_user_id = 1
    
    # Test queries
    test_queries = [
        "Hello! What can you help me with?",
        "List my accounts",
        "What's the balance of account acc_1?",
        "Show me recent transactions for account acc_1",
        # "Transfer 100 from account 101 to 102",
    ]
    
    for i, query in enumerate(test_queries, 1):
        print(f"\n{'='*60}")
        print(f"Test {i}: {query}")
        print(f"{'='*60}")
        
        result = await run_agent(
            message=query,
            user_id=test_user_id,
            session_id="test_session"
        )
        
        print(f"\n Agent Reply:")
        print(f"   {result.reply}")
        
        if result.tool_called:
            print(f"\n🔧 Tool Called: {result.tool_called}")
            print(f"   Args: {result.tool_args}")
            if result.tool_raw_result:
                print(f"   Result: {result.tool_raw_result}")
        
        print()
    
    print("=" * 60)
    print("Test Suite Complete!")
    print("=" * 60)


if __name__ == "__main__":
    # Check if API key is set
    if not os.getenv("GEMINI_API_KEY"):
        print("Error: GEMINI_API_KEY not set in environment")
        print("Please create a .env file with your GEMINI API key")
        exit(1)
    
    # Check if backend is running
    backend_url = os.getenv("BACKEND_BASE_URL", "http://localhost:3000")
    print(f" Note: Make sure your backend is running at {backend_url}")
    print()
    
    # Run the tests
    asyncio.run(test_agent())

