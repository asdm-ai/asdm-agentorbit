#!/usr/bin/env bash
#
# AgentOrbit Deploy Script — Docker Compose (Production Recommended)
#
# Usage:
#   bash deploy.sh [OPTIONS]
#
# Options:
#   --mode MODE             Deployment mode: build, start, full [default: full]
#   --version VERSION       Specify version (git tag or branch) [default: main]
#   --port PORT             Web service port [default: 5183]
#   --base-path PATH        Deployment sub-path [default: /]
#   --data-dir DIR          Data storage directory on host (for bind mount)
#   --no-docker             Do not mount Docker Socket (disable local Docker mode)
#   --use-bind-mount        Use bind mount instead of named volume (requires --data-dir)
#   --skip-check            Skip prerequisite checks
#   --non-interactive       Non-interactive mode (CI/CD, use defaults)
#   --uninstall             Uninstall AgentOrbit (stop containers, remove data)
#   --help                  Show this help message
#
# Modes:
#   build     Only build and push Docker images (no service startup)
#   start     Only start services using pre-built images from registry
#   full      Complete deployment (build + start) [default]
#

set -euo pipefail

# ==================== Configuration ====================
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_URL="https://github.com/asdm-ai/agentorbit.git"
INSTALL_DIR="${SCRIPT_DIR}"
COMPOSE_FILE="docker-compose.yml"
ENV_FILE="server/.env"

# Default values
DEPLOY_MODE="full"
VERSION="main"
PORT="5183"
BASE_PATH="/"
DATA_DIR=""
USE_BIND_MOUNT=false
NO_DOCKER=false
SKIP_CHECK=false
NON_INTERACTIVE=false
UNINSTALL=false

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# ==================== Helper Functions ====================

info()    { echo -e "${BLUE}[INFO]${NC}  $*"; }
success() { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC}  $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*"; }
bold()    { echo -e "${BOLD}$*${NC}"; }

separator() {
  echo -e "${CYAN}──────────────────────────────────────────────────────────${NC}"
}

# ==================== Help ====================

show_help() {
  cat <<EOF
${BOLD}AgentOrbit Deploy Script — Docker Compose (Production Recommended)${NC}

${BOLD}USAGE${NC}
  bash deploy.sh [OPTIONS]

${BOLD}OPTIONS${NC}
  --mode MODE             Deployment mode: build, start, full [default: full]
  --version VERSION       Specify version (git tag or branch) [default: main]
  --port PORT             Web service port [default: 5183]
  --base-path PATH        Deployment sub-path [default: /]
  --data-dir DIR          Data storage directory on host (for bind mount)
  --no-docker             Do not mount Docker Socket (disable local Docker mode)
  --use-bind-mount        Use bind mount instead of named volume (requires --data-dir)
  --skip-check            Skip prerequisite checks
  --non-interactive       Non-interactive mode (CI/CD, use defaults)
  --uninstall             Uninstall AgentOrbit (stop containers, remove data)
  --help                  Show this help message

${BOLD}MODES${NC}
  build     Only build and push Docker images (no service startup)
  start     Only start services using pre-built images from registry
  full      Complete deployment (build + start) [default]

${BOLD}EXAMPLES${NC}
  # Full deployment (default, with local Docker mode)
  bash deploy.sh

  # Build only - create Docker images
  bash deploy.sh --mode build

  # Start only - use pre-built images
  bash deploy.sh --mode start --port 8080

  # Specify version and port
  bash deploy.sh --version v1.0.0 --port 8080

  # Without Docker Socket (K8s-only mode)
  bash deploy.sh --no-docker

  # Data stored in a specific directory
  bash deploy.sh --data-dir /opt/agentorbit/data --use-bind-mount

  # Non-interactive (CI/CD)
  bash deploy.sh --skip-check --non-interactive

  # Sub-path deployment
  bash deploy.sh --base-path /_digidev

  # Uninstall
  bash deploy.sh --uninstall

${BOLD}SUPPORTED OS${NC}
  Ubuntu 22.04+, Debian 12+, CentOS/RHEL 9, Alibaba Cloud Linux 3

${BOLD}REQUIREMENTS${NC}
  Docker >= 24.0, Docker Compose >= 2.20, 4+ CPU cores, 16GB+ RAM, 20GB+ disk

EOF
  exit 0
}

