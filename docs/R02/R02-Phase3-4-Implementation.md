# Phase 3 & 4 实施文档

## 目录

- [Phase 3 Task 3.4: 状态监控展示](#phase-3-task-34-状态监控展示)
- [Phase 4 Task 4.2: 多实例会话管理](#phase-4-task-42-多实例会话管理)
- [Phase 4 Task 4.3: 错误处理与重试](#phase-4-task-43-错误处理与重试)

---

## Phase 3 Task 3.4: 状态监控展示

### 概述

本文档描述 Phase 3 Task 3.4「状态监控展示」的实现细节。该功能包括容器日志查看和错误信息详情展示，配合之前已完成的实时状态动画和资源监控，构成完整的实例状态监控体系。

### 实现内容

#### 1. 后端：实例日志 API

**文件**: `server/src/routes/instances.ts`

新增日志获取端点：

```
GET /api/instances/:id/logs?tail=100
```

| 参数 | 类型 | 范围 | 说明 |
|------|------|------|------|
| `id` | path | - | 实例 ID |
| `tail` | query | 1-2000 | 返回最近 N 行日志，默认 100 |

**响应格式**:
```json
{
  "success": true,
  "data": {
    "logs": "2026-03-28T10:00:00.000Z [info] Server started on port 18800\n..."
  }
}
```

**错误处理**:
- `400`: tail 参数超出范围
- `500`: 容器不存在或 Docker API 调用失败

**依赖**: 调用 `instance-manager.getInstanceLogs(id, tail)`，底层通过 `docker-manager.getContainerLogs()` 调用 Docker Engine `container.logs()` API。

#### 2. 前端 API Client 扩展

**文件**: `web/src/services/apiClient.ts`

新增方法：

```typescript
async getInstanceLogs(id: string, tail: number = 100): Promise<string>
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | string | 实例 ID |
| `tail` | number | 获取最近 N 行日志 |

返回值为日志字符串（`\n` 分隔）。

#### 3. LogViewer 日志查看组件

**文件**: `web/src/components/instance/LogViewer.tsx`

深色终端风格的日志查看弹窗，功能完备：

| 功能 | 说明 |
|------|------|
| 日志展示 | 深色背景等宽字体，模拟终端风格 |
| 行号显示 | 左侧固定行号列 |
| 行数选择 | 下拉菜单选择 50 / 100 / 200 / 500 行 |
| 手动刷新 | 点击刷新按钮立即获取最新日志 |
| 自动刷新 | 5 秒间隔自动刷新，可开关 |
| 自动滚底 | 新日志自动滚动到底部 |
| 错误高亮 | 包含 `error` / `ERROR` 的行红色高亮 |
| 警告高亮 | 包含 `warn` / `WARN` 的行黄色高亮 |
| 加载状态 | 数据加载时显示 Loader 动画 |
| 错误提示 | 请求失败时显示错误信息 |

**Props**:

| Prop | 类型 | 说明 |
|------|------|------|
| `instanceId` | string | 实例 ID |
| `instanceName` | string | 实例名称（用于标题） |
| `open` | boolean | 弹窗开关 |
| `onClose` | () => void | 关闭回调 |
| `fetchLogs` | (id: string, tail: number) => Promise<string> | 日志获取函数 |

#### 4. InstanceCard 错误详情展示

**文件**: `web/src/components/instance/InstanceCard.tsx`

新增功能：

- **错误详情面板**: `error` 状态的实例自动展示红色错误信息面板
  - 红色背景 + 边框
  - 警告图标
  - 等宽字体显示 `instance.metadata.error` 内容
  - 使用 `Boolean()` 包装避免 `unknown` 类型导致 TSX 渲染错误

- **日志按钮**: running / stopped / error 状态的实例卡片显示"日志"按钮
  - 文档图标 + "日志" 文字
  - 点击触发 `onViewLogs(id, name)` 回调

**新增 Prop**:

| Prop | 类型 | 说明 |
|------|------|------|
| `onViewLogs` | (id: string, name: string) => void | 日志查看回调 |

#### 5. InstanceManagerPage 集成

**文件**: `web/src/pages/InstanceManagerPage.tsx`

集成 LogViewer 弹窗：

| 变更 | 说明 |
|------|------|
| 状态 | 新增 `logTarget: { id, name } | null` 管理日志弹窗 |
| 回调 | `handleViewLogs` 设置 logTarget 打开弹窗 |
| 回调 | `fetchLogs` 封装 `api.getInstanceLogs()` 供 LogViewer 调用 |
| 传参 | `InstanceCard` 新增 `onViewLogs={handleViewLogs}` |
| 渲染 | 底部渲染 `<LogViewer>` 组件 |

## 文件变更

### 新增文件

| 文件路径 | 说明 |
|----------|------|
| `web/src/components/instance/LogViewer.tsx` | 容器日志查看弹窗组件 |

### 修改文件

| 文件路径 | 变更内容 |
|----------|----------|
| `server/src/routes/instances.ts` | 新增 `GET /:id/logs` 端点 |
| `web/src/services/apiClient.ts` | 新增 `getInstanceLogs()` 方法 |
| `web/src/components/instance/InstanceCard.tsx` | 新增错误详情面板、日志按钮、`onViewLogs` prop |
| `web/src/pages/InstanceManagerPage.tsx` | 集成 LogViewer 弹窗、日志状态管理 |

## 组件关系

```
InstanceManagerPage
├── InstanceCard (每个实例)
│   ├── 错误详情面板 (error 状态自动显示)
│   ├── 日志按钮 (running/stopped/error 状态显示)
│   └── onViewLogs → 打开 LogViewer
├── CreateInstanceDialog
├── ConfirmDialog
└── LogViewer (弹窗，按需渲染)
    ├── 行数选择
    ├── 自动刷新开关
    ├── 日志内容 (行号 + 高亮)
    └── fetchLogs → apiClient → 后端 /:id/logs
```

## 验收标准

- [x] error 状态的实例自动展示错误详情面板
- [x] 错误信息以等宽字体完整展示
- [x] running/stopped/error 状态的实例显示日志按钮
- [x] 点击日志按钮打开终端风格日志弹窗
- [x] 支持选择日志行数（50/100/200/500）
- [x] 支持手动刷新日志
- [x] 支持自动刷新（5 秒间隔，可开关）
- [x] 错误/警告行自动高亮
- [x] 自动滚动到最新日志
- [x] 请求失败时显示友好错误提示

---

## Phase 4 Task 4.2: 多实例会话管理

### 概述

实现基于 Gateway JSON-RPC 协议的多实例会话管理，将前端的会话系统从本地管理升级为与 OpenClaw Gateway 的 sessions API 深度集成，实现实例级会话隔离、Gateway 端会话同步和会话列表 UI。

### 实现内容

#### 1. WSClient Gateway RPC 支持

**文件**: `web/src/services/wsClient.ts`

在 WSClient 中实现完整的 Gateway 帧协议通信能力：

| 方法/功能 | 说明 |
|-----------|------|
| `call<T>(method, params, timeoutMs)` | 发送 Gateway req 帧 `{ type: "req", id, method, params }`，等待 res 帧响应，返回 Promise\<T\> |
| `notify(method, params)` | 发送 Gateway 通知（无 id，不等待响应） |
| `onEvent(event, handler)` | 注册事件监听器（如 `sessions.changed`、`chat`），返回取消函数 |
| `waitForOpen(timeout)` | 等待 WebSocket 连接建立，支持超时 |

**消息路由机制**：

```
handleIncomingMessage(parsed):
  ├── { type: "res", id } → 匹配 pendingRequests Map，resolve/reject Promise
  ├── { event: string }   → 分发到 eventHandlers Map 对应的 handlers
  ├── { type: legacy }    → 转发到 messageHandlers（向后兼容）
  └── 其他帧（ack/tick 等）→ 静默忽略
```

**JSON-RPC 类型定义**：

| 类型 | 说明 |
|------|------|
| `JsonRpcRequest` | `{ jsonrpc: '2.0', id, method, params }` |
| `JsonRpcSuccessResponse` | `{ jsonrpc: '2.0', id, result }` |
| `JsonRpcErrorResponse` | `{ jsonrpc: '2.0', id, error: { code, message } }` |
| `JsonRpcEvent` | `{ event, data, ts, sessionKey }` |

#### 2. GatewaySession 类型系统

**文件**: `web/src/types/gateway-session.ts`

完整的 Gateway 会话 API 类型定义，映射 Gateway 的 sessions.* 方法的请求和响应：

| 类型 | 对应 API | 说明 |
|------|----------|------|
| `GatewaySessionEntry` | `sessions.list` 返回项 | 会话条目：key, sessionId, label, model, status, totalTokens, updatedAt 等 |
| `SessionsListResult` | `sessions.list` 响应 | `{ sessions: GatewaySessionEntry[] }` |
| `SessionsCreateResult` | `sessions.create` 响应 | `{ ok, key, sessionId, entry, runStarted }` |
| `SessionsGetResult` | `sessions.get` 响应 | `{ messages: GatewayMessage[] }` |
| `SessionsDeleteResult` | `sessions.delete` 响应 | `{ ok, key, deleted, archived }` |
| `SessionsSendResult` | `sessions.send` 响应 | `{ runId, status, messageSeq }` |
| `GatewayMessage` | 会话消息 | `{ role, content, timestamp, stopReason, usage }` |
| `SessionsChangedEvent` | `sessions.changed` 事件 | `{ sessionKey, reason, ts, ...entryFields }` |
| `ChatStreamEvent` | `chat` 流式事件 | `{ runId, sessionKey, seq, state, message }` |

#### 3. chatStore Gateway 会话集成

**文件**: `web/src/stores/chatStore.ts`

chatStore 新增完整的 Gateway 会话管理能力：

| Action | 说明 |
|--------|------|
| `fetchGatewaySessions(wsClient)` | 调用 `sessions.list` 获取会话列表，映射为本地 ChatSession 对象，自动选择最近更新的会话并加载其消息 |
| `selectGatewaySession(key, wsClient)` | 调用 `sessions.get` 获取历史消息，转换为本地 Message 格式填充到当前会话 |
| `createGatewaySession(wsClient, label)` | 调用 `sessions.create` 创建 Gateway 端会话，获取 key 映射到本地，自动刷新会话列表 |
| `deleteGatewaySession(key, wsClient)` | 调用 `sessions.delete` 删除 Gateway 端会话，同步清理本地状态 |
| `subscribeGatewaySessions(wsClient)` | 调用 `sessions.subscribe` 订阅会话变化，监听 `sessions.changed` 事件 |
| `unsubscribeGatewaySessions(wsClient)` | 调用 `sessions.unsubscribe` 取消订阅 |
| `handleSessionsChanged(event)` | 处理 `sessions.changed` 事件，更新本地 gatewaySessions/sessions/currentSession |
| `clearForInstanceSwitch()` | 实例切换时清空所有会话状态（sessions、gatewaySessions、订阅状态） |

**ChatSession 扩展字段**：

| 字段 | 类型 | 说明 |
|------|------|------|
| `gatewayKey` | `string?` | Gateway session key（如 `agent:main:dashboard:uuid`） |
| `gatewayEntry` | `GatewaySessionEntry?` | 原始 Gateway 条目（用于元数据展示） |

**ChatState 新增字段**：

| 字段 | 类型 | 说明 |
|------|------|------|
| `gatewaySessions` | `GatewaySessionEntry[]` | Gateway 原始会话列表 |
| `sessionsLoaded` | `boolean` | 是否已从 Gateway 加载过会话列表 |
| `isSubscribed` | `boolean` | 是否已订阅会话变化事件 |
| `_activeWsClient` | `WSClient?` | 当前活跃的 WSClient 引用（用于事件处理） |

**入站元数据清洗**：

Gateway 消息中的 user 角色内容包含 OpenClaw 注入的元数据（Conversation info、Sender info 等），这些元数据不应在前端 UI 中展示。实现了 `stripInboundMetadata()` 函数进行清洗：

- 识别并移除 `Conversation info (untrusted metadata):` 等哨兵行及其后的 JSON 块
- 移除 `Untrusted context (metadata, ...)` 标题及其内容
- 保留用户实际消息内容

#### 4. 服务端 Gateway 代理增强

**文件**: `server/src/routes/chatWs.ts`

| 变更 | 说明 |
|------|------|
| 移除自动 Gateway 连接 | `initializeGatewayConnection()` 不再在启动时自动创建 OpenClawWs 实例，仅记录配置信息。前端只通过实例容器的 Gateway 通信 |
| Gateway req 格式透传 | 前端发送 `{ type: "req", method }` 格式消息时直接透传到容器 Gateway |
| JSON-RPC 2.0 向后兼容 | 前端发送 `{ jsonrpc: "2.0", method }` 格式时自动转换为 Gateway req 格式 |
| 移除 Channel 聊天消息转换 | 移除了将 Channel 格式消息转换为 Gateway 格式的复杂逻辑，简化代理层 |

**消息转换流程**（`convertChannelToGateway()`）：

```
前端消息
  ├── { type: "req", method } → 直接透传
  ├── { jsonrpc: "2.0", method } → 转为 { type: "req", id, method, params }
  ├── { type: "chat", data } → 转为 Gateway 聊天格式（遗留兼容）
  └── 其他 → 忽略
```

**文件**: `server/src/services/openclaw-ws.ts`

| 变更 | 说明 |
|------|------|
| 永久错误跳过重连 | WebSocket 关闭代码 1008（认证失败）和 1003（策略违规）不再触发重连，这些是永久性配置错误 |

#### 5. 实例切换会话处理修复

**问题**：`useInstance.switchInstance()` 和 `instanceStore.switchInstance()` 都会调用 `clearMessages()` + `createSession()`，导致切换时被调用两次。

**修复方案**：

| 文件 | 变更 |
|------|------|
| `web/src/stores/instanceStore.ts` | `switchInstance()` 移除 `clearMessages()` + `createSession()` 调用（store 不应直接操作 chatStore） |
| `web/src/hooks/useInstance.ts` | 新增 `lastConnectedInstanceIdRef` 防止重复连接，`clearForInstanceSwitch()` 只调用一次，切换完成后自动 `fetchGatewaySessions()` |

#### 6. SessionList 会话列表组件

**文件**: `web/src/components/chat/SessionList.tsx`

左侧会话列表侧边栏组件，支持 Gateway 和本地会话两种模式：

| 功能 | 说明 |
|------|------|
| Gateway 会话列表 | 通过 `fetchGatewaySessions()` 获取，显示会话标题、消息数量、更新时间 |
| 本地会话列表 | 当无 Gateway 连接时使用本地 `createSession()` |
| 创建新会话 | Gateway 模式调用 `sessions.create`，本地模式创建本地 ChatSession |
| 选择会话 | Gateway 模式调用 `sessions.get` 加载历史消息，本地模式直接切换 |
| 删除会话 | Gateway 模式调用 `sessions.delete`，本地模式直接删除。两次点击确认删除 |
| 自动刷新 | 创建/删除会话后自动刷新列表 |
| 条件渲染 | 仅在有 Gateway 连接且有可用实例时显示（无连接时隐藏侧边栏） |

**Props**:

| Prop | 类型 | 说明 |
|------|------|------|
| `open` | boolean | 侧边栏是否展开 |
| `onToggle` | () => void | 切换侧边栏显隐 |

#### 7. ChatPage 集成

**文件**: `web/src/pages/ChatPage.tsx`

| 变更 | 说明 |
|------|------|
| 集成 SessionList | 新增左侧会话列表侧边栏，`sidebarOpen` 状态控制显隐 |
| Gateway 模式感知 | 通过 `_activeWsClient` 判断是否已连接 Gateway，决定是否创建本地默认会话 |
| 会话列表就绪检查 | 仅在 `sessionsLoaded` 为 true 后才创建本地默认会话（避免 Gateway 模式下重复创建） |
| 简化 useInstance | 移除不使用的解构变量（currentInstance、instances 等） |

#### 8. 其他前端优化

| 文件 | 变更 |
|------|------|
| `web/src/hooks/useChat.ts` | 新增 `getActiveWsClient()` 辅助函数，Gateway 模式下跳过本地 WS 初始化 |
| `web/src/hooks/useInstance.ts` | 移除无实例时的无效轮询，修复实例切换重复连接问题 |
| `web/src/components/chat/InstanceSwitcher.tsx` | 仅在有实例时才轮询刷新实例列表 |
| `web/vite.config.ts` | `/_instance` 代理增加 `ws: true` 支持 WebSocket 代理 |

### 文件变更

#### 新增文件

| 文件路径 | 说明 |
|----------|------|
| `web/src/components/chat/SessionList.tsx` | 会话列表侧边栏组件 |
| `web/src/types/gateway-session.ts` | Gateway 会话 API 完整类型定义 |

#### 修改文件

| 文件路径 | 变更内容 |
|----------|----------|
| `web/src/services/wsClient.ts` | 新增 Gateway RPC（call/notify/onEvent）、消息路由、请求-响应匹配 |
| `web/src/stores/chatStore.ts` | 新增 Gateway 会话管理 actions、流式事件处理、入站元数据清洗 |
| `web/src/stores/instanceStore.ts` | switchInstance 移除直接 chatStore 操作 |
| `web/src/hooks/useInstance.ts` | 修复重复连接、无效轮询、实例切换处理 |
| `web/src/hooks/useChat.ts` | Gateway 模式感知、getActiveWsClient 辅助函数 |
| `web/src/pages/ChatPage.tsx` | 集成 SessionList 侧边栏、Gateway 模式会话初始化 |
| `web/src/components/chat/InstanceSwitcher.tsx` | 仅在有实例时轮询 |
| `web/src/types/index.ts` | 导出 gateway-session 类型 |
| `web/vite.config.ts` | /_instance 代理增加 WebSocket 支持 |
| `server/src/routes/chatWs.ts` | 移除自动 Gateway 连接、req 格式透传、JSON-RPC 兼容 |
| `server/src/services/openclaw-ws.ts` | 永久错误跳过重连（1008/1003） |
| `server/src/services/instance-ws-proxy.ts` | 增强消息格式转换 |

### 组件关系

```
ChatPage
├── SessionList (左侧侧边栏)
│   ├── 新建会话按钮
│   ├── 会话列表 (Gateway sessions / local sessions)
│   │   ├── 会话标题 + 消息数 + 时间
│   │   ├── 加载中指示器
│   │   └── 删除按钮 (两次确认)
│   └── fetchGatewaySessions → WSClient.call('sessions.list') → Gateway
├── ChatContainer
│   ├── MessageList
│   │   └── 消息 (来自 sessions.get 历史消息 / chat 事件流式消息)
│   ├── MessageInput
│   └── InstanceSwitcher (顶部)
└── useInstance hook
    ├── connectToInstance → 创建 WSClient → 连接 Gateway
    └── clearForInstanceSwitch → chatStore.clearForInstanceSwitch()
```

### 验收标准

- [x] 每个实例独立的会话列表（实例 A 的会话不会出现在实例 B 中）
- [x] 切换实例后自动加载该实例的历史会话列表
- [x] 选择历史会话后可查看完整消息历史
- [x] 创建/删除会话在 Gateway 端同步生效
- [x] Gateway 会话变化实时推送更新（sessions.subscribe + sessions.changed）
- [x] 入站元数据（Conversation info 等）在 UI 中被清洗不显示

---

## Phase 4 Task 4.3: 错误处理与重试

### 概述

实现健壮的 WebSocket 错误处理和重连机制，包括指数退避重连、网络状态感知、重连后状态恢复和永久错误识别。

### 实现内容

#### 1. WSClient 指数退避重连

**文件**: `web/src/services/wsClient.ts`

将固定间隔重连改造为指数退避策略：

| 参数 | 值 | 说明 |
|------|-----|------|
| `baseDelay` | 1000ms | 初始重连延迟 |
| `maxDelay` | 30000ms | 最大重连延迟（30 秒封顶） |
| `maxReconnectAttempts` | 10 | 最大重连次数（从之前的 5 次增加） |

**指数退避算法**：

```typescript
exponential = baseDelay * 2^(attempt - 1)  // 1s → 2s → 4s → 8s → 16s → 30s(封顶)
capped = Math.min(exponential, maxDelay)
jitter = capped * (0.8 + Math.random() * 0.4)  // ±20% 随机抖动
```

| API | 说明 |
|-----|------|
| `calculateReconnectDelay()` | 计算当前重连延迟（含指数退避 + 抖动） |
| `currentReconnectDelay` (getter) | 暴露当前重连延迟，供 UI 显示"X 秒后重试" |

**重连序列示例**：

```
attempt 1: ~1s
attempt 2: ~2s
attempt 3: ~4s
attempt 4: ~8s
attempt 5: ~16s
attempt 6+: ~30s (封顶)
```

#### 2. 网络状态感知

利用浏览器 `navigator.onLine` + `online`/`offline` 事件实现网络状态检测：

| 事件 | 行为 |
|------|------|
| `offline` | 设置 `_isOnline = false`，清除重连计时器，暂停所有重连尝试 |
| `online` | 设置 `_isOnline = true`，重置 `reconnectAttempts = 0`，立即发起重连 |
| `connect()` | 检查 `_isOnline`，如果离线则跳过连接（避免无效连接尝试） |

| API | 说明 |
|-----|------|
| `isOnline` (getter) | 暴露当前网络状态 |
| `handleOnline` | online 事件处理器 |
| `handleOffline` | offline 事件处理器 |

**生命周期管理**：

- `constructor()`: 注册 `online`/`offline` 事件监听
- `destroy()`: 移除事件监听，清理所有资源

#### 3. 重连后状态恢复回调

| API | 说明 |
|-----|------|
| `onReconnect(handler)` | 注册重连成功回调（返回取消函数） |
| `reconnectionHandlers` | Set\<ConnectionHandler\>，存储重连回调 |

**触发条件**：WebSocket `onopen` 事件中，如果 `reconnectAttempts > 0`（非首次连接），触发 `onReconnect` 回调。

**使用场景**（在 `useInstance` 中）：

```typescript
wsClient.onReconnect(() => {
  // 1. 重新订阅会话变化
  chatStore.subscribeGatewaySessions(wsClient);
  // 2. 重新获取会话列表
  chatStore.fetchGatewaySessions(wsClient);
});
```

#### 4. 永久错误跳过重连

**文件**: `server/src/services/openclaw-ws.ts`

| 关闭代码 | 含义 | 处理 |
|----------|------|------|
| 1008 | Policy Violation（认证失败） | 不重连 |
| 1003 | Unsupported Data（策略违规） | 不重连 |
| 其他 | 临时性断开 | 正常重连 |

```typescript
// 修改前：所有非手动关闭都重连
if (!this.isClosing) {
  this.scheduleReconnect();
}

// 修改后：永久错误不重连
if (!this.isClosing && code !== 1008 && code !== 1003) {
  this.scheduleReconnect();
}
```

#### 5. useInstance 健康检查优化

**文件**: `web/src/hooks/useInstance.ts`

| 优化 | 说明 |
|------|------|
| 网络离线跳过 | `_isOnline` 为 false 时跳过健康检查 |
| 无实例时不轮询 | 30 秒状态刷新仅在 `currentInstanceId` 存在时执行 |
| 防止重复连接 | `lastConnectedInstanceIdRef` 记录上次连接的实例 ID，相同实例不重复连接 |
| 统一切换逻辑 | 实例变化时先 `clearForInstanceSwitch()` 再 `connectToInstance()`，由单一 useEffect 统一管理 |

#### 6. 无实例时避免无效操作

| 文件 | 变更 |
|------|------|
| `web/src/hooks/useInstance.ts` | 30 秒状态刷新轮询增加实例存在性检查 |
| `web/src/components/chat/InstanceSwitcher.tsx` | 10 秒实例列表刷新增加实例存在性检查 |

### 文件变更

#### 修改文件

| 文件路径 | 变更内容 |
|----------|----------|
| `web/src/services/wsClient.ts` | 指数退避重连 + 抖动 + 网络状态感知 + 重连回调 + destroy 生命周期 |
| `server/src/services/openclaw-ws.ts` | 1008/1003 永久错误不重连 |
| `web/src/hooks/useInstance.ts` | 健康检查优化、无实例跳过轮询、防止重复连接 |

### 验收标准

- [x] WebSocket 断开后以指数退避方式重连（1s → 2s → 4s → 8s → 16s → 30s 封顶）
- [x] 重连延迟包含 ±20% 随机抖动（避免惊群效应）
- [x] 网络断开时暂停重连，网络恢复后立即重连
- [x] 重连成功后可通过 onReconnect 回调恢复会话订阅和会话列表
- [x] 认证失败（1008）和策略违规（1003）不再触发无意义重连
- [x] 无实例时不发起无效的健康检查和状态轮询
