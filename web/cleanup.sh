#!/bin/bash

# Cleanup script for Vite dev server
# This script ensures the port 5173 is freed before starting the dev server

PID_FILE=".vite-dev-server.pid"
PORT=5173

# Function to kill process by PID file
cleanup_pid_file() {
    if [ -f "$PID_FILE" ]; then
        PID=$(cat "$PID_FILE")
        if [ -n "$PID" ] && [ "$PID" != "NaN" ]; then
            # Check if process is running
            if kill -0 "$PID" 2>/dev/null; then
                echo "Killing previous Vite dev server (PID: $PID)..."
                kill -9 "$PID" 2>/dev/null
            else
                echo "Previous server process (PID: $PID) not running, cleaning up PID file..."
            fi
        fi
        rm -f "$PID_FILE"
    fi
}

# Function to kill process by port
cleanup_port() {
    echo "Checking for processes on port $PORT..."
    PIDS=$(lsof -ti:$PORT 2>/dev/null)
    if [ -n "$PIDS" ]; then
        echo "Killing processes on port $PORT: $PIDS"
        echo "$PIDS" | xargs -r kill -9 2>/dev/null
        sleep 1
    else
        echo "No processes found on port $PORT"
    fi
}

# Main cleanup
echo "Cleaning up Vite dev server..."
cleanup_pid_file
cleanup_port

echo "Port $PORT is now free"