# ==================== Parse Arguments ====================

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --mode)       DEPLOY_MODE="$2"; shift 2 ;;
      --version)    VERSION="$2"; shift 2 ;;
      --port)       PORT="$2"; shift 2 ;;
      --base-path)  BASE_PATH="$2"; shift 2 ;;
      --data-dir)   DATA_DIR="$2"; shift 2 ;;
      --no-docker)  NO_DOCKER=true; shift ;;
      --use-bind-mount) USE_BIND_MOUNT=true; shift ;;
      --skip-check) SKIP_CHECK=true; shift ;;
      --non-interactive) NON_INTERACTIVE=true; shift ;;
      --uninstall)  UNINSTALL=true; shift ;;
      --help|-h)    show_help ;;
      *) error "Unknown option: $1"; show_help ;;
    esac
  done

  # Validate --mode parameter
  case "${DEPLOY_MODE}" in
    build|start|full) ;;
    *) error "Invalid mode: ${DEPLOY_MODE}. Must be one of: build, start, full"; show_help ;;
  esac

  # Validate --use-bind-mount requires --data-dir
  if [[ "${USE_BIND_MOUNT}" == true && -z "${DATA_DIR}" ]]; then
    error "--use-bind-mount requires --data-dir to be specified"
    exit 1
  fi
}

# ==================== Prerequisite Checks ====================

check_os() {
  if [[ ! -f /etc/os-release ]]; then
    warn "Cannot detect OS. Continuing anyway..."
    return 0
  fi
  source /etc/os-release
  local supported=false
  case "${ID}" in
    ubuntu|debian)
      supported=true ;;
    centos|rhel|rocky|alma)
      supported=true ;;
    alinux)
      supported=true ;;
  esac
  if [[ "${supported}" == false ]]; then
    warn "OS '${ID}' is not officially supported. Supported: Ubuntu 22.04+, Debian 12+, CentOS/RHEL 9, Alibaba Cloud Linux 3"
    if [[ "${NON_INTERACTIVE}" == false ]]; then
      read -rp "Continue anyway? [y/N] " confirm
      [[ "${confirm,,}" != "y" ]] && exit 1
    fi
  else
    success "OS: ${PRETTY_NAME}"
  fi
}

check_cpu() {
  local cpus
  cpus=$(nproc 2>/dev/null || echo "0")
  if [[ "${cpus}" -lt 4 ]]; then
    warn "CPU cores: ${cpus} (recommended: 4+)"
  else
    success "CPU cores: ${cpus}"
  fi
}

check_memory() {
  local mem_gb
  mem_gb=$(free -g 2>/dev/null | awk '/^Mem:/{print $2}' || echo "0")
  if [[ "${mem_gb}" -lt 16 ]]; then
    warn "Memory: ${mem_gb}GB (recommended: 16GB+)"
  else
    success "Memory: ${mem_gb}GB"
  fi
}

check_disk() {
  local avail_gb
  avail_gb=$(df -BG / 2>/dev/null | awk 'NR==2{print $4}' | tr -d 'G' || echo "0")
  if [[ "${avail_gb}" -lt 20 ]]; then
    warn "Available disk: ${avail_gb}GB (recommended: 20GB+)"
  else
    success "Available disk: ${avail_gb}GB"
  fi
}

check_docker() {
  if ! command -v docker &>/dev/null; then
    error "Docker is not installed"
    info "Install Docker: https://docs.docker.com/engine/install/"
    if [[ "${NON_INTERACTIVE}" == false ]]; then
      read -rp "Install Docker now? [y/N] " confirm
      if [[ "${confirm,,}" == "y" ]]; then
        install_docker
      else
        exit 1
      fi
    else
      exit 1
    fi
    return
  fi

  local docker_version
  docker_version=$(docker version --format '{{.Server.Version}}' 2>/dev/null || echo "0.0")
  local major minor
  IFS='.' read -r major minor _ <<< "${docker_version}"
  if [[ "${major}" -lt 24 ]] || { [[ "${major}" -eq 24 ]] && [[ "${minor}" -lt 0 ]]; }; then
    warn "Docker version: ${docker_version} (required: >= 24.0)"
  else
    success "Docker version: ${docker_version}"
  fi

  # Check Docker daemon is running
  if ! docker info &>/dev/null; then
    error "Docker daemon is not running"
    info "Start Docker: sudo systemctl start docker"
    exit 1
  fi
  success "Docker daemon is running"
}

