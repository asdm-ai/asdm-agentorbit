#!/usr/bin/env bash
#
# AgentOrbit Dev Setup Script — Source Code (Development & Testing Only)
#
# ⚠️  WARNING: This script is for DEVELOPMENT AND TESTING ONLY.
#     For production deployment, use deploy.sh (Docker Compose).
#
# Usage:
#   bash dev-setup.sh [OPTIONS]
#   bash dev-setup.sh [start|stop|restart|status]
#
# Options:
#   --port PORT             Web service port [default: 5183]
#   --server-port PORT      Server service port [default: 3001]
#   --data-dir DIR          Data storage directory [default: ./data]
#   --install-deps          Auto-install missing dependencies (Node.js, pnpm)
#   --daemon                Run in background mode (default: foreground)
#   --skip-check            Skip prerequisite checks
#   --non-interactive       Non-interactive mode
#   --uninstall             Stop processes and clean up data
#   --help                  Show this help message
#

set -euo pipefail

# ==================== Configuration ====================
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="${SCRIPT_DIR}/.dev-pids"
LOG_DIR="${SCRIPT_DIR}/logs"

# Default values
PORT="5183"
SERVER_PORT="3001"
DATA_DIR="${SCRIPT_DIR}/data"
INSTALL_DEPS=false
DAEMON=false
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
NC='\033[0m'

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
${BOLD}AgentOrbit Dev Setup Script — Source Code (Development & Testing Only)${NC}

${RED}⚠️  WARNING: This script is for DEVELOPMENT AND TESTING ONLY.
    For production deployment, use deploy.sh (Docker Compose).${NC}

${BOLD}USAGE${NC}
  bash dev-setup.sh [OPTIONS]
  bash dev-setup.sh [start|stop|restart|status]

${BOLD}OPTIONS${NC}
  --port PORT             Web service port [default: 5183]
  --server-port PORT      Server service port [default: 3001]
  --data-dir DIR          Data storage directory [default: ./data]
  --install-deps          Auto-install missing dependencies (Node.js, pnpm)
  --daemon                Run in background mode (default: foreground)
  --skip-check            Skip prerequisite checks
  --non-interactive       Non-interactive mode
  --uninstall             Stop processes and clean up data
  --help                  Show this help message

${BOLD}COMMANDS${NC}
  start                   Start services (same as running without command)
  stop                    Stop background services
  restart                 Restart background services
  status                  Show service status

${BOLD}EXAMPLES${NC}
  # Basic start (development mode, foreground)
  bash dev-setup.sh

  # Auto-install dependencies
  bash dev-setup.sh --install-deps

  # Specify ports
  bash dev-setup.sh --port 8080 --server-port 3002

  # Background mode
  bash dev-setup.sh --daemon

  # CI/CD
  bash dev-setup.sh --skip-check --non-interactive --install-deps --daemon

  # Stop background services
  bash dev-setup.sh stop

  # Uninstall
  bash dev-setup.sh --uninstall

${BOLD}REQUIREMENTS${NC}
  Node.js >= 20.0, pnpm >= 8.0, Git >= 2.30

EOF
  exit 0
}

# ==================== Parse Arguments ====================

parse_args() {
  # Handle positional commands
  if [[ $# -eq 1 && "$1" != --* ]]; then
    case "$1" in
      start)   return ;;
      stop)    do_stop; exit 0 ;;
      restart) do_stop; return ;;
      status)  do_status; exit 0 ;;
      *)       error "Unknown command: $1"; show_help ;;
    esac
  fi

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --port)          PORT="$2"; shift 2 ;;
      --server-port)   SERVER_PORT="$2"; shift 2 ;;
      --data-dir)      DATA_DIR="$2"; shift 2 ;;
      --install-deps)  INSTALL_DEPS=true; shift ;;
      --daemon)        DAEMON=true; shift ;;
      --skip-check)    SKIP_CHECK=true; shift ;;
      --non-interactive) NON_INTERACTIVE=true; shift ;;
      --uninstall)     UNINSTALL=true; shift ;;
      --help|-h)       show_help ;;
      start|stop|restart|status) ;; # handled above
      *) error "Unknown option: $1"; show_help ;;
    esac
  done
}

