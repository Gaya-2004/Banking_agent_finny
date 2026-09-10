@echo off
REM Banking Agent Services Startup Script for Windows
REM This script starts both the Backend and ADK services

setlocal enabledelayedexpansion

echo ======================================
echo Banking Agent - MCP Integration
echo ======================================
echo.
echo Starting services...
echo.

REM Get the directory where this script is located
set PROJECT_ROOT=%~dp0

REM Check if node_modules exists in backend
if not exist "%PROJECT_ROOT%backend\node_modules" (
    echo Installing backend dependencies...
    cd /d "%PROJECT_ROOT%backend"
    call npm install
    if errorlevel 1 (
        echo Failed to install backend dependencies
        pause
        exit /b 1
    )
)

echo.
echo ======================================
echo Opening services in new windows...
echo ======================================
echo.

REM Start Backend in new window
echo Starting Backend (Node.js) on port 3000...
start "Banking Agent - Backend" cmd /k "cd /d %PROJECT_ROOT%backend && npm run dev"

REM Wait a bit for backend to start
timeout /t 2 /nobreak

REM Start ADK in new window
echo Starting ADK Service (FastAPI) on port 8000...
start "Banking Agent - ADK Service" cmd /k "cd /d %PROJECT_ROOT%adk && python -m uvicorn main:app --reload --port 8000"

echo.
echo ======================================
echo Services Starting
echo ======================================
echo.
echo Backend:  http://localhost:3000
echo ADK:      http://localhost:8000
echo.
echo The MCP server will start automatically when ADK initializes.
echo.
echo To test the chatbot:
echo curl -X POST http://localhost:3000/api/chat ^
echo   -H "Content-Type: application/json" ^
echo   -H "x-demo-user: 1" ^
echo   -d "{\"message\": \"What accounts do I have?\"}"
echo.
pause
