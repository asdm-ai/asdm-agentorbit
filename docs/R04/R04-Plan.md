# AgentOrbit R04: 可配置性、可部署性与用户手册

## 项目概述

本文档规划 AgentOrbit R04 版本的开发方案，在前三个迭代（R01 基础功能、R02 Docker 集成、R03 Kubernetes 集成）的基础上实现以下目标：

1. **可配置性改进**：允许用户通过界面添加 Docker 主机和 K8s 集群配置，替代当前硬编码的环境变量方式
2. **可部署性改进**：优化 Dockerfile 和 docker-compose，提供一键部署脚本，降低部署门槛
3. **用户手册编写**：为管理员和用户分别提供操作手册

### 默认部署架构

AgentOrbit 默认通过 Docker Compose 部署，即 AgentOrbit 自身运行在 Docker 容器中。在这种模式下：

- **本机 Docker 模式（默认）**：AgentOrbit 容器通过挂载宿主机的 Docker Socket（/var/run/docker.sock）连接宿主机 Docker 引擎，Agent 实例（OpenClaw 容器）直接运行在宿主机上

> **注意**：当前版本暂只支持本机 Docker 模式（localhost），后续迭代将支持 SSH 远程 Docker 模式。

**架构示意**：

```mermaid
graph TB
    subgraph User["👤 用户浏览器"]
        UI[Web 界面]
    end
    subgraph Container["🐳 AgentOrbit 容器"]
        Web[Web<br/>nginx:5183]
        Server[Server<br/>Express:3001]
    end
    subgraph Host["🖥️ 宿主机 Docker Engine"]
        Socket["Docker Socket<br/>/var/run/docker.sock"]
        I1[Agent 实例 1<br/>:18800]
        I2[Agent 实例 2<br/>:18801]
        IN[...]
    end

    UI --> Web
    Web --> Server
    Server -->|挂载| Socket
    Socket --> I1
    Socket --> I2
    Socket --> IN

    style User fill:#e8f4f8,stroke:#4a90a4,color:#1a3a44
    style Container fill:#fff3cd,stroke:#d4a017,color:#6b5500
    style Host fill:#d4edda,stroke:#28a745,color:#155724
```

### 前置依赖（全部完成 ✅）

- [R01](../R01/R01-Plan.md) — 基础功能（聊天 UI、配置管理、后端 API、WebSocket/HTTP 通信）
- [R02](../R02/R02-Plan.md) — Docker 集成（容器管理、生命周期、持久化、前端实例管理、代理层）
- [R03](../R03/R03-Plan.md) — Kubernetes 集成（K8s 客户端、Pod/Service/PVC 管理、API Server Proxy 代理、软删除）

### 当前痛点

| 痛点 | 现状 | 影响 |
|------|------|------|
| 基础设施配置硬编码 | Docker Socket 路径、kubeconfig 路径等通过环境变量配置，只能连接单一 Docker 主机和单一 K8s 集群 | 无法在界面管理多个基础设施，修改配置需要重启服务 |
| 部署流程复杂 | 需要手动 clone 代码、配置 .env、docker compose build、docker compose up | 新用户部署门槛高，容易出错 |
| 缺少操作文档 | 没有面向管理员和用户的正式手册 | 管理员不知道如何部署，用户不知道如何使用 |

---

## 进度概要

| Phase | 任务 | 状态 | 交付物 |
|-------|------|------|--------|
| **Phase 0** | **前置修复与增强（release-r02 后）** | 🔶 进行中 | |
| | 任务 0.1: 实例切换问题修复 | ✅ 已完成 | WebSocket 时序修复、会话隔离、自动选择增强 |
| | 任务 0.2: 聊天与实例管理 UX 增强 | ✅ 已完成 | LoadingOverlay、useInstance 重构、chatStore 优化 |
| | 任务 0.3: 部署配置调优 | ✅ 已完成 | docker-compose.yml、nginx.conf 更新 |
| **Phase 1** | **可配置性改进** | ⏳ 待开始 | |
| | 任务 1.1: 基础设施配置数据模型与存储 | ⏳ 待开始 | 类型定义、存储层（Docker 主机 + K8s 集群） |
| | 任务 1.2: 基础设施管理 API | ⏳ 待开始 | RESTful CRUD 端点 + 测试连接 |
| | 任务 1.3: 模型配置数据模型、存储与 API | ⏳ 待开始 | 模型提供者类型定义、存储层、API 路由 |
| | 任务 1.4: DockerManager/K8sManager 多实例适配 | ⏳ 待开始 | 支持动态选择基础设施连接 |
| | 任务 1.5: 创建实例时选择基础设施与模型 | ⏳ 待开始 | 创建实例对话框增加基础设施选择 + 默认模型注入 |
| | 任务 1.6: 统一配置管理界面 | ⏳ 待开始 | 集成所有配置的 SettingsPage（前端） |
| **Phase 2** | **可部署性改进** | ⏳ 待开始 | |
| | 任务 2.1: Dockerfile 优化 | ⏳ 待开始 | 优化后的 Dockerfile |
| | 任务 2.2: docker-compose 优化 | ⏳ 待开始 | 优化后的 docker-compose.yml |
| | 任务 2.3: 一键部署脚本 | ⏳ 待开始 | deploy.sh 部署脚本 |
| | 任务 2.4: 部署验证测试 | ⏳ 待开始 | 端到端部署验证 |
| **Phase 3** | **用户手册编写** | ⏳ 待开始 | |
| | 任务 3.1: 管理员部署手册 | ⏳ 待开始 | docs/handbook/admin-guide.md |
| | 任务 3.2: 用户操作手册 | ⏳ 待开始 | docs/handbook/user-guide.md |
| | 任务 3.3: 配置参考手册 | ⏳ 待开始 | docs/handbook/config-reference.md |

**状态说明：** ✅ 已完成 | 🔶 部分完成 | ⏳ 待开始

---

## Phase 0: 前置修复与增强（release-r02 后增量）

> **说明**：本阶段为 release-r02 发布后发现的紧急修复和用户体验增强，为后续 R04 核心功能的开发奠定基础。

### 任务 0.1: 实例切换问题修复

**提交**: `b20b505` fix(web): resolve instance switching issues

#### 问题描述

在 K8s/Docker 实例间切换时发现多个关键 Bug：

