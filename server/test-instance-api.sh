#!/bin/bash

# 实例 API 测试脚本

BASE_URL="http://localhost:3001/api/instances"

echo "========================================="
echo "Phase 1 实例管理 API 测试"
echo "========================================="

# 1. 获取所有实例（初始应为空）
echo ""
echo "1. 获取所有实例列表（初始状态）"
curl -s $BASE_URL | jq '.'

# 2. 创建 Docker 实例
echo ""
echo "2. 创建 Docker 实例"
DOCKER_RESPONSE=$(curl -s -X POST $BASE_URL \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试 Docker 实例",
    "type": "docker",
    "cpu": "1",
    "memory": "2Gi"
  }')
echo "$DOCKER_RESPONSE" | jq '.'

DOCKER_ID=$(echo "$DOCKER_RESPONSE" | jq -r '.data.id')
echo "创建的实例 ID: $DOCKER_ID"

# 3. 创建 Kubernetes 实例
echo ""
echo "3. 创建 Kubernetes 实例"
K8S_RESPONSE=$(curl -s -X POST $BASE_URL \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试 K8s 实例",
    "type": "kubernetes",
    "cpu": "2",
    "memory": "4Gi"
  }')
echo "$K8S_RESPONSE" | jq '.'

K8S_ID=$(echo "$K8S_RESPONSE" | jq -r '.data.id')
echo "创建的实例 ID: $K8S_ID"

# 4. 获取所有实例
echo ""
echo "4. 获取所有实例列表"
curl -s $BASE_URL | jq '.'

# 5. 获取 Docker 实例详情
echo ""
echo "5. 获取 Docker 实例详情"
curl -s $BASE_URL/$DOCKER_ID | jq '.'

# 6. 按类型过滤
echo ""
echo "6. 按类型过滤（Docker）"
curl -s $BASE_URL/type/docker | jq '.'

echo ""
echo "6b. 按类型过滤（Kubernetes）"
curl -s $BASE_URL/type/kubernetes | jq '.'

# 7. 按状态过滤
echo ""
echo "7. 按状态过滤（creating）"
curl -s $BASE_URL/status/creating | jq '.'

# 8. 启动实例
echo ""
echo "8. 启动 Docker 实例"
curl -s -X POST $BASE_URL/$DOCKER_ID/start | jq '.'

# 9. 按状态过滤（running）
echo ""
echo "9. 按状态过滤（running）"
curl -s $BASE_URL/status/running | jq '.'

# 10. 获取默认实例
echo ""
echo "10. 获取默认实例"
curl -s $BASE_URL/default | jq '.'

# 11. 停止实例
echo ""
echo "11. 停止 Docker 实例"
curl -s -X POST $BASE_URL/$DOCKER_ID/stop | jq '.'

# 12. 设置默认实例（需要先启动）
echo ""
echo "12. 启动并设置默认实例"
curl -s -X POST $BASE_URL/$DOCKER_ID/start | jq '.'
curl -s -X POST $BASE_URL/$DOCKER_ID/set-default | jq '.'

# 13. 删除 K8s 实例
echo ""
echo "13. 删除 K8s 实例"
curl -s -X DELETE $BASE_URL/$K8S_ID | jq '.'

# 14. 最终实例列表
echo ""
echo "14. 最终实例列表"
curl -s $BASE_URL | jq '.'

echo ""
echo "========================================="
echo "测试完成"
echo "========================================="
