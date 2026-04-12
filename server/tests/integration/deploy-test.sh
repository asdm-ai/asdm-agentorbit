#!/usr/bin/env bash
#
# AgentOrbit Deployment Verification Test Script
#
# Validates that the deployment (Docker Compose or source code) is working correctly.
# Run this after deploying AgentOrbit to verify the installation.
#
# Usage:
#   bash deploy-test.sh [OPTIONS]
#
# Options:
#   --mode MODE         Test mode: docker | source | auto [default: auto]
#   --port PORT         Web service port [default: 5183]
#   --server-port PORT  Server service port [default: 3001]
#   --skip-cleanup      Skip cleanup after tests
#   --verbose           Enable verbose output
#   --help              Show this help message
#

set -euo pipefail

# ==================== Configuration ====================
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/../../.." && pwd)"

MODE="auto"
PORT="5183"
SERVER_PORT="3001"
SKIP_CLEANUP=false
VERBOSE=false

# Test counters
TESTS_PASSED=0
TESTS_FAILED=0
TESTS_SKIPPED=0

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
success() { echo -e "${GREEN}[PASS]${NC}  $*"; }
warn()    { echo -e "${YELLOW}[SKIP]${NC}  $*"; }
fail()    { echo -e "${RED}[FAIL]${NC}  $*"; }
bold()    { echo -e "${BOLD}$*${NC}"; }

separator() {
  echo -e "${CYAN}──────────────────────────────────────────────────────────${NC}"
}

assert_ok() {
  local test_name="$1"
  shift
  if "$@" &>/dev/null; then
    success "${test_name}"
    ((TESTS_PASSED++))
  else
    fail "${test_name}"
    ((TESTS_FAILED++))
    if [[ "${VERBOSE}" == true ]]; then
      "$@" 2>&1 | sed 's/^/  /'
    fi
  fi
}

skip_test() {
  local test_name="$1"
  local reason="${2:-skipped}"
  warn "${test_name} (${reason})"
  ((TESTS_SKIPPED++))
}

# ==================== Help ====================

show_help() {
  cat <<EOF
${BOLD}AgentOrbit Deployment Verification Test Script${NC}

${BOLD}USAGE${NC}
  bash deploy-test.sh [OPTIONS]

${BOLD}OPTIONS${NC}
  --mode MODE         Test mode: docker | source | auto [default: auto]
  --port PORT         Web service port [default: 5183]
  --server-port PORT  Server service port [default: 3001]
  --skip-cleanup      Skip cleanup after tests
  --verbose           Enable verbose output
  --help              Show this help message

${BOLD}MODES${NC}
  docker    Test Docker Compose deployment
  source    Test source code deployment
  auto      Auto-detect based on running services

EOF
  exit 0
}

# ==================== Parse Arguments ====================

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --mode)         MODE="$2"; shift 2 ;;
      --port)         PORT="$2"; shift 2 ;;
      --server-port)  SERVER_PORT="$2"; shift 2 ;;
      --skip-cleanup) SKIP_CLEANUP=true; shift ;;
      --verbose)      VERBOSE=true; shift ;;
      --help|-h)      show_help ;;
      *)              error "Unknown option: $1"; show_help ;;
    esac
  done
}

# ==================== Detect Mode ====================

detect_mode() {
  if [[ "${MODE}" == "auto" ]]; then
    if docker ps 2>/dev/null | grep -q "asdm-agentorbit"; then
      MODE="docker"
      info "Auto-detected: Docker Compose deployment"
    elif pgrep -f "node.*dist/index.js" &>/dev/null; then
      MODE="source"
      info "Auto-detected: Source code deployment"
    else
      MODE="docker"
      info "Could not auto-detect, defaulting to Docker mode"
    fi
  fi
  info "Test mode: ${MODE}"
}

# ==================== Test Functions ====================

test_web_accessible() {
  assert_ok "Web UI accessible (HTTP 200)" curl -sf -o /dev/null "http://localhost:${PORT}/"
}

test_api_health() {
  assert_ok "API health endpoint" curl -sf "http://localhost:${SERVER_PORT}/health"
}

test_api_health_via_web() {
  assert_ok "API health via web proxy" curl -sf -o /dev/null "http://localhost:${PORT}/api/health"
}

test_infrastructure_docker_init() {
  local response
  response=$(curl -sf "http://localhost:${SERVER_PORT}/api/infrastructures/docker" 2>/dev/null || echo "")
  if echo "${response}" | grep -q '"id":"localhost"'; then
    success "Infrastructure: Docker localhost config auto-created"
    ((TESTS_PASSED++))
  else
    fail "Infrastructure: Docker localhost config not found"
    ((TESTS_FAILED++))
  fi
}