| 问题 | 根因 | 影响 |
|------|------|------|
| WebSocket 时序错误 | `switchMode()` 在 WS 连接建立前就返回新客户端 | 切换实例后执行会话操作时报 "WebSocket manually disconnected" 错误 |
| 重复连接问题 | 同一实例被连接 3 次（init + useEffect + StrictMode） | 资源浪费，连接状态混乱 |
| 会话数据混用 | `fetchGatewaySessions()` 错误地合并新旧实例会话 | 切换实例后显示其他实例的会话 |
| 自动选择逻辑不当 | 选择"最近更新的会话"而非"第一个" | 用户期望的行为不符 |

#### 修复方案

**WebSocket 时序修复**：
```
switchMode() → waitForOpen() → verify → operate
```
强制顺序执行，确保 WebSocket 连接就绪后再执行操作。

**重复连接防护**：
```typescript
// connectToInstance() 中新增检查
if (isConnected && lastConnectedInstanceIdRef.current === instanceId) {
  return; // 已连接同一实例，跳过
}
```

**会话数据隔离**：
- 区分 `isRefresh`（刷新）和 `new-instance-load`（切换实例）
- 切换实例时完全替换会话列表，而非合并

**自动选择增强**：
- 改为选择列表中第一个/top 的会话
- 每次加载新实例都自动选择并加载历史消息

#### 变更文件

| 文件 | 变更内容 |
|------|----------|
| web/src/hooks/useInstance.ts | 重构 connectToInstance()，添加顺序执行和防重连逻辑 |
| web/src/stores/chatStore.ts | 添加 refresh detection，改进 auto-select 和 session 替换逻辑 |

### 任务 0.2: 聊天与实例管理 UX 增强

**提交**: `526bebb` feat(chat): enhance instance management and chat UX

#### 增强内容

| 增强项 | 说明 |
|--------|------|
| LoadingOverlay 组件 | 新增全局异步操作反馈组件，提供 loading/error/success 状态展示 |
| useInstance Hook 重构 | 改进 loading/error 状态管理，优化轮询逻辑，清理 stale WebSocket 引用 |
| 消息合并策略 | 将消息合并从 MessageList 移至 chatStore（单一数据源） |
| SessionList 重构 | 清理状态处理，改善空状态展示 |
| InstanceManagerPage 优化 | 改进实例卡片状态展示和交互 |
| ChatPage 增强 | 改善会话选择和消息加载流程 |

#### 新增组件

**web/src/components/ui/LoadingOverlay.tsx**

通用的异步操作覆盖层组件：

```typescript
interface LoadingOverlayProps {
  visible: boolean;
  message?: string;
  status?: 'loading' | 'error' | 'success';
  onRetry?: void;
}
```

使用场景：
- 实例创建/启动/停止过程中的状态反馈
- WebSocket 连接中的等待提示
- 操作失败的错误展示和重试入口

#### 变更文件清单

| # | 文件路径 | 变更类型 | 说明 |
|---|----------|----------|------|
| 1 | web/src/components/ui/LoadingOverlay.tsx | **新增** | 异步操作反馈组件 |
| 2 | web/src/hooks/useInstance.ts | 修改 | +196/-18 行，状态管理和轮询逻辑优化 |
| 3 | web/src/stores/chatStore.ts | 修改 | +23/-1 行，消息合并和会话选择优化 |
| 4 | web/src/components/chat/MessageList.tsx | 修改 | +23/-23 行，移除合并逻辑至 store |
| 5 | web/src/components/chat/SessionList.tsx | 修改 | +61/-35 行，状态处理重构 |
| 6 | web/src/pages/ChatPage.tsx | 修改 | +77/-15 行，会话加载和展示增强 |
| 7 | web/src/pages/InstanceManagerPage.tsx | 修改 | +83/-45 行，实例状态展示优化 |

### 任务 0.3: 部署配置调优

**提交**: 包含在 `b20b505` 中

#### 配置变更

| 文件 | 变更内容 | 目的 |
|------|----------|------|
| docker-compose.yml | 服务配置调整 | 优化容器资源分配和依赖关系 |
| web/nginx.conf | Nginx 配置更新 | 改进反向代理和静态文件服务 |
| server/src/services/k8s-manager.ts | K8s 连接参数调整 | 适配不同集群环境 |
| package.json / server/package.json | 版本号更新 | 同步版本标识 |

#### 测试同步更新

以下测试文件已同步更新以适配代码变更：

| 测试文件 | 变更内容 |
|----------|----------|
| server/src/__tests__/services/k8s-gateway.test.ts | K8s Gateway 测试用例更新 |
| server/src/__tests__/services/k8s-integration.test.ts | K8s 集成测试适配 |

### 文档同步更新

**提交**: `c885468` docs(product): add WebIDE, file manager, and multi-agent orchestration

| 文档 | 更新内容 |
|------|----------|
| docs/Planning/AgentOrbit-Product-Overview.md | 新增 WebIDE、文件管理器、多 Agent 编排规划 |
| docs/Planning/AgentOrbit-Testing-Overview.md | 测试概览更新 |
| docs/Planning/GTM/asdm-claworbit-product-plan.md | GTM 产品计划更新 |
| docs/R03/R03-Phase2-TestGuide.md | R03 测试指南更新 |
| docs/R03/R03-Phase2-TestReport.md | R03 测试报告更新 |
| docs/R03/R03-Plan.md | R03 计划文档同步 |
| docs/R04/R04-Plan.md | 本文档更新（当前） |

---

## Phase 1: 可配置性改进

### 目标

将 Docker 主机、K8s 集群和模型配置从环境变量迁移到持久化存储 + 管理界面，支持动态添加、编辑、删除和测试连接。

### 任务 1.1: 基础设施配置数据模型

定义基础设施配置的类型系统和存储方案。

#### 数据模型

**Docker 主机配置**：

> **当前版本只支持本机 Docker 模式（localhost），无需用户手动配置。** 系统启动时自动检测并创建本机 Docker 主机配置，通过挂载的 Docker Socket（/var/run/docker.sock）连接。

**类型设计**：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | ✅ | 唯一标识，固定值 `localhost` |
| name | string | ✅ | 显示名称，固定值 `Localhost` |
| type | string | ✅ | 固定值 `docker` |
| socketPath | string | ❌ | Unix Socket 路径，默认 /var/run/docker.sock |
| isDefault | boolean | ❌ | 固定为 `true`（唯一且默认） |
| status | string | ❌ | 连接状态：`connected` / `disconnected` / `error` |
| lastTestedAt | string | ❌ | 上次测试连接时间 |
| createdAt | string | ✅ | 系统启动时自动创建的时间 |
| updatedAt | string | ✅ | 最后更新时间 |