# ==================== Prerequisite Checks ====================

check_node() {
  if ! command -v node &>/dev/null; then
    warn "Node.js is not installed"
    if [[ "${INSTALL_DEPS}" == true ]]; then
      install_node
    else
      error "Node.js >= 20.0 is required. Install with: nvm install 22 or use --install-deps"
      exit 1
    fi
    return
  fi

  local node_version
  node_version=$(node --version | sed 's/v//' | cut -d. -f1)
  if [[ "${node_version}" -lt 20 ]]; then
    error "Node.js version too old (found: $(node --version), required: >= 20.0)"
    if [[ "${INSTALL_DEPS}" == true ]]; then
      install_node
    else
      exit 1
    fi
    return
  fi
  success "Node.js: $(node --version)"
}

check_pnpm() {
  if ! command -v pnpm &>/dev/null; then
    warn "pnpm is not installed"
    if [[ "${INSTALL_DEPS}" == true ]]; then
      install_pnpm
    else
      error "pnpm >= 8.0 is required. Install with: npm install -g pnpm or use --install-deps"
      exit 1
    fi
    return
  fi

  local pnpm_version
  pnpm_version=$(pnpm --version | cut -d. -f1)
  if [[ "${pnpm_version}" -lt 8 ]]; then
    error "pnpm version too old (found: $(pnpm --version), required: >= 8.0)"
    if [[ "${INSTALL_DEPS}" == true ]]; then
      install_pnpm
    else
      exit 1
    fi
    return
  fi
  success "pnpm: $(pnpm --version)"
}

check_git() {
  if ! command -v git &>/dev/null; then
    error "Git is not installed"
    exit 1
  fi
  success "Git: $(git --version)"
}

check_port_available() {
  for p in "${SERVER_PORT}" "${PORT}"; do
    if ss -tlnp 2>/dev/null | grep -q ":${p} "; then
      error "Port ${p} is already in use"
      ss -tlnp 2>/dev/null | grep ":${p} "
      exit 1
    fi
  done
  success "Ports ${SERVER_PORT} and ${PORT} are available"
}

install_node() {
  info "Installing Node.js via nvm..."
  if ! command -v nvm &>/dev/null; then
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
    source "${HOME}/.nvm/nvm.sh"
  fi
  nvm install 22
  nvm use 22
  success "Node.js installed: $(node --version)"
}

install_pnpm() {
  info "Installing pnpm..."
  corepack enable
  corepack prepare pnpm@8.15.0 --activate
  success "pnpm installed: $(pnpm --version)"
}

run_prerequisite_checks() {
  separator
  bold "Running prerequisite checks..."
  separator

  # OS check (advisory only)
  if [[ -f /etc/os-release ]]; then
    source /etc/os-release
    info "OS: ${PRETTY_NAME} (advisory only for dev mode)"
  fi

  # Resource checks (advisory only)
  local cpus mem_gb
  cpus=$(nproc 2>/dev/null || echo "?")
  mem_gb=$(free -g 2>/dev/null | awk '/^Mem:/{print $2}' || echo "?")
  info "CPU: ${cpus} cores, Memory: ${mem_gb}GB (advisory only for dev mode)"

  check_node
  check_pnpm
  check_git
  check_port_available

  separator
  success "All prerequisite checks passed"
  separator
}

# ==================== Dev Functions ====================

print_dev_warning() {
  echo ""
  echo -e "${RED}${BOLD}╔══════════════════════════════════════════════════════════════╗${NC}"
  echo -e "${RED}${BOLD}║  ⚠️  DEVELOPMENT & TESTING ONLY                              ║${NC}"
  echo -e "${RED}${BOLD}║                                                              ║${NC}"
  echo -e "${RED}${BOLD}║  This mode is NOT suitable for production use.               ║${NC}"
  echo -e "${RED}${BOLD}║  For production deployment, use deploy.sh (Docker Compose).  ║${NC}"
  echo -e "${RED}${BOLD}╚══════════════════════════════════════════════════════════════╝${NC}"
  echo ""
}

