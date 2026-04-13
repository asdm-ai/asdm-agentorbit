#!/usr/bin/env bash
#
# Azure Container Registry Configuration Script
# Configures both host Docker login and container environment variables
#

set -euo pipefail

# ACR Configuration
ACR_REGISTRY="asdmimages.azurecr.io"
ACR_USERNAME="asdmimages"
ACR_PASSWORD="1FHoPfIjVU50Z6i2gNJuokxVCAGGV5gMj9lV7j1jNZgdbsqcDudTJQQJ99CCACqBBLyEqg7NAAACAZCRGbb2"

echo "=== Azure Container Registry Configuration ==="
echo "Registry: ${ACR_REGISTRY}"
echo "Username: ${ACR_USERNAME}"
echo ""

# Check Docker
if ! command -v docker &>/dev/null; then
    echo "Error: Docker is not installed"
    exit 1
fi

# Step 1: Docker login on host
echo "1. Configuring Docker login to Azure Container Registry..."
echo "${ACR_PASSWORD}" | docker login "${ACR_REGISTRY}" --username "${ACR_USERNAME}" --password-stdin

if [[ $? -eq 0 ]]; then
    echo "✓ Successfully logged in to ${ACR_REGISTRY}"
else
    echo "✗ Login failed"
    exit 1
fi

echo ""
echo "2. Verifying ACR connectivity..."
if docker pull "${ACR_REGISTRY}/agentorbit/asdm-agentorbit-server:latest" 2>/dev/null; then
    echo "✓ Image pull succeeded"
else
    echo "⚠ Image does not exist or pull failed (image may not be pushed yet)"
    if curl -s -I "https://${ACR_REGISTRY}/v2/" > /dev/null 2>&1; then
        echo "✓ ACR connectivity test passed"
    else
        echo "✗ ACR connectivity test failed"
        exit 1
    fi
fi

# Step 3: Configure environment variables for container
echo ""
echo "3. Configuring registry auth environment variables..."

# Find the .env file
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/server/.env"

if [[ ! -f "${ENV_FILE}" ]]; then
    if [[ -f "${SCRIPT_DIR}/server/.env.example" ]]; then
        cp "${SCRIPT_DIR}/server/.env.example" "${ENV_FILE}"
        echo "Created .env from .env.example"
    else
        echo "⚠ .env file not found, creating minimal config"
        mkdir -p "${SCRIPT_DIR}/server"
    fi
fi

# Update or add DOCKER_REGISTRY_USERNAME and DOCKER_REGISTRY_PASSWORD
if grep -q "^DOCKER_REGISTRY_USERNAME=" "${ENV_FILE}" 2>/dev/null; then
    sed -i "s|^DOCKER_REGISTRY_USERNAME=.*|DOCKER_REGISTRY_USERNAME=${ACR_USERNAME}|" "${ENV_FILE}"
else
    echo "" >> "${ENV_FILE}"
    echo "# Docker Registry authentication (auto-configured by configure-acr.sh)" >> "${ENV_FILE}"
    echo "DOCKER_REGISTRY_USERNAME=${ACR_USERNAME}" >> "${ENV_FILE}"
fi

if grep -q "^DOCKER_REGISTRY_PASSWORD=" "${ENV_FILE}" 2>/dev/null; then
    sed -i "s|^DOCKER_REGISTRY_PASSWORD=.*|DOCKER_REGISTRY_PASSWORD=${ACR_PASSWORD}|" "${ENV_FILE}"
else
    echo "DOCKER_REGISTRY_PASSWORD=${ACR_PASSWORD}" >> "${ENV_FILE}"
fi

echo "✓ DOCKER_REGISTRY_USERNAME and DOCKER_REGISTRY_PASSWORD set in ${ENV_FILE}"

echo ""
echo "=== Configuration Complete ==="
echo ""
echo "Next steps:"
echo "  bash deploy.sh"
echo ""
echo "The deployment will use ACR images with authentication:"
echo "  - ${ACR_REGISTRY}/agentorbit/asdm-agentorbit-web:latest"
echo "  - ${ACR_REGISTRY}/agentorbit/asdm-openclaw:latest (instance image)"