> **说明**：
> - 本机 Docker 配置由系统在首次启动时**自动创建**，用户无需手动添加
> - 该配置项**不可删除**（系统内置基础设施）
> - 用户可查看状态、测试连接，但不可修改或删除
> - **后续迭代**：将支持手动添加 SSH 远程 Docker 主机

**K8s 集群配置**：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | ✅ | 唯一标识，格式 `kc-{timestamp}{random}` |
| name | string | ✅ | 显示名称，如"生产 K8s 集群" |
| type | string | ✅ | 固定值 `kubernetes` |
| kubeconfigContent | string | ✅ | kubeconfig 文件内容（YAML 文本） |
| namespace | string | ❌ | 默认命名空间，默认 `asdm-agentorbit` |
| skipTlsVerify | boolean | ❌ | 跳过 TLS 验证，默认 `true` |
| isDefault | boolean | ❌ | 是否为默认 K8s 集群 |
| status | string | ❌ | 连接状态：`connected` / `disconnected` / `error` |
| lastTestedAt | string | ❌ | 上次测试连接时间 |
| createdAt | string | ✅ | 创建时间 |
| updatedAt | string | ✅ | 更新时间 |

#### 存储方案

沿用 R02 的 JSON 文件存储模式，在 server/data/ 下新增 infrastructures/ 目录，与 instances 目录保持一致：

| 目录/文件 | 说明 |
|----------|------|
| server/data/infrastructures/ | 基础设施配置目录（新增） |
| server/data/infrastructures/docker.json | Docker 主机配置列表（系统自动创建本机条目） |
| server/data/infrastructures/kubernetes.json | K8s 集群配置列表（用户手动添加） |
| server/data/instances/ | 实例数据目录（已有） |

**自动初始化逻辑**：

系统启动时（server/src/index.ts），如果 `docker.json` 不存在或为空，自动创建默认的本机 Docker 主机配置：

```json
[
  {
    "id": "localhost",
    "name": "Localhost",
    "type": "docker",
    "socketPath": "/var/run/docker.sock",
    "isDefault": true,
    "status": "disconnected",
    "lastTestedAt": null,
    "createdAt": "<system-startup-time>",
    "updatedAt": "<system-startup-time>"
  }
]
```

> **注意**：
> - `docker.json` 中始终包含且仅包含一条 `localhost` 记录（系统内置）
> - 用户不可删除该记录，但可查看状态和测试连接
> - K8s 集群配置由用户通过界面手动添加

`kubernetes.json` 初始为空数组 `[]`，由用户通过界面添加。

**本地 Docker 主机配置（自动创建）**：

| 字段 | 值 |
|------|-----|
| id | localhost |
| name | Localhost |
| type | docker |
| socketPath | /var/run/docker.sock |
| isDefault | true |
| status | disconnected |

#### 交付物

- server/src/types/infrastructure.ts — 类型定义
- server/src/services/infrastructure-storage.ts — 存储层（CRUD、默认值管理、测试连接）

### 任务 1.2: 基础设施管理 API

提供 RESTful API 用于管理 Docker 主机和 K8s 集群配置。

#### API 端点

**Docker 主机（只读，系统内置）**：

> 本机 Docker 主机由系统自动创建和管理，用户只能查看和测试连接。

| 端点 | 方法 | 说明 |
|------|------|------|
| /api/infrastructures/docker | GET | 获取本机 Docker 主机配置（始终返回 localhost 记录） |
| /api/infrastructures/docker/:id/test | POST | 测试 Docker 主机连接（仅支持 localhost） |

**K8s 集群**：

| 端点 | 方法 | 说明 |
|------|------|------|
| /api/infrastructures/kubernetes | GET | 列出所有 K8s 集群配置 |
| /api/infrastructures/kubernetes | POST | 添加 K8s 集群 |
| /api/infrastructures/kubernetes/:id | PUT | 更新 K8s 集群配置 |
| /api/infrastructures/kubernetes/:id | DELETE | 删除 K8s 集群（运行中有实例时拒绝，已停止实例允许但警告） |
| /api/infrastructures/kubernetes/:id/test | POST | 测试 K8s 集群连接 |
| /api/infrastructures/kubernetes/:id/set-default | POST | 设为默认 K8s 集群 |

#### 级联删除与冲突处理策略

删除或修改配置时，需检查关联实例的状态并给出明确提示：

| 操作 | 场景 | 处理策略 |
|------|------|---------|
| 删除 K8s 集群 | 有运行中实例（running） | **拒绝删除**，返回 409 + 提示运行中的实例 ID 列表 |
| 删除 K8s 集群 | 有已停止实例（stopped/error/terminated） | **允许删除**，警告提示"以下实例将变为孤立状态：[实例列表]" |
| 删除模型提供者 | 有任意实例引用该提供者 | **拒绝删除**，返回 409 + 提示哪些实例在使用 |
| 编辑模型 apiKey | 该提供者为默认模型且存在实例 | **允许编辑**，提示"已有 N 个实例使用此配置，修改后需重启相关实例生效" |
| 编辑模型非敏感字段（alias/contextWindow 等） | 存在引用实例 | **允许编辑**，仅影响后续创建的实例 |

> **错误响应格式**：
> ```json
> { "code": "K8S_CLUSTER_IN_USE", "message": "无法删除：集群「生产 K8s」上有 2 个运行中的实例", "details": { "instanceIds": ["inst-xxx", "inst-yyy"] } }
> ```

#### 测试连接逻辑

| 模式 | 测试步骤 |
|------|---------|
| Docker（本地） | 通过 dockerode 使用已挂载的 Docker Socket 尝试连接并调用 ping() 验证 |
| K8s | 通过 @kubernetes/client-node 加载 kubeconfig，调用 getApiClient() 并请求 /api/v1 验证 |

> **后续迭代**：将支持 SSH 远程模式的测试连接（先验证 SSH 认证，再通过隧道测试 Docker 连通性）。

#### 交付物

- server/src/routes/infrastructures.ts — 路由定义

### 任务 1.3: 模型配置数据模型、存储与 API

允许用户通过界面配置模型提供者、API Key 和模型参数，替代当前通过 server/.env 环境变量硬编码的方式。

