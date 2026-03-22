# Phase 2: 集成测试指南

本文档说明如何按合理顺序运行集成测试，确保完整的功能覆盖。

## 测试分层与执行顺序

集成测试目录下有 4 个测试脚本，按**由浅入深**的顺序执行：

```
quick-verify.sh  →  api-integration.test.sh  →  docker-integration.test.js  →  openclaw-integration.test.ts
 (烟雾测试, ~30s)   (API 契约测试, ~30s)         (Docker 深度测试, 1-2min)       (Gateway WS 通信测试, ~40s)
```

**必须按此顺序运行**，原因：
- 每个测试共享 `instances.json` 数据文件，后续测试依赖前面测试的清理结果
- `docker-integration.test.js` 和 `openclaw-integration.test.ts` 在结束时重置 `instances.json` 为空数组，确保环境干净
- `api-integration.test.sh` 在 EXIT trap 中清理所有实例
- `openclaw-integration.test.ts` 需要通过 `src/services/` 中的 `OpenClawWs` 与容器内 Gateway 通信，验证端到端功能

---

## 前置条件

1. Docker 环境已安装并运行
2. OpenClaw 镜像已拉取:
   ```bash
   docker pull asdmimages.azurecr.io/openclaw/asdm-openclaw:latest
   ```
3. 数据目录已创建并设置权限:
   ```bash
   mkdir -p server/data/instances
   ```
4. 服务器已启动:
   ```bash
   npm run dev
   ```
5. 依赖工具已安装: `jq`, `curl`
6. TypeScript 运行时已就绪 (项目依赖中包含 `tsx` 和 `dotenv`)

---

## Step 1: 烟雾测试 (`quick-verify.sh`)

**用途**: 快速验证 Docker 集成基本链路是否通畅（约 30 秒）

**覆盖范围**:
- 创建 Docker 实例
- 容器状态 + 健康检查 (`docker inspect`)
- 数据目录结构（config/workspace）
- Gateway 端点可访问（`/healthz`）
- 停止实例 + 验证容器 exited
- 删除实例 + 验证容器和数据目录清理

```bash
chmod +x tests/integration/quick-verify.sh
./tests/integration/quick-verify.sh
```

> 自包含测试，运行结束后自动清理所有资源。

---

## Step 2: API 契约测试 (`api-integration.test.sh`)

**用途**: 验证实例管理 API 的接口正确性和功能完整性

**覆盖范围**（Step 1 未覆盖的部分）:
- 获取所有实例列表
- 创建 Kubernetes 类型实例（Step 1 仅测 Docker）
- 获取实例详情
- 按类型过滤 (`/api/instances/type/docker`)
- 按状态过滤 (`/api/instances/status/creating`)
- 启动/停止实例（API 层面验证）
- 删除实例
- 最终实例数量验证

```bash
chmod +x tests/integration/api-integration.test.sh
./tests/integration/api-integration.test.sh
```

> 测试开始时自动清理已有实例，退出时（EXIT trap）再次清理。结果保存到 `tests/results/api-integration/test-results-*.json`。

---

## Step 3: Docker 深度集成测试 (`docker-integration.test.js`)

**用途**: 验证 Docker 容器生命周期、数据持久化和实例数据一致性

**覆盖范围**（Step 1、2 未覆盖的部分）:
- 创建后 `instances.json` 数据完整性验证（必填字段、ID 唯一性、status 合法性）
- `metadata` 深度校验（containerId、dataPath、token 格式、port 分配）
- 容器健康状态轮询（最多 30 次，每次 2 秒间隔）
- Gateway `/healthz` 端点可达性验证
- 持久化数据目录文件系统检查
- 停止/启动后 `instances.json` 状态一致性
- 删除后容器 + 数据目录 + `instances.json` 全量清理验证

```bash
# 前台运行
node tests/integration/docker-integration.test.js

# 后台运行（推荐，测试耗时较长）
node tests/integration/docker-integration.test.js --daemon
tail -f tests/results/docker-integration/test-docker.log
node tests/integration/docker-integration.test.js --status
node tests/integration/docker-integration.test.js --stop
```

> 最后一个运行。测试结束时自动重置 `instances.json` 为空数组，确保环境干净。

---

## Step 4: Gateway 集成测试 (`openclaw-integration.test.ts`)

**用途**: 验证容器内 Gateway 服务的端到端 WebSocket 通信功能

**覆盖范围**（Step 1-3 未覆盖的部分）:
- 使用 API 创建并启动 Docker 容器
- Gateway `/healthz` 健康检查可用性
- 通过 `OpenClawWs`（`src/services/openclaw-ws.ts`）建立 WebSocket 连接
- Gateway 协议握手（`connect.challenge` → `connect` 认证）
- 使用 `chatSend` 发送消息并接收流式回复（`chat` 事件: `delta` → `final`）
- 回复内容非空验证

**关键实现细节**:
- 使用 `dotenv` 加载 `.env` 中的 `OPENCLAW_GATEWAY_PASSWORD` 进行 Gateway 认证
- 通过 `getGatewayAuthConfig()`（`src/services/index.ts`）获取认证配置
- 完全复用 `src/services/` 中的 `OpenClawWs`、`chatSend`、`onChatEvent` 等逻辑，不手动实现协议

```bash
# 前台运行
npx tsx tests/integration/openclaw-integration.test.ts

# 后台运行（推荐）
npx tsx tests/integration/openclaw-integration.test.ts --daemon
tail -f tests/results/gateway-integration/test-gateway.log
npx tsx tests/integration/openclaw-integration.test.ts --status
npx tsx tests/integration/openclaw-integration.test.ts --stop
```

