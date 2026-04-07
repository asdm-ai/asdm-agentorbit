# AgentOrbit 产品开发总规划

> 最后更新：2026-04-05

---

## 一、产品概述

### 1.1 产品定位

AgentOrbit 是一个**通用 AI Agent 管理与交互平台**，基于 [Agent Client Protocol (ACP)](https://agentclientprotocol.com) 开放标准，为用户提供多 Agent 实例的统一 Web 管理界面和容器编排能力。用户可以通过浏览器创建、管理和使用多个独立的 AI Agent 实例，不局限于特定的 Agent 引擎产品，兼容所有实现了 ACP 协议的 Agent 镜像。

AgentOrbit 以 [OpenClaw](https://github.com/openclaw/openclaw) 作为默认 Agent 引擎，同时支持 Codex CLI (OpenAI)、Claude Code (Anthropic)、Gemini CLI (Google)、Kimi CLI 等所有 ACP 生态中的 Agent 产品，以及用户自行打包的 ACP 兼容容器镜像。

### 1.2 市场价值

| 价值维度 | 说明 |
|----------|------|
| **降低使用门槛** | 用户无需在本地安装任何 Agent 引擎，通过浏览器即可使用完整功能 |
| **多实例隔离** | 每个实例独立运行、独立配置、独立会话，满足不同场景需求 |
| **多 Agent 生态兼容** | 基于 ACP 开放协议，不绑定单一 Agent 产品，支持 ACP Registry 中 30+ 已注册 Agent |
| **容器化部署** | 基于 Docker/Kubernetes 的标准化部署，一键创建、弹性管理 |
| **统一交互界面** | 提供 Web 聊天界面，支持流式响应、工具调用、多模型切换 |
| **可扩展架构** | 支持从单机 Docker 到集群 Kubernetes 的平滑演进 |
| **综合开发工作台**（规划中）| WebIDE + 文件管理 + 多 Agent 协作，在浏览器中完成人+Agent 全流程软件开发 |
| **多 Agent 编排能力**（规划中）| Agent 组队、群聊、任务编排(DAG)、审批流，构建人机混合开发团队 |

### 1.3 主要功能

1. **AI 对话交互** — 实时流式聊天，支持多模型切换、工具调用展示、附件上传
2. **会话管理** — 创建/切换/删除会话，会话历史查看，实例级会话隔离
3. **多实例管理** — 创建/启停/删除实例，实时状态监控，资源用量可视化
4. **容器编排** — 支持 Docker 主机模式和 Kubernetes 集群模式两种部署方式
5. **配置管理** — API 配置、模型配置、UI 配置、功能开关，持久化存储
6. **代理通信** — WebSocket + HTTP 双模代理，支持 Gateway JSON-RPC 协议
7. **多 Agent 镜像支持** — 创建实例时可选任意 ACP 兼容 Docker 镜像，内置预设镜像列表 + 自定义镜像输入
8. **WebIDE（规划中）** — 在线代码编辑器（Monaco Editor）、Terminal 集成、Git 操作集成、AI 辅助编码
9. **文件管理系统（规划中）** — 文件树浏览器、文件 CRUD/预览/搜索/版本对比、拖拽上传下载
10. **多 Agent 调度系统（规划中）** — Agent 组队（角色/技能映射）、群聊模式（@提及/消息路由）、任务编排（DAG 拆分/并行串行）、协作机制（审批流/权限分级）

### 1.4 用户画像

| 用户类型 | 典型场景 | 核心需求 |
|----------|----------|----------|
| **个人开发者** | 日常使用 AI 助手辅助编程、写作、代码审查 | 快速创建实例、流畅的聊天体验、WebIDE 快速编辑 |
| **团队/组织** | 多人共享 AI 能力，按角色隔离，多 Agent 协作开发 | 多实例管理、Agent 组队、群聊协作、文件共享、会话隔离 |
| **平台运营者** | 为用户提供 AI 服务 | Kubernetes 弹性部署、统一管理、可观测性、成本计量 |
| **AI 研究者** | 测试不同 Agent 产品和模型配置、多 Agent 编排实验 | 多 Agent 镜像切换、灵活配置管理、任务编排(DAG) |

---

## 二、产品架构

### 2.1 应用架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                         用户浏览器                                    │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                  React Frontend (Vite)                        │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │  │
│  │  │ Chat View    │  │ Instance     │  │ Settings     │        │  │
│  │  │ 对话界面     │  │ Manager      │  │ 设置页面     │        │  │
│  │  │ + Switcher   │  │ 实例管理     │  │ 配置管理     │        │  │
│  │  │ + SessionList│  │ + 资源监控   │  │              │        │  │
│  │  └──────────────┘  └──────────────┘  └──────────────┘        │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐ │  │
│  │  │ WebIDE       │  │ File Manager  │  │ Multi-Agent Orchestr.│ │  │
│  │  │ 在线代码编辑  │  │ 文件管理系统   │  │ 多Agent调度系统      │ │  │
│  │  │ (Monaco)     │  │ (规划中)      │  │ 组队·群聊·编排(规划中)│ │  │
│  │  │ + Terminal   │  │              │  │                      │ │  │
│  │  │ (规划中)      │  │              │  │                      │ │  │
│  │  └──────────────┘  └──────────────┘  └──────────────────────┘ │  │
│  │  ┌────────────────────────────────────────────────────────┐  │  │
│  │  │         状态管理 (Zustand + Persist)                   │  │  │
│  │  │    chatStore · instanceStore · settingsStore           │  │  │
│  │  └────────────────────────────────────────────────────────┘  │  │
│  │  ┌────────────────────────────────────────────────────────┐  │  │
│  │  │         通信层 (WSClient + ApiClient)                   │  │  │
│  │  │    WebSocket 实时通信 · HTTP REST API 调用              │  │  │
│  │  └────────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              │  HTTP/WebSocket
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                  Node.js Express Backend                             │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                   API Gateway Layer                           │  │
│  │  /api/instances  ·  /api/chat  ·  /api/config  ·  /api/auth │  │
│  └───────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │               Instance Proxy Layer                           │  │
│  │    instance-ws-proxy (WebSocket) · instance-proxy (HTTP)     │  │
│  │         协议无关的透明转发层，兼容任意 ACP Agent              │  │
│  └───────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │            Container Orchestration Layer                      │  │
│  │     DockerManager (dockerode) · K8sManager (@k8s/client)     │  │
│  └───────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                  Storage Layer                                │  │
│  │       instance-storage (JSON 文件持久化)                      │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 系统架构

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              用户浏览器                                       │
│                    React SPA (Port 5173 / Nginx:80)                          │
└──────────────────┬──────────────────────────────────────────────────────────┘
                   │
                   ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                          AgentOrbit Server                                   │
│                     Node.js Express (Port 3001)                              │
│                                                                              │
│  ┌─────────────────┐  ┌──────────────────┐  ┌────────────────────────────┐  │
│  │ REST API        │  │ WebSocket Server │  │ Instance Proxy             │  │
│  │ /api/instances  │  │ /ws              │  │ ┌──────────────────────┐  │  │
│  │ /api/chat       │  │ 聊天实时通信     │  │ │ instance-ws-proxy    │  │  │
│  │ /api/config     │  │ 心跳/事件推送    │  │ │ (WebSocket → Agent)  │  │  │
│  │ /api/auth       │  │                  │  │ └──────────────────────┘  │  │
│  │ /api/upload     │  │                  │  │ ┌──────────────────────┐  │  │
│  │ /health         │  │                  │  │ │ instance-proxy       │  │  │
│  └─────────────────┘  └──────────────────┘  │ │ (HTTP → Agent)       │  │  │
│                                                └──────────────────────┘  │  │
│  ┌───────────────────────────────────────────────────────────────────────┐ │
│  │                    Container Orchestration                            │ │
│  │  ┌──────────────────┐          ┌──────────────────────────────┐       │ │
│  │  │ DockerManager    │          │ K8sManager                    │       │ │
│  │  │ dockerode        │          │ @kubernetes/client-node       │       │ │
│  │  │ Docker Engine API│          │ K8s API Server Proxy          │       │ │
│  │  └───────┬──────────┘          └──────────┬───────────────────┘       │ │
│  └──────────┼────────────────────────────────┼───────────────────────────┘ │
└─────────────┼────────────────────────────────┼─────────────────────────────┘
              │                                │
              ▼                                ▼
┌─────────────────────────┐    ┌─────────────────────────────────────────────┐
│    Docker Host          │    │         Kubernetes Cluster                   │
│  ┌───────────────────┐  │    │  ┌─────────────────────────────────────┐   │
│  │ Container 1       │  │    │  │ Namespace: agentorbit                │   │
│  │ OpenClaw Gateway  │  │    │  │ ┌───────┐ ┌───────┐ ┌───────┐       │   │
│  │ :18800            │  │    │  │ │Pod 1  │ │Pod 2  │ │Pod N  │       │   │
│  └───────────────────┘  │    │  │ │Agent  │ │Agent  │ │Agent  │       │   │
│  ┌───────────────────┐  │    │  │ │:port  │ │:port  │ │:port  │       │   │
│  │ Container 2       │  │    │  │ └───┬───┘ └───┬───┘ └───┬───┘       │   │
│  │ Codex CLI (ACP)   │  │    │  │     │ SVC     │ SVC     │ SVC       │   │
│  │ :18801            │  │    │  │     │ PVC     │ PVC     │ PVC       │   │
│  └───────────────────┘  │    │  │     └─────────┴─────────┘           │   │
│  ┌───────────────────┐  │    │  │                                     │   │
│  │ Container 3       │  │    │  │  K8s API Server Proxy 通信          │   │
│  │ Claude Code (ACP) │  │    │  └─────────────────────────────────────┘   │
│  │ :18802            │  │    └─────────────────────────────────────────────┘
│  └───────────────────┘  │
│  ┌───────────────────┐  │
│  │ Custom Agent (ACP)│  │
│  │ :18803            │  │
│  └───────────────────┘  │
│  宿主机目录挂载          │
└─────────────────────────┘
```

### 2.3 技术栈

| 层级 | 技术 | 版本 | 说明 |
|------|------|------|------|
| **前端** | React | 18.x | UI 框架 |
| | TypeScript | 5.x | 类型安全 |
| | Vite | 5.x | 构建工具 |
| | TailwindCSS | 4.x | 样式框架 |
| | Zustand | 4.x | 状态管理 |
| | TanStack Query | 5.x | 数据请求缓存 |
| | React Router | 6.x | 路由管理 |
| **后端** | Node.js | 22.x | 运行时 |
| | Express | 4.x | Web 框架 |
| | TypeScript | 5.x | 类型安全 |
| | dockerode | latest | Docker Engine API 客户端 |
| | @kubernetes/client-node | 0.20+ | Kubernetes API 客户端 |
| | ws | 8.x | WebSocket 服务端 |
| | Zod | 3.x | 参数校验 |
| **协议标准** | ACP | — | [Agent Client Protocol](https://agentclientprotocol.com) (Zed/JetBrains) |
| **基础设施** | Docker | — | 容器运行时 |
| | Kubernetes | 1.22+ | 容器编排 |
| | Azure ACR | — | 镜像仓库 |
| | Azure AKS | — | 托管 K8s 集群 |

---

## 三、多 Agent 支持（ACP 集成）

### 3.0 概述

AgentOrbit 基于 [Agent Client Protocol (ACP)](https://agentclientprotocol.com) 实现多 Agent 支持。ACP 是由 Zed Industries 和 JetBrains 发起的开放标准协议，定义了客户端（IDE/浏览器）与 AI Agent 之间的标准化通信接口。当前 ACP Registry 已有 30+ 注册 Agent，包括 OpenAI Codex CLI、Anthropic Claude Code、Google Gemini CLI 等。

### 3.0.1 架构原理

```
核心思路：AgentOrbit 的代理层是协议无关的透明转发层，不绑定任何特定 Agent 引擎。

创建实例时的变化：
  之前：固定使用 OpenClaw 镜像
  之后：用户可选择任意 ACP 兼容 Docker 镜像

                              创建实例
                                 │
                    ┌────────────┼────────────┐
                    ▼            ▼            ▼
              ┌──────────┐ ┌──────────┐ ┌──────────┐
              │ OpenClaw │ │ Codex CLI│ │ Custom   │
              │ (默认)   │ │ (OpenAI) │ │ Agent    │
              │          │ │          │ │ (用户打包)│
              └────┬─────┘ └────┬─────┘ └────┬─────┘
                   │            │            │
                   └────────────┼────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │  AgentOrbit 后端       │
                    │  instance-proxy 透明   │
                    │  转发到容器暴露端口     │
                    └───────────────────────┘
```

**为什么不需要 ACP Streamable HTTP 标准？**

ACP 的 Streamable HTTP 远程传输协议仍在草案阶段，主要解决"IDE 直连远端 Agent"的场景。而 AgentOrbit 本身就是中间层：

- **Frontend → Backend**：走 AgentOrbit 自己的 WebSocket/HTTP，与 ACP 无关
- **Backend → Container**：通过 instance-proxy 直接转发到容器暴露端口（Docker 端口映射 或 K8s API Server Proxy），在 AgentOrbit 的网络控制域内

因此 ACP 的远程传输标准化问题不影响本架构。容器只需暴露一个端口并提供 ACP 兼容的 JSON-RPC 接口即可。

### 3.0.2 ACP 兼容容器镜像要求

一个 ACP 兼容的 Docker 镜像需要满足：

| 要求 | 说明 |
|------|------|
| **暴露端口** | 监听 HTTP 或 WebSocket 端口（如 `:3000`） |
| **初始化接口** | 实现 ACP `initialize` 方法（能力广告） |
| **会话管理** | 实现 ACP `session/new` 方法 |
| **消息接口** | 实现 ACP `prompt` 方法（接收用户消息） |
| **流式响应** | 支持事件推送（`assistant.text.delta` 等） |
| **健康检查** | 提供 `/healthz` 端点用于容器健康检查 |

### 3.0.3 预设 Agent 镜像列表

| 镜像 | 提供方 | ACP 支持 | Registry | 传输模式 | 说明 |
|------|--------|----------|----------|----------|------|
| `openclaw:latest` | OpenClaw | ✅ 原生（双向） | — | stdio + WebSocket | 默认引擎，同时支持 ACP Server 和 ACP Client |
| `claude-code:latest` | Anthropic | ✅ 原生 | `claude-agent` v0.25.0 | stdio | 高级推理、代码审查、调试 |
| `github-copilot:latest` | GitHub | ✅ 原生（Preview） | `github-copilot` v1.0.18 | stdio + TCP | 支持 TCP 模式，适合容器化部署 |
| `codex-cli:latest` | OpenAI (社区适配) | ✅ 社区适配 | `codex-cli` v0.11.1 | stdio | 通过 codex-acp 适配器（Rust），非 OpenAI 官方 |
| `codebuddy:latest` | 腾讯云 | ✅ 原生 | `codebuddy-code` v2.77.1 | stdio | 文件/终端代理、命令推送 |
| `qoder-cli:latest` | Qoder | ✅ 原生 | `qoder-cli` v0.1.38 | stdio | 功能最丰富：Subagent、MCP、多模态、Terminal |
| 自定义镜像 | 用户 | ✅ | — | — | 用户自行打包的 ACP 兼容镜像 |

> **调研日期**：2026-04-05。ACP Registry 完整列表：https://agentclientprotocol.com/get-started/registry

### 3.0.4 ACP 生态兼容性调研

> 调研目标：评估主流 AI Coding Agent 产品对 ACP 协议的支持情况，确定 AgentOrbit 多 Agent 支持的优先级。

#### 3.0.4.1 调研结论

| 产品 | ACP 支持 | 角色定位 | 官方/社区 | 可用于 AgentOrbit |
|------|----------|----------|-----------|-------------------|
| **OpenClaw** | ✅ 完整 | ACP Server + Client (双向) | 官方 | ✅ 立即可用 |
| **Claude Code** | ✅ 完整 | ACP Server (stdio) | 官方 | ✅ 立即可用 |
| **GitHub Copilot** | ✅ Preview | ACP Server (stdio + TCP) | 官方 | ✅ 立即可用 |
| **OpenAI Codex CLI** | ✅ 适配 | ACP Server (stdio) | 社区 (cola-io) | ✅ 可用 |
| **Tencent CodeBuddy** | ✅ 完整 | ACP Server (stdio) | 官方 | ✅ 立即可用 |
| **Qoder** | ✅ 完整 | ACP Server (stdio) | 官方 | ✅ 立即可用 |
| **Trae (字节跳动)** | ❌ 不支持 | — | — | ❌ 不可用 |

#### 3.0.4.2 各产品详细支持情况

##### OpenClaw

不仅是 ACP Server（通过 `openclaw acp` 桥接器），还是 ACP Client（通过 `acpx` 运行外部 Agent）。唯一一个双向支持 ACP 的产品。

- ACP 核心方法（`initialize`/`newSession`/`prompt`/`cancel`/`listSessions`）：✅ 已实现
- 流式文本 + 工具调用事件：✅ 已实现
- 运行外部 ACP Agent（Claude Code、Codex、Gemini CLI 等）：✅ 通过 `acpx` 支持
- MCP 服务器 / 客户端文件系统 / 终端：❌ 桥接模式不支持
- 文档：https://docs.openclaw.ai/cli/acp | https://openclaws.io/docs/tools/acp-agents

##### Claude Code (Anthropic)

通过 Zed SDK 适配器原生支持 ACP，所有 ACP 客户端均可使用。

- ACP 核心方法：✅ 完整支持
- 高级推理 + 代码审查 + 调试 + 代码生成：✅
- 流式响应：✅
- 文档：https://zed.dev/acp/agent/claude-code | https://claude.com/product/claude-code

##### GitHub Copilot

自 2026-01-28 起 ACP 支持进入公开预览，支持 stdio 和 TCP 两种传输模式。

- ACP 核心方法：✅ 完整支持
- stdio 模式 (`copilot --acp --stdio`)：✅
- TCP 模式 (`copilot --acp --port 3000`)：✅ 适合容器化部署
- 工具调用权限控制 (`requestPermission`)：✅
- 文档：https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server

##### OpenAI Codex CLI

Codex CLI 本身不原生支持 ACP，通过社区项目 [codex-acp](https://github.com/cola-io/codex-acp)（Rust 实现）提供适配。已在 ACP Registry 正式注册。

- ACP 核心方法：✅
- 会话模式（只读/自动/完全访问）：✅
- 斜杠命令 (`/init`/`/status`/`/compact`/`/review`)：✅
- 文件系统工具 + MCP Server + 多模型：✅
- 注意：非 OpenAI 官方维护，可能存在 API 变更
- 文档：https://github.com/cola-io/codex-acp | https://zed.dev/acp/agent/codex-cli

##### Tencent CodeBuddy

原生支持 ACP，支持文件操作代理和终端操作代理等高级特性。

- ACP 核心方法：✅ 完整支持
- 文件操作代理 (`fs.readTextFile`/`fs.writeTextFile`)：✅
- 终端操作代理 (`terminal`)：✅
- 命令列表推送（自动补全）：✅
- 文档：https://staging-codebuddy.tencent.com/docs/cli/acp

##### Qoder

原生实现 ACP 协议标准，是调研中功能最丰富的 ACP Agent。

- ACP 核心方法：✅ 完整支持
- 内置工具 + Subagent + MCP Server (Stdio/SSE/Streamable HTTP)：✅
- 多模态（图像）+ Terminal + 权限配置 + 上下文压缩：✅
- 文档：https://docs.qoder.com/zh/cli/acp | https://zed.dev/acp/agent/qoder-cli

##### Trae (字节跳动)

**不支持 ACP**。社区于 2025-09-28 提出 Feature Request（[Issue #344](https://github.com/bytedance/trae-agent/issues/344)），截至 2026-04-05 仍处于 Open 状态，无官方回复。

### 3.0.5 传输方式

| 部署模式 | Backend → Container 通信 | 说明 |
|----------|--------------------------|------|
| **Docker** | `localhost:{mappedPort}` | Docker 端口映射，直接转发 |
| **Kubernetes** | K8s API Server Proxy | `proxy:/api/v1/namespaces/ns/pods/{name}/proxy:{port}/`，无需暴露 NodePort |

---

## 四、模块和特性列表

### 4.1 前端应用模块

#### 4.1.1 对话界面 (Chat View)

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 消息列表 | 支持 user/assistant 消息渲染，自动滚动到底部，连续同角色消息合并显示 | ✅ 已完成 |
| 流式消息 | 流式接收 AI 回复，打字动画效果，增量文本渲染 | ✅ 已完成 |
| 消息输入 | 支持回车发送、Shift+Enter 换行、自动调整高度 | ✅ 已完成 |
| 附件上传 | 支持图片/PDF/文档上传，文件大小限制 10MB，图片预览 | ✅ 已完成 |
| 工具调用展示 | 显示 AI 工具调用过程（名称、参数、结果、耗时、状态） | ✅ 已完成 |
| 模型快速切换 | 聊天页面顶部的模型下拉切换器 | ✅ 已完成 |
| 实例切换器 | 运行时动态切换 Agent 实例，状态可视化 | ✅ 已完成 |
| 会话列表侧边栏 | Gateway/本地双模式会话管理，创建/选择/删除会话 | ✅ 已完成 |
| 连接模式切换 | HTTP/WebSocket 双模通信切换 | ✅ 已完成 |
| 连接状态指示 | WebSocket 连接状态、重连进度、在线状态显示 | ✅ 已完成 |

#### 4.1.2 实例管理 (Instance Manager)

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 实例列表展示 | 卡片式布局，状态色条、状态图标区分 | ✅ 已完成 |
| 实例创建 | 一键创建（基于模板 + 默认配置），支持高级设置（CPU/内存/镜像） | ✅ 已完成 |
| 实例启动/停止 | 控制实例生命周期 | ✅ 已完成 |
| 实例删除 | 支持 `removeData` 参数控制是否清除持久化数据 | ✅ 已完成 |
| 状态过滤 | 按状态（running/stopped/creating/error/terminated）和类型（docker/kubernetes）过滤 | ✅ 已完成 |
| 实时统计 | 顶部统计栏显示各状态实例数量 | ✅ 已完成 |
| 自动刷新 | 10 秒轮询实例列表，5 秒轮询运行中实例资源统计 | ✅ 已完成 |
| 资源监控 | CPU/内存使用率进度条，颜色自动分级（<60% 绿/<80% 橙/>=80% 红） | ✅ 已完成 |
| 容器日志查看 | 终端风格日志弹窗，行号、错误/警告高亮、自动滚底、自动刷新 | ✅ 已完成 |
| 错误详情展示 | error 状态实例显示错误信息 | ✅ 已完成 |
| 默认实例管理 | 设置/获取默认实例 | ✅ 已完成 |
| 创建进度提示 | 创建过程中页面进度条（creating → 启动中 → 创建完成） | ✅ 已完成 |
| 多 Agent 镜像选择 | 创建实例时选择 ACP 兼容镜像（预设列表 + 自定义输入） | ⏳ 待实现 |
| 镜像类型标识 | 实例卡片显示使用的 Agent 类型（OpenClaw/Codex/Claude/Gemini/Custom） | ⏳ 待实现 |

#### 4.1.3 配置管理 (Settings)

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| API 配置 | API 基础 URL、Gateway URL、Gateway Token | ✅ 已完成 |
| UI 配置 | 主题（亮色/暗色）、语言、字体大小 | ✅ 已完成 |
| 模型配置 | 默认模型、温度、最大 Token 数、模型列表选择器 | ✅ 已完成 |
| 功能开关 | 流式响应、工具调用、记忆功能 | ✅ 已完成 |
| 配置持久化 | 自动保存到 LocalStorage | ✅ 已完成 |

#### 4.1.4 WebIDE（规划中）

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| Monaco Editor 集成 | VS Code 同款编辑器内核，语法高亮、智能补全、多光标、代码折叠 | ⏳ 规划中 |
| 多标签页编辑 | 同时打开多个文件，支持标签拖拽排序和关闭 | ⏳ 规划中 |
| 分屏布局 | 左右分屏 / 上下分屏，便于对比文件或边看参考边编写 | ⏳ 规划中 |
| Terminal 嵌入 | xterm.js 终端模拟器，与 Agent 共享 Shell 会话 | ⏳ 规划中 |
| Git 集成面板 | Diff 查看、暂存区管理、提交、分支切换、冲突解决 | ⏳ 规划中 |
| AI 行内辅助 | 选中代码行触发 AI 解释/重构/生成，类似 Copilot Inline | ⏳ 规划中 |
| 文件联动刷新 | 编辑保存后 Agent 自动感知变更；Agent 改文件后编辑器自动刷新 | ⏳ 规划中 |

#### 4.1.5 文件管理系统（规划中）

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 文件树浏览器 | VS Code 风格的侧边栏资源管理器，展示实例工作空间目录结构 | ⏳ 规划中 |
| 文件 CRUD | 创建文件/目录、重命名、移动（拖拽）、删除、批量操作 | ⏳ 规划中 |
| 文件预览 | 代码（语法高亮）、图片、Markdown（渲染）、PDF、CSV 等格式 | ⏳ 规划中 |
| 搜索 | 文件名模糊匹配 + ripgrep 全文搜索，支持正则和大小写选项 | ⏳ 规划中 |
| 版本对比 | Git diff 视图，对比 Agent 修改前后变化 | ⏳ 规划中 |
| 上传/下载 | 拖拽上传文件到工作空间，目录打包下载，大文件断点续传 | ⏳ 规划中 |
| IDE 跳转 | 通过 `vscode://` / `jetbrains://` URI scheme 一键跳转到本地 IDE 打开 | ⏳ 规划中 |

#### 4.1.6 多 Agent 调度系统（规划中 — 核心差异化功能）

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| Agent 组队 (Teams) | 创建团队，定义角色（Architect/Dev/QA），映射不同 Agent 引擎，共享上下文 | ⏳ 规划中 |
| 群聊模式 (Group Chat) | 多 Agent 同屏对话界面，@mention 路由，身份标识，状态指示 | ⏳ 规划中 |
| 任务编排 (DAG) | 任务拆分为 DAG 图，并行/串行执行控制，结果聚合，失败处理 | ⏳ 规划中 |
| 审批流 (Approval Gate) | Human-in-the-Loop 关键操作审批，危险动作拦截，超时策略 | ⏳ 规划中 |
| 权限分级 | 观察者/操作者/管理员三级权限体系 | ⏳ 规划中 |
| 执行回放 | 所有 Agent 操作可追溯，支持时间线回放和审计 | ⏳ 规划中 |
| 能力雷达图 | 可视化展示每个 Agent 的能力维度（推理/编码/测试/架构等） | ⏳ 规划中 |

#### 4.1.7 通用组件 (Common)

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 自定义确认弹窗 | ConfirmDialog，支持 danger/warning/default 变体 | ✅ 已完成 |
| 直角样式系统 | 全局扁平化设计，无圆角样式 | ✅ 已完成 |
| 深色模式 | 完整深色模式支持，Tailwind v4 @theme 语法 | ✅ 已完成 |
| 响应式布局 | 小屏幕适配，标签/文字自动隐藏 | ✅ 已完成 |
| 品牌色体系 | brand-50 ~ brand-950，灰度色系，功能色定义 | ✅ 已完成 |

### 4.2 后端服务模块

#### 4.2.1 API 网关层

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 实例管理 API | 10+ RESTful 端点（CRUD、状态过滤、类型过滤、默认实例、资源统计） | ✅ 已完成 |
| 对话 API | HTTP 流式/非流式消息发送、会话 CRUD | ✅ 已完成 |
| 配置 API | 获取/更新配置、模型列表 | ✅ 已完成 |
| 认证 API | 登录/登出/状态查询 | ✅ 已完成 |
| 健康检查 | 服务健康、Agent 连接状态 | ✅ 已完成 |
| 文件上传 | multer 文件处理，静态文件服务 | ✅ 已完成 |
| 测试 API | 工具调用流、流式响应模拟 | ✅ 已完成 |

#### 4.2.2 代理层 (Instance Proxy)

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| WebSocket 代理 | instance-ws-proxy，支持多实例并发连接转发 | ✅ 已完成 |
| HTTP 代理 | instance-proxy，转发请求到容器 Agent | ✅ 已完成 |
| Gateway 协议透传 | req/res/evt 帧格式直接透传，JSON-RPC 2.0 向后兼容 | ✅ 已完成 |
| Docker 实例路由 | 基于 `localhost:{port}` 转发到 Docker 容器 | ✅ 已完成 |
| K8s 实例路由 | 基于 `oc-{instanceId}` 前缀通过 K8s API Server Proxy 转发 | ✅ 已完成 |
| ACP 协议透传 | 透明转发 ACP JSON-RPC 消息，协议无关的代理设计 | ✅ 已完成（架构层面） |

#### 4.2.3 Agent 集成

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| OpenClaw 集成 | WebSocket/HTTP 客户端连接 OpenClaw Gateway，支持自动重连、心跳、事件订阅 | ✅ 已完成 |
| OpenClaw Agent Runner | Agent 执行引擎，支持流式响应、工具调用、会话管理 | ✅ 已完成 |
| OpenClaw Gateway 帧协议 | req/res/evt 通信，Promise 请求-响应匹配 | ✅ 已完成 |
| OpenClaw 工具事件订阅 | 自动注册为工具事件接收者（tool-events capability） | ✅ 已完成 |
| OpenClaw 入站元数据清洗 | 清洗 OpenClaw 注入的 Conversation info/Sender info | ✅ 已完成 |
| 认证系统 | Token/Password/Trusted-Proxy 三种认证模式 | ✅ 已完成 |
| ACP 通用接口适配 | 统一的 Agent 初始化/会话/消息接口，屏蔽不同 Agent 的协议差异 | ⏳ 待实现 |
| Agent 能力探测 | 运行时探测实例 Agent 支持的能力（工具调用、文件操作、模型列表等） | ⏳ 待实现 |

#### 4.2.4 容器编排层

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| Docker 客户端封装 | dockerode，镜像管理、容器生命周期、健康检查、日志获取、资源统计 | ✅ 已完成 |
| Docker 实例生命周期 | 创建/启动/停止/删除，状态自动同步，健康检查 120s | ✅ 已完成 |
| Docker 持久化 | 宿主机目录挂载（config + workspace），removeData 参数控制 | ✅ 已完成 |
| Docker 资源配置 | 2 CPU / 4Gi 内存默认规格，环境变量注入 | ✅ 已完成 |
| Docker 自定义镜像 | 创建实例时使用用户指定的 Docker 镜像 | ⏳ 待实现 |
| K8s 客户端封装 | @kubernetes/client-node，Pod/Service/PVC CRUD、日志、状态查询、metrics-server 统计 | ✅ 已完成 |
| K8s 实例生命周期 | 创建/启动/停止/删除，Pod 状态同步，超时 180s，失败回滚 | ✅ 已完成 |
| K8s 持久化 | PVC（managed-csi），ConfigMap 配置注入，initContainer 权限处理 | ✅ 已完成 |
| K8s 网络通信 | K8s API Server Proxy（WebSocket + HTTP），kubeconfig 认证，TLS 跳过 | ✅ 已完成 |
| 软删除机制 | 删除实例标记 `deleted: true`，支持恢复、永久删除、已删除实例查询 | ✅ 已完成 |

#### 4.2.5 存储层

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 实例持久化存储 | JSON 文件存储（`server/data/instances/`），支持 docker/kubernetes 类型 | ✅ 已完成 |
| 端口自动分配 | 从 18800 开始递增，避免与宿主机 18789 冲突 | ✅ 已完成 |
| 配置模板机制 | `${ENV_VAR}` 占位符替换，支持 openclaw.json 和 openclaw-container.json | ✅ 已完成 |

#### 4.2.6 日志与监控

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| HTTP 请求日志 | 请求 ID、方法、路径、耗时、状态码 | ✅ 已完成 |
| WebSocket 日志 | 连接/断开/消息/错误，客户端 ID 标识 | ✅ 已完成 |
| 日志级别配置 | INFO/WARN/ERROR，环境变量控制，Lazy Loading | ✅ 已完成 |
| 简洁单行格式 | emoji 标识，无过度格式化 | ✅ 已完成 |

### 4.3 基础设施模块

#### 4.3.1 Docker 镜像与部署

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| OpenClaw Docker 镜像 | 多阶段构建，Node.js 24 + pnpm，非 root 用户运行 | ✅ 已完成 |
| 镜像仓库 | Azure ACR (`asdmimages.azurecr.io/openclaw/asdm-openclaw`)，多标签推送 | ✅ 已完成 |
| 容器健康检查 | `/healthz` + `/readyz`，node fetch 实现（容器内无 curl） | ✅ 已完成 |
| 容器资源配置 | 2 CPU / 4Gi 内存，node 用户，unless-stopped 重启策略 | ✅ 已完成 |

#### 4.3.2 Kubernetes 集成

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| K8s 测试集群 | Azure AKS，v1.33.7，2 节点，Southeast Asia | ✅ 环境就绪 |
| Pod 部署清单模板 | 程序化构建（TypeScript）+ YAML 参考，含 ConfigMap + initContainer + 探针 | ✅ 已完成 |
| ClusterIP Service | 仅集群内访问，通过 API Server Proxy 对外暴露 | ✅ 已完成 |
| PVC 持久化 | managed-csi StorageClass，config 1Gi + workspace 10Gi，initContainer 权限处理 | ✅ 已完成 |
| imagePullSecrets | 私有 Registry 镜像拉取权限（regcred Secret） | ✅ 已完成 |

#### 4.3.3 前端工程化

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| Monorepo 架构 | pnpm workspace，前后端统一管理 | ✅ 已完成 |
| TypeScript 严格模式 | 全栈类型安全 | ✅ 已完成 |
| ESLint + Prettier | 代码规范 | ✅ 已完成 |
| Vite 开发服务器 | HMR 热更新，代理配置 | ✅ 已完成 |

### 4.4 测试体系

| 特性 | 说明 | 实现状态 |
|------|------|----------|
| 单元测试 | Jest + TypeScript，覆盖核心服务（Agent Runner、Auth、WebSocket、HTTP 客户端） | ✅ 已完成 |
| Docker 集成测试 | 31/31 自动化测试通过（API 契约 + Docker 深度 + Gateway 集成） | ✅ 已完成 |
| 连接集成测试 | 36/36 测试通过（RPC 协议 10 + 会话隔离 15 + 重连恢复 11） | ✅ 已完成 |
| K8s 单元测试 | mock K8s API，覆盖 K8sManager 各方法 | ⏳ 待实现 |
| K8s 集成测试 | AKS 集群端到端测试，10 步生命周期验证 | ⏳ 待实现 |
| K8s Gateway 通信测试 | WebSocket 端到端通信验证 | ⏳ 待实现 |
| 多 Agent 镜像测试 | 使用不同 ACP 兼容镜像创建实例的端到端测试 | ⏳ 待实现 |

---

## 五、版本规划与进度

### R01: OpenClaw Channel 基础功能 ✅ 已完成

**周期**：第 1-10 周
**完成度**：约 98%

| Phase | 内容 | 完成度 |
|-------|------|--------|
| Phase 1 | 基础架构搭建（Monorepo、TypeScript、构建脚本） | 100% |
| Phase 2 | OpenClaw 集成（WebSocket、HTTP、认证、AgentRunner） | 100% |
| Phase 3 | 核心功能开发（聊天 UI、配置管理、后端 API） | 100% |
| Phase 4 | 功能完善（工具调用、附件上传、多模型、UI 优化） | 100% |
| Phase 5 | 测试与部署（单元测试、CI/CD 待完善） | 10% |

### R02: Docker 容器化部署 ✅ 已完成

**周期**：2026-03-19 ~ 2026-03-30
**完成度**：100%（67/67 自动化测试通过）

| Phase | 内容 | 完成度 |
|-------|------|--------|
| Phase 0 | OpenClaw 镜像构建（ACR 推送、健康检查验证） | 100% |
| Phase 1 | 基础设施搭建（实例数据模型、API 设计、存储层） | 100% |
| Phase 2 | Docker 集成（容器管理、生命周期、持久化、31 测试） | 100% |
| Phase 3 | 前端实例管理界面（管理页面、切换、状态监控） | 100% |
| Phase 4 | 连接集成与测试（代理、会话管理、重连、36 测试） | 100% |

### R03: Kubernetes 集成 🔶 进行中

**计划周期**：待定
**完成度**：Phase 1 100%，Phase 2 0%

| Phase | 内容 | 完成度 |
|-------|------|--------|
| Phase 1 | K8s 客户端与代理层改造（5 个任务 + 软删除增强） | 100% |
| Phase 2 | 集成测试（单元/集成/Gateway 通信） | 0% |

**详细计划**：[R03-Plan.md](../R03/R03-Plan.md)

### R04: 可配置性、可部署性与用户手册 ⏳ 待开始

**计划周期**：待定
**完成度**：0%

**目标**：改进基础设施配置管理、优化部署流程、编写用户手册。

| Phase | 内容 | 完成度 |
|-------|------|--------|
| Phase 1 | **可配置性改进** — Docker 主机和 K8s 集群配置管理界面、API、多基础设施支持 | 0% |
| Phase 2 | **可部署性改进** — Dockerfile/docker-compose 优化、一键部署脚本 | 0% |
| Phase 3 | **用户手册** — 管理员部署手册、用户操作手册、配置参考手册 | 0% |

**详细计划**：[R04-Plan.md](../R04/R04-Plan.md)

---

## 六、关键设计决策

| 决策 | 选择 | 原因 |
|------|------|------|
| 通信协议 | WebSocket + HTTP 双模 | WebSocket 用于实时对话和事件推送，HTTP 用于配置管理和文件上传 |
| 容器编排 | 先 Docker 后 K8s | Docker 模式快速验证，K8s 模式提供弹性扩展 |
| 状态存储 | JSON 文件 | 开发/测试阶段简单高效，生产环境可迁移到数据库 |
| 实例代理 | WebSocket/HTTP 反向代理 | 前端无需感知后端容器拓扑，统一路径访问；代理层协议无关，天然支持多 Agent |
| K8s 网络方案 | API Server Proxy | 无需暴露 NodePort，安全性高，复用 kubeconfig 认证 |
| 前端状态管理 | Zustand + Persist | 轻量、性能好、支持持久化 |
| 配置注入 | `${ENV_VAR}` 模板替换 | 灵活，Docker/K8s 实例共用同一套模板 |
| Agent 协议标准 | ACP (Agent Client Protocol) | Zed/JetBrains 发起的开放标准，30+ 已注册 Agent，OpenClaw 已在 ACP 生态中 |
| 多 Agent 架构 | 代理层透明转发 + 用户可选镜像 | 最小改动方案，无需引入 Adapter 抽象层即可支持多 Agent；代理层本身协议无关 |
| 远程传输 | 不依赖 ACP Streamable HTTP | AgentOrbit 作为中间层，Backend→Container 通信在控制域内（Docker 端口映射 / K8s API Server Proxy） |

---

## 七、参考文档

| 文档 | 路径 | 说明 |
|------|------|------|
| R01 开发计划 | [R01-Plan.md](../R01/R01-Plan.md) | 基础功能开发详细计划 |
| R02 Docker 集成 | [R02-Plan.md](../R02/R02-Plan.md) | Docker 容器化部署完整方案 |
| R03 Kubernetes 集成 | [R03-Plan.md](../R03/R03-Plan.md) | K8s 集成方案与实施计划 |
| R04 可配置性与部署 | [R04-Plan.md](../R04/R04-Plan.md) | 可配置性改进、可部署性改进、用户手册 |
| R02 Phase 0 测试报告 | [R02-Phase0-TestReport.md](../R02/R02-Phase0-TestReport.md) | 镜像构建测试 |
| R02 Phase 1 实施/测试 | [R02-Phase1-Implementation.md](../R02/R02-Phase1-Implementation.md) | 基础设施搭建 |
| R02 Phase 2 测试指南/报告 | [R02-Phase2-TestGuide.md](../R02/R02-TestGuide.md) | Docker 集成测试 |
| R02 Phase 3.1 实施 | [R02-Phase3-1-Implementation.md](../R02/R02-Phase3-1-Implementation.md) | 实例管理页面 |
| R02 Phase 3.3 实施 | [R02-Phase3-3-Implementation.md](../R02/R02-Phase3-3-Implementation.md) | 实例切换功能 |
| R02 Phase 4 测试报告 | [R02-Phase4-TestReport.md](../R02/R02-Phase4-TestReport.md) | 连接集成测试 |
| ACP 官方文档 | [agentclientprotocol.com](https://agentclientprotocol.com) | Agent Client Protocol 标准规范 |
| ACP TypeScript SDK | [github.com/agentclientprotocol/typescript-sdk](https://github.com/agentclientprotocol/typescript-sdk) | ACP 官方 TypeScript 实现 |
| ACP Registry | [agentclientprotocol.com/registry](https://agentclientprotocol.com/registry) | 已注册的 ACP 兼容 Agent 列表 |