test_infrastructure_images_init() {
  local response
  response=$(curl -sf "http://localhost:${SERVER_PORT}/api/infrastructures/images" 2>/dev/null || echo "")
  if echo "${response}" | grep -q '"defaultImage"'; then
    success "Infrastructure: Default image config exists"
    ((TESTS_PASSED++))
  else
    fail "Infrastructure: Default image config not found"
    ((TESTS_FAILED++))
  fi
}

test_model_config_init() {
  local response
  response=$(curl -sf "http://localhost:${SERVER_PORT}/api/models/providers" 2>/dev/null || echo "")
  if echo "${response}" | grep -q '"providers"'; then
    success "Model config: Providers list accessible"
    ((TESTS_PASSED++))
  else
    fail "Model config: Providers list not accessible"
    ((TESTS_FAILED++))
  fi
}

test_docker_socket_connection() {
  if [[ "${MODE}" != "docker" ]]; then
    skip_test "Docker Socket: connection test" "only for Docker mode"
    return
  fi

  local response
  response=$(curl -sf -X POST "http://localhost:${SERVER_PORT}/api/infrastructures/docker/localhost/test" 2>/dev/null || echo "")
  if echo "${response}" | grep -q '"status":"connected"'; then
    success "Docker Socket: connected"
    ((TESTS_PASSED++))
  else
    warn "Docker Socket: not connected (may be disabled with --no-docker)"
    ((TESTS_SKIPPED++))
  fi
}

test_websocket_endpoint() {
  local response_code
  response_code=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${SERVER_PORT}/ws" 2>/dev/null || echo "000")
  if [[ "${response_code}" =~ ^(101|400|426)$ ]]; then
    success "WebSocket endpoint: accessible"
    ((TESTS_PASSED++))
  else
    fail "WebSocket endpoint: not accessible (HTTP ${response_code})"
    ((TESTS_FAILED++))
  fi
}

# Docker-specific tests
test_docker_containers_running() {
  if [[ "${MODE}" != "docker" ]]; then
    skip_test "Docker containers: running" "only for Docker mode"
    return
  fi

  local server_running web_running
  server_running=$(docker ps --filter "name=asdm-agentorbit-server" --filter "status=running" -q 2>/dev/null || echo "")
  web_running=$(docker ps --filter "name=asdm-agentorbit-web" --filter "status=running" -q 2>/dev/null || echo "")

  if [[ -n "${server_running}" ]]; then
    success "Docker: server container running"
    ((TESTS_PASSED++))
  else
    fail "Docker: server container not running"
    ((TESTS_FAILED++))
  fi

  if [[ -n "${web_running}" ]]; then
    success "Docker: web container running"
    ((TESTS_PASSED++))
  else
    fail "Docker: web container not running"
    ((TESTS_FAILED++))
  fi
}

test_docker_containers_healthy() {
  if [[ "${MODE}" != "docker" ]]; then
    skip_test "Docker containers: healthy" "only for Docker mode"
    return
  fi

  local server_health web_health
  server_health=$(docker inspect --format='{{.State.Health.Status}}' asdm-agentorbit-server 2>/dev/null || echo "unknown")
  web_health=$(docker inspect --format='{{.State.Health.Status}}' asdm-agentorbit-web 2>/dev/null || echo "unknown")

  if [[ "${server_health}" == "healthy" ]]; then
    success "Docker: server container healthy"
    ((TESTS_PASSED++))
  else
    fail "Docker: server container not healthy (status: ${server_health})"
    ((TESTS_FAILED++))
  fi

  if [[ "${web_health}" == "healthy" ]]; then
    success "Docker: web container healthy"
    ((TESTS_PASSED++))
  else
    fail "Docker: web container not healthy (status: ${web_health})"
    ((TESTS_FAILED++))
  fi
}

test_docker_data_volume() {
  if [[ "${MODE}" != "docker" ]]; then
    skip_test "Docker data volume: exists" "only for Docker mode"
    return
  fi

  if docker volume inspect agentorbit-data &>/dev/null; then
    success "Docker: data volume exists (agentorbit-data)"
    ((TESTS_PASSED++))
  else
    fail "Docker: data volume not found (agentorbit-data)"
    ((TESTS_FAILED++))
  fi
}