> 测试结束时自动清理实例并重置 `instances.json`。结果保存到 `tests/results/gateway-integration/`。

---

## 一键运行

按顺序依次执行全部测试：

```bash
# 从 server 目录执行
echo "=== Step 1: 烟雾测试 ===" && \
chmod +x tests/integration/quick-verify.sh && \
./tests/integration/quick-verify.sh && \
echo "" && \
echo "=== Step 2: API 契约测试 ===" && \
chmod +x tests/integration/api-integration.test.sh && \
./tests/integration/api-integration.test.sh && \
echo "" && \
echo "=== Step 3: Docker 深度集成测试 ===" && \
node tests/integration/docker-integration.test.js && \
echo "" && \
echo "=== Step 4: Gateway 集成测试 ===" && \
npx tsx tests/integration/openclaw-integration.test.ts
```

任一步骤失败即停止，不会继续执行后续测试。

---

## 测试覆盖矩阵

| 验证维度 | quick-verify | api-integration | docker-integration | openclaw-integration |
|---------|:---:|:---:|:---:|:---:|
| 服务器健康检查 | | ✅ | ✅ | ✅ |
| 创建 Docker 实例 | ✅ | ✅ | ✅ | ✅ |
| 获取实例列表 | | ✅ | | |
| 获取实例详情 | | ✅ | ✅ | |
| 按类型过滤 | | ✅ | | |
| 按状态过滤 | | ✅ | | |
| 启动实例 | ✅ | ✅ | ✅ | |
| 停止实例 | ✅ | ✅ | ✅ | |
| 删除实例 | ✅ | ✅ | ✅ | ✅ |
| 删除时清理数据 (removeData) | ✅ | ✅ | ✅ | ✅ |
| 容器实际状态 (docker inspect) | ✅ | | ✅ | |
| 容器健康状态轮询 | ✅ | | ✅ | |
| Gateway `/healthz` 可达 | ✅ | | ✅ | ✅ |
| 数据目录文件系统检查 | ✅ | | ✅ | |
| `instances.json` 数据完整性 | | | ✅ | |
| metadata/token/port 深度校验 | | | ✅ | |
| ID 唯一性验证 | | | ✅ | |
| 操作后状态一致性验证 | | | ✅ | |
| WebSocket 连接 Gateway | | | | ✅ |
| Gateway 协议握手 (challenge/connect) | | | | ✅ |
| chat.send 消息发送 | | | | ✅ |
| 流式回复接收 (delta → final) | | | | ✅ |
| 回复内容非空验证 | | | | ✅ |

---

## 测试文件说明

| 文件 | 类型 | 说明 |
|------|------|------|
| `tests/integration/quick-verify.sh` | Bash | 烟雾测试，快速验证基本链路 |
| `tests/integration/api-integration.test.sh` | Bash | API 契约测试，覆盖接口功能和过滤 |
| `tests/integration/docker-integration.test.js` | Node.js | Docker 深度测试，含数据一致性验证 |
| `tests/integration/openclaw-integration.test.ts` | TypeScript | Gateway 端到端测试，通过 `OpenClawWs` 验证 WebSocket 通信 |
| `tests/results/api-integration/` | 目录 | API 测试输出（JSON 结果、临时文件） |
| `tests/results/docker-integration/` | 目录 | Docker 测试输出（日志、JSON 结果、PID） |
| `tests/results/gateway-integration/` | 目录 | Gateway 测试输出（日志、JSON 结果、PID） |

> 所有中间文件（日志、JSON 结果、临时文件）统一写入 `tests/results/` 下对应的子目录，测试脚本所在目录不产生任何输出文件。

---

## 常见问题

### 权限错误

**问题**: `EACCES: permission denied, mkdir 'server/data/instances'`

**解决**:
```bash
mkdir -p server/data/instances
```

### Docker 连接失败

**问题**: `Docker connection test failed`

**解决**:
```bash
sudo systemctl status docker
groups $USER
sudo usermod -aG docker $USER   # 如不在 docker 组，添加后重新登录
```

### 镜像不存在

**问题**: `Error: No such image`

**解决**:
```bash
docker pull asdmimages.azurecr.io/openclaw/asdm-openclaw:latest
```

### 端口冲突

**问题**: `Error: port is already in use`

**解决**:
```bash
sudo lsof -i :18800
sudo kill -9 <PID>
docker ps -a | grep openclaw | awk '{print $1}' | xargs docker rm -f
```

### 前序测试未清理导致失败

**问题**: `docker-integration.test.js` 的"删除后一致性"检查失败

**解决**: 确保按顺序执行测试，或手动重置:
```bash
echo '{"instances":[]}' > server/data/instances.json
```

### Gateway 回复包含 API Key 错误

**现象**: 测试 4 通过，但回复内容为 `No API key found for provider "moonshot"`

**说明**: 这不是测试代码问题。测试正确验证了"收到回复内容非空"，但容器内 Agent 的 API Key 未配置，导致 Agent 无法调用大模型。要获得真实的模型回复，需要在容器配置中注入对应 provider 的 API Key。

---

## 相关文档

- [TESTS.md](../TESTS.md) - 测试总览
- [tests/README.md](./README.md) - 集成测试索引
- [R02-Phase2-TestReport.md](./R02-Phase2-TestReport.md) - Phase 2 测试报告
