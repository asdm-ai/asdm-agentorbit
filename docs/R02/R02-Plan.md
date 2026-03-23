# ASDM OpenClaw Channel Docker 容器化部署方案

## 项目概述

本文档规划 ASDM OpenClaw Channel 与 Docker 的集成方案，实现以下目标：

1. **Docker 主机模式**：在 Docker 主机上创建容器，部署 OpenClaw 实例并连接到当前会话
2. **多实例管理**：支持用户创建多个实例并在实例间切换

---

## 整体架构

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              用户浏览器                                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    React Frontend                                     │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │   │
│  │  │ Chat View    │  │ Instance    │  │ Settings    │              │   │
│  │  │ 对话界面     │  │ Manager     │  │ 设置页面   │              │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Node.js Express Backend                                  │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      API Gateway Layer                               │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │   │
│  │  │ /api/instances│  │ /api/chat    │  │ /api/config │              │   │
│  │  │ 实例管理     │  │ 对话接口     │  │ 配置管理   │              │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                 Container Orchestration Layer                       │   │
│  │  ┌──────────────────┐  ┌──────────────────┐                        │   │
│  │  │ DockerManager    │  │ K8sManager (R03) │                        │   │
│  │  │ (Docker API)     │  │ (K8s API)        │                        │   │
│  │  └──────────────────┘  └──────────────────┘                        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────┐
│   Docker Host           │
│ ┌─────────────────────┐ │
│ │ Container 1        │ │
│ │ OpenClaw Gateway   │ │
│ │ Port: 18800         │ │
│ └─────────────────────┘ │
│ ┌─────────────────────┐ │
│ │ Container 2        │ │
│ │ OpenClaw Gateway   │ │
│ │ Port: 18801         │ │
│ └─────────────────────┘ │
└─────────────────────────┘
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
| | 任务 1.3: 实例存储层实现 | ✅ 已完成 | JSON 文件存储（`server/data/instances.json`） |
| **Phase 2** | **Docker 集成** | ✅ 已完成 | [测试指南](./R02-Phase2-TestGuide.md) [测试报告](./R02-Phase2-TestReport.md) |
| | 任务 2.1: Docker 客户端封装 | ✅ 已完成 | docker-manager.ts（dockerode） |
| | 任务 2.2: 实例生命周期管理 | ✅ 已完成 | 创建/启动/停止/删除，健康检查 120s |
| | 任务 2.3: 持久化机制 | ✅ 已完成 | 数据目录挂载，removeData 参数控制 |
| | 任务 2.4: 连接与资源配置 | ✅ 已完成 | 环境变量，2 CPU/4Gi 内存，node fetch 健康检查 |
| | 任务 2.5: Gateway 集成测试 | ✅ 已完成 | WebSocket 端到端通信验证（31/31 通过） |
| **Phase 3** | **前端实例管理界面** | 🚧 进行中 | |
| | 任务 3.1: 实例管理页面 | ✅ 已完成 | [实施文档](./R02-Phase3-1-Implementation.md) |
| | 任务 3.2: 一键创建实例 | ✅ 已完成 | 基于模板 + .env 默认值一键创建 |
| | 任务 3.3: 实例切换功能 | ✅ 已完成 | [实施文档](./R02-Phase3-3-Implementation.md) |
| | 任务 3.4: 状态监控展示 | ⏳ 待开始 | |
| **Phase 4** | **连接集成与测试** | ⏳ 待开始 | |
| | 任务 4.1: 实例连接集成 | ⏳ 待开始 | |
| | 任务 4.2: 多实例会话管理 | ⏳ 待开始 | |
| | 任务 4.3: 错误处理与重试 | ⏳ 待开始 | |
| | 任务 4.4: 集成测试 | ⏳ 待开始 | |
| **Phase 5** | **生产环境优化** | ⏳ 待开始 | |
| | 任务 5.1: 资源配置优化 | ⏳ 待开始 | |
| | 任务 5.2: 安全加固 | ⏳ 待开始 | |
| | 任务 5.3: 监控与告警 | ⏳ 待开始 | |
| | 任务 5.4: 部署文档 | ⏳ 待开始 | |

**状态说明：** ✅ 已完成 | ⏳ 待开始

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
| 1.3 实例存储层实现 | JSON 文件存储（`server/data/instances.json`），端口从 18800 开始自动分配 | ✅ |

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

### Phase 3: 前端实例管理界面 🚧 进行中

**目标**：提供用户友好的实例管理 UI

**当前状态**：任务 3.1、3.2 和 3.3 已完成，3.4 待开始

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

#### 任务 3.3: 实例切换功能

在聊天界面添加实例切换器：

- 当前实例指示器
- 实例下拉选择列表
- 快速切换实例
- 切换后自动重连

#### 任务 3.4: 状态监控展示

增强实例状态展示：

- 实时状态更新
- 容器资源使用情况
- 最近操作日志
- 错误信息展示

**验收标准**：

- 用户可以查看所有实例
- 用户可以创建新实例
- 用户可以启动/停止/删除实例
- 用户可以切换当前使用的实例
- 实例状态实时更新显示

---

### Phase 4: 连接集成与测试

**目标**：将实例管理集成到主聊天流程，进行全面测试

#### 任务 4.1: 实例连接集成

修改现有聊天流程：

- 用户连接时自动选择默认实例
- 支持动态切换实例
- 切换实例时重新建立 Gateway 连接
- 处理实例不可用情况

#### 任务 4.2: 多实例会话管理

支持多实例会话：

- 每个实例独立的会话列表
- 实例间的会话隔离
- 会话历史保留（实例重启后）

#### 任务 4.3: 错误处理与重试

完善错误处理：

- 容器创建失败处理
- 网络连接失败重试
- 实例超时自动清理
- 资源不足提示

#### 任务 4.4: 集成测试

全面测试：

- Docker 部署流程测试
- 多实例并发测试
- 实例切换测试
- 异常情况测试

**验收标准**：

- 新用户连接自动创建实例
- 实例切换后聊天功能正常
- 多实例并发使用稳定
- 错误情况处理正确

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
| 状态存储 | JSON 文件 | 开发/测试环境持久化存储（`server/data/instances.json`），生产环境计划 MySQL |
| 前端状态管理 | React Hooks (useState/useEffect) | 实例列表状态、过滤状态、创建进度跟踪 |
| 数据获取 | axios + RESTful API | 与后端 `/api/instances` 端点通信 |
| 健康检查 | node fetch | 容器内使用 `node -e "fetch(...)"` 替代 curl（容器内无 curl） |
| UI 组件 | 自定义组件 | InstanceCard、CreateInstanceDialog、ConfirmDialog |
| 自动刷新 | setInterval | 10秒轮询实例列表状态 |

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
4. ~~**Phase 3**：前端实例管理界面~~ 🚧 任务 3.1/3.2 已完成，3.3/3.4 待开始
5. **Phase 4 → Phase 5**：按顺序进行，连接集成 → 生产优化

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
