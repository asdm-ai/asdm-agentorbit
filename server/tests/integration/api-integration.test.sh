#!/bin/bash

# 实例 API 集成测试脚本

BASE_URL="http://localhost:3001/api/instances"
TEST_RESULTS="tests/results/api-integration/test-results-$(date +%Y%m%d-%H%M%S).json"
TEMP_FILE_DIR="tests/results/api-integration"
mkdir -p "$TEMP_FILE_DIR"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 测试结果
TESTS=()
PASSED=0
FAILED=0

# 日志函数
log() {
    echo -e "${CYAN}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

log_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

log_error() {
    echo -e "${RED}✗ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

log_info() {
    echo -e "${BLUE}ℹ $1${NC}"
}

# 记录测试结果
record_test() {
    local name="$1"
    local passed="$2"
    local message="$3"
    
    TESTS+=("{\"name\": \"$name\", \"passed\": $passed, \"message\": \"$message\", \"timestamp\": \"$(date -Iseconds)\"}")
    
    if [ "$passed" = "true" ]; then
        ((PASSED++))
    else
        ((FAILED++))
    fi
}

# 检查服务器状态
check_server() {
    log "检查服务器状态..."
    if curl -s http://localhost:3001/health > /dev/null; then
        log_success "服务器运行正常"
        return 0
    else
        log_error "服务器未运行，请先启动服务器: npm run dev"
        return 1
    fi
}

# 检查依赖
check_dependencies() {
    log "检查依赖..."
    if ! command -v jq &> /dev/null; then
        log_error "需要安装 jq 工具: sudo apt-get install jq"
        return 1
    fi
    
    if ! command -v curl &> /dev/null; then
        log_error "需要安装 curl 工具"
        return 1
    fi
    
    log_success "所有依赖已安装"
    return 0
}

# 清理函数
cleanup() {
    log "清理测试数据..."
    
    # 删除所有测试实例
    local instances=$(curl -s "$BASE_URL" | jq -r '.data[]?.id' 2>/dev/null || echo "")
    for id in $instances; do
        if [ -n "$id" ]; then
            log "删除实例: $id"
            curl -s -X DELETE "$BASE_URL/$id?removeData=true" > /dev/null
        fi
    done
}

# 测试 1: 获取所有实例
test_get_all_instances() {
    log "测试 1: 获取所有实例列表（初始状态）"
    local response=$(curl -s "$BASE_URL")
    local success=$(echo "$response" | jq -r '.success')
    local data=$(echo "$response" | jq -r '.data')
    
    if [ "$success" = "true" ] && [ "$data" != "null" ]; then
        log_success "获取实例列表成功"
        record_test "获取所有实例" true "初始状态应为空数组"
    else
        log_error "获取实例列表失败"
        record_test "获取所有实例" false "响应格式错误"
    fi
}

# 测试 2: 创建 Docker 实例
test_create_docker_instance() {
    log "测试 2: 创建 Docker 实例"
    local response=$(curl -s -X POST "$BASE_URL" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "测试 Docker 实例",
            "type": "docker",
            "cpu": "1",
            "memory": "4Gi"
        }')
    
    local success=$(echo "$response" | jq -r '.success')
    local instance_id=$(echo "$response" | jq -r '.data.id')
    
    if [ "$success" = "true" ] && [ "$instance_id" != "null" ]; then
        log_success "创建 Docker 实例成功 (ID: $instance_id)"
        record_test "创建 Docker 实例" true "实例创建成功"
        echo "$instance_id" > "$TEMP_FILE_DIR/docker_instance_id.txt"
    else
        log_error "创建 Docker 实例失败"
        record_test "创建 Docker 实例" false "响应格式错误"
    fi
}

# 测试 3: 获取实例详情
test_get_instance_details() {
    local docker_id=$(cat "$TEMP_FILE_DIR/docker_instance_id.txt" 2>/dev/null)
    if [ -z "$docker_id" ]; then
        log_warning "跳过实例详情测试（Docker 实例不存在）"
        return
    fi
    
    log "测试 3: 获取 Docker 实例详情"
    local response=$(curl -s "$BASE_URL/$docker_id")
    local success=$(echo "$response" | jq -r '.success')
    local instance_name=$(echo "$response" | jq -r '.data.name')
    
    if [ "$success" = "true" ] && [ "$instance_name" = "测试 Docker 实例" ]; then
        log_success "获取实例详情成功"
        record_test "获取实例详情" true "实例详情正确"
    else
        log_error "获取实例详情失败"
        record_test "获取实例详情" false "响应格式错误"
    fi
}

# 测试 4: 按类型过滤
test_filter_by_type() {
    log "测试 4: 按类型过滤（Docker）"
    local response=$(curl -s "$BASE_URL/type/docker")
    local success=$(echo "$response" | jq -r '.success')
    local data=$(echo "$response" | jq -r '.data')
    
    if [ "$success" = "true" ] && [ "$data" != "null" ]; then
        log_success "按类型过滤成功"
        record_test "按类型过滤" true "Docker 实例过滤正确"
    else
        log_error "按类型过滤失败"
        record_test "按类型过滤" false "响应格式错误"
    fi
}

# 测试 6: 按状态过滤
test_filter_by_status() {
    log "测试 6: 按状态过滤（creating）"
    local response=$(curl -s "$BASE_URL/status/creating")
    local success=$(echo "$response" | jq -r '.success')
    local data=$(echo "$response" | jq -r '.data')
    
    if [ "$success" = "true" ] && [ "$data" != "null" ]; then
        log_success "按状态过滤成功"
        record_test "按状态过滤" true "创建状态实例过滤正确"
    else
        log_error "按状态过滤失败"
        record_test "按状态过滤" false "响应格式错误"
    fi
}

# 测试 7: 停止并启动实例（先停止再启动，验证完整生命周期）
test_start_instance() {
    local docker_id=$(cat "$TEMP_FILE_DIR/docker_instance_id.txt" 2>/dev/null)
    if [ -z "$docker_id" ]; then
        log_warning "跳过启动实例测试（Docker 实例不存在）"
        return
    fi
    
    # 先停止实例
    log "测试 7: 停止 Docker 实例（为启动测试做准备）"
    curl -s -X POST "$BASE_URL/$docker_id/stop" > /dev/null
    sleep 2
    
    log "测试 7: 启动 Docker 实例"
    local response=$(curl -s -X POST "$BASE_URL/$docker_id/start")
    local success=$(echo "$response" | jq -r '.success')
    local status=$(echo "$response" | jq -r '.data.status')
    
    if [ "$success" = "true" ] && [ "$status" = "running" ]; then
        log_success "启动实例成功"
        record_test "启动实例" true "实例状态变为 running"
    else
        log_error "启动实例失败"
        record_test "启动实例" false "实例状态未变为 running"
    fi
}

# 测试 7: 停止实例
test_stop_instance() {
    local docker_id=$(cat "$TEMP_FILE_DIR/docker_instance_id.txt" 2>/dev/null)
    if [ -z "$docker_id" ]; then
        log_warning "跳过停止实例测试（Docker 实例不存在）"
        return
    fi
    
    log "测试 7: 停止 Docker 实例"
    local response=$(curl -s -X POST "$BASE_URL/$docker_id/stop")
    local success=$(echo "$response" | jq -r '.success')
    local status=$(echo "$response" | jq -r '.data.status')
    
    if [ "$success" = "true" ] && [ "$status" = "stopped" ]; then
        log_success "停止实例成功"
        record_test "停止实例" true "实例状态变为 stopped"
    else
        log_error "停止实例失败"
        record_test "停止实例" false "实例状态未变为 stopped"
    fi
}

# 测试 8: 删除实例
test_delete_instance() {
    local docker_id=$(cat "$TEMP_FILE_DIR/docker_instance_id.txt" 2>/dev/null)
    if [ -z "$docker_id" ]; then
        log_warning "跳过删除实例测试（Docker 实例不存在）"
        return
    fi
    
    log "测试 8: 删除 Docker 实例"
    local response=$(curl -s -X DELETE "$BASE_URL/$docker_id?removeData=true")
    local success=$(echo "$response" | jq -r '.success')
    
    if [ "$success" = "true" ]; then
        log_success "删除实例成功"
        record_test "删除实例" true "Docker 实例删除成功"
    else
        log_error "删除实例失败"
        record_test "删除实例" false "删除操作失败"
    fi
}

# 测试 9: 最终验证
test_final_verification() {
    log "测试 9: 最终验证"
    
    # 删除 Docker 实例后应无剩余实例
    local response=$(curl -s "$BASE_URL")
    local instance_count=$(echo "$response" | jq -r '.data | length')
    
    if [ "$instance_count" -eq 0 ]; then
        log_success "最终验证通过：所有实例已清理"
        record_test "最终验证" true "实例数量正确"
    else
        log_error "最终验证失败：存在 $instance_count 个残留实例"
        record_test "最终验证" false "实例数量应为 0"
    fi
}

# 保存测试结果
save_results() {
    log "保存测试结果..."
    
    local total=$((PASSED + FAILED))
    local timestamp=$(date -Iseconds)
    
    # 创建测试目录
    mkdir -p "$(dirname "$TEST_RESULTS")"
    
    # 用 jq 构建完整的 JSON 结果
    local tests_json=""
    for ((i=0; i<${#TESTS[@]}; i++)); do
        if [ $i -gt 0 ]; then
            tests_json+=","
        fi
        tests_json+="${TESTS[$i]}"
    done
    
    jq -n \
        --argjson total "$total" \
        --argjson passed "$PASSED" \
        --argjson failed "$FAILED" \
        --arg timestamp "$timestamp" \
        --argjson tests "[$tests_json]" \
        '{summary: {total: $total, passed: $passed, failed: $failed, timestamp: $timestamp}, tests: $tests}' \
        > "$TEST_RESULTS"
    
    log_success "测试结果已保存到: $TEST_RESULTS"
}

# 显示测试摘要
show_summary() {
    echo ""
    echo "========================================="
    echo "           测试摘要"
    echo "========================================="
    echo -e "总测试数: $((PASSED + FAILED))"
    echo -e "${GREEN}通过: $PASSED${NC}"
    echo -e "${RED}失败: $FAILED${NC}"
    
    if [ $FAILED -eq 0 ]; then
        echo -e "${GREEN}✅ 所有测试通过！${NC}"
    else
        echo -e "${RED}❌ 有测试失败，请检查日志${NC}"
    fi
    echo "========================================="
}

# 主函数
main() {
    echo ""
    echo "========================================="
    echo "     Phase 1 实例管理 API 集成测试"
    echo "========================================="
    echo ""
    
    # 检查依赖
    if ! check_dependencies; then
        exit 1
    fi
    
    # 检查服务器
    if ! check_server; then
        exit 1
    fi
    
    # 清理之前的测试数据
    cleanup
    
    # 运行测试
    test_get_all_instances
    test_create_docker_instance
    test_get_instance_details
    test_filter_by_type
    test_filter_by_status
    test_start_instance
    test_stop_instance
    test_delete_instance
    test_final_verification
    
    # 保存结果
    save_results
    
    # 显示摘要
    show_summary
    
    # 清理临时文件
    rm -f "$TEMP_FILE_DIR/docker_instance_id.txt"
}

# 处理信号
trap cleanup EXIT

# 运行主函数
main