# Phase 4: 集成测试指南

本文档说明如何运行 Phase 4 集成测试，验证连接集成与测试的完整功能覆盖。

## 测试分层与执行顺序

Phase 4 测试在 Phase 2 测试基础上新增 3 个专项测试脚本，按**由浅入深**的顺序执行：

```
Phase 2 基础测试（复用）:
  quick-verify.sh  →  api-integration.test.sh  →  docker-integration.test.js  →  openclaw-integration.test.ts

Phase 4 新增测试:
  gateway-rpc.test.ts  →  session-isolation.test.ts  →  reconnect-resilience.test.ts
  (RPC 协议, ~60s)       (会话隔离, ~120s)            (错误恢复, ~120s)
```

**必须先运行 Phase 2 基础测试**，确保 Docker 集成和 Gateway 通信基础链路正常。Phase 4 测试依赖以下基础设施：
- Channel Server 运行中（端口 3001）
- Docker 环境可用且 OpenClaw 镜像已拉取
- `OPENCLAW_GATEWAY_PASSWORD` 已在 `.env` 中配置（用于 Gateway 认证）

---

## 前置条件

1. Phase 2 全部测试通过（31/31）
2. Docker 环境已安装并运行
3. OpenClaw 镜像已拉取:
   ```bash
   docker pull asdmimages.azurecr.io/openclaw/asdm-openclaw:latest
   ```
4. 数据目录已创建:
   ```bash
   mkdir -p server/data/instances
   ```
5. 服务器已启动:
   ```bash
   cd server && npm run dev
   ```
6. 环境变量已配置（`server/.env`）:
   ```env
   OPENCLAW_GATEWAY_PASSWORD=<your-gateway-password>
   OPENCLAW_MODEL_PROVIDER=<provider>
   OPENCLAW_MODEL_API_KEY=<api-key>
   ```
7. TypeScript 运行时已就绪（项目依赖中包含 `tsx` 和 `dotenv`）

---

## Step 1: WebSocket JSON-RPC 协议测试 (`gateway-rpc.test.ts`)

**用途**: 验证通过 instance-ws-proxy 代理的 Gateway RPC 协议完整性（约 60 秒）

**覆盖范围**:

| # | 测试项 | RPC 方法 | 验证内容 |
|---|--------|----------|----------|
| 1 | 服务器健康检查 | - | Channel Server `/health` 返回 200 |
| 2 | 创建并启动容器 | REST API | `POST /api/instances` 返回 `status=running` |
| 3 | Gateway 健康检查 | - | `/_instance/{port}/health` 返回 200 |
| 4 | 通过代理连接 Gateway | WebSocket | `/_instance/{port}/ws` 连接成功，收到 `{ type: 'connected' }` |
| 5 | `sessions.list` | `sessions.list` | 返回 `sessions` 数组，排除 heartbeat/cron |
| 6 | `sessions.create` | `sessions.create` | 返回 `ok=true`，包含 `key` 和 `entry` |
| 7 | `sessions.get` | `sessions.get` | 返回 `messages` 数组（新建会话可能为空） |
| 8 | `sessions.send` + 流式接收 | `sessions.send` | 收到 `chat` 事件：`delta` → `final`，回复非空 |
| 9 | `sessions.delete` | `sessions.delete` | 返回 `ok=true, deleted=true` |
| 10 | `sessions.subscribe` + 变更推送 | `sessions.subscribe` | 创建会话后收到 `sessions.changed` 事件 |
| 11 | 清理 | REST API | 删除实例，重置 `instances.json` |

**关键实现细节**:

- **连接方式**: 使用 Node.js `ws` 库直接连接 `ws://localhost:3001/_instance/{port}/ws`
- **消息格式**: 发送 Gateway req 帧 `{ type: "req", id, method, params }`，等待 res 帧 `{ type: "res", id, ok, payload }`
- **请求-响应匹配**: 使用自增 ID 字符串匹配 pending requests
- **事件监听**: 注册 `{ event: "sessions.changed" }` 事件监听器，使用 Promise + setTimeout 模式等待事件
- **流式接收**: `sessions.send` 后监听 `chat` 事件，收集 `delta` 和 `final` 状态
- **认证**: instance-ws-proxy 自动使用 `OPENCLAW_GATEWAY_PASSWORD` 完成 Gateway 握手