check_docker_compose() {
  if ! docker compose version &>/dev/null; then
    error "Docker Compose V2 is not installed"
    info "Install Docker Compose: https://docs.docker.com/compose/install/"
    exit 1
  fi
  local compose_version
  compose_version=$(docker compose version --short 2>/dev/null || echo "0.0")
  success "Docker Compose version: ${compose_version}"
}

check_port() {
  if ss -tlnp 2>/dev/null | grep -q ":${PORT} "; then
    error "Port ${PORT} is already in use"
    ss -tlnp 2>/dev/null | grep ":${PORT} "
    exit 1
  fi
  success "Port ${PORT} is available"
}

install_docker() {
  info "Installing Docker..."
  curl -fsSL https://get.docker.com | sh
  sudo systemctl start docker
  sudo systemctl enable docker
  success "Docker installed successfully"
}

run_prerequisite_checks() {
  separator
  bold "Running prerequisite checks..."
  separator
  check_os
  check_cpu
  check_memory
  check_disk
  check_docker
  check_docker_compose
  check_port
  separator
  success "All prerequisite checks passed"
  separator
}

# ==================== Deploy Functions ====================

get_code() {
  if [[ -d "${INSTALL_DIR}/.git" ]]; then
    info "Using existing repository at ${INSTALL_DIR}..."
    cd "${INSTALL_DIR}"
    # 可选：更新代码到指定版本
    # git fetch --all
    # git checkout "${VERSION}"
    # git pull origin "${VERSION}" || true
  else
    error "Code directory not found at ${INSTALL_DIR}"
    exit 1
  fi
  success "Code ready at ${INSTALL_DIR}"
}

configure_env() {
  local env_path="${INSTALL_DIR}/${ENV_FILE}"

  if [[ -f "${env_path}" ]]; then
    info "Existing .env file found at ${env_path}"
    if [[ "${NON_INTERACTIVE}" == true ]]; then
      info "Non-interactive mode: keeping existing .env"
      return 0
    fi
    read -rp "Overwrite with default template? [y/N] " confirm
    [[ "${confirm,,}" != "y" ]] && return 0
  fi

  info "Generating .env file..."
  cp "${INSTALL_DIR}/server/.env.example" "${env_path}"

  # Update production defaults
  sed -i "s/^NODE_ENV=.*/NODE_ENV=production/" "${env_path}"
  sed -i "s/^LOG_LEVEL=.*/LOG_LEVEL=info/" "${env_path}"
  sed -i "s/^LOG_COLORIZE=.*/LOG_COLORIZE=false/" "${env_path}"

  # Fix OPENCLAW_DATA_DIR to use container-relative path
  # (Docker volume mounts /app/server/data, so use relative path)
  sed -i "s|^OPENCLAW_DATA_DIR=.*|OPENCLAW_DATA_DIR=data/instances|" "${env_path}"

  # Set ENABLE_DOCKER based on --no-docker flag
  if [[ "${NO_DOCKER}" == true ]]; then
    sed -i "s/^ENABLE_DOCKER=.*/ENABLE_DOCKER=false/" "${env_path}" 2>/dev/null || echo "ENABLE_DOCKER=false" >> "${env_path}"
  fi

  success ".env file generated at ${env_path}"
}

configure_compose() {
  info "Configuring docker-compose overrides..."

  # Create override file for bind mount if requested
  if [[ "${USE_BIND_MOUNT}" == true && -n "${DATA_DIR}" ]]; then
    mkdir -p "${DATA_DIR}"

    cat > "${INSTALL_DIR}/docker-compose.override.yml" <<EOF
services:
  asdm-agentorbit-server:
    volumes:
      - ${DATA_DIR}:/app/server/data
    environment:
      - OPENCLAW_DATA_DIR=data/instances
EOF
    # Remove named volume reference since we use bind mount
    info "Using bind mount: ${DATA_DIR} -> /app/server/data"
  fi

  # Remove Docker Socket mount if --no-docker
  if [[ "${NO_DOCKER}" == true ]]; then
    cat > "${INSTALL_DIR}/docker-compose.override.yml" <<EOF
services:
  asdm-agentorbit-server:
    volumes: []
    environment:
      - ENABLE_DOCKER=false
EOF
    # Need to override volumes to remove Docker socket
    # Using override file with empty volumes won't work; use sed
    sed -i '/var\/run\/docker.sock/d' "${INSTALL_DIR}/${COMPOSE_FILE}"
    info "Docker Socket mount disabled"
  fi

  success "docker-compose configuration ready"
}