#### 当前痛点

当前所有模型相关参数通过 server/.env 配置，创建 Agent 实例时注入到容器环境变量中。存在以下问题：

| 痛点 | 说明 |
|------|------|
| 配置不灵活 | 修改模型参数需要重启 AgentOrbit 服务 |
| 无法管理多个模型 | 只能配置一个模型提供者，无法切换 |
| API Key 安全风险 | API Key 明文存储在 .env 文件中 |

#### 数据模型

**模型提供者配置**：

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | ✅ | 唯一标识，格式 `mp-{timestamp}{random}` |
| name | string | ✅ | 显示名称，如"Kimi K2.5"、"GPT-4o" |
| provider | string | ✅ | 模型提供商标识，如 `moonshot`、`openai`、`anthropic` |
| baseUrl | string | ✅ | 模型 API 基础 URL，如 `https://api.moonshot.cn/v1` |
| apiKey | string | ✅ | 模型 API Key |
| modelId | string | ✅ | 模型 ID，如 `kimi-k2.5`、`gpt-4o` |
| alias | string | ❌ | 模型别名（Agent UI 中显示） |
| reasoning | boolean | ❌ | 是否支持推理模式，默认 `false` |
| contextWindow | number | ❌ | 上下文窗口大小，默认 `128000` |
| maxTokens | number | ❌ | 最大输出 token 数，默认 `8192` |
| isDefault | boolean | ❌ | 是否为默认模型提供者 |
| createdAt | string | ✅ | 创建时间 |
| updatedAt | string | ✅ | 更新时间 |

**Agent 全局配置**：

| 字段 | 类型 | 必填 | 说明 | 对应环境变量 |
|------|------|------|------|-------------|
| maxConcurrent | number | ❌ | 最大并发 Agent 数，默认 `4` | OPENCLAW_MAX_CONCURRENT |
| searchProvider | string | ❌ | 搜索提供者，如 `brave`、`google` | OPENCLAW_SEARCH_PROVIDER |
| searchApiKey | string | ❌ | 搜索 API Key | OPENCLAW_SEARCH_API_KEY |

#### 存储方案

沿用 R02 的 JSON 文件存储模式，在 server/data/ 下新增 models/ 目录：

| 目录/文件 | 说明 |
|----------|------|
| server/data/models/ | 模型配置目录（新增） |
| server/data/models/providers.json | 模型提供者配置列表 |
| server/data/models/agent-config.json | Agent 全局配置 |

**文件结构**：

`providers.json` 包含模型提供者配置数组：

```json
[
  {
    "id": "mp-1710000000abc",
    "name": "Kimi K2.5",
    "provider": "moonshot",
    "baseUrl": "https://api.moonshot.cn/v1",
    "apiKey": "sk-xxx",
    "modelId": "kimi-k2.5",
    "alias": "Kimi 最新版",
    "reasoning": true,
    "contextWindow": 128000,
    "maxTokens": 8192,
    "isDefault": true,
    "createdAt": "2025-01-01T00:00:00Z",
    "updatedAt": "2025-01-01T00:00:00Z"
  }
]
```

`agent-config.json` 包含 Agent 全局配置对象：

```json
{
  "maxConcurrent": 4,
  "searchProvider": "brave",
  "searchApiKey": "bsk-xxx"
}
```

#### API 端点

**模型提供者**：

| 端点 | 方法 | 说明 |
|------|------|------|
| /api/models/providers | GET | 列出所有模型提供者配置 |
| /api/models/providers | POST | 添加模型提供者 |
| /api/models/providers/:id | PUT | 更新模型提供者配置 |
| /api/models/providers/:id | DELETE | 删除模型提供者（有实例引用时拒绝删除，返回 409） |
| /api/models/providers/:id/set-default | POST | 设为默认模型提供者 |

**Agent 全局配置**：

| 端点 | 方法 | 说明 |
|------|------|------|
| /api/models/agent-config | GET | 获取 Agent 全局配置 |
| /api/models/agent-config | PUT | 更新 Agent 全局配置 |

#### 实例创建联动

创建实例时自动使用默认模型提供者的配置注入容器环境变量：

| 模型配置字段 | 容器环境变量 |
|-------------|-------------|
| provider | OPENCLAW_MODEL_PROVIDER |
| baseUrl | OPENCLAW_MODEL_BASE_URL |
| apiKey | OPENCLAW_MODEL_API_KEY |
| modelId | OPENCLAW_MODEL_ID |
| name | OPENCLAW_MODEL_NAME |
| alias | OPENCLAW_MODEL_ALIAS |
| reasoning | OPENCLAW_MODEL_REASONING |
| contextWindow | OPENCLAW_MODEL_CONTEXT_WINDOW |
| maxTokens | OPENCLAW_MODEL_MAX_TOKENS |

未来可扩展为创建实例时选择不同的模型提供者。

#### 交付物

- server/src/types/model-config.ts — 模型配置类型定义（服务端）
- server/src/services/model-config-storage.ts — 模型配置存储层
- server/src/routes/models.ts — 模型配置管理 API 路由
- web/src/types/model-config.ts — 前端模型配置类型定义

### 任务 1.4: DockerManager/K8sManager 多实例适配

改造 DockerManager 和 K8sManager，支持通过基础设施配置动态创建连接实例。

#### 改造要点

**DockerManager**：

| 改动 | 说明 |
|------|------|
| 自动初始化 | 系统启动时自动创建 localhost 配置，使用已挂载的 Docker Socket（/var/run/docker.sock），与现有逻辑一致 |
| 新增静态方法 testConnection | 测试连接性（通过 dockerode ping() 验证） |

> **说明**：本机 Docker 无需用户配置，系统启动即用。

**K8sManager**：

| 改动 | 说明 |
|------|------|
| 构造函数接受 K8sClusterConfig | 从配置中的 kubeconfigContent 加载 KubeConfig |
| 支持动态 kubeconfig | 使用 loadFromString() 替代 loadFromFile() |
| 新增静态方法 testConnection | 测试指定配置的连接性 |

**InstanceManager 适配**：

- 创建实例时自动使用内置的 localhost Docker 配置（或用户选择的 K8s 集群）
- 使用对应配置创建 DockerManager/K8sManager 实例
- Instance 模型新增 infrastructureId 字段，记录实例运行在哪个基础设施上（Docker 时固定为 `localhost`）