```bash
# 前台运行
npx tsx tests/integration/gateway-rpc.test.ts

# 后台运行（推荐，测试耗时较长）
npx tsx tests/integration/gateway-rpc.test.ts --daemon
tail -f tests/results/gateway-rpc/test-rpc.log
npx tsx tests/integration/gateway-rpc.test.ts --status
npx tsx tests/integration/gateway-rpc.test.ts --stop
```

> 测试结束时自动清理实例并重置 `instances.json`。结果保存到 `tests/results/gateway-rpc/`。

---

## Step 2: 多实例会话隔离测试 (`session-isolation.test.ts`)

**用途**: 验证不同 Docker 实例之间的会话完全隔离（约 120 秒）

**覆盖范围**:

| # | 测试项 | 验证内容 |
|---|--------|----------|
| 1 | 服务器健康检查 | Channel Server `/health` 返回 200 |
| 2 | 创建实例 A | `POST /api/instances`，获取 port A |
| 3 | 创建实例 B | `POST /api/instances`，获取 port B |
| 4 | 实例 A 创建会话 | 通过 `sessions.create` 在实例 A 创建会话 `session-A` |
| 5 | 实例 B 创建会话 | 通过 `sessions.create` 在实例 B 创建会话 `session-B` |
| 6 | 实例 A 会话列表隔离 | `sessions.list`（实例 A）仅包含 `session-A`，不含 `session-B` |
| 7 | 实例 B 会话列表隔离 | `sessions.list`（实例 B）仅包含 `session-B`，不含 `session-A` |
| 8 | 实例 A 发送消息 | `sessions.send`（实例 A，session-A）收到非空回复 |
| 9 | 实例 B 发送消息 | `sessions.send`（实例 B，session-B）收到非空回复 |
| 10 | 实例 A 消息历史隔离 | `sessions.get`（实例 A，session-A）不含实例 B 的消息 |
| 11 | 实例 B 消息历史隔离 | `sessions.get`（实例 B，session-B）不含实例 A 的消息 |
| 12 | 删除实例 A 会话 | `sessions.delete`（实例 A，session-A）成功 |
| 13 | 实例 A 删除不影响实例 B | `sessions.list`（实例 A）为空，实例 B 会话仍存在 |
| 14 | 清理 | 删除实例 A 和实例 B，重置 `instances.json` |

**关键实现细节**:

- **并行连接**: 同时维护两个 WebSocket 连接（实例 A 和实例 B），各自独立的 pending requests Map
- **消息泄漏检测**: 实例 A 的事件监听器不应收到实例 B 的 `sessions.changed` 或 `chat` 事件
- **会话 key 唯一性**: 每个实例返回的 `sessions.create` key 包含实例唯一的 UUID，天然隔离
- **代理隔离**: instance-ws-proxy 为每个连接维护独立的 `ProxyConnection`，互不干扰

```bash
# 前台运行
npx tsx tests/integration/session-isolation.test.ts

# 后台运行（推荐）
npx tsx tests/integration/session-isolation.test.ts --daemon
tail -f tests/results/session-isolation/test-isolation.log
npx tsx tests/integration/session-isolation.test.ts --status
npx tsx tests/integration/session-isolation.test.ts --stop
```

> 需要 2 个 Docker 容器同时运行（至少 8Gi 内存）。测试结束时自动清理所有实例。

---

## Step 3: 错误处理与重连测试 (`reconnect-resilience.test.ts`)

**用途**: 验证 WebSocket 断线重连、指数退避和网络状态感知机制（约 120 秒）

**覆盖范围**:

