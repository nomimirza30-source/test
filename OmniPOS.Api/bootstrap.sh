#!/bin/bash
set -e

echo "[BOOTSTRAP] Starting OmniPOS API Bootstrap..."

# Ensure data directory exists and is writable
mkdir -p /app/data
chmod 777 /app/data

echo "[BOOTSTRAP] Data directory prepared: /app/data"

# Optional: Cleanup SQLite lock files if they exist (can prevent startup errors after a crash)
rm -f /app/data/*.db-shm /app/data/*.db-wal

# Start the application
echo "[BOOTSTRAP] Launching OmniPOS.Api.dll..."
exec dotnet OmniPOS.Api.dll