configure_env() {
  local env_path="${SCRIPT_DIR}/server/.env"

  if [[ -f "${env_path}" ]]; then
    info "Existing .env file found"
    return 0
  fi

  info "Generating .env file from template..."
  cp "${SCRIPT_DIR}/server/.env.example" "${env_path}"

  # Override for development
  sed -i "s/^NODE_ENV=.*/NODE_ENV=development/" "${env_path}"
  sed -i "s/^LOG_LEVEL=.*/LOG_LEVEL=debug/" "${env_path}"
  sed -i "s/^LOG_COLORIZE=.*/LOG_COLORIZE=true/" "${env_path}"

  # Set data directory
  sed -i "s|^OPENCLAW_DATA_DIR=.*|OPENCLAW_DATA_DIR=${DATA_DIR}/instances|" "${env_path}"

  success ".env file generated"
}

install_dependencies() {
  info "Installing dependencies..."
  cd "${SCRIPT_DIR}"
  pnpm install --frozen-lockfile 2>/dev/null || pnpm install
  success "Dependencies installed"
}

build_project() {
  info "Building project..."
  cd "${SCRIPT_DIR}"
  pnpm run build
  success "Project built successfully"
}

# ==================== Process Management ====================

ensure_pid_dir() {
  mkdir -p "${PID_DIR}" "${LOG_DIR}"
}

save_pid() {
  local name="$1"
  local pid="$2"
  echo "${pid}" > "${PID_DIR}/${name}.pid"
}

read_pid() {
  local name="$1"
  local pid_file="${PID_DIR}/${name}.pid"
  if [[ -f "${pid_file}" ]]; then
    cat "${pid_file}"
  fi
}