| # | 测试项 | 验证内容 |
|---|--------|----------|
| 1 | 服务器健康检查 | Channel Server `/health` 返回 200 |
| 2 | 创建并启动容器 | `POST /api/instances`，获取 port |
| 3 | 正常连接 Gateway | `/_instance/{port}/ws` 连接成功 |
| 4 | `sessions.subscribe` 注册 | 订阅会话变更事件成功 |
| 5 | 模拟 WebSocket 断开 | 调用 `ws.close()` 模拟网络中断 |
| 6 | 验证自动重连 | 检测到新的 WebSocket 连接建立 |
| 7 | 验证指数退避间隔 | 第 1 次重连延迟 ~1s，第 2 次 ~2s |
| 8 | 重连后恢复会话订阅 | 重连成功后 `sessions.subscribe` 被重新调用 |
| 9 | 重连后会话列表刷新 | 重连成功后 `sessions.list` 返回正确数据 |
| 10 | 多次断开-重连循环 | 连续 3 次断开-重连，每次都能恢复 |
| 11 | Gateway 认证失败不重连 | 模拟 1008 close code，验证不触发重连 |
| 12 | 清理 | 删除实例，重置 `instances.json` |

**关键实现细节**:

- **重连检测**: 维护连接计数器，每次 `ws.on('open')` 时递增
- **退避验证**: 记录每次断开到重连的时间间隔，验证符合指数退避模式（±20% 抖动范围内）
- **1008 模拟**: 连接到 Gateway 后发送错误的认证信息触发 1008 Policy Violation close code
- **会话恢复验证**: 重连后调用 `sessions.list` 并对比之前的结果，确认数据一致

> **注意**: 1008 认证失败测试需要特殊的 Gateway 配置支持。如果 Gateway 不返回 1008，该测试项将被标记为 SKIP。

```bash
# 前台运行
npx tsx tests/integration/reconnect-resilience.test.ts

# 后台运行（推荐）
npx tsx tests/integration/reconnect-resilience.test.ts --daemon
tail -f tests/results/reconnect-resilience/test-reconnect.log
npx tsx tests/integration/reconnect-resilience.test.ts --status
npx tsx tests/integration/reconnect-resilience.test.ts --stop
```

---

## 一键运行

### Phase 2 基础测试

```bash
# 从 server 目录执行
echo "=== Phase 2 基础测试 ===" && \
chmod +x tests/integration/quick-verify.sh && \
./tests/integration/quick-verify.sh && \
chmod +x tests/integration/api-integration.test.sh && \
./tests/integration/api-integration.test.sh && \
node tests/integration/docker-integration.test.js && \
npx tsx tests/integration/openclaw-integration.test.ts
```

### Phase 4 新增测试

```bash
# 从 server 目录执行
echo "=== Phase 4 集成测试 ===" && \
echo "--- Step 1: WebSocket JSON-RPC 协议测试 ---" && \
npx tsx tests/integration/gateway-rpc.test.ts && \
echo "" && \
echo "--- Step 2: 多实例会话隔离测试 ---" && \
npx tsx tests/integration/session-isolation.test.ts && \
echo "" && \
echo "--- Step 3: 错误处理与重连测试 ---" && \
npx tsx tests/integration/reconnect-resilience.test.ts
```

### 完整测试（Phase 2 + Phase 4）

```bash
# 从 server 目录执行
echo "=== Phase 2 + Phase 4 完整测试 ===" && \
chmod +x tests/integration/quick-verify.sh && \
./tests/integration/quick-verify.sh && \
chmod +x tests/integration/api-integration.test.sh && \
./tests/integration/api-integration.test.sh && \
node tests/integration/docker-integration.test.js && \
npx tsx tests/integration/openclaw-integration.test.ts && \
echo "" && \
echo "=== Phase 4 新增测试 ===" && \
npx tsx tests/integration/gateway-rpc.test.ts && \
npx tsx tests/integration/session-isolation.test.ts && \
npx tsx tests/integration/reconnect-resilience.test.ts
```

任一步骤失败即停止，不会继续执行后续测试。

---

## 测试覆盖矩阵

### Phase 4 新增覆盖

