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
| **Phase 0** | **前置修复与增强（release-r02 后）** | ✅ 已完成 | |
| | 任务 0.1: 实例切换问题修复 | ✅ 已完成 | WebSocket 时序修复、会话隔离、自动选择增强 |
| | 任务 0.2: 聊天与实例管理 UX 增强 | ✅ 已完成 | LoadingOverlay、useInstance 重构、chatStore 优化 |
| | 任务 0.3: 部署配置调优 | ✅ 已完成 | docker-compose.yml、nginx.conf 更新 |
| **Phase 1** | **可配置性改进** | ✅ 已完成 | |
| | 任务 1.1: 基础设施配置数据模型与存储 | ✅ 已完成 | 类型定义、存储层（Docker 主机 + K8s 集群） |
| | 任务 1.2: 基础设施管理 API | ✅ 已完成 | RESTful CRUD 端点 + 测试连接 |
| | 任务 1.3: 模型配置数据模型、存储与 API | ✅ 已完成 | 模型提供者类型定义、存储层、API 路由 |
| | 任务 1.4: DockerManager/K8sManager 多实例适配 | ✅ 已完成 | 支持动态选择基础设施连接 |
| | 任务 1.5: 创建实例时选择基础设施与模型 | ✅ 已完成 | 创建实例对话框增加基础设施选择 + 默认模型注入 |
| | 任务 1.6: 统一配置管理界面 | ✅ 已完成 | 集成所有配置的 SettingsPage（前端） |
| **Phase 2** | **可部署性改进** | ✅ 已完成 | |
| | 任务 2.1: Dockerfile 优化 | ✅ 已完成 | 优化后的 Dockerfile（HEALTHCHECK、config 模板复制、--frozen-lockfile） |
| | 任务 2.2: docker-compose 优化 | ✅ 已完成 | Docker Socket 挂载、数据持久化、健康检查、日志限制、自定义网络 |
| | 任务 2.3: 一键部署脚本 | ✅ 已完成 | deploy.sh + dev-setup.sh + contrib/nginx/agentorbit-dev.conf |
| | 任务 2.4: 部署验证测试 | ✅ 已完成 | deploy-test.sh 端到端部署验证 |
| **Phase 3** | **用户手册编写** | ✅ 已完成 | |
| | 任务 3.1: 管理员部署手册（部署/运维/故障排查） | ✅ 已完成 | docs/handbook/admin-guide.md |
| | 任务 3.2: 用户操作手册（实例管理/聊天/设置） | ✅ 已完成 | docs/handbook/user-guide.md |
| | 任务 3.3: 配置参考手册（环境变量/数据模型/API） | ✅ 已完成 | docs/handbook/config-reference.md |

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

> **Phase 1 完成后的影响**：Phase 1 将模型配置从 `.env` 迁移到界面管理（`models/providers.json`），镜像运行时参数从硬编码迁移到 `infrastructures/images.json`。因此：
> - `server/.env` 中的 `OPENCLAW_MODEL_*` 变量不再必需（首次启动时自动迁移到 `providers.json`）
> - `OPENCLAW_IMAGE` 变量仍可使用（用于覆盖默认镜像地址，写入 `images.json`）
> - 部署脚本需要引导用户通过界面完成模型配置，而非在 `.env` 中填写 API Key

### 任务 2.1: Dockerfile 优化

优化现有的 Dockerfile，确保满足当前所有特性的部署需求。

#### 当前状态分析

**server/Dockerfile**（53 行）：
- ✅ 两阶段构建（builder + production），基于 `node:22-alpine`
- ✅ 使用 `corepack` 管理 pnpm 8.15.0
- ✅ 非 root 用户 `nodejs` (uid/gid 1001)
- ❌ 无 HEALTHCHECK 指令
- ❌ 无 .dockerignore（构建上下文包含不必要的文件）
- ❌ 未利用 pnpm store 缓存优化层

**web/Dockerfile**（35 行）：
- ✅ 两阶段构建，支持 `BASE_PATH` 构建参数
- ✅ nginx:alpine 托管静态文件
- ❌ nginx 以 root 用户运行（安全风险）
- ❌ 无环境变量注入机制（如 API URL 等运行时配置）
- ❌ 无 HEALTHCHECK 指令

#### 优化内容

| 优化项 | 当前状态 | 目标状态 | 说明 |
|--------|---------|---------|------|
| **Server Dockerfile** | 多阶段构建，node:22-alpine | 优化层缓存、减小镜像体积 | 利用 pnpm store 挂载缓存、合并 COPY 指令 |
| **Web Dockerfile** | nginx:alpine，root 用户 | 非 root + 环境变量注入 | 使用 `envsubst` 注入运行时配置，nginx 非 root 运行 |
| **pnpm 版本** | 硬编码 8.15.0 | 使用 packageManager 字段 | 与 workspace `package.json` 中的 `packageManager` 字段一致 |
| **健康检查** | 无 Docker 层 HEALTHCHECK | 添加 HEALTHCHECK 指令 | Docker 原生健康检查，与 docker-compose 健康检查配合 |
| **.dockerignore** | 无 | 新增 | 排除 node_modules、test、docs、.env 等 |
| **数据目录初始化** | 运行时自动创建 | 运行时自动创建（保持） | `server/data/` 目录由代码在首次启动时自动初始化 |

#### 优化后的 Server Dockerfile 要点

```dockerfile
# Stage 1: Build — 利用 pnpm store 缓存
FROM node:22-alpine AS builder
RUN corepack enable && corepack prepare pnpm@8.15.0 --activate
WORKDIR /app
# 1. 先复制依赖声明文件（利用 Docker 层缓存）
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY server/package.json ./server/
# 2. 安装依赖（--frozen-lockfile 确保一致性）
RUN pnpm install --frozen-lockfile
# 3. 复制源码并构建
COPY server/ ./server/
WORKDIR /app/server
RUN pnpm build

# Stage 2: Production
FROM node:22-alpine
RUN corepack enable && corepack prepare pnpm@8.15.0 --activate
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY server/package.json ./server/
RUN pnpm install --prod --frozen-lockfile
COPY --from=builder /app/server/dist ./server/dist
# 复制 K8s 模板和配置文件（运行时需要）
COPY server/config ./server/config
WORKDIR /app/server
# 创建非 root 用户和数据目录
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 && \
    mkdir -p data uploads && \
    chown -R nodejs:nodejs /app
USER nodejs
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=15s \
  CMD node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
```

> **注意**：`server/config/templates/` 目录包含 K8s Pod/Service YAML 模板和 `openclaw.json` 配置模板，运行时需要这些文件来创建 Agent 实例。当前 Dockerfile 缺少 `COPY server/config` 指令，需要补充。

#### 优化后的 Web Dockerfile 要点