#### 交付物

- server/src/services/docker-manager.ts — 构造函数改造
- server/src/services/k8s-manager.ts — 构造函数改造
- server/src/services/instance-manager.ts — 按基础设施 ID 选择连接

### 任务 1.5: 创建实例时选择基础设施与模型

在创建实例的流程中，允许用户选择运行在哪个 Docker 主机或 K8s 集群上，并自动注入默认模型提供者配置。

#### UI 改造

**创建实例对话框新增选项**：

| 表单项 | 类型 | 说明 |
|--------|------|------|
| 部署模式 | 单选：Docker / Kubernetes | 选择后显示对应的基础设施信息 |
| Docker 主机（Docker 模式时） | 只读显示 | 显示 `Localhost`（系统内置，不可更改） |
| K8s 集群（K8s 模式时） | 下拉列表 | 从已配置的 K8s 集群中选择 |

> **说明**：选择 Docker 模式时，基础设施固定为系统内置的 `Localhost`，无需用户选择。

**实例卡片新增信息**：

- 在实例卡片上显示基础设施名称（Docker 时显示"Docker: Localhost"，K8s 时显示集群名称）

### 任务 1.6: 统一配置管理界面

集成所有配置管理功能到统一的 SettingsPage，包含三个主要配置模块：

1. **基础设施配置** - Docker 主机和 K8s 集群管理
2. **模型配置** - 模型提供者和 Agent 全局参数配置
3. **系统配置** - 其他系统级配置（预留）

#### 界面布局

**顶部导航标签**：
- 基础设施管理
- 模型配置
- 系统配置

**基础设施管理标签页**：
- **Docker 主机区域**：显示内置的 Localhost 配置（卡片展示，含连接状态、测试按钮），**不可添加/编辑/删除**
- **K8s 集群列表**：卡片展示，含连接状态、测试按钮，支持增删改
- K8s 集群添加/编辑表单
- 设为默认操作（仅限 K8s）
- 删除确认弹窗（仅限 K8s）

**模型配置标签页**：
- 模型提供者列表（卡片展示，含提供者、模型 ID、默认标识）
- Agent 全局配置区（最大并发数、搜索配置）
- 添加/编辑表单（模型提供者配置）
- 设为默认操作
- API Key 加密显示

#### 配置项目整合

| 配置类别 | 具体项目 | 关联任务 |
|---------|---------|---------|
| 基础设施 | Docker 主机配置（系统内置，自动创建） | 1.1 |
| 基础设施 | K8s 集群配置（用户手动添加） | 1.1, 1.2, 1.4 |
| 模型配置 | 模型提供者 | 1.3 |
| 模型配置 | Agent 全局参数 | 1.3 |
| 实例创建 | 基础设施选择与模型注入 | 1.5 |

#### 交互流程

1. **系统初始化**：启动时自动检测并创建 Localhost Docker 配置
2. **配置管理**：用户通过 SettingsPage 查看 Docker 状态、管理 K8s 集群和模型配置
3. **实例创建**：CreateInstanceDialog 自动使用内置的 localhost Docker，或用户选择 K8s 集群
4. **实例运行**：InstanceManager 使用选定配置启动容器
5. **配置联动**：修改模型配置后，相关实例需要重启生效

#### 交付物

- web/src/pages/SettingsPage.tsx — 统一配置管理主页面
- web/src/components/settings/InfrastructureTab.tsx — 基础设施配置标签页
- web/src/components/settings/ModelConfigTab.tsx — 模型配置标签页
- web/src/components/settings/SystemConfigTab.tsx — 系统配置标签页（预留）
- web/src/components/settings/DockerHostCard.tsx — Docker 主机只读卡片（含状态显示、测试连接按钮）
- web/src/components/settings/K8sClusterForm.tsx — K8s 集群表单
- web/src/components/settings/ModelProviderForm.tsx — 模型提供者表单
- web/src/services/apiClient.ts — 新增所有配置管理 API 方法
- web/src/types/infrastructure.ts — 前端基础设施类型定义
- web/src/types/model-config.ts — 前端模型配置类型定义

#### 测试覆盖（Phase 1）

为确保可配置性功能的质量，需编写以下自动化测试：