| 验证维度 | gateway-rpc | session-isolation | reconnect-resilience |
|---------|:---:|:---:|:---:|
| 服务器健康检查 | ✅ | ✅ | ✅ |
| 创建 Docker 实例 | ✅ | ✅ (x2) | ✅ |
| WebSocket 代理连接 | ✅ | ✅ (x2) | ✅ |
| Gateway 认证握手 | ✅ | ✅ | ✅ |
| `sessions.list` | ✅ | ✅ | ✅ |
| `sessions.create` | ✅ | ✅ (x2) | - |
| `sessions.get` | ✅ | ✅ | ✅ |
| `sessions.send` + 流式回复 | ✅ | ✅ (x2) | - |
| `sessions.delete` | ✅ | ✅ | - |
| `sessions.subscribe` | ✅ | - | ✅ |
| `sessions.changed` 事件 | ✅ | - | ✅ |
| 多实例会话隔离 | - | ✅ | - |
| 消息历史隔离 | - | ✅ | - |
| 跨实例事件泄漏检测 | - | ✅ | - |
| WebSocket 断开检测 | - | - | ✅ |
| 指数退避重连验证 | - | - | ✅ |
| 重连后会话订阅恢复 | - | - | ✅ |
| 重连后会话列表刷新 | - | - | ✅ |
| 多次断开-重连循环 | - | - | ✅ |
| 1008 永久错误不重连 | - | - | ✅ |

### 完整覆盖（Phase 2 + Phase 4）

| 验证维度 | Phase 2 | Phase 4 |
|---------|:---:|:---:|
| 服务器健康检查 | ✅ | ✅ |
| 创建 Docker 实例 | ✅ | ✅ |
| 获取/过滤实例列表 | ✅ | - |
| 启动/停止/删除实例 | ✅ | - |
| 容器实际状态验证 | ✅ | - |
| 数据持久化验证 | ✅ | - |
| `instances.json` 一致性 | ✅ | - |
| Gateway `/healthz` 可达 | ✅ | ✅ |
| WebSocket 连接 Gateway | ✅ (直连) | ✅ (代理) |
| Gateway 协议握手 | ✅ | ✅ |
| `chat.send` 消息发送 | ✅ | ✅ |
| 流式回复接收 | ✅ | ✅ |
| `sessions.*` RPC API | - | ✅ |
| 多实例会话隔离 | - | ✅ |
| 错误恢复与重连 | - | ✅ |

---

## 测试文件说明

| 文件 | 类型 | 阶段 | 说明 |
|------|------|------|------|
| `tests/integration/quick-verify.sh` | Bash | P2 | 烟雾测试，快速验证基本链路 |
| `tests/integration/api-integration.test.sh` | Bash | P2 | API 契约测试，覆盖接口功能和过滤 |
| `tests/integration/docker-integration.test.js` | Node.js | P2 | Docker 深度测试，含数据一致性验证 |
| `tests/integration/openclaw-integration.test.ts` | TypeScript | P2 | Gateway 直连端到端测试 |
| `tests/integration/gateway-rpc.test.ts` | TypeScript | P4 | 通过代理的 Gateway RPC 协议完整性测试 |
| `tests/integration/session-isolation.test.ts` | TypeScript | P4 | 多实例会话隔离验证 |
| `tests/integration/reconnect-resilience.test.ts` | TypeScript | P4 | WebSocket 错误处理与重连机制测试 |

> 所有中间文件（日志、JSON 结果、临时文件）统一写入 `tests/results/` 下对应的子目录。

---

## 测试脚本实现指南

### 通用基础设施（复用 Phase 2 模式）

所有 Phase 4 测试脚本应复用 Phase 2 的测试基础设施模式：

```typescript
// 测试步骤封装
async function runTestStep(name: string, testFn: () => Promise<void>): Promise<boolean> {
  logger.info(`\n▶ ${name}`);
  const stepStart = Date.now();
  try {
    await testFn();
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.success(`✓ ${name} (${duration}s)`);
    results.record(name, true, `耗时 ${duration}s`);
    return true;
  } catch (error) {
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.error(`✗ ${name} (${duration}s)`);
    logger.error(`  Error: ${(error as Error).message}`);
    results.record(name, false, (error as Error).message);
    return false;
  }
}
```

### Gateway RPC 代理连接模式

测试脚本需要直接使用 `ws` 库连接 instance-ws-proxy（模拟前端 WSClient 的行为）：

```typescript
import { WebSocket } from 'ws';

// 1. 连接代理
const ws = new WebSocket(`ws://localhost:3001/_instance/${port}/ws`);

