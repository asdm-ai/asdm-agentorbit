# ASDM OpenClaw Channel Docker 容器化部署方案

## 项目概述

本文档规划 ASDM OpenClaw Channel 与 Docker 的集成方案，实现以下目标：

1. **Docker 主机模式**：在 Docker 主机上创建容器，部署 OpenClaw 实例并连接到当前会话
2. **多实例管理**：支持用户创建多个实例并在实例间切换

---

## 整体架构

#### Mermaid 架构图

```mermaid
flowchart TB
    subgraph Browser["🌐 用户浏览器"]
        direction TB
        subgraph Frontend["React Frontend (Vite)"]
            direction LR
            Chat["💬 Chat View<br/>对话界面 + Switcher"]
            InstanceMgr["📋 Instance Manager<br/>管理页面"]
            Settings["⚙️ Settings<br/>设置页面"]
        end
        Stores["Stores: chatStore / instanceStore<br/>/ settingsStore (Zustand)"]
        Stores -.-> Frontend
    end

    subgraph Backend["🖥️ Node.js Express Backend (Port 3001)"]
        direction TB
        subgraph Gateway["API Gateway Layer"]
            direction LR
            API1["/api/instances<br/>实例管理"]
            API2["/api/chat<br/>对话接口"]
            API3["/api/config<br/>配置管理"]
        end
        subgraph Proxy["Instance Proxy Layer (R02 新增)"]
            WSProxy["instance-ws-proxy<br/>(WebSocket)<br/>/_instance/{port}/ws"]
            HTTPProxy["instance-proxy<br/>(HTTP)<br/>/_instance/{port}/*"]
        end
        subgraph Orchestration["Container Orchestration Layer"]
            direction LR
            DockerMgr["DockerManager<br/>(dockerode)"]
            K8sMgr["K8sManager (R03)<br/>(K8s API)"]
        end
    end

    subgraph DockerHost["🐳 Docker Host"]
        direction TB
        subgraph C1["Container 1"]
            G1["OpenClaw Gateway<br/>:18800"]
        end
        subgraph C2["Container 2"]
            G2["OpenClaw Gateway<br/>:18801"]
        end
        subgraph CN["Container N"]
            GN["OpenClaw Gateway<br/>:1880N"]
        end
    end

    Frontend -->|HTTP/REST| Gateway
    Frontend -->|WebSocket| WSProxy
    Frontend -->|HTTP/REST| HTTPProxy
    Gateway -->|容器管理| DockerMgr
    WSProxy -->|WS 转发| G1
    WSProxy -->|WS 转发| G2
    WSProxy -->|WS 转发| GN
    DockerMgr -->|创建/启停| G1
    DockerMgr -->|创建/启停| G2
    DockerMgr -->|创建/启停| GN
```

---

## 进度概要

