ther@echo off
echo ========================================
echo   NEXUS CHAOS - 3D Multiplayer Game
echo ========================================
echo.

where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo Node.js is not installed!
    echo Download from: https://nodejs.org/
    echo Then run this script again.
    pause
    exit /b 1
)

if not exist node_modules (
    echo Installing dependencies...
    call npm install
)

echo Starting server and client...
call npm run dev