build_images() {
  info "Building Docker images..."
  cd "${INSTALL_DIR}"

  # Auto-detect Docker GID for socket access
  local docker_gid
  docker_gid=$(getent group docker 2>/dev/null | cut -d: -f3 || echo "988")
  info "Detected Docker GID: ${docker_gid}"

  # Check if we need to login to registry
  local registry_url="asdmimages.azurecr.io"
  if docker compose config | grep -q "${registry_url}"; then
    info "Detected Azure Container Registry: ${registry_url}"
    if ! docker login "${registry_url}" &>/dev/null; then
      warn "Not logged into ${registry_url}. Images will be built but not pushed."
      info "To push images, run: docker login ${registry_url}"
    else
      success "Logged into ${registry_url}"
    fi
  fi

  # Build images
  BASE_PATH="${BASE_PATH}" DOCKER_GID="${docker_gid}" docker compose build
  success "Docker images built successfully"

  # Push images if logged in
  if docker compose config | grep -q "${registry_url}" && docker login "${registry_url}" &>/dev/null; then
    info "Pushing images to registry..."
    docker compose push
    success "Docker images pushed successfully"
  else
    info "Skipping image push (not logged in or no registry configured)"
  fi
}

start_services() {
  info "Starting services..."
  cd "${INSTALL_DIR}"
  
  # Use --no-build flag in start mode to avoid rebuilding
  if [[ "${DEPLOY_MODE}" == "start" ]]; then
    PORT="${PORT}" docker compose up -d --no-build
  else
    PORT="${PORT}" docker compose up -d
  fi
  
  success "Services started"
}

wait_for_healthy() {
  info "Waiting for services to become healthy..."
  cd "${INSTALL_DIR}"

  local max_wait=120
  local waited=0
  local interval=5

  while [[ ${waited} -lt ${max_wait} ]]; do
    local server_healthy=false
    local web_healthy=false

    # Check server health
    if docker compose exec asdm-agentorbit-server node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" &>/dev/null; then
      server_healthy=true
    fi

    # Check web health
    if curl -sf "http://localhost:${PORT}/" > /dev/null 2>&1; then
      web_healthy=true
    fi

    if [[ "${server_healthy}" == true && "${web_healthy}" == true ]]; then
      success "All services are healthy!"
      return 0
    fi

    echo -n "."
    sleep "${interval}"
    waited=$((waited + interval))
  done

  echo ""
  warn "Services did not become healthy within ${max_wait}s. Check logs:"
  info "  docker compose logs"
}

verify_docker_socket() {
  if [[ "${NO_DOCKER}" == true ]]; then
    info "Docker Socket mount is disabled (--no-docker mode)"
    return 0
  fi

  info "Verifying Docker Socket connectivity..."
  cd "${INSTALL_DIR}"

  # Test Docker connection via API
  local docker_status
  docker_status=$(curl -sf "http://localhost:${PORT}/api/infrastructures/docker/localhost/test" 2>/dev/null | grep -o '"status":"[^"]*"' | head -1 || echo "")

  if echo "${docker_status}" | grep -q "connected"; then
    success "Docker Socket is connected (local Docker mode enabled)"
  else
    warn "Could not verify Docker Socket connectivity. Check container logs."
    info "  docker compose logs asdm-agentorbit-server"
  fi
}

print_access_info() {
  separator
  bold "AgentOrbit is deployed and running!"
  separator
  echo ""
  success "Access URL: http://localhost:${PORT}"
  if [[ "${BASE_PATH}" != "/" ]]; then
    success "Access URL (with sub-path): http://localhost:${PORT}${BASE_PATH}"
  fi
  echo ""
  bold "Next steps:"
  echo "  1. Open the AgentOrbit web UI in your browser"
  echo "  2. Navigate to Settings → Model Config"
  echo "  3. Add your model provider (API key, base URL, model ID)"
  echo ""
  bold "Useful commands:"
  echo "  View logs:    cd ${INSTALL_DIR} && docker compose logs -f"
  echo "  Stop:         cd ${INSTALL_DIR} && docker compose down"
  echo "  Restart:      cd ${INSTALL_DIR} && docker compose restart"
  echo "  Update:       cd ${INSTALL_DIR} && git pull && docker compose up -d --build"
  echo ""
  bold "Data locations:"
  if [[ "${USE_BIND_MOUNT}" == true && -n "${DATA_DIR}" ]]; then
    echo "  Data:         ${DATA_DIR} (bind mount)"
  else
    echo "  Data:         Docker named volume 'agentorbit-data'"
    echo "  Uploads:      Docker named volume 'agentorbit-uploads'"
  fi
  echo "  Config:       ${INSTALL_DIR}/${ENV_FILE}"
  separator
}

