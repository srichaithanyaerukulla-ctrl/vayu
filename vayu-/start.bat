@echo off
echo ===================================================
echo   VAYU 2.0 - Environmental Decision Intelligence
echo   Self-Deployment Starter (Windows)
echo ===================================================
echo.

if not exist .env (
    if exist .env.example (
        echo [INFO] Creating .env from .env.example...
        copy .env.example .env
        echo [!] Please open .env and add your GEMINI_API_KEY.
    )
)

if not exist node_modules (
    echo [INFO] Installing dependencies...
    call npm install --legacy-peer-deps
)

if not exist dist\server.mjs (
    echo [INFO] Building production bundle...
    call npm run build
)

echo [INFO] Starting VAYU server on http://localhost:3000 ...
echo [INFO] Press Ctrl+C to stop.
echo.
call npm start
pause