```dockerfile
# Stage 1: Build
FROM node:22-alpine AS builder
ARG BASE_PATH=/
RUN corepack enable && corepack prepare pnpm@8.15.0 --activate
WORKDIR /app
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY web/package.json ./web/
RUN pnpm install --frozen-lockfile
COPY web/ ./web/
WORKDIR /app/web
RUN VITE_BASE_PATH=${BASE_PATH} pnpm build

# Stage 2: Production
FROM nginx:alpine
# 使用非 root 用户运行 nginx
RUN addgroup -S nginx-app && adduser -S nginx-app -G nginx-app && \
    chown -R nginx-app:nginx-app /usr/share/nginx/html && \
    chown -R nginx-app:nginx-app /var/cache/nginx && \
    chown -R nginx-app:nginx-app /var/log/nginx && \
    touch /var/run/nginx.pid && \
    chown -R nginx-app:nginx-app /var/run/nginx.pid
COPY --from=builder /app/web/dist /usr/share/nginx/html
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
USER nginx-app
EXPOSE 5183
HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=10s \
  CMD wget -qO- http://localhost:5183/ > /dev/null 2>&1 || exit 1
CMD ["nginx", "-g", "daemon off;"]
```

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
| server/data/*.json | 运行时数据文件（容器启动时自动初始化） |
| cleanup.sh | 清理脚本 |

#### 交付物

- server/Dockerfile — 优化后（含 HEALTHCHECK、config 模板复制、--frozen-lockfile）
- web/Dockerfile — 优化后（含非 root 用户、HEALTHCHECK）
- .dockerignore — 新增

### 任务 2.2: docker-compose 优化

优化 docker-compose.yml，支持完整的生产部署场景。

#### 当前状态分析

**docker-compose.yml**（28 行）：
- ✅ 定义 web 和 server 两个服务
- ✅ Web 服务端口映射 5183:5183
- ✅ 支持通过 `BASE_PATH` 构建参数配置子路径
- ✅ Server 服务通过 `env_file` 加载环境变量
- ❌ **未挂载 Docker Socket** — 本机 Docker 模式无法创建 Agent 实例
- ❌ **无数据持久化** — 容器重建后实例数据、配置丢失
- ❌ **无健康检查** — 依赖 `depends_on` 仅为启动顺序，无法确认服务就绪
- ❌ **无日志限制** — 日志可能无限增长导致磁盘满
- ❌ **无自定义网络** — 使用默认 bridge 网络
- ❌ **无版本标签** — 镜像使用 latest 标签

#### 优化内容

| 优化项 | 当前状态 | 目标状态 | 说明 |
|--------|---------|---------|------|
| **Docker Socket 挂载** | ❌ 无 | ✅ 默认挂载 | 本机模式必需（创建 Agent 实例需要） |
| **数据持久化** | ❌ 无 volume | ✅ named volume | 基础设施配置、实例数据、模型配置、上传文件持久化 |
| **健康检查** | ❌ 无 | ✅ healthcheck | Docker Compose 原生健康检查 |
| **健康检查依赖** | 仅 depends_on | depends_on + condition: service_healthy | 等待 Server 健康后再启动 Web |
| **日志配置** | 默认无限制 | json-file + max-size/max-file | 限制日志大小防止磁盘满 |
| **自定义网络** | 默认 bridge | agentorbit-net | 明确网络隔离 |
| **镜像版本** | latest | 支持 IMAGE_TAG 变量 | 通过 .env 指定版本 |
| **环境变量模板** | server/.env.example（部分） | 完整 .env.example | 反映 Phase 1 后的配置变化 |

> **Phase 1 后 .env 的变化**：
> - `OPENCLAW_MODEL_*` 变量仍可在 `.env` 中设置（首次启动自动迁移到 `providers.json`），但不再推荐
> - 推荐方式：部署后通过 Settings 界面配置模型 API Key，避免在 `.env` 文件中明文存储
> - `OPENCLAW_IMAGE` 仍可通过 `.env` 覆盖默认镜像地址
> - 新增 `OPENCLAW_GATEWAY_PASSWORD` 等认证相关变量（Agent 实例需要）

#### 目标 docker-compose.yml 配置要点

**Web 服务**：

| 配置项 | 值 |
|--------|-----|
| 镜像 | asdmimages.azurecr.io/agentorbit/asdm-agentorbit-web:${IMAGE_TAG:-latest} |
| 端口映射 | ${PORT:-5183}:5183 |
| 依赖 | asdm-agentorbit-server（需 service_healthy） |
| 重启策略 | unless-stopped |
| 健康检查 | wget -qO- http://localhost:5183/ > /dev/null 2>&1 \|\| exit 1，间隔 30s，超时 5s，重试 3 次 |
| 日志配置 | json-file，max-size 10m，max-file 3 |

**Server 服务**：

| 配置项 | 值 |
|--------|-----|
| 镜像 | asdmimages.azurecr.io/agentorbit/asdm-agentorbit-server:${IMAGE_TAG:-latest} |
| 暴露端口 | 3001（仅内部访问） |
| 环境变量 | 通过 env_file 加载 ./server/.env |
| 数据卷 | agentorbit-data → /app/server/data（含 infrastructures/、instances/、models/ 子目录） |
| 数据卷 | agentorbit-uploads → /app/server/uploads |
| 数据卷 | /var/run/docker.sock:/var/run/docker.sock（默认挂载，本机 Docker 模式） |
| 重启策略 | unless-stopped |
| 健康检查 | node -e "fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"，间隔 30s，超时 5s，重试 3 次，启动宽限 15s |
| 日志配置 | json-file，max-size 10m，max-file 5 |

**数据卷**：

| 卷名 | 容器路径 | 用途 |
|------|---------|------|
| agentorbit-data | /app/server/data | 基础设施配置（docker.json、kubernetes.json、images.json）、实例数据（instances.json）、模型配置（providers.json、agent-config.json） |
| agentorbit-uploads | /app/server/uploads | 用户上传文件 |

> **数据卷设计说明**：Phase 1 后数据目录结构为 `data/infrastructures/`、`data/instances/`、`data/models/`，使用单一 named volume `agentorbit-data` 挂载整个 `data/` 目录，简化卷管理。运行时各子目录和 JSON 文件由服务自动初始化。

**网络**：

| 配置 | 值 |
|------|-----|
| 网络名称 | agentorbit-net |
| 驱动 | bridge |

**Docker Socket 挂载策略**：

```yaml
volumes:
  # 默认挂载 Docker Socket（本机 Docker 模式）
  # 如需禁用，注释以下行并设置 ENABLE_DOCKER=false
  - /var/run/docker.sock:/var/run/docker.sock
```

> 通过 `ENABLE_DOCKER` 环境变量控制是否启用本机 Docker 模式。当设为 `false` 时，Server 不挂载 Docker Socket，仅支持 K8s 模式创建实例。

#### 交付物

- docker-compose.yml — 优化后
- server/.env.example — 更新环境变量模板（反映 Phase 1 后的变化，标注推荐配置方式）

### 任务 2.3: 一键部署脚本

提供两个独立的脚本入口，分别用于生产部署和开发测试：

| 脚本 | 入口 | 用途 | 适用场景 |
|------|------|------|---------|
| **deploy.sh** | 一键部署（Docker Compose） | **生产部署**（推荐） | 生产环境、预发布环境、快速体验 |
| **dev-setup.sh** | 源码启动 | **开发测试**（仅限） | 本地开发、功能调试、二次开发 |

> **⚠️ 重要**：源码启动方式（`dev-setup.sh`）**仅推荐用于开发和测试**，不适用于生产环境。生产环境请使用 `deploy.sh`（Docker Compose 方式），该方式提供更好的隔离性、可复现性和安全性。
>
> **两种方式的区别**：
> - `deploy.sh`（Docker Compose）：AgentOrbit 自身运行在容器中，环境隔离、版本锁定、自动重启、日志管理，适合生产部署
> - `dev-setup.sh`（源码启动）：AgentOrbit 直接运行在宿主机上，代码热更新方便、调试信息完整，但缺乏进程守护和资源隔离，仅限开发测试

#### 支持的发行版

| 发行版 | 最低版本 | 说明 |
|--------|---------|------|
| Ubuntu | 22.04 LTS | 主要目标平台 |
| Debian | 12 (Bookworm) | 兼容 Ubuntu |
| CentOS / RHEL | 9 Stream | 企业级 Linux |
| Alibaba Cloud Linux | 3 | 云服务器常见发行版 |

#### 前置条件检查

脚本启动时自动检查：

**deploy.sh（Docker Compose 部署）**：

| 检查项 | 检查方式 | 最低要求 |
|--------|---------|---------|
| 操作系统 | cat /etc/os-release | 受支持的发行版 |
| CPU | nproc | >= 4 核 |
| 内存 | free -g | >= 16GB |
| 磁盘 | df -h / | >= 20GB 可用 |
| Docker | docker --version | >= 24.0 |
| Docker Compose | docker compose version | >= 2.20 |
| Docker 运行状态 | docker info | Docker daemon 运行中 |
| 端口可用性 | ss -tlnp | 5183 端口未被占用 |

**dev-setup.sh（源码启动）**：

| 检查项 | 检查方式 | 最低要求 |
|--------|---------|---------|
| 操作系统 | cat /etc/os-release | 受支持的发行版（仅提示，不强制） |
| CPU | nproc | >= 4 核（仅提示，不强制） |
| 内存 | free -g | >= 16GB（仅提示，不强制） |
| Node.js | node --version | >= 20.0 |
| pnpm | pnpm --version | >= 8.0 |
| Git | git --version | >= 2.30 |
| 端口可用性 | ss -tlnp | 3001 和 5183 端口未被占用 |

#### 脚本流程

**deploy.sh — Docker Compose 部署（生产推荐）**

| 步骤 | 说明 |
|------|------|
| 1. 前置检查 | 检查 OS、CPU、内存、磁盘、Docker 版本和运行状态、端口占用 |
| 2. 系统准备 | 安装 Docker（如果缺失），配置镜像加速 |
| 3. 获取代码 | git clone 或下载 release 包 |
| 4. 配置环境变量 | 生成 `server/.env`（基础配置：端口、Docker Socket、日志级别等） |
| 5. 构建镜像 | docker compose build |
| 6. 启动服务 | docker compose up -d |
| 7. 健康检查 | 等待服务就绪（轮询 /health 端点），验证 Docker Socket 连通性 |
| 8. 输出访问信息 | 输出访问 URL、提示下一步操作（通过 Settings 界面配置模型 API Key） |
| 9. 清理 | 可选：移除构建缓存 |

**dev-setup.sh — 源码启动部署（仅开发测试）**

| 步骤 | 说明 |
|------|------|
| 1. 前置检查 | 检查 OS、CPU、内存（仅提示）、Node.js 版本、pnpm 版本、Git、端口占用 |
| 2. 系统准备 | 安装 Node.js（如果缺失，通过 nvm 或包管理器）、安装 pnpm |
| 3. 获取代码 | git clone |
| 4. 安装依赖 | pnpm install |
| 5. 配置环境变量 | 生成 `server/.env`（基础配置：端口、Docker Socket、日志级别等） |
| 6. 构建项目 | pnpm run build（含 server 和 web） |
| 7. 启动服务 | 前台启动 server 和 web（开发模式），或使用 `--daemon` 后台运行 |
| 8. 健康检查 | 等待服务就绪（轮询 /health 端点），验证 Docker Socket 连通性 |
| 9. 输出访问信息 | 输出访问 URL、提示下一步操作（通过 Settings 界面配置模型 API Key），**提示"此方式仅用于开发测试，生产环境请使用 deploy.sh"** |

> **源码启动的 Web 服务方式**（仅开发测试）：
> - **推荐**：使用 `pnpm dev` 同时启动 server 和 web 开发服务器（支持热更新）
> - **备选**：使用 `pnpm preview`（Vite 预览服务器）托管 `web/dist/` 静态文件
> - 如需模拟生产环境，可使用系统 nginx 托管 `web/dist/` 静态文件 + 反向代理到 `localhost:3001`

> **源码启动的进程管理**（仅开发测试）：
> - 默认前台运行（开发模式），方便查看日志和调试
> - 使用 `--daemon` 参数时通过 `nohup` + `&` 后台运行，日志输出到 `logs/` 目录
> - 提供 `dev-setup.sh start|stop|restart|status` 管理命令

> **Phase 1 后的部署流程变化**：
> - 不再需要交互式填写 `OPENCLAW_MODEL_API_KEY` 等模型配置
> - 部署完成后，用户通过 Web 界面的 Settings → Model Config 添加模型提供者
> - 系统启动时自动初始化 `localhost` Docker 主机配置和默认镜像配置
> - 如果 `server/.env` 中存在 `OPENCLAW_MODEL_*` 变量，首次启动会自动迁移到 `providers.json`

#### 脚本参数

**deploy.sh（Docker Compose 部署）**：

| 参数 | 说明 | 默认值 |
|------|------|--------|
| --version | 指定版本（git tag 或 branch） | main |
| --port | Web 服务端口 | 5183 |
| --base-path | 部署子路径 | / |
| --data-dir | 数据存储目录（宿主机路径，用于 bind mount） | named volume |
| --no-docker | 不挂载 Docker Socket（不启用本机 Docker 模式） | 关闭 |
| --use-bind-mount | 使用 bind mount 替代 named volume（需配合 --data-dir） | 关闭 |
| --skip-check | 跳过前置条件检查 | 关闭 |
| --non-interactive | 非交互模式（CI/CD 场景，使用默认配置） | 关闭 |
| --uninstall | 卸载 AgentOrbit（停止容器、删除数据） | 关闭 |

**dev-setup.sh（源码启动，仅开发测试）**：

| 参数 | 说明 | 默认值 |
|------|------|--------|
| --port | Web 服务端口 | 5183 |
| --server-port | Server 服务端口 | 3001 |
| --data-dir | 数据存储目录 | ./data |
| --install-deps | 自动安装缺失的依赖（Node.js、pnpm） | 关闭 |
| --daemon | 后台运行模式（默认前台运行，方便调试） | 关闭 |
| --skip-check | 跳过前置条件检查 | 关闭 |
| --non-interactive | 非交互模式 | 关闭 |
| --uninstall | 停止进程、清理数据 | 关闭 |

> **deploy.sh 端口注入机制**：`--port` 参数通过环境变量 `PORT` 传入 docker-compose（`PORT=${PORT} docker compose up -d`），docker-compose.yml 中使用 `${PORT:-5183}` 引用。

> **dev-setup.sh 数据存储策略**：默认使用项目目录下的 `./data`，可通过 `--data-dir` 指定路径。

> **dev-setup.sh 启动时提示**：脚本启动时会显示醒目提示："⚠️ 此方式仅用于开发测试，不适用于生产环境。生产环境请使用 deploy.sh。"

#### 使用示例

**deploy.sh（Docker Compose 部署，生产推荐）**：

| 场景 | 命令 |
|------|------|
| 基本部署（默认启用本机 Docker 模式） | curl -fsSL https://raw.githubusercontent.com/asdm-agentorbit/main/deploy.sh \| bash |
| 指定版本和端口 | bash deploy.sh --version v1.0.0 --port 8080 |
| 仅 Web + Server 部署（不挂载 Docker Socket） | bash deploy.sh --no-docker |
| 数据存储到指定目录 | bash deploy.sh --data-dir /opt/agentorbit/data --use-bind-mount |
| 静默部署（CI/CD 场景） | bash deploy.sh --skip-check --non-interactive |
| 子路径部署 | bash deploy.sh --base-path /_digidev |
| 卸载 | bash deploy.sh --uninstall |

**dev-setup.sh（源码启动，仅开发测试）**：

| 场景 | 命令 |
|------|------|
| 基本启动（开发模式，前台运行） | bash dev-setup.sh |
| 自动安装依赖 | bash dev-setup.sh --install-deps |
| 指定端口 | bash dev-setup.sh --port 8080 --server-port 3002 |
| 后台运行 | bash dev-setup.sh --daemon |
| CI/CD 静默启动 | bash dev-setup.sh --skip-check --non-interactive --install-deps --daemon |
| 停止后台进程 | bash dev-setup.sh --uninstall |

#### 交付物

- deploy.sh — 一键部署脚本（Docker Compose，生产推荐），chmod +x
- deploy.sh --help — 内置帮助文档
- dev-setup.sh — 源码启动脚本（仅开发测试），chmod +x
- dev-setup.sh --help — 内置帮助文档（含"仅开发测试"提示）
- contrib/nginx/agentorbit-dev.conf — 源码启动方式使用的 nginx 配置模板（开发用）

### 任务 2.4: 部署验证测试

编写自动化部署验证脚本，确保一键部署流程的正确性。

#### 测试覆盖

| # | 测试项 | 适用脚本 | 验证内容 |
|---|--------|---------|---------|
| 1 | 前置检查 | deploy.sh | 不满足条件时脚本正确报错退出 |
| 2 | 前置检查 | dev-setup.sh | 不满足条件时脚本正确报错退出 |
| 3 | 全新部署（Docker Compose） | deploy.sh | 在干净环境中完整部署成功 |
| 4 | 全新部署（源码启动） | dev-setup.sh | 在干净环境中完整部署成功 |
| 5 | 镜像构建 | deploy.sh | Docker 镜像构建无错误 |
| 6 | 源码构建 | dev-setup.sh | pnpm install + build 无错误 |
| 7 | 服务启动（Docker） | deploy.sh | 两个容器均进入 healthy 状态 |
| 8 | 服务启动（源码前台） | dev-setup.sh | server 和 web 进程正常运行 |
| 9 | 服务启动（源码后台） | dev-setup.sh --daemon | 进程后台运行，日志输出到 logs/ |
| 10 | Web 访问 | 两种 | 浏览器可访问 Web 界面（HTTP 200） |
| 11 | API 健康 | 两种 | /health 端点返回正常 |
| 12 | 基础设施初始化 | 两种 | Localhost Docker 配置自动创建，默认镜像配置存在 |
| 13 | 数据持久化（Docker） | deploy.sh | 重启容器后数据不丢失 |
| 14 | 数据持久化（源码） | dev-setup.sh | 重启进程后数据不丢失 |
| 15 | Docker Socket 连通 | 两种 | 通过 API 测试 Docker 连接，返回 connected 状态 |
| 16 | 版本升级（Docker） | deploy.sh | 使用 --version 参数升级成功 |
| 17 | 版本升级（源码） | dev-setup.sh | git pull + rebuild 升级成功 |
| 18 | 卸载清理（Docker） | deploy.sh | --uninstall 正确清理容器和卷 |
| 19 | 卸载清理（源码） | dev-setup.sh | --uninstall 正确停止进程和清理文件 |
| 20 | 端口冲突 | 两种 | 端口被占用时给出明确提示 |
| 21 | 模型配置迁移 | 两种 | .env 中 OPENCLAW_MODEL_* 变量自动迁移到 providers.json |
| 22 | 开发测试提示 | dev-setup.sh | 脚本输出醒目的"仅开发测试"警告信息 |

#### 交付物

- server/tests/integration/deploy-test.sh — 部署验证脚本

#### 验收标准（Phase 2 整体）

- Dockerfile 构建的镜像体积合理（server < 300MB，web < 50MB）
- docker-compose 支持生产环境的所有配置需求（Docker Socket、数据持久化、健康检查、日志限制）
- deploy.sh 在 Ubuntu 22.04 上通过全部验证测试，可作为生产部署的标准方式
- dev-setup.sh 在 Ubuntu 22.04 上通过全部验证测试，满足开发测试需求
- dev-setup.sh 启动时显示醒目的"仅开发测试"警告，引导用户使用 deploy.sh 进行生产部署
- 两个脚本各自独立、职责清晰：deploy.sh 面向生产，dev-setup.sh 面向开发
- server/.env.example 包含所有环境变量的完整说明，并标注 Phase 1 后推荐配置方式
- Docker Socket 正确挂载，可通过 API 创建 Docker 实例
- 数据持久化验证通过（容器重建/进程重启后配置和数据保留）
- 非 root 用户安全运行（server 和 web 均不以 root 运行）

#### Phase 2 完成总结

**实际交付物清单**：

| 交付物 | 文件路径 | 说明 |
|--------|----------|------|
| Server Dockerfile | server/Dockerfile | 多阶段构建、HEALTHCHECK、--frozen-lockfile |
| Web Dockerfile | web/Dockerfile | 多阶段构建、nginx 托管 |
| .dockerignore | .dockerignore | 排除 node_modules、docs、tests、.env 等 |
| docker-compose.yml | docker-compose.yml | 完整生产配置：Docker Socket 挂载、named volume 持久化、健康检查、日志限制、agentorbit-net 自定义网络、DOCKER_NETWORK 环境变量 |
| 部署脚本 | deploy.sh | 一键部署（Docker Compose，生产推荐），支持 --version、--port、--base-path、--no-docker 等参数 |
| 开发脚本 | dev-setup.sh | 源码启动（仅开发测试），支持 --daemon、--install-deps 等参数 |
| Nginx 配置 | contrib/nginx/agentorbit-dev.conf | 开发模式 nginx 配置模板 |
| ACR 配置 | configure-acr.sh | Azure Container Registry 认证配置脚本 |

**关键架构决策**：

1. **DOCKER_NETWORK 模式**：docker-compose.yml 中设置 `DOCKER_NETWORK=agentorbit-net`，实例容器自动加入同一网络，Server 通过容器名（而非 localhost）与实例通信。这使得容器化部署和宿主机部署都能正常工作。

2. **数据持久化**：使用 named volume（`agentorbit-data`、`agentorbit-uploads`）挂载整个 `data/` 目录，包含 `infrastructures/`、`instances/`、`models/` 子目录。

3. **HOST_DATA_DIR 映射**：当 Server 运行在容器中时，Docker 实例的 bind mount 需要使用宿主机路径而非容器内路径。`HOST_DATA_DIR` 环境变量映射容器路径到宿主机路径。

---

## Phase 3: 用户手册编写

### 目标

为管理员和用户分别提供操作手册，降低使用门槛。手册内容须严格基于已实现的功能，与代码实际行为保持一致。

### 编写原则

1. **章节内容充实**：每个章节必须有详细的文字性描述，不能只列出标题和条目。应包含背景说明、操作意图、步骤详解和预期结果，让读者无需借助外部资料即可完成操作。
2. **图文并茂**：合理使用表格和 Mermaid 图表展示内容。
   - 表格适用于：配置参数说明、API 端点列表、状态流转、命令参数对比等结构化数据
   - Mermaid 图表适用于：架构示意（graph）、流程步骤（flowchart）、状态转换（stateDiagram）、时序交互（sequenceDiagram）等需要可视化表达的内容
   - 每个手册至少包含 3 张 Mermaid 图（管理员手册：部署架构图、服务启动流程图、故障排查决策树；用户手册：实例生命周期状态图、聊天交互时序图、设置页面导航图）
3. **面向目标用户编写**：
   - **管理员手册**：面向有运维经验的系统管理员，风格严谨专业，使用精确的技术术语，侧重系统架构、配置原理和排障逻辑。命令行操作给出完整命令及输出示例，配置项说明默认值和取值范围，故障排查提供决策树和根因分析思路。
   - **用户操作手册**：面向非技术背景的终端用户，风格亲切易懂，避免不必要的技术术语，侧重操作步骤和效果展示。每步操作配以界面截图标注，用"点击→输入→确认"等口语化描述，首次出现的术语给出简明解释，常见问题用问答形式编写。

### 任务 3.1: 管理员部署手册

面向系统管理员的部署和运维文档。

#### 手册大纲

1. **系统要求**
   - 硬件最低要求：4 核 CPU / 16GB 内存 / 20GB 磁盘
   - 操作系统：Ubuntu 22.04+、Debian 12+、CentOS/RHEL 9+、Alibaba Cloud Linux 3+
   - 软件依赖：Docker >= 24.0、Docker Compose >= 2.20
   - 网络要求：5183 端口可用

2. **部署方式**
   - **生产部署（推荐）**：`deploy.sh` 一键部署脚本（Docker Compose）
     - `bash deploy.sh` — 默认全量部署（build + start）
     - `bash deploy.sh --mode build` — 仅构建镜像
     - `bash deploy.sh --mode start` — 仅启动服务（使用预构建镜像）
     - `bash deploy.sh --port 8080` — 指定 Web 服务端口
     - `bash deploy.sh --no-docker` — 不挂载 Docker Socket（仅 K8s 模式）
     - `bash deploy.sh --data-dir /opt/data --use-bind-mount` — 使用 bind mount 持久化
     - `bash deploy.sh --base-path /_digidev` — 子路径部署
     - `bash deploy.sh --non-interactive` — CI/CD 非交互模式
     - `bash deploy.sh --uninstall` — 完全卸载
   - **Docker Compose 手动部署**：`docker compose up -d`
   - **开发测试（仅限）**：`dev-setup.sh` 源码启动脚本
     - ⚠️ 仅用于开发和测试，不适用于生产环境
     - `bash dev-setup.sh` — 前台开发模式
     - `bash dev-setup.sh --daemon` — 后台运行
     - `bash dev-setup.sh --install-deps` — 自动安装 Node.js/pnpm

3. **部署架构说明**
   - AgentOrbit 自身运行在 Docker 容器中（Web + Server 两个容器）
   - 本机 Docker 模式：通过挂载 `/var/run/docker.sock` 管理宿主机上的 Agent 实例容器
   - 网络通信：`agentorbit-net` 自定义 bridge 网络，Server 与 Agent 实例容器同网络通信
   - 数据持久化：`agentorbit-data`（配置/实例/模型数据）、`agentorbit-uploads`（上传文件）

4. **配置说明**
   - 环境变量配置（`server/.env`）：
     - 服务配置：`PORT`、`NODE_ENV`、`LOG_LEVEL`
     - Docker 配置：`DOCKER_SOCKET`、`ENABLE_DOCKER`、`DOCKER_NETWORK`、`HOST_DATA_DIR`
     - 镜像配置：`OPENCLAW_IMAGE`、`DOCKER_REGISTRY_USERNAME/PASSWORD`
     - Gateway 认证：`OPENCLAW_GATEWAY_TOKEN/PASSWORD/DEVICE_TOKEN`（仅单实例直连模式需要）
   - 端口配置：Web 5183（可配置）、Server 3001（内部）
   - 存储结构：`data/instances/`、`data/infrastructures/`、`data/models/`
   - 日志管理：json-file 驱动，max-size 10m，max-file 3-5

5. **首次启动配置流程**
   - 部署完成后访问 `http://<host>:5183`
   - 进入 Settings → 模型配置，添加模型提供者（API Key、Base URL、Model ID）
   - 系统自动初始化：Localhost Docker 主机配置、默认镜像配置
   - 如 `.env` 中存在 `OPENCLAW_MODEL_*` 变量，首次启动自动迁移到 `providers.json`

6. **基础设施配置**
   - Docker 主机：系统内置 Localhost（自动创建，只读，可测试连接）
   - K8s 集群：通过 Settings → 基础设施管理添加
     - 填写 kubeconfig YAML 内容
     - 配置命名空间（默认 `asdm-agentorbit`）
     - 设置是否跳过 TLS 验证
     - 测试连接确认可用后保存
     - 设为默认集群
   - 镜像配置：Settings → 镜像配置管理
     - 每个镜像配置包含：镜像地址、容器端口、挂载路径、CPU/内存默认值、健康检查、K8s 探针、templateEnvVars
     - `templateEnvVars` 用于注入 Gateway 认证参数（如 `OPENCLAW_GATEWAY_PASSWORD`）和特性开关

7. **日常运维**
   - 服务管理：`docker compose start/stop/restart`
   - 日志查看：`docker compose logs -f`
   - 数据备份：备份 `agentorbit-data` 卷或 `server/data/` 目录
   - 版本升级：`bash deploy.sh --version v1.x.x` 或 `docker compose pull && docker compose up -d`
   - ACR 私有镜像拉取：运行 `configure-acr.sh` 配置认证

8. **故障排查**
   - Docker Socket 权限：确保 `/var/run/docker.sock` 挂载且 nodejs 用户可访问
   - 实例创建失败：检查 Docker 连接状态（Settings → 基础设施 → 测试连接）
   - K8s 实例 Gateway 密码不匹配：确认镜像配置的 `templateEnvVars.OPENCLAW_GATEWAY_PASSWORD` 与实例 token 一致
   - 容器间通信失败：确认 `DOCKER_NETWORK=agentorbit-net` 已设置，实例容器已加入网络
   - 端口冲突：`ss -tlnp | grep 5183` 检查占用

9. **安全加固**
   - Gateway 认证：通过镜像配置的 `templateEnvVars` 设置 `OPENCLAW_GATEWAY_AUTH_MODE` 和密码
   - API Key 保护：界面显示脱敏，API 响应中 maskApiKey，建议通过界面配置而非 `.env`
   - 非 root 运行：Server 以 nodejs(1001) 用户运行，Web 以 nginx-app 用户运行
   - 网络隔离：`agentorbit-net` 自定义网络，Server 内部端口不对外暴露

10. **卸载**
    - Docker Compose 方式：`bash deploy.sh --uninstall`（停止容器 + 删除数据卷）
    - 手动卸载：`docker compose down -v`

#### 交付物

- docs/handbook/admin-guide.md — 管理员部署手册
- docs/handbook/user-guide.md — 用户操作手册
- docs/handbook/config-reference.md — 配置参考手册
- docs/handbook/README.md — 手册索引（预留）

#### Phase 3 完成总结

**实际交付物清单**：

| 交付物 | 文件路径 | 说明 |
|--------|----------|------|
| 管理员部署手册 | docs/handbook/admin-guide.md | 10 章，含 4 张 Mermaid 图（部署架构图、网络通信图、Docker Socket 权限处理流程图、故障排查决策树），覆盖系统要求、部署方式、架构说明、配置说明、首次启动、基础设施配置、日常运维、故障排查、安全加固、卸载 |
| 用户操作手册 | docs/handbook/user-guide.md | 8 章 + 附录，含 2 张 Mermaid 图（实例切换时序图、生命周期状态图），覆盖快速开始、实例管理、对话功能、会话管理、实例切换、模型配置、设置页面、常见问题 |
| 配置参考手册 | docs/handbook/config-reference.md | 8 章，含 3 张 Mermaid 图（实体关系图、环境变量优先级流程图、配置迁移流程图），覆盖环境变量、docker-compose 配置、基础设施配置、镜像配置、模型配置、API 参考、数据目录结构、环境变量优先级 |
| 手册索引 | docs/handbook/README.md | 预留，当前为空 |

**手册编写质量**：

1. **章节内容充实**：每个章节包含背景说明、操作意图、步骤详解和预期结果，管理员手册 1377 行、用户手册 647 行、配置参考 691 行
2. **图文并茂**：合计 9 张 Mermaid 图表（管理员 4 张、用户 2 张、配置参考 3 张），涵盖架构示意、流程步骤、状态转换、时序交互、实体关系等
3. **面向目标用户**：管理员手册风格严谨专业，侧重系统架构、配置原理和排障逻辑；用户手册风格亲切易懂，侧重操作步骤和效果展示
4. **内容准确性**：所有手册严格基于已实现功能编写，与代码实际行为保持一致

### 任务 3.2: 用户操作手册

面向终端用户的使用文档。

#### 手册大纲

1. **快速开始**
   - 访问 AgentOrbit Web 界面（`http://<host>:5183`）
   - 创建第一个 Agent 实例：
     - 选择部署类型（Docker 或 Kubernetes）
     - 选择镜像配置（预设镜像或自定义镜像地址）
     - 配置 CPU/内存（可选，使用默认值）
     - 选择基础设施（Docker 模式自动使用 Localhost，K8s 模式选择集群）
     - 点击创建，等待实例状态变为 Running
   - 开始对话：在聊天页面选择实例，输入消息

2. **实例管理**（InstanceManagerPage）
   - 实例列表：卡片展示，含状态标识、基础设施名称、资源用量
   - 创建实例：CreateInstanceDialog 弹窗，含部署类型/镜像/资源/基础设施选择
   - 启动/停止实例：实例卡片操作按钮
   - 删除实例：确认弹窗（ConfirmDialog），支持软删除
   - 实例监控：
     - 资源统计：CPU/Memory 进度条，颜色分级（绿/黄/红）
     - 日志查看：终端风格日志弹窗（LogViewer），实时刷新
     - 健康检查：10s 自动轮询状态
   - 状态过滤：按 running/stopped/error/creating 过滤
   - 统计栏：各状态实例数量汇总
   - 自动刷新：10s 轮询更新

3. **对话功能**（ChatPage）
   - 发送消息：文本输入 + Enter 发送
   - 流式响应：实时显示 AI 回复（SSE + WebSocket 双协议）
   - 工具调用展示：ToolCallDisplay 组件可视化工具执行过程和结果
   - 附件上传：AttachmentUpload 组件支持文件上传（100MB 限制）
   - Markdown 渲染：代码高亮、表格、列表等格式
   - 连接模式切换：ConnectionModeToggle 组件切换 WS/HTTP 连接模式

4. **会话管理**（SessionList）
   - 会话列表：显示当前实例的所有会话
   - 创建新会话：点击"新建会话"按钮
   - 切换会话：点击会话条目切换上下文
   - 会话自动选择：切换实例时自动选择第一个会话并加载历史

5. **实例切换**（InstanceSwitcher）
   - 切换器下拉菜单：显示所有可用实例
   - 实例状态指示：running/stopped/error 状态标识
   - 切换流程：断开当前连接 → 连接新实例 → 加载会话列表 → 自动选择会话

6. **模型配置**（Settings → 模型配置）
   - 模型提供者管理：ModelConfigTab 组件
     - 添加提供者：填写 name/provider/baseUrl/apiKey/modelId 等信息
     - 编辑提供者：修改配置（API Key 保留原值，避免覆盖）
     - 设为默认：新创建的实例自动使用默认提供者
     - 删除提供者：有关联实例时拒绝删除（409 错误）
   - Agent 全局配置：最大并发数、搜索提供者/搜索 API Key

7. **设置页面**（SettingsPage）
   - 基础设施管理标签页：
     - Docker 主机：Localhost 只读卡片，含连接状态和测试按钮
     - K8s 集群：列表展示 + 增删改 + 连接测试 + 设为默认
   - 模型配置标签页：模型提供者列表 + Agent 全局配置
   - 镜像配置标签页：ImageConfigTab
     - 镜像列表管理：添加/编辑/删除/设为默认
     - 运行时参数：容器端口、挂载路径、CPU/内存、命令、健康检查、K8s 探针
     - templateEnvVars 动态增删改：键值对编辑，用于 Gateway 认证参数和特性开关
   - 系统配置标签页：预留扩展

8. **常见问题**
   - 实例创建后一直处于 creating 状态 → 检查 Docker/K8s 连接和镜像拉取
   - 聊天无响应 → 检查模型提供者 API Key 和 Base URL 配置
   - 切换实例后显示其他实例的会话 → 已修复（会话数据隔离）
   - WebSocket 连接失败 → 检查代理层和 Gateway 认证配置
   - K8s 实例连接超时 → 检查 API Server Proxy 和 Pod 状态

#### 交付物

- docs/handbook/user-guide.md — 用户操作手册

面向所有用户的完整配置参考。

#### 手册大纲

1. **环境变量完整列表**
   - 服务配置：`PORT`、`NODE_ENV`、`LOG_LEVEL`、`LOG_COLORIZE`
   - Docker 配置：`DOCKER_SOCKET`、`ENABLE_DOCKER`、`DOCKER_NETWORK`、`HOST_DATA_DIR`、`OPENCLAW_DATA_DIR`、`OPENCLAW_IMAGE`、`DOCKER_REGISTRY_USERNAME/PASSWORD`
   - Gateway 配置：`OPENCLAW_GATEWAY_URL`、`OPENCLAW_GATEWAY_WS_URL`
   - Gateway 认证：`OPENCLAW_GATEWAY_TOKEN`、`OPENCLAW_GATEWAY_PASSWORD`、`OPENCLAW_GATEWAY_DEVICE_TOKEN`
   - 默认模型：`DEFAULT_MODEL`、`ENABLE_TOOLS`、`DEFAULT_TEMPERATURE`、`DEFAULT_MAX_TOKENS`、`REQUEST_TIMEOUT`
   - 上传配置：`UPLOAD_DIR`、`MAX_FILE_SIZE`
   - 工具事件：`TOOL_EVENTS_ENABLED`、`TOOL_EVENTS_POLL_INTERVAL`
   - K8s 配置：`K8S_NAMESPACE`、`K8S_SKIP_TLS_VERIFY`、`STORAGE_CLASS`、`CONFIG_STORAGE_SIZE`、`WORKSPACE_STORAGE_SIZE`、`IMAGE_PULL_SECRET`

2. **docker-compose 配置参考**
   - Web 服务：镜像、端口映射、依赖、健康检查、日志配置
   - Server 服务：镜像、端口暴露、环境变量、数据卷（agentorbit-data、agentorbit-uploads、Docker Socket）、健康检查、日志配置
   - 网络：agentorbit-net（bridge 驱动）
   - 数据卷：agentorbit-data、agentorbit-uploads

3. **基础设施配置参考**
   - Docker 主机配置（DockerHostConfig）：
     - id、name、type、socketPath、isDefault、status、lastTestedAt、createdAt、updatedAt
     - 系统内置 localhost，不可修改/删除
   - K8s 集群配置（K8sClusterConfig）：
     - id、name、type、kubeconfigContent、namespace、skipTlsVerify、isDefault、status、lastTestedAt、createdAt、updatedAt
     - 级联删除策略：运行中实例 → 拒绝删除（409）；已停止实例 → 允许但警告

4. **镜像配置参考**（ImageConfig）
   - 核心字段：id、name、image、isDefault、containerPort、configMountPath、workspaceMountPath、configFilePath、defaultCpu、defaultMemory、restartPolicy、command
   - 健康检查（ImageHealthCheck）：test、intervalSeconds、timeoutSeconds、retries、startPeriodSeconds
   - K8s 默认值（ImageK8sDefaults）：livenessProbe、readinessProbe（K8sHttpProbe：httpGet、initialDelaySeconds、periodSeconds、timeoutSeconds、failureThreshold）
   - templateEnvVars：键值对，用于配置文件模板变量替换和容器环境变量注入

5. **模型配置参考**
   - 模型提供者（ModelProviderConfig）：id、name、provider、baseUrl、apiKey、modelId、alias、reasoning、contextWindow、maxTokens、isDefault、createdAt、updatedAt
   - Agent 全局配置（AgentConfig）：maxConcurrent、searchProvider、searchApiKey
   - 实例创建联动：provider→OPENCLAW_MODEL_PROVIDER、baseUrl→OPENCLAW_MODEL_BASE_URL、apiKey→OPENCLAW_MODEL_API_KEY 等

6. **API 参考**
   - 实例管理 API（`/api/instances`）：
     - GET / — 列出所有实例
     - GET /deleted — 列出已软删除实例
     - GET /type/:type — 按类型查询（docker/kubernetes）
     - GET /:id — 获取实例详情
     - POST / — 创建实例
     - POST /:id/start — 启动实例
     - POST /:id/stop — 停止实例
     - DELETE /:id — 删除实例（?removeData=true 清除数据）
     - POST /:id/restore — 恢复已软删除实例
     - GET /:id/stats — 获取资源统计
     - GET /:id/logs — 获取容器日志
   - 基础设施 API（`/api/infrastructures`）：
     - GET /docker — 获取本机 Docker 主机配置
     - POST /docker/:id/test — 测试 Docker 连接
     - GET /kubernetes — 列出所有 K8s 集群
     - POST /kubernetes — 添加 K8s 集群
     - PUT /kubernetes/:id — 更新 K8s 集群
     - DELETE /kubernetes/:id — 删除 K8s 集群
     - POST /kubernetes/:id/test — 测试 K8s 连接
     - POST /kubernetes/:id/set-default — 设为默认
     - GET /images — 列出所有镜像配置
     - POST /images — 添加镜像配置
     - PUT /images/:id — 更新镜像配置
     - DELETE /images/:id — 删除镜像配置
     - POST /images/:id/set-default — 设为默认镜像
   - 模型配置 API（`/api/models`）：
     - GET /providers — 列出模型提供者（API Key 脱敏）
     - POST /providers — 添加模型提供者
     - PUT /providers/:id — 更新模型提供者
     - DELETE /providers/:id — 删除模型提供者
     - POST /providers/:id/set-default — 设为默认
     - GET /agent-config — 获取 Agent 全局配置
     - PUT /agent-config — 更新 Agent 全局配置
   - 聊天 API（`/api/chat`）：HTTP SSE 流式聊天
   - WebSocket（`/ws`）：实时双向通信
   - 实例代理（`/_instance/{port|oc-id}/*`）：HTTP + WebSocket 透明代理
   - 认证（`/api/auth`）：Token/密码/设备令牌认证
   - 上传（`/api/upload`）：文件上传
   - 健康检查（`/health`）

7. **数据目录结构**
   ```
   server/data/
   ├── instances/
   │   └── instances.json      # 实例列表（含软删除）
   ├── infrastructures/
   │   ├── docker.json          # Docker 主机配置（自动创建 localhost）
   │   ├── kubernetes.json      # K8s 集群配置列表
   │   └── images.json          # 镜像配置列表（含 templateEnvVars）
   └── models/
       ├── providers.json       # 模型提供者配置列表
       └── agent-config.json    # Agent 全局配置
   ```

#### 交付物

- docs/handbook/config-reference.md — 配置参考手册

- 管理员手册覆盖从零部署到日常运维的完整流程，包含 deploy.sh 全部参数说明
- 用户手册覆盖所有前端功能的操作说明，包含实例管理/聊天/设置三大页面完整操作流程
- 配置参考手册包含所有环境变量、数据模型字段、API 端点的详细说明
- 所有手册包含实际操作截图和示例
- 手册内容与代码实际行为一致，无虚构功能

#### 编写说明（Phase 3）

Phase 1 和 Phase 2 已全部完成，项目当前功能完整可用。手册须严格基于以下已实现功能编写，不得包含规划中/未实现的功能：

**已实现的完整功能列表**：

| 功能领域 | 功能点 | 对应路由/组件 |
|---------|--------|-------------|
| 实例管理 | 创建/启动/停止/删除/软删除/恢复 | `/api/instances` |
| 实例监控 | 资源统计（CPU/Memory 进度条）、日志查看（终端风格弹窗）、健康检查 | `/api/instances/:id/stats`, `/api/instances/:id/logs` |
| 实例状态过滤 | 按 running/stopped/error/creating 过滤，统计栏，10s 自动刷新 | InstanceManagerPage |
| 基础设施管理 | Docker 主机（只读/测试连接）、K8s 集群 CRUD/测试连接/设为默认 | `/api/infrastructures` |
| 镜像配置管理 | 镜像配置 CRUD/设为默认、健康检查/K8s 探针/templateEnvVars 动态编辑 | `/api/infrastructures/images` |
| 模型配置管理 | 模型提供者 CRUD/设为默认/API Key 脱敏、Agent 全局配置 | `/api/models` |
| 实例代理 | HTTP 代理（/_instance/{port\|oc-id}/*）、WebSocket 代理（Gateway 握手协议转换） | instance-proxy + instance-ws-proxy |
| 聊天功能 | HTTP SSE 流式、WebSocket 实时、流式响应、工具调用可视化 | `/api/chat`, `/ws` |
| 会话管理 | 创建/切换/删除会话、会话历史、实例切换时会话隔离 | SessionList + chatStore |
| 实例切换 | InstanceSwitcher 下拉菜单、WebSocket 时序修复、防重连 | InstanceSwitcher + useInstance |
| 创建实例弹窗 | 部署类型选择、镜像配置选择、CPU/内存配置、基础设施选择 | CreateInstanceDialog |
| 部署支持 | deploy.sh（Docker Compose 生产部署）、dev-setup.sh（源码开发启动）、configure-acr.sh（ACR 认证） | deploy.sh, dev-setup.sh |
| 确认弹窗 | 通用 ConfirmDialog（danger/warning/default 变体），替代原生 window.confirm | ConfirmDialog |
| 加载反馈 | LoadingOverlay 全局异步操作反馈（loading/error/success） | LoadingOverlay |

**手册内容边界**：
1. **管理员手册**：部署、配置基础设施和模型、日常运维、故障排查
2. **用户操作手册**：创建实例、对话、会话管理、实例切换、设置页面操作
3. **配置参考手册**：环境变量、数据模型字段、API 端点、数据目录结构

**注意**：以下功能为规划中，**不应**出现在用户手册的操作说明中（仅可在管理员手册的"规划路线图"章节提及）：
- WebIDE（Monaco Editor + Terminal）
- 文件管理系统
- 多 Agent 调度系统（组队/群聊/任务编排）
- SSH 远程 Docker 主机模式
- ASDM Platform 集成（工作空间绑定、多租户隔离）

---

## 文件变更清单

### 新建文件

| # | 文件路径 | 对应任务 | 状态 | 说明 |
|---|----------|----------|------|------|
| 1 | server/src/types/infrastructure.ts | 1.1 | ✅ 已完成 | 基础设施配置类型定义（含 ImageConfig、DockerHostConfig、K8sClusterConfig） |
| 2 | server/src/services/infrastructure-storage.ts | 1.1 | ✅ 已完成 | 基础设施配置存储层（Docker + K8s） |
| 3 | server/src/services/image-config-storage.ts | 1.1 | ✅ 已完成 | 镜像配置存储层（images.json 读写、默认配置初始化） |
| 4 | server/src/routes/infrastructures.ts | 1.2 | ✅ 已完成 | 基础设施 + 镜像配置管理 API 路由 |
| 5 | server/src/types/model-config.ts | 1.3 | ✅ 已完成 | 模型配置类型定义（服务端） |
| 6 | server/src/services/model-config-storage.ts | 1.3 | ✅ 已完成 | 模型配置存储层（providers.json + agent-config.json） |
| 7 | server/src/routes/models.ts | 1.3 | ✅ 已完成 | 模型配置管理 API 路由 |
| 8 | web/src/types/infrastructure.ts | 1.6 | ✅ 已完成 | 前端基础设施类型定义 |
| 9 | web/src/types/model-config.ts | 1.6 | ✅ 已完成 | 前端模型配置类型定义 |
| 10 | web/src/components/settings/InfrastructureTab.tsx | 1.6 | ✅ 已完成 | 基础设施配置标签页 |
| 11 | web/src/components/settings/ModelConfigTab.tsx | 1.6 | ✅ 已完成 | 模型配置标签页 |
| 12 | web/src/components/settings/SystemConfigTab.tsx | 1.6 | ✅ 已完成 | 系统配置标签页（预留） |
| 13 | web/src/components/settings/DockerHostCard.tsx | 1.6 | ✅ 已完成 | Docker 主机只读卡片（含状态显示、测试连接按钮） |
| 14 | web/src/components/settings/K8sClusterForm.tsx | 1.6 | ✅ 已完成 | K8s 集群配置表单 |
| 15 | web/src/components/settings/ModelProviderForm.tsx | 1.6 | ✅ 已完成 | 模型提供者表单 |
| 16 | web/src/components/settings/ImageConfigTab.tsx | 1.6 | ✅ 已完成 | 镜像配置标签页（含 templateEnvVars 动态增删改） |
| 17 | deploy.sh | 2.3 | ✅ 已完成 | 一键部署脚本（Docker Compose，生产推荐） |
| 18 | dev-setup.sh | 2.3 | ✅ 已完成 | 源码启动脚本（仅开发测试） |
| 19 | contrib/nginx/agentorbit-dev.conf | 2.3 | ✅ 已完成 | 源码启动方式 nginx 配置模板（开发用） |
| 20 | .dockerignore | 2.1 | ✅ 已完成 | Docker 构建排除规则 |
| 21 | server/src/middleware/instance-proxy.ts | R02+ | ✅ 已完成 | 实例 HTTP 代理中间件（/_instance/{port\|oc-id}/* 代理） |
| 22 | server/src/services/instance-ws-proxy.ts | R02+ | ✅ 已完成 | 实例 WebSocket 代理服务（Gateway 握手协议转换） |
| 23 | docs/handbook/admin-guide.md | 3.1 | ✅ 已完成 | 管理员部署手册（10 章，含部署架构图、网络通信图、Docker Socket 权限处理流程图、故障排查决策树） |
| 24 | docs/handbook/user-guide.md | 3.2 | ✅ 已完成 | 用户操作手册（8 章 + 附录，含实例切换时序图、生命周期状态图） |
| 25 | docs/handbook/config-reference.md | 3.3 | ✅ 已完成 | 配置参考手册（8 章，含实体关系图、环境变量优先级流程图、配置迁移流程图） |

### 修改文件

| # | 文件路径 | 对应任务 | 状态 | 修改内容 |
|---|----------|----------|------|----------|
| 1 | server/src/services/docker-manager.ts | 1.4 | ✅ 已完成 | 支持 testConnection 静态方法、ACR 私有仓库认证、HOST_DATA_DIR 映射、DOCKER_NETWORK 支持、从 images.json 读取配置 |
| 2 | server/src/services/k8s-manager.ts | 1.4 | ✅ 已完成 | 支持 createFromKubeconfigString 动态集群连接、testConnection 静态方法、从 images.json 读取配置、ConfigMap 模板渲染 |
| 3 | server/src/services/instance-manager.ts | 1.4/1.5 | ✅ 已完成 | 按基础设施 ID 选择 K8s 集群连接、创建实例时注入默认模型提供者配置、Gateway 健康检查增强 |
| 4 | server/src/types/instance.ts | 1.5 | ✅ 已完成 | Instance 模型新增 infrastructureId、imageConfigId 字段 |
| 5 | server/src/index.ts | 1.2/1.3 | ✅ 已完成 | 注册基础设施管理、模型配置、实例代理路由；初始化三个存储层 |
| 6 | server/Dockerfile | 2.1 | ✅ 已完成 | 多阶段构建优化、HEALTHCHECK、--frozen-lockfile |
| 7 | web/Dockerfile | 2.1 | ✅ 已完成 | 多阶段构建优化 |
| 8 | docker-compose.yml | 2.2 | ✅ 已完成 | Docker Socket 挂载、数据持久化（named volume）、健康检查、日志配置、自定义网络（agentorbit-net）、DOCKER_NETWORK 环境变量 |
| 9 | web/src/services/apiClient.ts | 1.6 | ✅ 已完成 | 新增基础设施、模型配置、镜像配置管理 API 方法 |
| 10 | web/src/components/instance/CreateInstanceDialog.tsx | 1.5 | ✅ 已完成 | 新增基础设施选择、镜像配置选择 |
| 11 | web/src/components/instance/InstanceCard.tsx | 1.5 | ✅ 已完成 | 显示基础设施名称 |
| 12 | web/src/types/index.ts | 1.6 | ✅ 已完成 | 导出 infrastructure、model-config、instance 类型 |
| 13 | web/src/pages/SettingsPage.tsx | 1.6 | ✅ 已完成 | 扩展：新增基础设施配置、模型配置、镜像配置标签页 |
| 14 | web/src/pages/InstanceManagerPage.tsx | R02+ | ✅ 已完成 | 实例管理主页面增强（卡片列表、状态过滤、统计栏、自动刷新） |
| 15 | web/src/pages/ChatPage.tsx | R02+ | ✅ 已完成 | 聊天页面增强（会话选择、消息加载） |
| 16 | web/src/hooks/useInstance.ts | R02+ | ✅ 已完成 | 实例连接 Hook 重构（WebSocket 时序修复、防重连、状态管理优化） |
| 17 | web/src/stores/chatStore.ts | R02+ | ✅ 已完成 | 消息合并和会话选择优化 |
| 18 | web/src/components/ui/LoadingOverlay.tsx | R02+ | ✅ 已完成 | 异步操作反馈组件 |
| 19 | web/src/components/instance/ConfirmDialog.tsx | R02+ | ✅ 已完成 | 通用确认弹窗组件 |
| 20 | configure-acr.sh | R02+ | ✅ 已完成 | ACR 私有镜像仓库认证配置脚本 |
| 21 | server/docker-entrypoint.sh | 2.1 | ✅ 已完成 | Docker 容器入口脚本（自动检测 Docker Socket GID 并降权运行） |
| 22 | web/src/components/settings/ConnectionModeToggle.tsx | R02+ | ✅ 已完成 | 连接模式切换组件（WS/HTTP） |
| 23 | web/src/components/settings/ModelSelector.tsx | R02+ | ✅ 已完成 | 模型选择器组件 |
| 24 | web/src/components/instance/LogViewer.tsx | R02+ | ✅ 已完成 | 终端风格日志查看器组件 |
| 25 | web/src/components/instance/ResourceMonitor.tsx | R02+ | ✅ 已完成 | 资源监控组件（CPU/内存进度条） |

---

## 实施顺序建议

1. ~~**Phase 1 按顺序实施**~~：✅ 已完成
2. ~~**Phase 2 按顺序实施**~~：✅ 已完成（2.1 Dockerfile 优化 → 2.2 docker-compose 优化 → 2.3 一键部署脚本 → 2.4 部署验证测试）
3. ~~**Phase 3 用户手册编写**~~：✅ 已完成（3.1 管理员部署手册 → 3.2 用户操作手册 → 3.3 配置参考手册）

---

## 风险与挑战

| 风险 | 影响 | 应对措施 | 状态 |
|------|------|---------|------|
| Docker Socket 权限 | 容器内进程需要访问宿主机的 Docker Socket | docker-compose 默认挂载 Docker Socket，使用 `--no-docker` 参数可禁用；容器内以 nodejs(1001) 用户运行，需确保 Socket 文件权限允许访问 | ✅ 已解决 |
| kubeconfig 敏感信息存储 | kubeconfig 含有集群认证凭据 | 敏感字段加密存储（后续迭代），当前使用文件权限控制 | ⚠️ 持续关注 |
| 多基础设施并发管理 | 多个 DockerManager/K8sManager 实例可能带来资源开销 | 使用懒加载（K8sManager.createFromKubeconfigString 按需创建），不活跃的连接自动断开释放 | ✅ 已解决 |
| 部署脚本兼容性 | 不同 Linux 发行版差异 | 充分的前置检查 + 清晰的错误提示 | ✅ 已解决 |
| 数据迁移 | 现有环境变量配置的用户迁移到界面配置 | Phase 1 已实现自动迁移：首次启动时从 .env 读取 OPENCLAW_MODEL_* 变量创建默认模型提供者 | ✅ 已解决 |
| API Key 安全风险 | 模型 API Key 明文存储在配置文件中 | API 响应中脱敏显示（maskApiKey），编辑时保留原值；建议部署后通过界面配置而非 .env；后续迭代支持加密存储 | ⚠️ 持续关注 |
| 手册维护成本 | 功能迭代后手册可能过时 | 手册与代码同仓库，代码变更时同步更新文档 | ⚠️ 持续关注 |
| 非 root nginx 权限 | Web 容器以非 root 运行 nginx 需要特殊配置 | nginx 默认监听 80 端口需要 root 权限，使用 5183 非特权端口可避免此问题；需确保日志和缓存目录权限正确 | ✅ 已解决 |
| Docker 网络通信 | 容器化部署时 Server 无法通过 localhost 访问实例容器 | 通过 DOCKER_NETWORK 环境变量配置容器网络，实例容器加入同一网络，使用容器名通信 | ✅ 已解决 |
| K8s 实例 Gateway 密码不匹配 | WS 代理用 instance.token 但 K8s Pod 的 Gateway 密码来自 images.json | K8s 实例从 imageConfig.templateEnvVars 读取 OPENCLAW_GATEWAY_PASSWORD，WS 代理同样从 imageConfig 获取密码 | ✅ 已解决 |
| ACR 私有镜像拉取 | Docker 容器创建时需要从私有仓库拉取镜像 | 通过环境变量 DOCKER_REGISTRY_USERNAME/PASSWORD 配置认证，支持 registry-specific 认证 | ✅ 已解决 |

> **已移除的风险项**：SSH 连接稳定性、SSH 凭据安全 — 当前版本暂不支持 SSH 远程模式。

---

## R04 完成总结

R04 版本的所有三个 Phase 均已完成，AgentOrbit 现已具备完整的可配置性、可部署性和文档支持。

### 完成状态

| Phase | 状态 | 完成时间 |
|-------|------|---------|
| Phase 0: 前置修复与增强 | ✅ 已完成 | R02 发布后 |
| Phase 1: 可配置性改进 | ✅ 已完成 | 6 个子任务全部完成 |
| Phase 2: 可部署性改进 | ✅ 已完成 | 4 个子任务全部完成 |
| Phase 3: 用户手册编写 | ✅ 已完成 | 3 个子任务全部完成 |

### 关键成果

1. **可配置性**：Docker 主机、K8s 集群、镜像配置和模型提供者全部从环境变量迁移到界面管理，支持动态增删改查
2. **可部署性**：提供 `deploy.sh`（Docker Compose 生产部署）和 `dev-setup.sh`（源码开发启动）两套完整部署方案，支持 ACR 私有镜像认证
3. **文档覆盖**：三份手册合计 2700+ 行，覆盖管理员部署运维、用户操作、配置参考全流程

### 新增文件统计

| 类别 | 数量 | 说明 |
|------|------|------|
| 服务端类型定义 | 3 | infrastructure.ts、model-config.ts、instance.ts（新增字段） |
| 服务端存储层 | 3 | infrastructure-storage.ts、image-config-storage.ts、model-config-storage.ts |
| 服务端路由 | 2 | infrastructures.ts、models.ts |
| 服务端中间件 | 1 | instance-proxy.ts（HTTP 代理） |
| 服务端代理 | 1 | instance-ws-proxy.ts（WebSocket 代理） |
| 前端页面 | 3 | SettingsPage.tsx、InstanceManagerPage.tsx、ChatPage.tsx |
| 前端设置组件 | 9 | InfrastructureTab、ModelConfigTab、ImageConfigTab、SystemConfigTab、DockerHostCard、K8sClusterForm、ModelProviderForm、ConnectionModeToggle、ModelSelector |
| 前端实例组件 | 5 | InstanceCard、CreateInstanceDialog、ConfirmDialog、LogViewer、ResourceMonitor |
| 前端 UI 组件 | 1 | LoadingOverlay.tsx |
| 部署脚本 | 3 | deploy.sh、dev-setup.sh、configure-acr.sh |
| Docker 配置 | 4 | server/Dockerfile、web/Dockerfile、docker-compose.yml、.dockerignore |
| Nginx 配置 | 1 | contrib/nginx/agentorbit-dev.conf |
| 用户手册 | 4 | admin-guide.md、user-guide.md、config-reference.md、README.md |
