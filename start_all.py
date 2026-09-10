#!/usr/bin/env python3
"""
Startup script to run all banking agent services with MCP integration.

Usage:
    python start_all.py              # Run all services
    python start_all.py --backend    # Backend only
    python start_all.py --adk        # ADK only
"""

import os
import sys
import subprocess
import argparse
import time
from pathlib import Path


def get_project_root():
    """Get the project root directory."""
    return Path(__file__).parent


def start_backend():
    """Start the Node.js backend server."""
    print("=" * 60)
    print("Starting Backend Node.js Server...")
    print("=" * 60)
    
    backend_dir = get_project_root() / "backend"
    
    # Check if node_modules exists
    if not (backend_dir / "node_modules").exists():
        print("Installing backend dependencies...")
        subprocess.run(["npm", "install"], cwd=backend_dir, check=True)
    
    # Start development server
    subprocess.run(
        ["npm", "run", "dev"],
        cwd=backend_dir,
        check=False
    )


def start_adk():
    """Start the ADK FastAPI service."""
    print("=" * 60)
    print("Starting ADK Service (FastAPI)...")
    print("=" * 60)
    
    adk_dir = get_project_root() / "adk"
    
    # Check for .env file
    env_file = adk_dir / ".env"
    if not env_file.exists():
        print(f"⚠️  WARNING: {env_file} not found!")
        print("   Create .env with these variables:")
        print("   - BACKEND_BASE_URL")
        print("   - GOOGLE_API_KEY")
        print("   - AZURE_COSMOS_ENDPOINT")
        print("   - AZURE_COSMOS_KEY")
        print()
    
    # Start ADK service
    subprocess.run(
        [
            sys.executable, "-m", "uvicorn",
            "main:app",
            "--reload",
            "--port", "8000",
            "--host", "0.0.0.0"
        ],
        cwd=adk_dir,
        check=False
    )


def check_env_setup():
    """Check if environment is properly set up."""
    print("Checking environment setup...")
    
    issues = []
    
    # Check ADK .env
    adk_env = get_project_root() / "adk" / ".env"
    if not adk_env.exists():
        issues.append(f"Missing: {adk_env}")
    
    # Check MCP .env
    mcp_env = get_project_root() / "backend" / "src" / "MCP" / ".env"
    if not mcp_env.exists():
        issues.append(f"Missing: {mcp_env}")
    
    # Check Python packages
    try:
        import google.adk.agents
    except ImportError:
        issues.append("Missing: google-adk package (run: pip install -r adk/requirements.txt)")
    
    try:
        from fastmcp import FastMCP
    except ImportError:
        issues.append("Missing: fastmcp package (run: pip install -r adk/requirements.txt)")
    
    if issues:
        print("⚠️  Found issues:")
        for issue in issues:
            print(f"   - {issue}")
        return False
    else:
        print("✅ Environment setup looks good!")
        return True


def main():
    """Main entry point."""
    parser = argparse.ArgumentParser(
        description="Start Banking Agent services with MCP integration"
    )
    parser.add_argument(
        "--backend",
        action="store_true",
        help="Start backend service only"
    )
    parser.add_argument(
        "--adk",
        action="store_true",
        help="Start ADK service only"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Check environment setup and exit"
    )
    
    args = parser.parse_args()
    
    # Check environment
    if not check_env_setup():
        if args.check:
            sys.exit(1)
        print("\nAttempting to continue anyway...\n")
    
    if args.check:
        print("\n✅ All checks passed!")
        sys.exit(0)
    
    # Determine what to start
    start_backend_flag = not args.adk
    start_adk_flag = not args.backend
    
    print("""
╔═══════════════════════════════════════════════════════╗
║   Banking Agent - MCP Integration Startup            ║
║                                                       ║
║   Services:                                           ║
║   • Backend (Node.js): http://localhost:3000         ║
║   • ADK Service (FastAPI): http://localhost:8000     ║
║   • MCP Server: Subprocess (auto-started)            ║
║                                                       ║
║   To test the chatbot:                               ║
║   curl -X POST http://localhost:3000/api/chat \\     ║
║     -H "Content-Type: application/json" \\           ║
║     -H "x-demo-user: 1" \\                           ║
║     -d '{"message": "What accounts do I have?"}'     ║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
""")
    
    if start_backend_flag and start_adk_flag:
        print("Starting both services (requires two terminals)")
        print("\nYou can also run individually:")
        print("  python start_all.py --backend")
        print("  python start_all.py --adk")
        print("\nStarting Backend first...\n")
        time.sleep(2)
        start_backend()
    elif start_backend_flag:
        start_backend()
    else:
        start_adk()


if __name__ == "__main__":
    main()