| # | 测试项 | 覆盖范围 | 文件位置 |
|---|--------|---------|----------|
| 1 | 基础设施存储层单元测试 | docker.json 自动初始化、CRUD 操作、默认值保护 | server/src/__tests__/services/infrastructure-storage.test.ts |
| 2 | 模型配置存储层单元测试 | providers CRUD、agent-config 读写、默认模型管理 | server/src/__tests__/services/model-config-storage.test.ts |
| 3 | DockerManager/K8sManager 连接测试 | testConnection 静态方法 mock 验证 | server/src/__tests__/services/docker-manager.test.ts / server/src/__tests__/services/k8s-manager.test.ts |
| 4 | 基础设施 API 集成测试 | 端点 CRUD + 级联删除策略（409 场景）+ 错误响应格式验证 | server/src/__tests__/routes/infrastructures.test.ts |
| 5 | 模型 API 集成测试 | 端点 CRUD + 默认设置 + 删除保护 | server/src/__tests__/routes/models.test.ts |
| 6 | SettingsPage 组件渲染测试（可选） | 标签页切换、Docker 只读卡片展示、表单交互 | web/src/__tests__/components/settings/*.test.tsx |

> **说明**：Phase 1 测试与任务开发同步进行，每个任务完成后补充对应测试。使用项目现有的 Jest 作为测试框架，API 集成测试通过 supertest 模拟 HTTP 请求。Web 前端组件测试视优先级可延后至后续迭代。

#### 验收标准（Phase 1 整体）

- 系统启动时自动创建 Localhost Docker 主机配置，用户无需手动添加
- 本机 Docker 配置不可删除或修改，只能查看状态和测试连接
- 可通过 API 和界面管理 K8s 集群配置（增删改查）
- 测试连接功能正确反映 Docker/K8s 的连接状态
- 创建实例时 Docker 模式自动使用 localhost，K8s 模式可选择集群，自动使用默认模型提供者注入容器环境变量
- 支持同时管理多个 K8s 集群和多个模型提供者
- 兼容现有环境变量方式（无配置时使用环境变量默认值）
- Agent 全局配置（并发数、搜索配置）可通过界面修改

---

## Phase 2: 可部署性改进

### 目标

优化 Docker 镜像构建和部署流程，提供一键部署脚本，让用户可以在受支持的 Linux 主机上通过一个命令完成 AgentOrbit 的部署。

### 任务 2.1: Dockerfile 优化

优化现有的 Dockerfile，确保满足当前所有特性的部署需求。

#### 优化内容

| 优化项 | 当前状态 | 目标状态 | 说明 |
|--------|---------|---------|------|
| **Server Dockerfile** | 多阶段构建，node:22-alpine | 优化层缓存、减小镜像体积 | 合并 COPY 指令、利用 pnpm 缓存 |
| **Web Dockerfile** | nginx:alpine 托管静态文件 | 优化层缓存、支持环境变量注入 | nginx 环境变量通过 envsubst 注入 |
| **Node.js 版本** | 22-alpine | 22-alpine（保持） | 当前版本满足需求 |
| **pnpm 版本** | 8.15.0 | 使用 packageManager 字段 | 与 workspace 配置一致 |
| **非 root 用户** | server: nodejs(1001)，web: root | 统一非 root | web 也使用非 root 用户运行 nginx |
| **健康检查** | 无 Docker 层 HEALTHCHECK | 添加 HEALTHCHECK 指令 | Docker 原生健康检查 |
| **.dockerignore** | 无 | 添加 .dockerignore | 排除 node_modules、test、docs 等目录 |

#### 新增 .dockerignore 排除规则

| 排除项 | 说明 |
|--------|------|
| node_modules | 依赖目录（镜像构建时重新安装） |
| dist | 构建产物（镜像构建时重新编译） |
| .git | Git 版本控制目录 |
| .env | 环境变量文件（包含敏感信息） |
| *.log | 日志文件 |
| docs/ | 文档目录 |
| tests/ | 测试目录 |
| __mocks__/ | Mock 数据目录 |
| __tests__/ | 测试文件目录 |
| *.test.ts / *.test.tsx | 测试源文件 |

#### 交付物

- server/Dockerfile — 优化后
- web/Dockerfile — 优化后
- .dockerignore — 新增

### 任务 2.2: docker-compose 优化

优化 docker-compose.yml，支持完整的生产部署场景。

#### 优化内容

| 优化项 | 当前状态 | 目标状态 | 说明 |
|--------|---------|---------|------|
| **镜像版本** | latest 标签 | 支持版本参数 | 通过 .env 或 build args 指定版本 |
| **Docker Socket 挂载** | 无 | 默认挂载 | 本机模式必需（创建 Agent 实例需要），docker-compose 默认启用 |
| **数据持久化** | 无 volume | 添加 named volume | 实例数据、上传文件持久化 |
| **日志配置** | 默认 | 限制日志大小 | json-file 驱动 + max-size/max-file |
| **健康检查依赖** | 无 | depends_on condition: service_healthy | 等待服务健康后再启动依赖 |
| **网络** | 默认 bridge | 自定义网络 | 明确网络隔离 |
| **环境变量模板** | 部分通过 env_file | 提供 .env.example | 完整的环境变量说明 |

#### 目标 docker-compose.yml 配置要点

**Web 服务**：

| 配置项 | 值 |
|--------|-----|
| 镜像 | asdmimages.azurecr.io/agentorbit/asdm-agentorbit-web |
| 端口映射 | 5183:5183 |
| 依赖 | asdm-agentorbit-server（需 healthy） |
| 数据卷 | uploads-data → /app/uploads |
| 重启策略 | unless-stopped |
| 健康检查 | wget -qO- http://localhost:5183/ > /dev/null || exit 1，间隔 30s，超时 5s，重试 3 次 |

**Server 服务**：

| 配置项 | 值 |
|--------|-----|
| 镜像 | asdmimages.azurecr.io/agentorbit/asdm-agentorbit-server |
| 暴露端口 | 3001（仅内部访问） |
| 环境变量 | 通过 env_file 加载 ./server/.env |
| 数据卷 | instances-data → /app/server/data |
| 数据卷 | uploads-data → /app/server/uploads |
| 数据卷 | /var/run/docker.sock → /var/run/docker.sock（默认挂载，本机 Docker 模式） |
| 重启策略 | unless-stopped |
| 健康检查 | node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"，间隔 30s，超时 5s，重试 3 次 |
| 日志驱动 | json-file，max-size 10m，max-file 5 |

**数据卷**：

| 卷名 | 用途 |
|------|------|
| instances-data | 实例持久化数据 |
| uploads-data | 用户上传文件 |

**网络**：

| 配置 | 值 |
|------|-----|
| 网络名称 | agentorbit-net |

#### 交付物

- docker-compose.yml — 优化后
- .env.example — 环境变量模板（含完整说明）

### 任务 2.3: 一键部署脚本

创建 deploy.sh 脚本，在受支持的 Linux 发行版上一键完成 AgentOrbit 的部署。

#### 支持的发行版

| 发行版 | 最低版本 | 说明 |
|--------|---------|------|
| Ubuntu | 22.04 LTS | 主要目标平台 |
| Debian | 12 (Bookworm) | 兼容 Ubuntu |
| CentOS / RHEL | 9 Stream | 企业级 Linux |
| Alibaba Cloud Linux | 3 | 云服务器常见发行版 |

#### 前置条件检查

脚本启动时自动检查：

| 检查项 | 检查方式 | 最低要求 |
|--------|---------|---------|
| 操作系统 | cat /etc/os-release | 受支持的发行版 |
| CPU | nproc | >= 2 核 |
| 内存 | free -g | >= 4GB |
| 磁盘 | df -h / | >= 20GB 可用 |
| Docker | docker --version | >= 24.0 |
| Docker Compose | docker compose version | >= 2.20 |
| Docker 运行状态 | docker info | Docker daemon 运行中 |
| 端口可用性 | ss -tlnp | 5183 端口未被占用 |

#### 脚本流程

| 步骤 | 说明 |
|------|------|
| 1. 前置检查 | 检查 OS、CPU、内存、磁盘、Docker 版本和运行状态、端口占用 |
| 2. 系统准备 | 安装 Docker 如果缺失，配置镜像加速 |
| 3. 获取代码 | git clone 或下载 release 包 |
| 4. 配置环境变量 | 交互式填写 .env（部署路径、是否启用本机 Docker 模式、Agent 镜像地址等） |
| 5. 构建镜像 | docker compose build |
| 6. 启动服务 | docker compose up -d |
| 7. 健康检查 | 等待服务就绪，验证 Docker Socket 连通性 |
| 8. 初始化基础设施配置 | 自动创建 Localhost Docker 配置（系统内置） |
| 9. 输出访问信息 | 输出访问 URL、默认账号等 |
| 10. 清理 | 可选：移除构建缓存 |

#### 脚本参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| --version | 指定版本（git tag 或 branch） | main |
| --port | Web 服务端口 | 5183 |
| --base-path | 部署子路径 | / |
| --data-dir | 数据存储目录 | ./data |
| --no-docker | 不挂载 Docker Socket（不启用本机 Docker 模式） | 关闭 |
| --skip-check | 跳过前置条件检查 | 关闭 |
| --non-interactive | 非交互模式（CI/CD 场景，使用默认配置） | 关闭 |
| --uninstall | 卸载 AgentOrbit（停止容器、删除数据） | 关闭 |

> **端口注入机制**：`--port` 参数通过 `sed` 替换 docker-compose.yml 中的端口映射（将默认 `5183:5183` 替换为 `${PORT}:5183`），然后执行 `docker compose up -d`。若使用自定义端口，脚本会同时更新 .env 中的相关配置（如回调 URL）。

#### 使用示例

| 场景 | 命令 |
|------|------|
| 基本部署（默认启用本机 Docker 模式） | curl -fsSL https://raw.githubusercontent.com/asdm-agentorbit/main/deploy.sh \| bash |
| 指定版本和端口 | bash deploy.sh --version v1.0.0 --port 8080 |
| 仅 Web + Server 部署（不挂载 Docker Socket） | bash deploy.sh --no-docker |
| 静默部署（CI/CD 场景） | bash deploy.sh --skip-check --non-interactive |

#### 交付物

- deploy.sh — 一键部署脚本（chmod +x）
- deploy.sh --help — 内置帮助文档

### 任务 2.4: 部署验证测试

编写自动化部署验证脚本，确保一键部署流程的正确性。

#### 测试覆盖

| # | 测试项 | 验证内容 |
|---|--------|---------|
| 1 | 前置检查 | 不满足条件时脚本正确报错退出 |
| 2 | 全新部署 | 在干净环境中完整部署成功 |
| 3 | 镜像构建 | Docker 镜像构建无错误 |
| 4 | 服务启动 | 两个容器均进入 healthy 状态 |
| 5 | Web 访问 | 浏览器可访问 Web 界面 |
| 6 | API 健康 | /health 端点返回正常 |
| 7 | 数据持久化 | 重启容器后数据不丢失 |
| 8 | 版本升级 | 使用 --version 参数升级成功 |
| 9 | 卸载清理 | --uninstall 正确清理所有资源 |
| 10 | 端口冲突 | 端口被占用时给出明确提示 |

#### 交付物

- server/tests/integration/deploy-test.sh — 部署验证脚本

#### 验收标准（Phase 2 整体）

- Dockerfile 构建的镜像体积合理（< 500MB）
- docker-compose 支持生产环境的所有配置需求
- 一键部署脚本在 Ubuntu 22.04 上通过全部验证测试
- 部署脚本提供清晰的错误提示和帮助信息
- .env.example 包含所有环境变量的完整说明

---

## Phase 3: 用户手册编写

### 目标

为管理员和用户分别提供操作手册，降低使用门槛。

### 任务 3.1: 管理员部署手册

面向系统管理员的部署和运维文档。

#### 手册大纲

1. **系统要求** — 硬件、操作系统、软件依赖
2. **部署方式**
   - 一键部署脚本（推荐）
   - Docker Compose 手动部署
   - 从源码构建部署
3. **配置说明** — 环境变量、端口、存储、日志
4. **基础设施配置** — 添加 Docker 主机（本机模式，系统内置）、添加 K8s 集群
5. **日常运维** — 服务管理、日志查看、数据备份、版本升级
6. **故障排查** — 常见问题及解决方案
7. **安全加固** — TLS 配置、访问控制、网络策略
8. **卸载** — 完全卸载步骤

#### 交付物

- docs/handbook/admin-guide.md — 管理员部署手册

### 任务 3.2: 用户操作手册

面向终端用户的使用文档。

#### 手册大纲

1. **快速开始** — 登录、创建第一个 Agent 实例、开始对话
2. **实例管理** — 创建、启动、停止、删除实例
3. **对话功能** — 发送消息、工具调用、附件上传、会话管理
4. **实例切换** — 在多个 Agent 实例间切换
5. **模型配置** — 切换模型、调整参数
6. **设置** — 主题、语言、字体大小等个性化配置
7. **常见问题** — 使用中常见问题解答

#### 交付物

- docs/handbook/user-guide.md — 用户操作手册

### 任务 3.3: 配置参考手册

面向所有用户的完整配置参考。

#### 手册大纲

1. **环境变量完整列表** — 所有支持的环境变量及其说明
2. **docker-compose 配置参考** — 所有可配置项及默认值
3. **基础设施配置参考** — Docker 主机配置（本机模式）、K8s 集群配置的字段说明
4. **Agent 镜像列表** — 支持的 ACP 兼容 Agent 镜像及其配置要求
5. **API 参考** — 所有 RESTful API 端点列表

#### 交付物

- docs/handbook/config-reference.md — 配置参考手册

#### 验收标准（Phase 3 整体）

- 管理员手册覆盖从零部署到日常运维的完整流程
- 用户手册覆盖所有前端功能的操作说明
- 配置参考手册包含所有可配置项的详细说明
- 所有手册包含实际操作截图和示例

---

## 文件变更清单

### 新建文件

| # | 文件路径 | 对应任务 | 说明 |
|---|----------|----------|------|
| 1 | server/src/types/infrastructure.ts | 1.1 | 基础设施配置类型定义 |
| 2 | server/src/services/infrastructure-storage.ts | 1.1 | 基础设施配置存储层 |
| 3 | server/src/routes/infrastructures.ts | 1.2 | 基础设施管理 API 路由 |
| 4 | server/src/types/model-config.ts | 1.3 | 模型配置类型定义（服务端） |
| 5 | server/src/services/model-config-storage.ts | 1.3 | 模型配置存储层 |
| 6 | server/src/routes/models.ts | 1.3 | 模型配置管理 API 路由 |
| 7 | web/src/types/infrastructure.ts | 1.6 | 前端基础设施类型定义 |
| 8 | web/src/types/model-config.ts | 1.6 | 前端模型配置类型定义 |
| 9 | web/src/components/settings/InfrastructureTab.tsx | 1.6 | 基础设施配置标签页 |
| 10 | web/src/components/settings/ModelConfigTab.tsx | 1.6 | 模型配置标签页 |
| 11 | web/src/components/settings/SystemConfigTab.tsx | 1.6 | 系统配置标签页（预留） |
| 12 | web/src/components/settings/DockerHostCard.tsx | 1.6 | Docker 主机只读卡片（含状态显示、测试连接按钮） |
| 13 | web/src/components/settings/K8sClusterForm.tsx | 1.6 | K8s 集群配置表单 |
| 14 | web/src/components/settings/ModelProviderForm.tsx | 1.6 | 模型提供者表单 |
| 15 | deploy.sh | 2.3 | 一键部署脚本 |
| 16 | server/tests/integration/deploy-test.sh | 2.4 | 部署验证测试脚本 |
| 17 | docs/handbook/admin-guide.md | 3.1 | 管理员部署手册 |
| 18 | docs/handbook/user-guide.md | 3.2 | 用户操作手册 |
| 19 | docs/handbook/config-reference.md | 3.3 | 配置参考手册 |
| 20 | server/src/__tests__/services/infrastructure-storage.test.ts | 1.2 | 基础设施存储层单元测试 |
| 21 | server/src/__tests__/services/model-config-storage.test.ts | 1.3 | 模型配置存储层单元测试 |
| 22 | server/src/__tests__/services/docker-manager.test.ts | 1.4 | DockerManager 连接测试 |
| 23 | server/src/__tests__/services/k8s-manager.test.ts | 1.4 | K8sManager 连接测试 |
| 24 | server/src/__tests__/routes/infrastructures.test.ts | 1.2 | 基础设施 API 集成测试 |
| 25 | server/src/__tests__/routes/models.test.ts | 1.3 | 模型 API 集成测试 |
| 26 | web/src/__tests__/components/settings/*.test.tsx | 1.6 (optional) | SettingsPage 组件渲染测试（可选，可延后） |

### 修改文件

| # | 文件路径 | 对应任务 | 修改内容 |
|---|----------|----------|----------|
| 1 | server/src/services/docker-manager.ts | 1.4 | 构造函数接受 DockerHostConfig，支持本地 Socket 连接，新增 testConnection 静态方法 |
| 2 | server/src/services/k8s-manager.ts | 1.4 | 构造函数接受 K8sClusterConfig，支持 kubeconfig 字符串，新增 testConnection 静态方法 |
| 3 | server/src/services/instance-manager.ts | 1.4/1.5 | 按基础设施 ID 选择连接，创建实例时使用默认模型提供者配置注入环境变量 |
| 4 | server/src/types/instance.ts | 1.5 | Instance 模型新增 infrastructureId 字段 |
| 5 | server/src/index.ts | 1.2/1.3 | 注册基础设施管理和模型配置路由 |
| 6 | server/Dockerfile | 2.1 | 优化层缓存、健康检查 |
| 7 | web/Dockerfile | 2.1 | 优化层缓存、非 root 用户 |
| 8 | docker-compose.yml | 2.2 | 数据持久化、健康检查依赖、日志配置 |
| 9 | web/src/services/apiClient.ts | 1.6 | 新增基础设施和模型配置管理 API 方法 |
| 10 | web/src/components/instance/CreateInstanceDialog.tsx | 1.5 | 新增基础设施选择 |
| 11 | web/src/components/instance/InstanceCard.tsx | 1.5 | 显示基础设施名称 |
| 12 | web/src/types/index.ts | 1.6 | 导出 infrastructure 和 model-config 类型 |
| 13 | docs/Planning/AgentOrbit-Product-Overview.md | — | 更新 R04 范围：从"multi-agent image support"改为"configurability & deployability" |
| 14 | web/src/pages/SettingsPage.tsx | 1.6 | 扩展：新增基础设施配置和模型配置标签页（已有文件） |
| 15 | .dockerignore | 2.1 | 补充部署相关排除规则（已有文件） |
| 16 | .env.example | 2.2 | 补充 R04 新增环境变量说明（已有文件） |

---

## 实施顺序建议

1. **Phase 1 按顺序实施**：1.1（基础设施数据/存储）→ 1.2（基础设施 API）→ 1.3（模型配置数据/存储/API）→ 1.4（DockerManager/K8sManager 改造）→ 1.5（实例创建基础设施选择）→ 1.6（统一前端界面）
2. **Phase 2 可与 Phase 1 并行**：部署优化不依赖可配置性改动
3. **Phase 3 在 Phase 1/2 完成后**：手册编写需要基于最终实现
4. **任务依赖关系**：
   - 1.6（前端界面）依赖 1.2 和 1.3（需要 API 就绪）
   - 1.5 依赖 1.4（需要 Manager 改造完成）
   - 1.3 可与 1.1/1.2 并行开发（模型配置与基础设施配置独立）

---

## 风险与挑战

| 风险 | 影响 | 应对措施 |
|------|------|---------|
| Docker Socket 权限 | 容器内进程需要访问宿主机的 Docker Socket | 使用正确的用户权限和文件权限控制 |
| kubeconfig 敏感信息存储 | kubeconfig 含有集群认证凭据 | 敏感字段加密存储（后续迭代），当前使用文件权限控制 |
| 多基础设施并发管理 | 多个 DockerManager/K8sManager 实例可能带来资源开销 | 使用连接池/懒加载，不活跃的连接自动断开释放 |
| 部署脚本兼容性 | 不同 Linux 发行版差异 | 充分的前置检查 + 清晰的错误提示 |
| 数据迁移 | 现有环境变量配置的用户迁移到界面配置 | 提供迁移脚本，自动从环境变量初始化：1) 自动创建 Localhost Docker（系统内置）；2) .env 中的模型配置为默认模型提供者 |
| API Key 安全风险 | 模型 API Key 明文存储在配置文件中 | 敏感字段加密存储（后续迭代），当前使用文件权限控制，前端传输使用 HTTPS |
| 手册维护成本 | 功能迭代后手册可能过时 | 手册与代码同仓库，代码变更时同步更新文档 |

> **已移除的风险项**：SSH 连接稳定性、SSH 凭据安全 — 当前版本暂不支持 SSH 远程模式。
