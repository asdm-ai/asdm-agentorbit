#!/bin/sh
set -e

# Runtime Docker Socket GID handling
# Automatically detects the GID of the mounted Docker socket
# and adds the nodejs user to that group before starting the app.

DOCKER_SOCK="/var/run/docker.sock"

if [ -S "$DOCKER_SOCK" ]; then
  SOCK_GID=$(stat -c '%g' "$DOCKER_SOCK" 2>/dev/null || echo "")

  if [ -n "$SOCK_GID" ]; then
    # Check if a group with this GID already exists
    EXISTING_GROUP=$(getent group "$SOCK_GID" | cut -d: -f1 || echo "")

    if [ -n "$EXISTING_GROUP" ]; then
      TARGET_GROUP="$EXISTING_GROUP"
    else
      # Create a docker group with the detected GID
      GROUP_NAME="docker-runtime"
      addgroup -g "$SOCK_GID" -S "$GROUP_NAME" 2>/dev/null || true
      TARGET_GROUP="$GROUP_NAME"
    fi

    # Add nodejs user to the group if not already a member
    if ! id -nG nodejs | grep -qw "$TARGET_GROUP"; then
      addgroup nodejs "$TARGET_GROUP" 2>/dev/null || true
      echo "[entrypoint] Added nodejs to group '$TARGET_GROUP' (GID $SOCK_GID) for Docker socket access"
    else
      echo "[entrypoint] nodejs already in group '$TARGET_GROUP' (GID $SOCK_GID)"
    fi
  else
    echo "[entrypoint] Warning: Could not detect Docker socket GID"
  fi
else
  echo "[entrypoint] No Docker socket mounted, skipping group setup"
fi

# Execute the main command as nodejs user
exec su-exec nodejs "$@"
