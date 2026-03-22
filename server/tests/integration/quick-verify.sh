#!/bin/bash
# 快速验证 Docker 集成功能
# 用法: ./tests/integration/quick-verify.sh

set -e

BASE_URL="http://localhost:3001/api/instances"
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${YELLOW}=== 快速验证 Docker 集成 ===${NC}\n"

# 1. 创建实例
echo -e "${YELLOW}1. 创建 Docker 实例...${NC}"
RESPONSE=$(curl -s -X POST $BASE_URL \
  -H "Content-Type: application/json" \
  -d '{"name":"快速验证实例","type":"docker","cpu":"2","memory":"4Gi"}')

INSTANCE_ID=$(echo $RESPONSE | jq -r '.data.id')
CONTAINER_ID=$(echo $RESPONSE | jq -r '.data.metadata.containerId')
STATUS=$(echo $RESPONSE | jq -r '.data.status')

if [ "$STATUS" == "running" ]; then
  echo -e "${GREEN}✓ 实例创建成功${NC}"
  echo "  实例 ID: $INSTANCE_ID"
  echo "  容器 ID: $CONTAINER_ID"
  echo "  状态: $STATUS"
else
  echo -e "${RED}✗ 实例创建失败${NC}"
  echo "$RESPONSE" | jq .
  exit 1
fi

# 2. 查看容器状态
echo -e "\n${YELLOW}2. 查看容器状态...${NC}"
CONTAINER_STATUS=$(docker inspect --format='{{.State.Status}}' $CONTAINER_ID 2>/dev/null || echo "not found")
HEALTH=$(docker inspect --format='{{.State.Health.Status}}' $CONTAINER_ID 2>/dev/null || echo "unknown")

echo "  容器状态: $CONTAINER_STATUS"
echo "  健康状态: $HEALTH"

# 3. 检查数据目录
echo -e "\n${YELLOW}3. 检查数据目录...${NC}"
DATA_PATH=$(echo $RESPONSE | jq -r '.data.metadata.dataPath')
if [ -d "$DATA_PATH/config" ] && [ -d "$DATA_PATH/workspace" ]; then
  echo -e "${GREEN}✓ 数据目录结构正确${NC}"
  echo "  路径: $DATA_PATH"
  ls -la $DATA_PATH | tail -n +2 | awk '{print "  - "$NF}'
else
  echo -e "${RED}✗ 数据目录结构不正确${NC}"
fi

# 4. 访问 Gateway 端点
echo -e "\n${YELLOW}4. 访问 Gateway 端点...${NC}"
PORT=$(echo $RESPONSE | jq -r '.data.port')
GATEWAY_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:$PORT/healthz 2>/dev/null || echo "000")

if [ "$GATEWAY_STATUS" == "200" ]; then
  echo -e "${GREEN}✓ Gateway 端点可访问${NC}"
  echo "  URL: http://localhost:$PORT/healthz"
  echo "  状态码: $GATEWAY_STATUS"
else
  echo -e "${YELLOW}⚠ Gateway 端点状态: $GATEWAY_STATUS${NC}"
fi

# 5. 停止实例
echo -e "\n${YELLOW}5. 停止实例...${NC}"
STOP_RESPONSE=$(curl -s -X POST $BASE_URL/$INSTANCE_ID/stop)
STOP_STATUS=$(echo $STOP_RESPONSE | jq -r '.data.status')

if [ "$STOP_STATUS" == "stopped" ]; then
  echo -e "${GREEN}✓ 实例已停止${NC}"
  sleep 2
  CONTAINER_STATUS=$(docker inspect --format='{{.State.Status}}' $CONTAINER_ID 2>/dev/null || echo "not found")
  echo "  容器状态: $CONTAINER_STATUS"
else
  echo -e "${RED}✗ 停止失败${NC}"
  echo "$STOP_RESPONSE" | jq .
fi

# 6. 删除实例（清理数据）
echo -e "\n${YELLOW}6. 删除实例并清理数据...${NC}"
DELETE_RESPONSE=$(curl -s -X DELETE "$BASE_URL/$INSTANCE_ID?removeData=true")

if [ "$(echo $DELETE_RESPONSE | jq -r '.success')" == "true" ]; then
  echo -e "${GREEN}✓ 实例已删除${NC}"
  
  # 验证容器已删除
  if docker ps -a --filter id=$CONTAINER_ID --format '{{.ID}}' | grep -q $CONTAINER_ID; then
    echo -e "${YELLOW}⚠ 容器仍然存在${NC}"
  else
    echo "  容器已删除"
  fi
  
  # 验证数据目录已删除
  if [ -d "$DATA_PATH" ]; then
    echo -e "${YELLOW}⚠ 数据目录仍然存在${NC}"
  else
    echo "  数据目录已清理"
  fi
else
  echo -e "${RED}✗ 删除失败${NC}"
  echo "$DELETE_RESPONSE" | jq .
fi

echo -e "\n${GREEN}=== 验证完成 ===${NC}"