// 2. 等待 connected 事件
await new Promise<void>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Connection timeout')), 15000);
  ws.on('message', (data: Buffer) => {
    const msg = JSON.parse(data.toString());
    if (msg.type === 'connected') {
      clearTimeout(timer);
      resolve();
    }
  });
  ws.on('error', reject);
});

// 3. 发送 Gateway RPC 请求
function sendGatewayRequest(method: string, params?: Record<string, unknown>): Promise<any> {
  const id = String(++requestId);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error(`Gateway request "${method}" timed out`));
    }, 30000);
    pendingRequests.set(id, { resolve, reject, timer });
    ws.send(JSON.stringify({ type: 'req', id, method, ...params && { params } }));
  });
}

// 4. 消息路由
ws.on('message', (data: Buffer) => {
  const msg = JSON.parse(data.toString());
  if (msg.type === 'res' && pendingRequests.has(msg.id)) {
    const entry = pendingRequests.get(msg.id);
    clearTimeout(entry.timer);
    pendingRequests.delete(msg.id);
    msg.error ? entry.reject(new Error(msg.error.message)) : entry.resolve(msg.payload);
  } else if (msg.event) {
    // 事件分发
    eventHandlers.get(msg.event)?.forEach(h => h(msg));
  }
});
```

### 关键超时配置

| 参数 | 值 | 说明 |
|------|-----|------|
| `TIMEOUT` | 300s | 测试总超时 |
| `CREATE_TIMEOUT` | 120s | 容器创建超时（含健康检查等待） |
| `CHAT_TIMEOUT` | 60s | 大模型回复超时 |
| `WS_CONNECT_TIMEOUT` | 15s | WebSocket 连接超时 |
| `RPC_TIMEOUT` | 30s | Gateway RPC 请求超时 |
| `EVENT_WAIT_TIMEOUT` | 5s | 事件等待超时 |
| `RECONNECT_WAIT_TIMEOUT` | 60s | 重连等待超时 |

---

## 常见问题

### 代理连接被拒绝（close code 1008）

**问题**: WebSocket 连接后立即被关闭，close code 为 1008

**原因**: Gateway 密码未配置或配置错误

**解决**:
```bash
# 检查 .env 文件
cat server/.env | grep OPENCLAW_GATEWAY_PASSWORD
# 确保 Gateway 密码与容器内的 openclaw.json 配置一致
```

### 会话列表为空

**问题**: `sessions.list` 返回空数组

**原因**: 新创建的实例没有历史会话

**说明**: 这是正常现象。新实例的 `sessions.list` 返回空数组，需要先通过 `sessions.create` 创建会话。

### 多实例测试内存不足

**问题**: `session-isolation.test.ts` 失败，容器 OOM

**解决**:
```bash
# 检查可用内存
free -h
# 减少容器内存配置（修改测试中的 memory 参数为 2Gi）
# 或增加 Docker 内存限制
```

### 重连测试不稳定

**问题**: `reconnect-resilience.test.ts` 偶尔失败

**原因**: 网络状态或时序竞争条件

**说明**: 重连测试涉及异步时序，偶尔因系统负载导致超时。可增加重试次数或放宽超时阈值。

### `sessions.changed` 事件未收到

**问题**: 创建/删除会话后未收到 `sessions.changed` 事件

**原因**: 事件监听器注册时机晚于事件触发

**解决**: 确保在 `sessions.subscribe` 调用**之后**再执行创建/删除操作，事件监听器在 subscribe 响应之前就应注册。

### Gateway 回复包含 API Key 错误

**现象**: 测试通过但回复内容为 `No API key found for provider "xxx"`

**说明**: 测试正确验证了"收到回复内容非空"，但容器内 Agent 的 API Key 未配置。要获得真实模型回复，需要在容器配置中注入对应 provider 的 API Key。

---

## 相关文档

- [R02-Plan.md](./R02-Plan.md) - 项目计划总览
- [R02-Phase2-TestGuide.md](./R02-Phase2-TestGuide.md) - Phase 2 测试指南
- [R02-Phase2-TestReport.md](./R02-Phase2-TestReport.md) - Phase 2 测试报告
- [R02-Phase3-4-Implementation.md](./R02-Phase3-4-Implementation.md) - Phase 3-4 实施文档
- [tests/README.md](../tests/README.md) - 集成测试索引