| Phase | 任务 | 状态 | 备注 |
|-------|------|------|------|
| **Phase 0** | **OpenClaw 镜像构建** | ✅ 已完成 | [测试报告](./R02-Phase0-TestReport.md) |
| | 任务 0.1: 检查现有 Dockerfile | ✅ 已完成 | 多阶段构建，Node.js 24 + pnpm，非 root 用户运行 |
| | 任务 0.2: 构建镜像并推送 ACR | ✅ 已完成 | asdmimages.azurecr.io/openclaw/asdm-openclaw，三个标签已推送 |
| | 任务 0.3: 验证镜像 | ✅ 已完成 | Docker 健康检查通过 (healthy)，Gateway 端口可访问 |
| **Phase 1** | **基础设施搭建** | ✅ 已完成 | [实施文档](./R02-Phase1-Implementation.md) [测试报告](./R02-Phase1-TestReport.md) |
| | 任务 1.1: 实例数据模型设计 | ✅ 已完成 | TypeScript 类型系统完整（5 种状态） |
| | 任务 1.2: 实例管理 API 设计 | ✅ 已完成 | 10 个 RESTful API 端点 |
| | 任务 1.3: 实例存储层实现 | ✅ 已完成 | JSON 文件存储（`server/data/instances/`） |
| **Phase 2** | **Docker 集成** | ✅ 已完成 | [测试指南](./R02-Phase2-TestGuide.md) [测试报告](./R02-Phase2-TestReport.md) |
| | 任务 2.1: Docker 客户端封装 | ✅ 已完成 | docker-manager.ts（dockerode） |
| | 任务 2.2: 实例生命周期管理 | ✅ 已完成 | 创建/启动/停止/删除，健康检查 120s |
| | 任务 2.3: 持久化机制 | ✅ 已完成 | 数据目录挂载，removeData 参数控制 |
| | 任务 2.4: 连接与资源配置 | ✅ 已完成 | 环境变量，2 CPU/4Gi 内存，node fetch 健康检查 |
| | 任务 2.5: Gateway 集成测试 | ✅ 已完成 | WebSocket 端到端通信验证（31/31 通过） |
| **Phase 3** | **前端实例管理界面** | ✅ 已完成 | |
| | 任务 3.1: 实例管理页面 | ✅ 已完成 | [实施文档](./R02-Phase3-1-Implementation.md) |
| | 任务 3.2: 一键创建实例 | ✅ 已完成 | 基于模板 + .env 默认值一键创建 |
| | 任务 3.3: 实例切换功能 | ✅ 已完成 | [实施文档](./R02-Phase3-3-Implementation.md) |
| | 任务 3.4: 状态监控展示 | ✅ 已完成 | 实时状态动画 + 资源监控 + 容器日志查看 + 错误详情展示 |
| **Phase 4** | **连接集成与测试** | ✅ 已完成 | [测试指南](./R02-Phase4-TestGuide.md) [测试报告](./R02-Phase4-TestReport.md) |
| | 任务 4.1: 实例连接集成 | ✅ 已完成 | WebSocket 代理 + useInstance 自动连接 + Gateway req 格式透传 |
| | 任务 4.2: 多实例会话管理 | ✅ 已完成 | WSClient Gateway RPC + chatStore 会话 API 集成 + SessionList 侧边栏 + 实例会话隔离 |
| | 任务 4.3: 错误处理与重试 | ✅ 已完成 | 指数退避重连 + 网络状态检测 + 重连回调 + 永久错误跳过 |
| | 任务 4.4: 集成测试 | ✅ 已完成 | 36/36 测试通过（RPC 协议 10 + 会话隔离 15 + 重连恢复 11） |
| **Phase 5** | **生产环境优化** | ⏳ 待开始 | |
| | 任务 5.1: 资源配置优化 | ⏳ 待开始 | |
| | 任务 5.2: 安全加固 | ⏳ 待开始 | |
| | 任务 5.3: 监控与告警 | ⏳ 待开始 | |
| | 任务 5.4: 部署文档 | ⏳ 待开始 | |

**状态说明：** ✅ 已完成 | 🚧 进行中 | ⏳ 待开始

---

## 分阶段实施计划

### Phase 0: OpenClaw 镜像构建 ✅ 已完成

**目标**：基于 openclaw 源码构建 Docker 镜像并推送到 Azure Container Registry

**完成日期**：2026-03-19

| 任务 | 内容 | 状态 |
|------|------|------|
| 0.1 检查现有 Dockerfile | 多阶段构建，Node.js 24 + pnpm，非 root 用户，健康检查 `/healthz`/`/readyz` | ✅ |
| 0.2 构建镜像并推送 ACR | `asdmimages.azurecr.io/openclaw/asdm-openclaw`，标签 latest/v{version}/{commit-sha} | ✅ |
| 0.3 验证镜像 | 容器启动、健康检查通过、Gateway 端口 18789 可访问 | ✅ |

> 详细内容参见 [R02-Phase0-TestReport.md](./R02-Phase0-TestReport.md)

---

### Phase 1: 基础设施搭建 ✅ 已完成

**目标**：搭建容器编排服务的基础框架，提供统一的实例管理接口

**完成日期**：2026-03-19

| 任务 | 内容 | 状态 |
|------|------|------|
| 1.1 实例数据模型设计 | TypeScript 类型系统：5 种状态（creating/running/stopped/error/terminated）、ID/Token 自动生成 | ✅ |
| 1.2 实例管理 API 设计 | 10 个 RESTful 端点（CRUD + 类型过滤 + 状态过滤 + 默认实例） | ✅ |
| 1.3 实例存储层实现 | JSON 文件存储（`server/data/instances/`），端口从 18800 开始自动分配 | ✅ |

**API 端点**：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/instances | 获取所有实例 |
| POST | /api/instances | 创建实例 |
| GET | /api/instances/:id | 获取实例详情 |
| POST | /api/instances/:id/start | 启动实例 |
| POST | /api/instances/:id/stop | 停止实例 |
| DELETE | /api/instances/:id | 删除实例（`?removeData=true`） |
| POST | /api/instances/:id/set-default | 设置默认实例 |
| GET | /api/instances/default | 获取默认实例 |
| GET | /api/instances/type/:type | 按类型过滤 |
| GET | /api/instances/status/:status | 按状态过滤 |
| GET | /api/instances/:id/stats | 获取实例容器资源统计（CPU/内存） |

