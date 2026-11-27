#!/usr/bin/env bash
# ==============================================================================
# VAYU 2.0 - Environmental Decision Intelligence
# Self-Deployment Starter (Linux / macOS)
# ==============================================================================

set -e

echo "==================================================="
echo "  VAYU 2.0 - Environmental Decision Intelligence"
echo "  Self-Deployment Starter"
echo "==================================================="
echo ""

if [ ! -f .env ]; then
    if [ -f .env.example ]; then
        echo "[INFO] Creating .env from .env.example..."
        cp .env.example .env
        echo "[!] Please open .env and add your GEMINI_API_KEY."
    fi
fi

if [ ! -d node_modules ]; then
    echo "[INFO] Installing dependencies..."
    npm install --legacy-peer-deps
fi

if [ ! -f dist/server.mjs ]; then
    echo "[INFO] Building production bundle..."
    npm run build
fi

echo "[INFO] Starting VAYU server on http://localhost:3000 ..."
echo "[INFO] Press Ctrl+C to stop."
echo ""
npm start