is_process_running() {
  local pid="$1"
  [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null
}

start_server() {
  info "Starting server on port ${SERVER_PORT}..."

  cd "${SCRIPT_DIR}"

  # Export environment for the server process
  export PORT="${SERVER_PORT}"
  export OPENCLAW_DATA_DIR="${DATA_DIR}/instances"

  if [[ "${DAEMON}" == true ]]; then
    nohup node server/dist/index.js > "${LOG_DIR}/server.log" 2>&1 &
    save_pid "server" "$!"
    success "Server started (PID: $!, log: ${LOG_DIR}/server.log)"
  else
    node server/dist/index.js
  fi
}

start_web() {
  info "Starting web dev server on port ${PORT}..."

  cd "${SCRIPT_DIR}"

  if [[ "${DAEMON}" == true ]]; then
    cd "${SCRIPT_DIR}/web"
    nohup bash node_modules/.bin/vite preview --port "${PORT}" --host > "${LOG_DIR}/web.log" 2>&1 &
    cd "${SCRIPT_DIR}"
    save_pid "web" "$!"
    success "Web started (PID: $!, log: ${LOG_DIR}/web.log)"
  else
    # In foreground mode, use pnpm dev for hot reload
    PORT="${PORT}" pnpm dev:web
  fi
}

wait_for_health() {
  info "Waiting for server to be healthy..."
  local max_wait=30
  local waited=0
  while [[ ${waited} -lt ${max_wait} ]]; do
    if curl -sf "http://localhost:${SERVER_PORT}/health" > /dev/null 2>&1; then
      success "Server is healthy"
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done
  warn "Server health check timed out. Check logs at ${LOG_DIR}/server.log"
}

do_stop() {
  info "Stopping services..."

  for name in server web; do
    local pid
    pid=$(read_pid "${name}")
    if [[ -n "${pid}" ]] && is_process_running "${pid}"; then
      kill "${pid}" 2>/dev/null || true
      success "${name} stopped (PID: ${pid})"
    else
      info "${name} is not running"
    fi
    rm -f "${PID_DIR}/${name}.pid"
  done
}

do_status() {
  separator
  bold "AgentOrbit Dev Services Status"
  separator

  for name in server web; do
    local pid
    pid=$(read_pid "${name}")
    if [[ -n "${pid}" ]] && is_process_running "${pid}"; then
      success "${name}: running (PID: ${pid})"
    else
      info "${name}: not running"
    fi
  done

  separator
}

print_access_info() {
  separator
  bold "AgentOrbit Dev Server is running!"
  separator
  echo ""
  success "Access URL: http://localhost:${PORT}"
  echo ""
  bold "Next steps:"
  echo "  1. Open the AgentOrbit web UI in your browser"
  echo "  2. Navigate to Settings → Model Config"
  echo "  3. Add your model provider (API key, base URL, model ID)"
  echo ""
  bold "Useful commands:"
  echo "  View server log:  tail -f ${LOG_DIR}/server.log"
  echo "  View web log:     tail -f ${LOG_DIR}/web.log"
  echo "  Stop services:    bash dev-setup.sh stop"
  echo "  Check status:     bash dev-setup.sh status"
  echo ""
  bold "Data directory: ${DATA_DIR}"
  echo ""
  echo -e "${YELLOW}${BOLD}⚠️  Remember: This is for development & testing only!${NC}"
  echo -e "${YELLOW}${BOLD}   For production, use deploy.sh (Docker Compose).${NC}"
  separator
}

# ==================== Uninstall ====================

do_uninstall() {
  separator
  bold "Uninstalling AgentOrbit (dev mode)..."
  separator

  do_stop

  if [[ "${NON_INTERACTIVE}" == false ]]; then
    read -rp "Remove data directory (${DATA_DIR})? [y/N] " confirm
    if [[ "${confirm,,}" == "y" ]]; then
      rm -rf "${DATA_DIR}"
      success "Data directory removed"
    fi

    read -rp "Remove log directory (${LOG_DIR})? [y/N] " confirm
    if [[ "${confirm,,}" == "y" ]]; then
      rm -rf "${LOG_DIR}"
      success "Log directory removed"
    fi

    read -rp "Remove PID directory (${PID_DIR})? [y/N] " confirm
    if [[ "${confirm,,}" == "y" ]]; then
      rm -rf "${PID_DIR}"
      success "PID directory removed"
    fi
  else
    # Non-interactive: stop but keep data
    rm -rf "${PID_DIR}" "${LOG_DIR}"
    info "Non-interactive mode: processes stopped, data preserved"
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

  print_dev_warning

  separator
  bold "AgentOrbit Dev Setup — Source Code (Development & Testing)"
  separator
  echo ""
  info "Server port: ${SERVER_PORT}"
  info "Web port:    ${PORT}"
  info "Data dir:    ${DATA_DIR}"
  info "Mode:        $([ "${DAEMON}" == true ] && echo "background (daemon)" || echo "foreground (dev)")"
  echo ""

  # Step 1: Prerequisite checks
  if [[ "${SKIP_CHECK}" == false ]]; then
    run_prerequisite_checks
  fi

  # Step 2: Configure environment variables
  configure_env

  # Step 3: Install dependencies
  install_dependencies

  # Step 4: Build project
  build_project

  # Step 5: Ensure PID directory
  ensure_pid_dir

  # Step 6: Start services
  if [[ "${DAEMON}" == true ]]; then
    start_server
    start_web

    # Step 7: Health check
    wait_for_health

    # Step 8: Print access info
    print_access_info
  else
    # Foreground mode: start server in background, then web in foreground
    info "Starting server in background..."
    cd "${SCRIPT_DIR}"
    PORT="${SERVER_PORT}" OPENCLAW_DATA_DIR="${DATA_DIR}/instances" nohup node server/dist/index.js > "${LOG_DIR:-/tmp}/server-dev.log" 2>&1 &
    SERVER_PID=$!
    mkdir -p "${PID_DIR}" "${LOG_DIR}"
    save_pid "server" "${SERVER_PID}"

    sleep 3
    if is_process_running "${SERVER_PID}"; then
      success "Server started (PID: ${SERVER_PID})"
    else
      error "Server failed to start. Check logs at ${LOG_DIR:-/tmp}/server-dev.log"
      exit 1
    fi

    wait_for_health

    echo ""
    success "Access URL: http://localhost:${PORT}"
    info "Server running in background (PID: ${SERVER_PID})"
    info "Press Ctrl+C to stop the web dev server"
    info "Use 'bash dev-setup.sh stop' to stop all services"
    echo ""

    # Start web dev server in foreground (supports hot reload)
    cd "${SCRIPT_DIR}"
    PORT="${PORT}" pnpm dev:web
  fi
}

main "$@"