> 详细内容参见 [R02-Phase1-Implementation.md](./R02-Phase1-Implementation.md) | [R02-Phase1-TestReport.md](./R02-Phase1-TestReport.md)

---

### Phase 2: Docker 集成 ✅ 已完成

**目标**：实现 Docker 主机上的容器管理功能

**实施日期**：2026-03-20 ~ 2026-03-22
**测试结果**：31/31 自动化测试全部通过

| 任务 | 内容 | 状态 |
|------|------|------|
| 2.1 Docker 客户端封装 | `docker-manager.ts`（dockerode）：镜像管理、容器生命周期、健康检查、日志获取 | ✅ |
| 2.2 实例生命周期管理 | 创建/启动/停止/删除完整流程，状态自动同步，健康检查等待 120s | ✅ |
| 2.3 持久化机制 | 数据目录挂载（config + workspace），`removeData` 参数控制数据清理 | ✅ |
| 2.4 连接与资源配置 | 环境变量 `.env`，2 CPU/4Gi 内存，配置模板 `${ENV_VAR}` 注入，node fetch 健康检查 | ✅ |
| 2.5 Gateway 集成测试 | WebSocket 端到端通信验证（协议握手、消息发送、流式回复） | ✅ |

**关键实现参数**：

| 参数 | 值 | 说明 |
|------|-----|------|
| 镜像 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` | ACR 托管 |
| 起始端口 | 18800 | 避免与宿主机 18789 冲突 |
| 内存限制 | 4Gi | 2Gi 会 OOM |
| 健康检查 | `node -e "fetch('http://127.0.0.1:18789/healthz')..."` | 容器内无 curl |
| 容器用户 | node | 挂载点 `/home/node/.openclaw` |
| 重启策略 | unless-stopped | |

**测试体系**（31 项）：

| 阶段 | 脚本 | 测试数 | 说明 |
|------|------|--------|------|
| 烟雾测试 | `quick-verify.sh` | 6 | 基本 Docker 链路 |
| API 契约 | `api-integration.test.sh` | 9 | API 接口正确性 |
| Docker 深度 | `docker-integration.test.js` | 12 | 数据一致性 |
| Gateway 集成 | `openclaw-integration.test.ts` | 4 | WebSocket 通信 |

> 详细内容参见 [R02-Phase2-TestGuide.md](./R02-Phase2-TestGuide.md) | [R02-Phase2-TestReport.md](./R02-Phase2-TestReport.md)

---

### Phase 3: 前端实例管理界面 ✅ 已完成

**目标**：提供用户友好的实例管理 UI

**当前状态**：任务 3.1-3.4 全部完成

#### 任务 3.1: 实例管理页面 ✅ 已完成

**完成日期**：2026-03-23

创建实例管理前端页面：

- 实例列表展示（卡片或表格形式）
- 实例状态可视化（运行中/已停止/错误/创建中/已终止）
- 快捷操作按钮（启动/停止/删除/设为默认）
- 刷新实例列表
- 状态过滤和类型过滤
- 实例统计栏

**实现组件**：

| 组件 | 路径 | 功能 |
|------|------|------|
| InstanceCard | `web/src/components/instance/InstanceCard.tsx` | 实例卡片组件，展示状态、操作按钮 |
| CreateInstanceDialog | `web/src/components/instance/CreateInstanceDialog.tsx` | 创建实例弹窗，支持高级设置 |
| ConfirmDialog | `web/src/components/instance/ConfirmDialog.tsx` | 确认弹窗，支持 danger/warning/default 变体 |
| InstanceManagerPage | `web/src/pages/InstanceManagerPage.tsx` | 实例管理主页面，含列表、过滤、统计 |

**功能特性**：

- **创建流程**：点击创建后弹窗立即关闭，页面显示进度提示条（creating → 启动中 → 创建完成），3秒后自动消失
- **删除确认**：自定义 ConfirmDialog 组件，红色危险样式，显示实例名称
- **状态过滤**：支持按状态（running/stopped/creating/error/terminated）和类型（docker/kubernetes）过滤
- **自动刷新**：每 10 秒自动刷新实例列表
- **实时统计**：顶部显示各类状态实例数量统计

> 详细内容参见 [R02-Phase3-1-Implementation.md](./R02-Phase3-1-Implementation.md)

#### 任务 3.2: 一键创建实例 ✅ 已完成

**完成日期**：2026-03-23

基于配置模板和环境变量实现一键创建，所有字段均有默认值，用户点击即可完成实例创建。

**配置来源**：

| 模板文件 | 用途 | 位置 |
|----------|------|------|
| `openclaw.json` | OpenClaw 运行时配置 | `server/config/templates/openclaw.json` |
| `openclaw-container.json` | 容器环境配置 | `server/config/templates/openclaw-container.json` |

**openclaw.json 配置模板**：

通过 `${ENV_VAR}` 占位符从 `.env` 注入实际值，涵盖以下模块：

| 模块 | 注入变量 | 说明 |
|------|----------|------|
| `auth.profiles` | `OPENCLAW_MODEL_PROVIDER` | 模型认证配置 |
| `models.providers` | `OPENCLAW_MODEL_BASE_URL`, `OPENCLAW_MODEL_ID`, `OPENCLAW_MODEL_NAME`, `OPENCLAW_MODEL_REASONING`, `OPENCLAW_MODEL_CONTEXT_WINDOW`, `OPENCLAW_MODEL_MAX_TOKENS` | 模型连接与参数 |
| `agents.defaults` | `OPENCLAW_MODEL_PROVIDER`, `OPENCLAW_MODEL_ID`, `OPENCLAW_MODEL_ALIAS`, `OPENCLAW_MAX_CONCURRENT` | 代理默认配置 |
| `tools.web.search` | `OPENCLAW_SEARCH_PROVIDER`, `OPENCLAW_SEARCH_API_KEY` | 搜索工具配置 |
| `gateway` | `OPENCLAW_CONTROL_UI_ORIGIN_*`, `OPENCLAW_GATEWAY_AUTH_MODE`, `OPENCLAW_GATEWAY_PASSWORD` | Gateway 网络与认证 |

**openclaw-container.json 默认配置**（2c4g 标准规格）：

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `cpu` | `2` | CPU 核心数 |
| `memory` | `4Gi` | 内存限制 |
| `restartPolicy` | `unless-stopped` | 重启策略 |
| `image` | `${DOCKER_IMAGE}` | 镜像地址，默认 `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` |
| `registry.url` | `${DOCKER_REGISTRY_URL}` | 镜像仓库地址，默认 `asdmimages.azurecr.io` |
| `registry.username` | `${DOCKER_REGISTRY_USERNAME}` | 镜像仓库登录名 |
| `registry.password` | `${DOCKER_REGISTRY_PASSWORD}` | 镜像仓库密码 |

**一键创建流程**：

1. 前端发送 `POST /api/instances` 请求（无需表单填写，所有参数可选）
2. 后端读取 `openclaw-container.json` 获取容器规格（默认 2c4g）
3. 后端读取 `openclaw.json` 模板，用 `.env` 环境变量替换 `${VAR}` 占位符
4. 后端自动分配端口（从 18800 开始递增）、生成实例 ID 和 Token
5. 调用 Docker API 创建并启动容器
6. 返回实例信息，前端自动跳转至新实例

**前端交互**：

- 页面提供"创建实例"按钮，点击后直接发起创建请求
- 可选展开"高级设置"，允许用户覆盖默认容器规格（CPU/内存/镜像）
- 创建过程中展示进度状态（creating → running）

#### 任务 3.3: 实例切换功能 ✅ 已完成

**完成日期**：2026-03-24

在聊天界面添加实例切换器，实现运行时动态切换 OpenClaw 实例：

- 当前实例指示器（显示名称 + 状态色标）
- 实例下拉选择列表（排除已终止实例）
- 快速切换实例，切换后自动重连 Gateway
- 自动刷新实例列表（10s 轮询）

**实现组件与模块**：

| 组件/模块 | 路径 | 功能 |
|-----------|------|------|
| InstanceSwitcher | `web/src/components/chat/InstanceSwitcher.tsx` | 实例切换下拉组件，状态可视化 |
| instanceStore | `web/src/stores/instanceStore.ts` | 实例状态管理（Zustand + persist 持久化） |
| useInstance | `web/src/hooks/useInstance.ts` | 实例管理 hook，切换实例 + 自动连接 |
| instance-ws-proxy | `server/src/services/instance-ws-proxy.ts` | WebSocket 代理服务 |
| instance-proxy | `server/src/middleware/instance-proxy.ts` | HTTP 代理中间件 |

**连接机制**（WebSocket + HTTP）：
- **开发环境**：Vite 代理 `/_instance/{port}/ws` → Docker 容器 Gateway
- **生产环境**：Nginx 反向代理 `/{baseUrl}/_instance/{port}/ws` → Docker 容器 Gateway
- 切换实例时自动断开旧连接、建立新 Gateway 连接、创建新会话

> 详细内容参见 [R02-Phase3-3-Implementation.md](./R02-Phase3-3-Implementation.md)

#### 任务 3.4: 状态监控展示 ✅ 已完成

**完成日期**：2026-03-28（全部完成）

增强实例状态展示，包括实时状态更新、容器资源监控、容器日志查看和错误详情展示：

##### 已完成：实时状态更新

- **左侧状态色条**：卡片左边框颜色根据状态动态变化（running=绿 / creating=蓝 / error=红 / stopped=灰）
- **状态变化闪烁**：检测到状态变化时，卡片出现 2 秒 `ring-2` 高亮提示
- **状态图标区分**：creating 显示旋转 Loader，error 显示警告三角，running 显示品牌色图标
- 所有状态相关元素添加 `transition-colors duration-300` 平滑过渡

##### 已完成：容器资源使用监控

- **后端**：`docker-manager.ts` 新增 `getContainerStats()` 方法，调用 Docker Engine `container.stats({ stream: false })` API，计算 CPU%、内存用量/限制、网络 I/O、块 I/O、PID 数
- **后端**：`instance-manager.ts` 新增 `getInstanceStats()` 封装方法
- **后端**：`GET /api/instances/:id/stats` 端点，返回容器资源统计数据
- **前端**：`ResourceMonitor.tsx` 新组件，CPU 和内存进度条，颜色自动分级（<60% 绿 / <80% 橙 / >=80% 红），700ms 平滑动画
- **前端**：running 状态的 `InstanceCard` 自动展示 `ResourceMonitor` 面板
- **前端**：`InstanceManagerPage` 每 5 秒并行请求所有 running 实例的 stats

##### 已完成：容器日志查看

- **后端**：`GET /api/instances/:id/logs?tail=100` 端点，支持 1-2000 行日志获取，调用 `docker-manager.getContainerLogs()` 获取 Docker 容器日志
- **前端**：`LogViewer.tsx` 新组件，深色终端风格日志弹窗，支持行号显示、错误/警告高亮、行数选择（50/100/200/500）、手动刷新、5 秒自动刷新、自动滚底
- **前端**：`apiClient.ts` 新增 `getInstanceLogs()` 方法
- **前端**：running/stopped/error 状态的 `InstanceCard` 显示"日志"按钮，点击打开日志弹窗

##### 已完成：错误信息详情展示

- **前端**：error 状态的 `InstanceCard` 自动展示错误详情面板，显示 `instance.metadata.error` 信息
- 红色警告样式，含错误图标和等宽字体展示

**实现组件**：

| 组件 | 路径 | 功能 |
|------|------|------|
| LogViewer | `web/src/components/instance/LogViewer.tsx` | 容器日志查看弹窗，支持行数选择、自动刷新、高亮 |

**验收标准**：

- 用户可以查看所有实例
- 用户可以创建新实例
- 用户可以启动/停止/删除实例
- 用户可以切换当前使用的实例
- 实例状态实时更新显示

---

### Phase 4: 连接集成与测试 ✅ 已完成

**目标**：将实例管理集成到主聊天流程，进行全面测试

**完成日期**：2026-03-30

**测试结果**：36/36 自动化测试全部通过（总耗时 198.8s）

| 阶段 | 脚本 | 测试数 | 通过 | 失败 | 耗时 |
|------|------|--------|------|------|------|
| Step 1 RPC 协议测试 | `gateway-rpc.test.ts` | 10 | **10** | **0** | 51.7s |
| Step 2 会话隔离测试 | `session-isolation.test.ts` | 15 | **15** | **0** | 100.7s |
| Step 3 重连恢复测试 | `reconnect-resilience.test.ts` | 11 | **11** | **0** | 46.4s |
| **合计** | | **36** | **36** | **0** | **198.8s** |

#### 任务 4.1: 实例连接集成 ✅ 已完成

**完成日期**：2026-03-24

已实现完整的实例连接集成基础设施：

| 组件 | 文件 | 功能 |
|------|------|------|
| WebSocket 代理 | `server/src/services/instance-ws-proxy.ts` | WebSocket 连接代理，支持多实例并发 |
| HTTP 代理 | `server/src/middleware/instance-proxy.ts` | HTTP 请求代理，转发到 Docker 容器 Gateway |
| 实例 Hook | `web/src/hooks/useInstance.ts` | 自动连接逻辑，切换时重连 Gateway |
| 实例 Store | `web/src/stores/instanceStore.ts` | 当前实例持久化，实例列表管理 |

**代理架构**（WebSocket + HTTP）：

```
浏览器 → [WS] → Channel Server → instance-ws-proxy → Docker Container (Gateway:18789)
                            ↑
                    /_instance/{port}/ws

