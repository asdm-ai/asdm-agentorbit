# ASDM AgentOrbit

[![License](https://img.shields.io/badge/License-AGPL--3.0%20%2B%20Commercial-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js->=18-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker->=24.0-2496ED.svg?logo=docker&logoColor=white)](https://www.docker.com/)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Supported-326CE5.svg?logo=kubernetes&logoColor=white)](https://kubernetes.io/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![pnpm](https://img.shields.io/badge/pnpm-8-F69220.svg?logo=pnpm&logoColor=white)](https://pnpm.io/)

**AI Agent 编排与管理平台** — 创建、管理和交互运行在 Docker 容器或 Kubernetes Pod 中的 AI Agent 实例。

[English](./README.md)

AgentOrbit 是一个全栈 Web 平台，用于大规模管理 OpenClaw Agent 实例。它覆盖 AI Agent 的完整生命周期——从容器编排（Docker 或 Kubernetes）到通过 WebSocket 实现实时对话——并集成模型提供者管理系统。

**关于 ASDM** — ASDM（AI-First System Development Methodology & Platform，AI 优先系统开发方法论与平台）是以"AI 优先"为方法论核心的 AI 原生数字化研发平台，面向企业级软件工程场景。它构建于两大核心支柱之上：**上下文工程**（Context Engineering，即场景化认知）用于精准理解研发上下文，** Harness 工程**（Harness Engineering，即自闭环执行）用于自主、迭代地完成任务——贯穿编码、调试、测试到部署的完整研发流程。AgentOrbit 是 ASDM 生态的一部分，承担 AI Agent 编排与管理的核心角色。了解更多请访问 [asdm.ai](https://asdm.ai)。

> ⚠️ **快速迭代中**：本项目正处于快速迭代阶段，最新代码在 `feat/leixu/0406-config-deploy` 分支，可能领先于 `main` 分支。

## 功能特性

### 实例管理
- **Docker 与 Kubernetes** — 将 Agent 实例部署为宿主机上的 Docker 容器，或 K8s 集群中的 Pod，两种模式可并存。
- **完整生命周期** — 创建、启动、停止、删除实例，实时状态追踪与资源监控（CPU / 内存）。
- **日志查看器** — 在 Web UI 中查看容器日志，支持错误/警告高亮和自动刷新。
- **实例切换器** — 在对话界面无缝切换运行中的实例，WebSocket 连接自动管理。

### 实时 AI 对话
- **WebSocket 流式响应** — 通过 WebSocket 实现低延迟、逐 Token 输出的 AI 响应，附带连接状态指示器。
- **会话管理** — 每个实例支持多个独立会话，历史记录持久化。
- **工具调用可视化** — 在对话中内联展示工具调用、参数、结果和执行耗时。
- **文件附件** — 上传图片、PDF 和文档（单个最大 10 MB）作为上下文。
- **Markdown 渲染** — 完整 GFM 支持，含语法高亮代码块。
- **嵌入模式** — 通过 `?embedding=true` 将对话界面嵌入外部应用。

### 配置与设置
- **模型提供者** — 添加、编辑和设置默认 LLM 提供者（Moonshot、OpenAI、Anthropic 等），API Key 脱敏显示。
- **镜像配置** — 按镜像定义容器运行时参数（端口、CPU、内存、健康检查、环境变量）。
- **基础设施** — 内置本机 Docker 主机；通过 kubeconfig 添加 Kubernetes 集群，支持连接测试。
- **模板环境变量** — 在创建实例时注入 Gateway 认证参数和功能开关。

### 运维能力
- **一键部署** — `deploy.sh` 实现 Docker Compose 生产部署，支持版本锁定、自定义端口、子路径等。
- **数据持久化** — Named volume 或 bind mount 保存配置、实例数据和上传文件。
- **健康检查** — Web 和 Server 容器均配置 Docker 原生健康检查。
- **ACR 集成** — 商业用户的私有镜像仓库认证支持。

## 架构

```
浏览器 → Nginx (Web :5183) → Express (Server :3001) → Docker Engine / K8s API
                                                        ↕
                                              OpenClaw Agent 容器 / Pod
```

| 组件 | 技术栈 |
|------|--------|
| **Web** | React 18, Vite 5, Tailwind CSS 4, Zustand, TanStack Query |
| **Server** | Express.js, TypeScript, WebSocket (`ws`), Dockerode, `@kubernetes/client-node` |
| **Agent 运行时** | OpenClaw（独立 Node.js Gateway 镜像） |
| **部署** | Docker Compose（2 个容器：Web + Server） |

### 项目结构

```
asdm-agentorbit/
├── web/                    # React 前端
│   └── src/
│       ├── components/     # chat, instance, settings, layout, ui
│       ├── hooks/          # useChat, useInstance, useWebSocketStatus
│       ├── pages/          # ChatPage, InstanceManagerPage, SettingsPage
│       ├── services/       # apiClient, chatService, wsClient
│       ├── stores/         # Zustand 状态管理 (chat, instance, settings)
│       └── types/          # TypeScript 类型定义
├── server/                 # Express 后端
│   └── src/
│       ├── routes/         # instances, infrastructures, models, chat, auth, upload, health
│       ├── services/       # docker-manager, k8s-manager, instance-manager, agent-runner, openclaw-ws
│       ├── middleware/     # auth, instance-proxy
│       ├── types/          # TypeScript 类型定义
│       └── utils/          # logger
├── docs/                   # 文档（中文）
│   └── handbook/           # 用户手册、管理员手册、配置参考
├── deploy.sh               # 生产部署脚本（Docker Compose）
├── dev-setup.sh            # 开发环境脚本（源码启动）
├── configure-acr.sh        # ACR 私有镜像仓库配置
├── docker-compose.yml      # 生产环境 Docker Compose 配置
└── LICENSE                 # AGPL-3.0 + 商业双许可证
```

## 快速开始

### 生产部署（推荐）

```bash
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit
bash deploy.sh
```

部署完成后访问 `http://<服务器IP>:5183`。

<details>
<summary>deploy.sh 常用参数</summary>

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `--mode` | `full` | `build`（仅构建镜像）/ `start`（使用预构建镜像）/ `full`（构建 + 启动） |
| `--version` | `main` | Git tag 或分支名 |
| `--port` | `5183` | Web 服务端口 |
| `--base-path` | `/` | 部署子路径 |
| `--data-dir` | — | 宿主机数据目录（bind mount 用，需配合 `--use-bind-mount`） |
| `--no-docker` | — | 禁用 Docker Socket 挂载（仅 K8s 模式） |
| `--non-interactive` | — | 非交互模式（CI/CD） |
| `--uninstall` | — | 卸载（停止容器，可选删除数据） |

</details>

### 开发环境

```bash
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit

# 安装依赖
pnpm install

# 同时启动前端和后端（支持热更新）
pnpm dev
```

> **注意**：开发模式仅用于测试，生产环境请使用 `deploy.sh`。

### 首次配置

部署完成后，按以下步骤完成初始配置：

1. 在浏览器中打开 `http://<服务器IP>:5183`
2. 进入 **Settings → Model Config**
3. 添加模型提供者（如 Moonshot、OpenAI），填写 API Key
4. 将其设为默认提供者
5. 进入 **Instances**，创建第一个 Agent 实例
6. 切换到 **Chat**，选择运行中的实例，开始对话

## 系统要求

### 生产环境（Docker Compose）

| 要求 | 最低配置 |
|------|---------|
| CPU | 4 核 |
| 内存 | 16 GB |
| 磁盘 | 20 GB 可用空间 |
| Docker Engine | >= 24.0 |
| Docker Compose | >= 2.20 |

### 开发环境（源码启动）

| 要求 | 最低版本 |
|------|---------|
| Node.js | >= 18.0 |
| pnpm | >= 8.0 |
| Git | >= 2.30 |

## 常用脚本

```bash
# 开发
pnpm dev              # 同时启动前端和后端（热更新）
pnpm dev:web          # 仅启动前端
pnpm dev:server       # 仅启动后端

# 构建
pnpm build            # 构建前端和后端

# 代码质量
pnpm typecheck        # TypeScript 类型检查
pnpm lint             # ESLint 检查
pnpm lint:fix         # ESLint 自动修复
pnpm format           # Prettier 格式化
pnpm clean            # 清理构建产物
```

## 文档

完整文档位于 `docs/handbook/`：

| 文档 | 面向读者 | 内容 |
|------|---------|------|
| [用户操作手册](./docs/handbook/user-guide.md) | 终端用户 | 实例管理、对话、会话、模型配置、设置 |
| [配置参考手册](./docs/handbook/config-reference.md) | 所有用户 | 环境变量、数据模型、API 端点、优先级规则 |
| [管理员部署手册](./docs/handbook/admin-guide.md) | 系统管理员 | 部署、架构、运维、故障排查、安全加固 |

## 许可证

本项目采用**双许可证**模式：

- **AGPL-3.0** — 开源许可证，网络服务场景下需公开源代码。详见 [LICENSE](./LICENSE)。
- **ASDM 商业许可证** — 适用于需要商业使用权利、免除 AGPL copyleft 义务的组织，包含官方支持和赔偿。详见 [LICENSE-COMMERCIAL](./LICENSE-COMMERCIAL)。

您可以自行选择任一许可证。

## 参与贡献

欢迎贡献！请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 了解贡献指南。

## 联系方式

如有问题、反馈或商业许可咨询：[Qiangliha@isoftstone.com](mailto:Qiangliha@isoftstone.com)

---

*由 [ASDM](https://asdm.ai) 团队构建*