test_docker_data_persistence() {
  if [[ "${MODE}" != "docker" ]]; then
    skip_test "Docker data: persistence" "only for Docker mode"
    return
  fi

  local data_content
  data_content=$(docker exec asdm-agentorbit-server ls /app/server/data/ 2>/dev/null || echo "")
  if [[ "${data_content}" == *"instances"* ]]; then
    success "Docker: data directory has content"
    ((TESTS_PASSED++))
  else
    fail "Docker: data directory appears empty"
    ((TESTS_FAILED++))
  fi
}

test_docker_non_root() {
  if [[ "${MODE}" != "docker" ]]; then
    skip_test "Docker: non-root user" "only for Docker mode"
    return
  fi

  local server_user web_user
  server_user=$(docker exec asdm-agentorbit-server whoami 2>/dev/null || echo "unknown")
  web_user=$(docker exec asdm-agentorbit-web whoami 2>/dev/null || echo "unknown")

  if [[ "${server_user}" != "root" ]]; then
    success "Docker: server running as non-root (${server_user})"
    ((TESTS_PASSED++))
  else
    fail "Docker: server running as root (security risk)"
    ((TESTS_FAILED++))
  fi

  if [[ "${web_user}" != "root" ]]; then
    success "Docker: web running as non-root (${web_user})"
    ((TESTS_PASSED++))
  else
    fail "Docker: web running as root (security risk)"
    ((TESTS_FAILED++))
  fi
}

# Source-specific tests
test_source_process_running() {
  if [[ "${MODE}" != "source" ]]; then
    skip_test "Source: process running" "only for source mode"
    return
  fi

  if pgrep -f "node.*dist/index.js" &>/dev/null; then
    success "Source: server process running"
    ((TESTS_PASSED++))
  else
    fail "Source: server process not running"
    ((TESTS_FAILED++))
  fi
}

test_source_data_dir() {
  if [[ "${MODE}" != "source" ]]; then
    skip_test "Source: data directory" "only for source mode"
    return
  fi

  local data_dir="${PROJECT_DIR}/data"
  if [[ -d "${data_dir}/instances" ]] && [[ -d "${data_dir}/infrastructures" ]]; then
    success "Source: data directory structure correct"
    ((TESTS_PASSED++))
  else
    fail "Source: data directory structure missing"
    ((TESTS_FAILED++))
  fi
}

# Port conflict test
test_port_not_conflicting() {
  local port_status
  port_status=$(ss -tlnp 2>/dev/null | grep -c ":${PORT} " || echo "0")
  if [[ "${port_status}" -le 1 ]]; then
    success "Port ${PORT}: available (no conflicts)"
    ((TESTS_PASSED++))
  else
    fail "Port ${PORT}: multiple listeners detected"
    ((TESTS_FAILED++))
  fi
}

# ==================== Run Tests ====================

run_all_tests() {
  separator
  bold "Running deployment verification tests..."
  separator
  echo ""

  # Basic connectivity tests
  bold "--- Connectivity ---"
  test_web_accessible
  test_api_health
  test_api_health_via_web
  test_websocket_endpoint
  test_port_not_conflicting
  echo ""

  # Initialization tests
  bold "--- Initialization ---"
  test_infrastructure_docker_init
  test_infrastructure_images_init
  test_model_config_init
  echo ""

  # Docker Socket test
  bold "--- Docker Socket ---"
  test_docker_socket_connection
  echo ""

  # Mode-specific tests
  if [[ "${MODE}" == "docker" ]]; then
    bold "--- Docker Compose ---"
    test_docker_containers_running
    test_docker_containers_healthy
    test_docker_data_volume
    test_docker_data_persistence
    test_docker_non_root
    echo ""
  else
    bold "--- Source Code ---"
    test_source_process_running
    test_source_data_dir
    echo ""
  fi
}

print_summary() {
  separator
  bold "Test Summary"
  separator
  echo ""
  success "Passed:  ${TESTS_PASSED}"
  fail "Failed:  ${TESTS_FAILED}"
  warn "Skipped: ${TESTS_SKIPPED}"
  echo ""

  local total=$((TESTS_PASSED + TESTS_FAILED + TESTS_SKIPPED))
  if [[ ${TESTS_FAILED} -eq 0 ]]; then
    success "All tests passed! (${TESTS_PASSED}/${total})"
    separator
    return 0
  else
    fail "${TESTS_FAILED} test(s) failed (${TESTS_PASSED}/${total} passed)"
    separator
    return 1
  fi
}

# ==================== Main ====================

main() {
  parse_args "$@"
  detect_mode
  run_all_tests
  print_summary
}

main "$@"