# ==================== Uninstall ====================

do_uninstall() {
  separator
  bold "Uninstalling AgentOrbit..."
  separator

  if [[ -d "${INSTALL_DIR}" ]]; then
    cd "${INSTALL_DIR}"

    info "Stopping containers..."
    docker compose down 2>/dev/null || true

    if [[ "${NON_INTERACTIVE}" == false ]]; then
      read -rp "Remove Docker volumes (all data will be lost)? [y/N] " confirm
      if [[ "${confirm,,}" == "y" ]]; then
        info "Removing volumes..."
        docker compose down -v 2>/dev/null || true
        docker volume rm agentorbit-data agentorbit-uploads 2>/dev/null || true
        success "Volumes removed"
      fi

      read -rp "Remove installation directory (${INSTALL_DIR})? [y/N] " confirm
      if [[ "${confirm,,}" == "y" ]]; then
        rm -rf "${INSTALL_DIR}"
        success "Installation directory removed"
      fi
    else
      # Non-interactive: stop containers but keep data
      info "Non-interactive mode: containers stopped, data preserved"
    fi
  else
    warn "Installation directory not found: ${INSTALL_DIR}"
  fi

  success "Uninstall complete"
  separator
  exit 0
}

# ==================== Main ====================

main() {
  parse_args "$@"

  if [[ "${UNINSTALL}" == true ]]; then
    do_uninstall
  fi

  separator
  bold "AgentOrbit Deploy — Docker Compose (Production)"
  separator
  echo ""
  info "Mode:      ${DEPLOY_MODE}"
  info "Version:   ${VERSION}"
  info "Port:      ${PORT}"
  info "Base path: ${BASE_PATH}"
  info "Docker:    $([ "${NO_DOCKER}" == true ] && echo "disabled" || echo "enabled (local mode)")"
  [[ -n "${DATA_DIR}" ]] && info "Data dir:  ${DATA_DIR} (bind mount: ${USE_BIND_MOUNT})"
  echo ""

  case "${DEPLOY_MODE}" in
    build)
      run_build_mode
      ;;
    start)
      run_start_mode
      ;;
    full)
      run_full_mode
      ;;
  esac
}

run_build_mode() {
  bold "Running in BUILD mode (image build only)..."
  separator
  
  # Step 1: Prerequisite checks (optional)
  if [[ "${SKIP_CHECK}" == false ]]; then
    run_prerequisite_checks
  fi

  # Step 2: Get code
  get_code

  # Step 3: Configure environment variables
  configure_env

  # Step 4: Configure compose overrides
  configure_compose

  # Step 5: Build images
  build_images

  separator
  success "Build mode completed - Docker images are ready"
  info "To start services, run: bash deploy.sh --mode start"
  separator
}

run_start_mode() {
  bold "Running in START mode (service start only)..."
  separator

  # Step 1: Prerequisite checks (required for start mode)
  if [[ "${SKIP_CHECK}" == false ]]; then
    run_prerequisite_checks
  fi

  # Step 2: Get code
  get_code

  # Step 3: Configure environment variables
  configure_env

  # Step 4: Configure compose overrides
  configure_compose

  # Step 5: Start services (skip build)
  start_services

  # Step 6: Health check
  wait_for_healthy

  # Step 7: Verify Docker Socket
  verify_docker_socket

  # Step 8: Print access info
  print_access_info
}

run_full_mode() {
  bold "Running in FULL mode (complete deployment)..."
  separator

  # Step 1: Prerequisite checks
  if [[ "${SKIP_CHECK}" == false ]]; then
    run_prerequisite_checks
  fi

  # Step 2: Get code
  get_code

  # Step 3: Configure environment variables
  configure_env

  # Step 4: Configure compose overrides
  configure_compose

  # Step 5: Build images
  build_images

  # Step 6: Start services
  start_services

  # Step 7: Health check
  wait_for_healthy

  # Step 8: Verify Docker Socket
  verify_docker_socket

  # Step 9: Print access info
  print_access_info
}

main "$@"