浏览器 → [HTTP] → Channel Server → instance-proxy → Docker Container (Gateway:18789)
                            ↑
                    /_instance/{port}/*
```

- 开发环境通过 Vite proxy 转发（`/_instance` 配置 `ws: true`）
- 生产环境通过 Nginx 反向代理转发
- Gateway req 格式消息直接透传，JSON-RPC 2.0 自动转换

#### 任务 4.2: 多实例会话管理 ✅ 已完成

**完成日期**：2026-03-28

实现基于 Gateway JSON-RPC 协议的多实例会话管理，将前端会话系统升级为与 OpenClaw Gateway sessions API 深度集成。

> 详细内容参见 [R02-Phase3-4-Implementation.md](./R02-Phase3-4-Implementation.md) — Phase 4 Task 4.2 章节

**核心实现**：

| 模块 | 实现 | 说明 |
|------|------|------|
| WSClient RPC | `call()`/`notify()`/`onEvent()` | Gateway 帧协议通信（req/res/evt），Promise 请求-响应匹配 |
| GatewaySession 类型 | `gateway-session.ts` | 完整的 Gateway sessions API 类型定义（9 个接口） |
| chatStore 会话集成 | 6 个新 actions | `fetchGatewaySessions`/`createGatewaySession`/`selectGatewaySession`/`deleteGatewaySession`/`subscribeGatewaySessions`/`handleSessionsChanged` |
| SessionList UI | 左侧侧边栏组件 | Gateway/本地双模式，创建/选择/删除会话，两次点击确认 |
| 服务端代理增强 | req 格式透传 | Gateway 原生 req 直接透传，JSON-RPC 2.0 向后兼容转换 |
| 入站元数据清洗 | `stripInboundMetadata()` | 清洗 OpenClaw 注入的 Conversation info/Sender info 元数据 |
| 实例切换修复 | store 解耦 | instanceStore 不再直接操作 chatStore，useInstance 统一管理切换逻辑 |

**验收标准**：

- [x] 每个实例独立的会话列表（实例 A 的会话不会出现在实例 B 中）
- [x] 切换实例后自动加载该实例的历史会话列表
- [x] 选择历史会话后可查看完整消息历史
- [x] 创建/删除会话在 Gateway 端同步生效
- [x] Gateway 会话变化实时推送更新（sessions.subscribe + sessions.changed）

#### 任务 4.3: 错误处理与重试 ✅ 已完成

**完成日期**：2026-03-28

实现健壮的 WebSocket 错误处理和重连机制。

> 详细内容参见 [R02-Phase3-4-Implementation.md](./R02-Phase3-4-Implementation.md) — Phase 4 Task 4.3 章节

**核心实现**：

| 机制 | 实现 | 说明 |
|------|------|------|
| 指数退避重连 | `calculateReconnectDelay()` | 1s → 2s → 4s → 8s → 16s → 30s 封顶，±20% 随机抖动 |
| 网络状态感知 | `online`/`offline` 事件 | 离线暂停重连，上线立即重连并重置计数 |
| 重连状态恢复 | `onReconnect()` 回调 | 重连后自动重新订阅和刷新会话列表 |
| 永久错误跳过 | close code 1008/1003 | 认证失败和策略违规不再触发无意义重连 |
| 无效操作避免 | 实例存在性检查 | 无实例时跳过健康检查和状态轮询 |

**参数配置**：

| 参数 | 值 | 说明 |
|------|-----|------|
| `baseDelay` | 1000ms | 初始重连延迟 |
| `maxDelay` | 30000ms | 最大重连延迟 |
| `maxReconnectAttempts` | 10 | 最大重连次数 |

**验收标准**：

- [x] WebSocket 断开后以指数退避方式重连（1s → 2s → 4s → 8s → 16s → 30s 封顶）
- [x] 网络断开时暂停重连，网络恢复后立即重连
- [x] 重连成功后自动恢复会话订阅和会话列表
- [x] 永久错误（1008/1003）不触发重连

#### 任务 4.4: 集成测试 ✅ 已完成

**完成日期**：2026-03-30

编写自动化集成测试，验证 Phase 4 的完整功能：

**4.4.1 WebSocket JSON-RPC 协议测试**（`gateway-rpc.test.ts`，10 项）
- 验证服务器健康检查和容器创建/启动
- 验证通过代理连接 Gateway WebSocket
- 验证 `sessions.list`/`sessions.create`/`sessions.get`/`sessions.delete` API
- 验证 `sessions.send` 发送消息并收到流式响应

**4.4.2 多实例会话隔离测试**（`session-isolation.test.ts`，15 项）
- 创建两个实例，分别创建会话
- 验证实例 A 的会话不出现在实例 B 中
- 验证消息在实例间完全隔离
- 验证删除实例后其会话不影响其他实例

**4.4.3 错误处理与重连测试**（`reconnect-resilience.test.ts`，11 项）
- 模拟 WebSocket 断开，验证指数退避重连
- 模拟网络断开/恢复，验证状态恢复
- 验证重连成功后会话列表自动刷新

> 详细内容参见 [R02-Phase4-TestGuide.md](./R02-Phase4-TestGuide.md) | [R02-Phase4-TestReport.md](./R02-Phase4-TestReport.md)

---

### Phase 5: 生产环境优化

**目标**：优化生产环境部署和运维

#### 任务 5.1: 资源配置优化

优化资源使用：

- 默认资源限制调优
- 资源配额管理

#### 任务 5.2: 安全加固

增强安全性：

- 实例间网络隔离
- 敏感信息加密存储
- 访问控制列表
- 审计日志

#### 任务 5.3: 监控与告警

运维监控：

- 实例运行状态监控
- 资源使用告警
- 操作日志记录
- 健康检查端点

#### 任务 5.4: 部署文档

完善文档：

- 部署配置说明
- 运维手册
- 故障排查指南

**验收标准**：

- 生产环境稳定运行
- 安全策略到位
- 监控告警正常
- 文档完整

---

## 技术选型

| 组件 | 技术选型 | 说明 |
|------|----------|------|
| Docker SDK | dockerode | Node.js Docker API 客户端 |
| 状态存储 | JSON 文件 | 开发/测试环境持久化存储（`server/data/instances/`），生产环境计划 MySQL |
| 前端状态管理 | Zustand + persist | 实例列表状态、过滤状态、创建进度跟踪、当前实例持久化 |
| 数据获取 | fetch + RESTful API | 与后端 `/api/instances` 端点通信（`apiClient.ts`） |
| 实例代理 | WebSocket + HTTP 代理 | `instance-ws-proxy.ts`（WS）+ `instance-proxy.ts`（HTTP） |
| 会话协议 | Gateway 帧协议 + JSON-RPC 2.0 | req/res/evt 帧格式，Promise 请求-响应匹配 |
| 健康检查 | node fetch | 容器内使用 `node -e "fetch(...)"` 替代 curl（容器内无 curl） |
| UI 组件 | 自定义组件 | InstanceCard、CreateInstanceDialog、ConfirmDialog、InstanceSwitcher、SessionList、ResourceMonitor |
| 自动刷新 | setInterval | 10秒轮询实例列表，5秒轮询容器资源统计 |
| 前端路由 | react-router-dom v6 | `/` → ChatPage（默认），`/instances` → InstanceManagerPage |
| 前端构建 | Vite 5 + React 18 + TypeScript + Tailwind CSS 4 | 单页应用，支持嵌入模式 |
| 后端框架 | Express 4 + TypeScript | RESTful API + WebSocket 双协议 |

## 持久化机制总览

| 部署模式 | 持久化方式 | 数据内容 |
|----------|------------|----------|
| Docker 主机 | 宿主机目录挂载 | 配置文件 + 工作区数据 |

### 持久化数据内容

- **配置文件**：`openclaw.json`、`.env` 等
- **工作区数据**：
  - 对话历史（memory/history）
  - 向量存储（memory/vectors）
  - 工具配置（tools/）
  - 用户上传文件

### 实例生命周期与数据关系

| 操作 | 数据处理 |
|------|---------|
| 创建实例 | 创建数据目录 |
| 启动实例 | 挂载卷到容器 |
| 停止实例 | 数据保留 |
| 删除实例 | 可选删除数据（`?removeData=true`） |

---

## 实施顺序建议

1. ~~**Phase 0**：镜像构建~~ ✅ 已完成
2. ~~**Phase 1**：基础设施搭建~~ ✅ 已完成
3. ~~**Phase 2**：Docker 集成~~ ✅ 已完成
4. **Phase 3**：前端实例管理界面 ✅ 全部完成
5. ~~**Phase 4**：连接集成与测试~~ ✅ 全部完成（36/36 测试通过）
6. **Phase 5**：生产环境优化 ⏳ 待开始

---

## 风险与挑战

1. **资源配额**：多实例场景下宿主机资源不足，需要合理的配额管理
2. **数据安全**：实例间数据隔离，防止越权访问
3. **前端状态同步**：容器状态变更后前端需实时响应

## 经验教训

### Phase 0-2 开发过程中

| 问题 | 原因 | 解决方案 |
|------|------|---------|
| 容器内权限错误 | 容器以 `node` 用户运行，无权写入 `/root` | 挂载点改为 `/home/node/.openclaw` |
| Gateway 网络不可达 | 默认绑定 127.0.0.1 | `--bind lan` + `dangerouslyAllowHostHeaderOriginFallback: true` |
| 端口冲突 | 默认从 18789 分配 | 起始端口改为 18800 |
| 容器 OOM | 2Gi 内存不足 | 默认内存改为 4Gi |
| 健康检查失败 | 容器内无 curl | 改用 `node -e "fetch(...)"` |
| 删除未清理数据 | DELETE 路由未传递参数 | `?removeData=true` 参数控制 |
| 配置模板解析失败 | `${VAR}` 非 JSON5 合法语法 | 写入前用正则替换为实际值 |

### Phase 3 前端开发过程中

| 问题 | 原因 | 解决方案 |
|------|------|---------|
| 创建实例等待时间过长 | 容器启动需要 60-120s，用户无反馈 | 弹窗立即关闭 + 页面进度提示条，3秒后自动消失 |
| 删除确认体验不佳 | 原生 `window.confirm` 样式不统一 | 自定义 ConfirmDialog 组件，支持 danger/warning/default 变体 |
| 实例状态不同步 | 容器状态变更后前端未及时更新 | 10秒自动轮询 + 手动刷新按钮 + 创建状态本地跟踪 |
| 样式不一致 | 圆角值在不同组件中不统一 | 移除所有圆角样式（rounded-full/rounded-lg/rounded-2xl），保持扁平化设计 |
| dockerode stats 类型缺失 | `container.stats({ stream: false })` 返回 Promise 但 TS 类型定义为 void | 使用 `as unknown as Promise<any>` 双重断言，直接 await 获取 JSON 数据 |
| stats API 请求挂起 | 之前错误地将 Promise 当 stream 处理（`.on('data')`），导致永不 resolve | 改为 `await container.stats(...)` 直接解析 |

### Phase 3-4 代理集成过程中

| 问题 | 原因 | 解决方案 |
|------|------|---------|
| WebSocket 连接失败 | 切换实例后旧 WS 连接未断开 | `useInstance` hook 切换时先断开旧连接再建立新连接 |
| 跨实例会话混淆 | 切换实例后聊天消息未隔离 | 切换实例时清空聊天历史，创建新会话 |
| HTTP 代理复杂度高 | HTTP 代理需处理多种请求类型、错误重传 | 决定仅支持 WebSocket 通信，移除 HTTP 代理 |
| 实例切换时会话重复创建 | `useInstance` 和 `instanceStore` 的 `switchInstance()` 都调用 `clearMessages()` + `createSession()` | `instanceStore` 移除 chatStore 操作，由 `useInstance` 统一管理 |
| 无实例时无效轮询 | 30s 状态刷新和 10s 实例列表刷新无实例存在性检查 | 添加实例存在性判断，无实例时跳过轮询 |
| 启动时 Gateway 连接失败 | `chatWs.ts` 在启动时自动连接外部 Gateway，但无实例时不存在 | 移除自动连接，仅通过实例容器代理连接 |
| 认证失败无限重连 | WebSocket close code 1008（认证失败）仍触发 scheduleReconnect | 1008/1003 永久错误跳过重连 |
| Gateway 消息含入站元数据 | OpenClaw 注入 Conversation info/Sender info 等元数据到 user 消息 | 实现 `stripInboundMetadata()` 清洗函数 |
| 固定间隔重连效率低 | 3 秒固定间隔重连，无法应对网络波动 | 改为指数退避 + 随机抖动（1s → 30s） |
| 系统会话污染 UI | heartbeat/cron 会话出现在 SessionList 中，导致 UI 混乱 | 前后端双重过滤：后端 `emitSessionsChanged` 抑制事件 + `listSessionsFromStore` 过滤列表；前端 `fetchGatewaySessions` + `handleSessionsChanged` + `SessionList` 三层过滤 |
| 连续同角色消息重复头 | Gateway 返回多条相同 role 的消息，UI 显示重复角色标签 | `chatStore.selectGatewaySession` 和 `MessageList` 合并连续同 role 消息 |
| 并发加载同一会话 | 快速切换会话时可能触发多次 `selectGatewaySession` 重复加载 | 新增 `_selectGatewaySessionInflight` 防并发守卫 |
