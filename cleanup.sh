#!/bin/bash

# Cleanup script for all ports used by the project
# This script ensures all ports are freed before starting the dev server

PORTS=("3001" "5173" "3000")

echo "Cleaning up ports used by ASDM OpenClaw Channel..."

for PORT in "${PORTS[@]}"; do
    echo "Checking for processes on port $PORT..."
    PIDS=$(lsof -ti:$PORT 2>/dev/null)
    if [ -n "$PIDS" ]; then
        echo "Killing processes on port $PORT: $PIDS"
        echo "$PIDS" | xargs -r kill -9 2>/dev/null
    else
        echo "No processes found on port $PORT"
    fi
done

# Clean up PID files
echo "Cleaning up PID files..."
rm -f web/.vite-dev-server.pid
rm -f server/.server-dev.pid

echo "All ports are now free"
