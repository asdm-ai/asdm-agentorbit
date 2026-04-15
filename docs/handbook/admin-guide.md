# AgentOrbit 管理员部署手册

> 本手册面向有运维经验的系统管理员，涵盖 AgentOrbit 的部署、配置、日常运维和故障排查全流程。所有内容均基于已实现的功能编写，与代码实际行为保持一致。

---

## 目录

1. [系统要求](#1-系统要求)
2. [部署方式](#2-部署方式)
3. [部署架构说明](#3-部署架构说明)
4. [配置说明](#4-配置说明)
5. [首次启动配置流程](#5-首次启动配置流程)
6. [基础设施配置](#6-基础设施配置)
7. [日常运维](#7-日常运维)
8. [故障排查](#8-故障排查)
9. [安全加固](#9-安全加固)
10. [卸载](#10-卸载)

---

## 1. 系统要求

### 1.1 硬件最低要求

| 资源 | 最低要求 | 推荐配置 | 说明 |
|------|---------|---------|------|
| CPU | 4 核 | 8 核+ | Agent 实例运行需要计算资源，4 核为最低可运行配置 |
| 内存 | 16 GB | 32 GB+ | 每个 Agent 实例默认分配 4 GB 内存，系统自身约占 1 GB |
| 磁盘 | 20 GB 可用 | 50 GB+ | 磁盘空间用于 Docker 镜像、实例数据和日志；镜像约 2 GB，每实例数据约 1 GB |
| 网络 | 稳定互联网连接 | 低延迟网络 | 需要拉取 Docker 镜像和调用模型 API |

### 1.2 操作系统

| 发行版 | 最低版本 | 说明 |
|--------|---------|------|
| Ubuntu | 22.04 LTS | 主要目标平台，社区支持最广泛 |
| Debian | 12 (Bookworm) | 与 Ubuntu 兼容，适合轻量级部署 |
| CentOS / RHEL | 9 Stream | 企业级 Linux，SELinux 需额外配置 |
| Alibaba Cloud Linux | 3 | 阿里云服务器常见发行版 |

> **注意**：以上为官方测试和支持的发行版。其他 Linux 发行版（如 Fedora、openSUSE 等）可能也可运行，但未经完整测试。

### 1.3 软件依赖

| 软件 | 最低版本 | 检查命令 | 说明 |
|------|---------|---------|------|
| Docker Engine | 24.0 | `docker --version` | 容器运行时，用于部署 AgentOrbit 和运行 Agent 实例 |
| Docker Compose | 2.20 | `docker compose version` | 服务编排工具，用于管理 AgentOrbit 多容器应用 |

> **开发模式额外依赖**（仅 `dev-setup.sh` 源码启动需要）：

| 软件 | 最低版本 | 检查命令 |
|------|---------|---------|
| Node.js | 20.0 | `node --version` |
| pnpm | 8.0 | `pnpm --version` |
| Git | 2.30 | `git --version` |

### 1.4 网络要求

| 要求 | 说明 |
|------|------|
| 端口 5183 | Web 服务默认端口，用于用户浏览器访问 AgentOrbit 界面 |
| 端口 3001 | Server 内部端口，仅在 Docker 网络内部通信，不对外暴露 |
| 互联网访问 | 拉取 Docker 镜像（商业用户：ACR；开源用户：自行构建）、调用模型 API（如 Moonshot、OpenAI） |

---

## 2. 部署方式

AgentOrbit 提供两种部署方式：**Docker Compose 生产部署（推荐）** 和 **源码启动开发模式（仅限开发测试）**。

### 2.1 生产部署（推荐）

使用 `deploy.sh` 一键部署脚本，通过 Docker Compose 在容器中运行 AgentOrbit。该方式提供环境隔离、版本锁定、自动重启和日志管理，适合所有生产场景。

#### 2.1.1 快速部署

```bash
# 克隆仓库
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit

# 一键部署（默认启用本机 Docker 模式）
bash deploy.sh
```

部署完成后，访问 `http://<服务器IP>:5183` 即可打开 AgentOrbit 界面。

#### 2.1.2 部署模式

`deploy.sh` 支持三种部署模式，通过 `--mode` 参数指定：

| 模式 | 说明 | 使用场景 |
|------|------|---------|
| `full`（默认） | 完整部署：构建镜像 + 启动服务 | 首次部署或代码更新后 |
| `build` | 仅构建镜像，不启动服务 | CI/CD 流水线中构建推送镜像 |
| `start` | 仅启动服务，使用预构建镜像 | 已有镜像的快速启动 |

```bash
# 完整部署（默认）
bash deploy.sh --mode full

# 仅构建镜像
bash deploy.sh --mode build

# 仅启动服务（使用已有镜像）
bash deploy.sh --mode start
```

#### 2.1.3 常用参数

| 参数 | 说明 | 默认值 | 示例 |
|------|------|--------|------|
| `--mode` | 部署模式：build/start/full | `full` | `--mode build` |
| `--version` | 指定版本（git tag 或 branch） | `main` | `--version v1.0.0` |
| `--port` | Web 服务端口 | `5183` | `--port 8080` |
| `--base-path` | 部署子路径 | `/` | `--base-path /_digidev` |
| `--data-dir` | 数据存储目录（宿主机路径） | named volume | `--data-dir /opt/agentorbit/data` |
| `--no-docker` | 不挂载 Docker Socket，Agent 实例仅运行在 K8s 集群 | 关闭 | `--no-docker` |
| `--use-bind-mount` | 使用 bind mount 替代 named volume | 关闭 | `--use-bind-mount` |
| `--skip-check` | 跳过前置条件检查 | 关闭 | `--skip-check` |
| `--non-interactive` | 非交互模式（CI/CD） | 关闭 | `--non-interactive` |
| `--uninstall` | 完全卸载 | 关闭 | `--uninstall` |

> **参数组合约束**：`--use-bind-mount` 必须配合 `--data-dir` 使用，否则脚本会报错退出。

#### 2.1.4 典型部署场景

**场景一：默认全量部署**

最常见的方式，启用本机 Docker 模式，可在 AgentOrbit 中直接创建和管理 Docker 容器化的 Agent 实例。

```bash
bash deploy.sh
```

**场景二：指定端口部署**

当 5183 端口已被占用，或需要部署到自定义端口时。

```bash
bash deploy.sh --port 8080
```

**场景三：子路径部署**

当 AgentOrbit 不是站点根应用，需要部署在子路径下（如反向代理后）。

```bash
bash deploy.sh --base-path /_digidev
```

访问地址变为 `http://<服务器IP>:5183/_digidev`。

**场景四：数据存储到指定目录**

使用 bind mount 将数据持久化到宿主机指定目录，便于备份和迁移。

```bash
bash deploy.sh --data-dir /opt/agentorbit/data --use-bind-mount
```

**场景五：仅 K8s 模式（不挂载 Docker Socket）**

当不需要在本机通过 Docker 创建 Agent 实例，而是将 Kubernetes 集群作为 Agent 实例的唯一运行环境时，使用此模式。AgentOrbit 自身仍然通过 Docker Compose 部署在宿主机上（Web + Server 两个容器），但不再挂载 Docker Socket，因此无法在本机创建 Docker 容器型的 Agent 实例。所有 Agent 实例将以 Pod 形式运行在已配置的 K8s 集群中。

适用场景：
- 企业已有 K8s 集群，希望统一使用 K8s 管理所有 Agent 实例的生命周期
- 安全策略不允许挂载 Docker Socket（挂载 Docker Socket 等效于赋予容器宿主机 root 权限）
- 宿主机不运行 Docker Engine，仅有 K8s 集群可用

> **注意**：此模式下，部署前需确保已在 Settings → 基础设施管理中添加并测试了 K8s 集群配置，否则无法创建任何 Agent 实例。

```bash
bash deploy.sh --no-docker
```

**场景六：CI/CD 非交互部署**

在自动化流水线中部署，跳过交互式确认，使用默认配置。

```bash
bash deploy.sh --skip-check --non-interactive --mode start
```

**场景七：ACR 私有镜像认证（商业许可用户）**

使用 Azure Container Registry 私有镜像仓库时，先运行 ACR 配置脚本，再部署。此方式仅适用于签署了商用协议（[`LICENSE-COMMERCIAL`](../../LICENSE-COMMERCIAL)）的商业许可用户，可从 ACR 拉取预构建的 AgentOrbit 和 OpenClaw 镜像。

> **开源用户**：ACR 私有镜像不对外开放。开源用户需要自行构建镜像（`deploy.sh --mode full` 会自动从源码构建），或使用自建的镜像仓库。

```bash
bash configure-acr.sh
bash deploy.sh
```

#### 2.1.5 Docker Compose 手动部署

如果不使用 `deploy.sh`，也可以手动操作 Docker Compose：

```bash
# 1. 克隆代码
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit

# 2. 配置环境变量
cp server/.env.example server/.env
# 编辑 server/.env，按需修改配置

# 3. 构建并启动
docker compose up -d

# 4. 查看服务状态
docker compose ps

# 5. 查看日志
docker compose logs -f
```

### 2.2 开发测试（仅限）

> ⚠️ **重要警告**：源码启动方式（`dev-setup.sh`）**仅用于开发和测试**，不适用于生产环境。该方式缺乏进程守护、资源隔离和自动重启能力。生产环境请使用 `deploy.sh`（Docker Compose 方式）。

#### 2.2.1 快速启动

```bash
# 克隆仓库
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit

# 前台开发模式（支持热更新）
bash dev-setup.sh
```

#### 2.2.2 常用参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `--port` | Web 服务端口 | `5183` |
| `--server-port` | Server 服务端口 | `3001` |
| `--data-dir` | 数据存储目录 | `./data` |
| `--install-deps` | 自动安装缺失的依赖（Node.js、pnpm） | 关闭 |
| `--daemon` | 后台运行模式 | 关闭 |
| `--skip-check` | 跳过前置条件检查 | 关闭 |
| `--non-interactive` | 非交互模式 | 关闭 |
| `--uninstall` | 停止进程、清理数据 | 关闭 |

#### 2.2.3 进程管理

```bash
# 前台模式启动（默认，支持热更新，Ctrl+C 停止）
bash dev-setup.sh

# 后台模式启动
bash dev-setup.sh --daemon

# 查看服务状态
bash dev-setup.sh status

# 停止后台服务
bash dev-setup.sh stop

# 重启后台服务
bash dev-setup.sh restart
```

> **两种方式的对比**：

| 特性 | `deploy.sh`（Docker Compose） | `dev-setup.sh`（源码启动） |
|------|------|------|
| 运行环境 | Docker 容器内 | 宿主机直接运行 |
| 环境隔离 | ✅ 完全隔离 | ❌ 无隔离 |
| 版本锁定 | ✅ 镜像版本固定 | ❌ 依赖本地代码 |
| 自动重启 | ✅ unless-stopped | ❌ 需手动管理 |
| 日志管理 | ✅ json-file + 大小限制 | ❌ 输出到 stdout/文件 |
| 热更新 | ❌ 需重新构建 | ✅ 前台模式支持 |
| 适用场景 | **生产部署** | **开发测试** |

---

## 3. 部署架构说明

### 3.1 整体架构

AgentOrbit 采用 Docker Compose 部署，自身运行在两个容器中（Web + Server）。Server 通过两种方式管理 Agent 实例：**本机 Docker 模式**（通过挂载 Docker Socket 在宿主机上创建容器）和 **K8s 模式**（通过 kubeconfig 在 K8s 集群中创建 Pod）。两种模式可以并存。

```mermaid
graph TB
    subgraph User["👤 用户浏览器"]
        UI[Web 界面<br/>http://host:5183]
    end
    subgraph Compose["🐳 Docker Compose (宿主机)"]
        subgraph WebContainer["Web 容器 (nginx)"]
            Nginx["Nginx<br/>:5183"]
        end
        subgraph ServerContainer["Server 容器 (Node.js)"]
            Express["Express<br/>:3001"]
            DockerMgr["DockerManager"]
            K8sMgr["K8sManager"]
            InstanceMgr["InstanceManager"]
        end
    end
    subgraph Host["🖥️ 宿主机 (本机 Docker 模式)"]
        Socket["Docker Socket<br/>/var/run/docker.sock"]
        DockerEngine["Docker Engine"]
        subgraph AgentDocker["Agent 实例容器"]
            D1["OpenClaw #1<br/>:18800"]
            D2["OpenClaw #2<br/>:18801"]
        end
        DataVol["Named Volume<br/>agentorbit-data"]
        UploadVol["Named Volume<br/>agentorbit-uploads"]
    end
    subgraph K8s["☸️ Kubernetes 集群 (K8s 模式)"]
        API["API Server"]
        subgraph K8sNS["Namespace: asdm-agentorbit"]
            K1["Pod: OpenClaw #3<br/>Service :18800"]
            K2["Pod: OpenClaw #4<br/>Service :18800"]
            PVC1["PVC: config"]
            PVC2["PVC: workspace"]
        end
    end

    UI -->|HTTP| Nginx
    Nginx -->|proxy_pass| Express
    Express --> DockerMgr
    Express --> K8sMgr
    Express --> InstanceMgr
    DockerMgr -->|挂载| Socket
    Socket --> DockerEngine
    DockerEngine --> D1
    DockerEngine --> D2
    K8sMgr -->|kubeconfig| API
    API --> K1
    API --> K2
    K1 --- PVC1
    K2 --- PVC2
    ServerContainer -->|持久化| DataVol
    ServerContainer -->|持久化| UploadVol

    style User fill:#e8f4f8,stroke:#4a90a4,color:#1a3a44
    style Compose fill:#fff3cd,stroke:#d4a017,color:#6b5500
    style Host fill:#d4edda,stroke:#28a745,color:#155724
    style K8s fill:#e8daef,stroke:#7d3c98,color:#4a235a
```

**两种 Agent 实例运行模式对比**：

| 特性 | 本机 Docker 模式 | K8s 模式 |
|------|----------------|---------|
| Agent 实例形式 | Docker 容器（运行在宿主机） | Pod + Service（运行在 K8s 集群） |
| 连接方式 | Docker Socket（`/var/run/docker.sock`） | kubeconfig（通过 K8s API Server） |
| 数据持久化 | bind mount（宿主机目录） | PVC（K8s 持久卷声明） |
| 实例暴露 | 容器端口映射到宿主机 | K8s Service（ClusterIP），通过 API Server Proxy 访问 |
| 网络通信 | `agentorbit-net` bridge 网络 | K8s 集群内网络 |
| 资源管理 | Docker 资源限制（CPU/Memory） | K8s 资源请求/限制（requests/limits） |
| 配置 | 默认启用，无需额外设置 | 需在 Settings → 基础设施管理中添加 K8s 集群配置 |

### 3.2 容器组成

| 容器 | 镜像 | 端口 | 说明 |
|------|------|------|------|
| `asdm-agentorbit-web` | `asdmimages.azurecr.io/agentorbit/asdm-agentorbit-web:latest` | 5183（对外） | Nginx 静态文件服务 + 反向代理到 Server |
| `asdm-agentorbit-server` | `asdmimages.azurecr.io/agentorbit/asdm-agentorbit-server:latest` | 3001（内部） | Express API 服务，管理 Agent 实例生命周期 |

### 3.3 网络通信

所有容器（包括 Agent 实例容器）运行在 `agentorbit-net` 自定义 bridge 网络中：

```mermaid
flowchart LR
    subgraph net["agentorbit-net (bridge)"]
        Web["Web<br/>:5183"]
        Server["Server<br/>:3001"]
        Agent1["OpenClaw #1<br/>:18800"]
        Agent2["OpenClaw #2<br/>:18801"]
    end
    Browser["浏览器"] -->|:5183| Web
    Web -->|proxy_pass| Server
    Server -->|容器名通信| Agent1
    Server -->|容器名通信| Agent2
```

**关键设计**：`DOCKER_NETWORK=agentorbit-net` 环境变量使得 Server 容器通过**容器名**（而非 localhost）与 Agent 实例容器通信。这确保了容器化部署和宿主机部署都能正常工作。

| 通信路径 | 方式 | 说明 |
|---------|------|------|
| 浏览器 → Web | 宿主机 IP:5183 | Nginx 对外暴露 |
| Web → Server | Docker 内部网络 | Nginx 反向代理到 Server:3001 |
| Server → Agent 实例 | 容器名:端口 | 同一 `agentorbit-net` 网络内直接通信 |
| 浏览器 → Agent 实例 | Web 代理 | 通过 `/_instance/{port}/*` 路径代理 |

### 3.4 数据持久化

| 数据卷 | 容器路径 | 宿主机路径 | 用途 |
|--------|---------|-----------|------|
| `agentorbit-data` | `/app/server/data` | Docker volume: `/var/lib/docker/volumes/agentorbit-data/_data` | 基础设施配置、实例数据、模型配置 |
| `agentorbit-uploads` | `/app/server/uploads` | Docker volume: `/var/lib/docker/volumes/agentorbit-uploads/_data` | 用户上传文件 |

**数据目录结构**：

```
/app/server/data/
├── instances/
│   └── instances.json        # 实例列表（含软删除记录）
├── infrastructures/
│   ├── docker.json           # Docker 主机配置（自动创建 localhost）
│   ├── kubernetes.json       # K8s 集群配置列表
│   └── images.json           # 镜像配置列表（含 templateEnvVars）
└── models/
    ├── providers.json        # 模型提供者配置列表
    └── agent-config.json     # Agent 全局配置
```

> **HOST_DATA_DIR 映射**：当 Server 运行在容器中时，Docker 实例的 bind mount 需要使用宿主机路径而非容器内路径。`HOST_DATA_DIR` 环境变量将容器路径映射到宿主机路径。例如，容器内 `/app/server/data` 对应宿主机 `/var/lib/docker/volumes/agentorbit-data/_data`，则设置 `HOST_DATA_DIR=/var/lib/docker/volumes/agentorbit-data/_data`。`configure-acr.sh` 脚本会自动检测并设置此值。

### 3.5 Docker Socket 挂载

本机 Docker 模式通过挂载宿主机的 Docker Socket（`/var/run/docker.sock`）实现容器管理：

```yaml
# docker-compose.yml 中的关键配置
volumes:
  - /var/run/docker.sock:/var/run/docker.sock
```

**运行时权限处理**：Server 容器以 `nodejs`（UID 1001）用户运行，但 Docker Socket 通常属于宿主机的 `docker` 组。`docker-entrypoint.sh` 在容器启动时自动检测 Socket 的 GID，将 `nodejs` 用户添加到对应组，确保有权限访问 Docker Socket。

```mermaid
flowchart TD
    A["容器启动"] --> B{"Docker Socket 已挂载?"}
    B -->|是| C["检测 Socket GID"]
    B -->|否| D["跳过，仅 K8s 模式"]
    C --> E{"同 GID 组已存在?"}
    E -->|是| F["将 nodejs 加入已有组"]
    E -->|否| G["创建 docker-runtime 组<br/>将 nodejs 加入"]
    F --> H["su-exec nodejs 启动应用"]
    G --> H
```

---

## 4. 配置说明

### 4.1 环境变量配置

环境变量通过 `server/.env` 文件配置。首次部署时，`deploy.sh` 会自动从 `.env.example` 复制并调整生产环境默认值。

#### 4.1.1 服务配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3001` | Server 监听端口（容器内部，不对外暴露） |
| `NODE_ENV` | `production` | 运行环境：`development` / `production` |
| `LOG_LEVEL` | `info` | 日志级别：`debug` / `info` / `warn` / `error` |
| `LOG_COLORIZE` | `false` | 日志颜色输出（生产环境建议 `false`） |

#### 4.1.2 Docker 配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DOCKER_SOCKET` | `/var/run/docker.sock` | Docker Socket 路径 |
| `ENABLE_DOCKER` | `true` | 是否启用本机 Docker 模式 |
| `DOCKER_NETWORK` | （空） | Docker 网络名称，容器化部署时设为 `agentorbit-net` |
| `HOST_DATA_DIR` | （空） | 宿主机数据目录路径，容器化部署时需要设置 |
| `OPENCLAW_DATA_DIR` | `data/instances` | 实例数据存储根目录（容器内相对路径） |
| `OPENCLAW_IMAGE` | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` | Agent 实例镜像地址（覆盖 images.json 中的默认值） |
| `DOCKER_REGISTRY_USERNAME` | （空） | Docker Registry 认证用户名（私有仓库需要） |
| `DOCKER_REGISTRY_PASSWORD` | （空） | Docker Registry 认证密码（私有仓库需要） |

> **DOCKER_NETWORK 使用场景**：
> - 容器化部署（Docker Compose）：设为 `agentorbit-net`，Server 通过容器名与 Agent 实例通信
> - 宿主机部署（源码启动）：留空，Server 通过 localhost 与 Agent 实例通信

> **HOST_DATA_DIR 使用场景**：
> - 容器化部署：必须设置，值为 named volume 在宿主机上的实际路径
> - 宿主机部署：留空，bind mount 直接使用本地路径

#### 4.1.3 Gateway 配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `OPENCLAW_GATEWAY_URL` | `http://localhost:18789` | 默认 Gateway URL（单实例直连模式） |
| `OPENCLAW_GATEWAY_WS_URL` | `ws://localhost:18789/ws` | Gateway WebSocket URL |
| `OPENCLAW_GATEWAY_AUTH_MODE` | `password` | Gateway 认证模式：`none` / `token` / `password` / `trusted-proxy` |
| `OPENCLAW_GATEWAY_TOKEN` | （空） | Gateway Token 认证凭据 |
| `OPENCLAW_GATEWAY_PASSWORD` | （空） | Gateway Password 认证凭据 |
| `OPENCLAW_GATEWAY_DEVICE_TOKEN` | （空） | Gateway 设备令牌认证凭据 |

> **注意**：Gateway 认证参数现在推荐通过镜像配置的 `templateEnvVars` 设置（详见[6.2 镜像配置](#62-镜像配置)），而非在 `.env` 中配置。`.env` 中的值仅影响单实例直连模式。

> **默认认证方式**：AgentOrbit 提供的 OpenClaw 镜像默认采用 `password` 认证模式（`OPENCLAW_GATEWAY_AUTH_MODE=password`）。创建 Docker 实例时，系统自动生成随机密码并注入容器环境变量 `OPENCLAW_GATEWAY_PASSWORD`；创建 K8s 实例时，密码来自镜像配置的 `templateEnvVars.OPENCLAW_GATEWAY_PASSWORD`。Server 的 WebSocket 代理在连接实例 Gateway 时使用相同的密码完成认证。如需切换为 Token 认证，需同时修改镜像配置的 `templateEnvVars` 中 `OPENCLAW_GATEWAY_AUTH_MODE` 和对应的认证凭据。

#### 4.1.4 模型配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `DEFAULT_MODEL` | `default` | 默认模型标识 |
| `ENABLE_TOOLS` | `true` | 是否启用工具执行 |
| `DEFAULT_TEMPERATURE` | `0.7` | 默认温度参数（0.0-2.0） |
| `DEFAULT_MAX_TOKENS` | `2048` | 默认最大输出 token 数 |
| `REQUEST_TIMEOUT` | `60000` | 请求超时时间（毫秒） |

> **模型提供者配置**：`OPENCLAW_MODEL_*` 变量（如 `OPENCLAW_MODEL_API_KEY`、`OPENCLAW_MODEL_BASE_URL` 等）仅在首次启动时使用，自动迁移到 `data/models/providers.json`。后续请通过 Settings 界面管理模型配置。详见[5.2 配置模型提供者](#52-配置模型提供者)。

#### 4.1.5 上传配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `UPLOAD_DIR` | `./uploads` | 上传文件存储目录 |
| `MAX_FILE_SIZE` | `104857600` | 最大文件大小（100 MB） |

#### 4.1.6 工具事件配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `GATEWAY_TOOL_EVENTS_ENABLED` | `true` | 是否启用 Gateway 工具事件 |
| `GATEWAY_TOOL_EVENTS_RECONNECT_INTERVAL` | `5000` | 工具事件重连间隔（毫秒） |
| `GATEWAY_TOOL_EVENTS_MAX_RECONNECT_ATTEMPTS` | `10` | 工具事件最大重连次数 |

#### 4.1.7 K8s 配置

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `K8S_NAMESPACE` | `asdm-agentorbit` | K8s 默认命名空间 |
| `K8S_SKIP_TLS_VERIFY` | `true` | 是否跳过 K8s API TLS 验证 |
| `STORAGE_CLASS` | `managed-csi` | K8s 持久卷存储类 |
| `CONFIG_STORAGE_SIZE` | `1Gi` | ConfigMap 存储大小 |
| `WORKSPACE_STORAGE_SIZE` | `10Gi` | 工作空间存储大小 |
| `IMAGE_PULL_SECRET` | `regcred` | K8s 私有镜像拉取密钥 |

### 4.2 端口配置

| 端口 | 服务 | 对外暴露 | 可配置 |
|------|------|---------|--------|
| 5183 | Web (Nginx) | ✅ 是 | 通过 `--port` 或 `PORT` 环境变量修改 |
| 3001 | Server (Express) | ❌ 否 | 仅 Docker 网络内部访问 |
| 18800+ | Agent 实例 | ❌ 否 | 由 Server 自动分配，通过代理访问 |

### 4.3 存储结构

数据持久化通过 Docker named volume 或 bind mount 实现，详见 [3.4 数据持久化](#34-数据持久化)。

### 4.4 日志管理

Docker Compose 配置了日志轮转策略，防止日志无限增长：

| 服务 | 日志驱动 | 最大单文件 | 最大文件数 |
|------|---------|-----------|-----------|
| Web | json-file | 10 MB | 3 |
| Server | json-file | 10 MB | 5 |

日志查看命令：

```bash
# 查看所有服务日志
docker compose logs -f

# 仅查看 Server 日志
docker compose logs -f asdm-agentorbit-server

# 仅查看 Web 日志
docker compose logs -f asdm-agentorbit-web

# 查看最近 100 行日志
docker compose logs --tail 100 asdm-agentorbit-server
```

---

## 5. 首次启动配置流程

部署完成后，需要进行初始配置才能正常使用 AgentOrbit。以下流程适用于首次启动。

```mermaid
flowchart TD
    A["部署完成"] --> B["访问 http://host:5183"]
    B --> C["系统自动初始化<br/>• Localhost Docker 主机配置<br/>• 默认镜像配置"]
    C --> D["Settings → 模型配置"]
    D --> E["添加模型提供者<br/>• 填写 API Key<br/>• 填写 Base URL<br/>• 填写 Model ID"]
    E --> F["设为默认模型提供者"]
    F --> G["配置完成 ✓"]
    G --> H["创建第一个 Agent 实例"]

    style A fill:#d4edda,stroke:#28a745
    style G fill:#d4edda,stroke:#28a745
    style H fill:#cce5ff,stroke:#004085
```

### 5.1 访问 Web 界面

部署完成后，在浏览器中访问：

- **默认部署**：`http://<服务器IP>:5183`
- **自定义端口**：`http://<服务器IP>:<自定义端口>`
- **子路径部署**：`http://<服务器IP>:5183/<子路径>`

### 5.2 配置模型提供者

AgentOrbit 需要模型 API 才能让 Agent 实例进行对话。首次启动后，必须添加至少一个模型提供者。

**操作步骤**：

1. 在 Web 界面点击右上角 **Settings**
2. 切换到 **模型配置** 标签页
3. 点击 **添加模型提供者**
4. 填写以下必填信息：

| 字段 | 说明 | 示例 |
|------|------|------|
| 名称 | 显示名称 | `Kimi K2.5` |
| 提供者 | 模型商标识 | `moonshot` |
| Base URL | API 基础地址 | `https://api.moonshot.cn/v1` |
| API Key | 认证密钥 | `sk-xxxxxxxx` |
| Model ID | 模型标识 | `kimi-k2.5` |

5. 可选配置：别名、推理模式、上下文窗口大小、最大输出 token 数
6. 点击保存，然后点击 **设为默认**

> **模型配置迁移**：如果在 `.env` 文件中已设置 `OPENCLAW_MODEL_*` 变量，系统首次启动时会自动迁移到 `data/models/providers.json`。迁移后，`.env` 中的模型变量不再生效，请通过界面管理。

### 5.3 验证系统初始化

首次启动后，系统自动完成以下初始化：

| 初始化项 | 位置 | 说明 |
|---------|------|------|
| Localhost Docker 主机配置 | `data/infrastructures/docker.json` | 自动创建，ID 固定为 `localhost` |
| 默认镜像配置 | `data/infrastructures/images.json` | 包含 OpenClaw 镜像的默认运行参数 |
| 模型提供者（如 .env 中有配置） | `data/models/providers.json` | 自动从 `.env` 迁移 |
| Agent 全局配置 | `data/models/agent-config.json` | 默认并发数 4 |

可通过 **Settings → 基础设施管理** 查看 Docker 主机连接状态，点击 **测试连接** 按钮验证 Docker Socket 连通性。

---

## 6. 基础设施配置

### 6.1 Docker 主机

系统内置 Localhost Docker 主机配置，无需手动添加。

**特性**：

| 特性 | 说明 |
|------|------|
| 自动创建 | 系统启动时自动创建，ID 固定为 `localhost` |
| 只读 | 不可编辑或删除 |
| 连接测试 | 可通过 Settings → 基础设施管理 → Docker 主机卡片中的"测试连接"按钮验证 |
| 连接方式 | 通过挂载的 Docker Socket（`/var/run/docker.sock`）连接宿主机 Docker 引擎 |

**测试连接**：

1. 进入 Settings → 基础设施管理
2. 在 Docker 主机卡片中点击 **测试连接**
3. 成功时状态显示为 `connected`，失败时显示 `error` 并附带错误信息

> **后续迭代**：将支持手动添加 SSH 远程 Docker 主机，当前版本仅支持本机模式。

### 6.2 镜像配置

镜像配置定义了 Agent 实例容器的运行时参数。系统提供默认配置，管理员可根据需要修改或添加新配置。

**操作路径**：Settings → 镜像配置

**配置项说明**：

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| 镜像地址 | Docker 镜像完整路径 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` |
| 容器端口 | Agent 实例 Gateway 监听端口 | `18800` |
| 配置挂载路径 | 容器内配置文件目录 | `/home/node/.openclaw` |
| 工作空间挂载路径 | 容器内工作空间目录 | `/home/node/workspace` |
| 默认 CPU | 实例默认 CPU 核数 | `1` |
| 默认内存 | 实例默认内存 | `4Gi` |
| 健康检查 | 容器健康检查配置 | interval 30s, timeout 5s, retries 3 |
| K8s 探针 | K8s 模式下的 liveness/readiness 探针 | HTTP 探针，初始延迟 30s |
| templateEnvVars | 模板环境变量 | 用于注入 Gateway 认证参数和特性开关 |

**templateEnvVars 配置**：

`templateEnvVars` 是键值对形式的环境变量列表，在创建 Agent 实例时注入到容器中。常用配置：

| 变量名 | 说明 | 示例值 |
|--------|------|--------|
| `OPENCLAW_GATEWAY_AUTH_MODE` | Gateway 认证模式 | `password` |
| `OPENCLAW_GATEWAY_PASSWORD` | Gateway 认证密码 | `your-secure-password` |
| `OPENCLAW_GATEWAY_TOKEN` | Gateway Token 认证 | `your-token` |
| `OPENCLAW_GATEWAY_DEVICE_TOKEN` | 设备令牌 | `your-device-token` |

> **安全提示**：Gateway 密码属于敏感信息，建议使用强密码。API 响应中 API Key 会被脱敏显示。

### 6.3 Kubernetes 集群

如需使用 Kubernetes 模式运行 Agent 实例，需要添加 K8s 集群配置。

**操作路径**：Settings → 基础设施管理 → K8s 集群

**添加 K8s 集群步骤**：

1. 点击 **添加 K8s 集群**
2. 填写配置信息：

| 字段 | 必填 | 说明 |
|------|------|------|
| 名称 | ✅ | 显示名称，如"生产 K8s 集群" |
| kubeconfig 内容 | ✅ | kubeconfig YAML 文件的完整内容 |
| 命名空间 | ❌ | 默认命名空间，默认 `asdm-agentorbit` |
| 跳过 TLS 验证 | ❌ | 默认 `true`，适用于自签名证书环境 |

3. 点击 **测试连接** 验证集群可达性
4. 测试成功后保存
5. 点击 **设为默认** 将该集群设为默认 K8s 集群

**删除 K8s 集群**：

- 如果集群上有 **运行中** 的实例，系统会拒绝删除（返回 409 错误），需要先停止或删除相关实例
- 如果集群上仅有 **已停止** 的实例，允许删除但会警告这些实例将变为孤立状态

**获取 kubeconfig 内容**：

```bash
# 常见位置
cat ~/.kube/config

# 或从云服务商控制台下载
```

---

## 7. 日常运维

### 7.1 服务管理

```bash
# 启动服务
docker compose up -d

# 停止服务
docker compose stop

# 重启服务
docker compose restart

# 停止并删除容器（数据保留在 volume 中）
docker compose down

# 停止并删除容器和数据卷（⚠️ 数据将丢失）
docker compose down -v
```

### 7.2 日志查看

```bash
# 实时查看所有服务日志
docker compose logs -f

# 实时查看 Server 日志
docker compose logs -f asdm-agentorbit-server

# 查看最近 200 行 Server 日志
docker compose logs --tail 200 asdm-agentorbit-server

# 查看指定时间范围的日志
docker compose logs --since "2024-01-01T00:00:00" asdm-agentorbit-server
```

### 7.3 数据备份

**方案一：备份 Docker named volume**

```bash
# 创建备份
docker run --rm -v agentorbit-data:/data -v $(pwd):/backup alpine \
  tar czf /backup/agentorbit-data-$(date +%Y%m%d).tar.gz -C /data .

# 恢复备份
docker run --rm -v agentorbit-data:/data -v $(pwd):/backup alpine \
  sh -c "cd /data && tar xzf /backup/agentorbit-data-20240101.tar.gz"
```

**方案二：备份 bind mount 目录**

```bash
# 如果使用 --data-dir 指定了宿主机目录
tar czf agentorbit-backup-$(date +%Y%m%d).tar.gz /opt/agentorbit/data/
```

**建议备份频率**：每日增量备份 + 每周全量备份。

### 7.4 版本升级

**方案一：使用 deploy.sh**

```bash
# 指定版本升级
bash deploy.sh --version v1.1.0 --mode full

# 或使用最新 main 分支
bash deploy.sh --mode full
```

**方案二：手动升级**

```bash
# 1. 拉取最新代码
git pull origin main
# 或指定版本
git checkout v1.1.0

# 2. 重新构建并启动
docker compose up -d --build
```

**方案三：使用预构建镜像**

```bash
# 1. 修改 .env 中的 IMAGE_TAG
# IMAGE_TAG=v1.1.0

# 2. 拉取并重启
docker compose pull
docker compose up -d
```

> **升级注意事项**：
> - 升级前建议备份数据
> - 数据格式变更时，系统会自动迁移，无需手动干预
> - 如果 API 有破坏性变更，会在 Release Notes 中说明

### 7.5 ACR 私有镜像拉取（商业许可用户）

使用 Azure Container Registry 私有镜像时，需要配置认证。此功能仅适用于签署了商用协议（[`LICENSE-COMMERCIAL`](../../LICENSE-COMMERCIAL)）的商业许可用户。

> **开源用户**：无法使用 ACR 私有镜像。如需自定义镜像地址，请修改 `server/.env` 中的 `OPENCLAW_IMAGE` 变量指向自建镜像仓库，或通过 `deploy.sh --mode full` 从源码构建镜像。

```bash
# 运行 ACR 配置脚本
bash configure-acr.sh
```

该脚本会自动完成：
1. 宿主机 Docker 登录到 ACR
2. 验证 ACR 连通性
3. 在 `server/.env` 中设置 `DOCKER_REGISTRY_USERNAME` 和 `DOCKER_REGISTRY_PASSWORD`
4. 自动检测并设置 `HOST_DATA_DIR`

### 7.6 实例管理

**查看实例状态**：

```bash
# 查看所有 Agent 实例容器
docker ps --filter "name=openclaw-"

# 查看指定实例日志
docker logs -f openclaw-<instance-id>
```

**清理已停止的实例容器**：

```bash
# 清理所有已停止的容器
docker container prune

# 仅清理 Agent 实例相关容器
docker ps --filter "name=openclaw-" --filter "status=exited" -q | xargs -r docker rm
```

---

## 8. 故障排查

### 8.1 故障排查决策树

当 AgentOrbit 出现问题时，按照以下决策树逐步定位：

```mermaid
flowchart TD
    Start["问题发生"] --> Q1{"Web 界面能否访问?"}
    Q1 -->|否| A1["检查容器状态<br/>docker compose ps"]
    Q1 -->|是| Q2{"实例能否创建?"}
    
    A1 --> A1a{"容器是否运行?"}
    A1a -->|否| A1b["查看容器日志<br/>docker compose logs"]
    A1a -->|是| A1c["检查端口映射<br/>ss -tlnp | grep 5183"]
    
    Q2 -->|否| Q3{"部署模式?"}
    Q3 -->|Docker| Q3a{"Docker 连接是否正常?"}
    Q3 -->|K8s| Q3b{"K8s 集群连接是否正常?"}
    
    Q3a -->|否| A2["检查 Docker Socket<br/>详见 8.2"]
    Q3a -->|是| A3["检查镜像拉取<br/>详见 8.3"]
    
    Q3b -->|否| A4["检查 K8s 配置<br/>详见 8.4"]
    Q3b -->|是| A5["检查 K8s Pod 状态<br/>kubectl get pods"]
    
    Q2 -->|是| Q4{"聊天是否正常?"}
    Q4 -->|否| Q5{"模型 API 是否配置?"}
    Q5 -->|否| A6["配置模型提供者<br/>详见 5.2"]
    Q5 -->|是| A7["检查 Gateway 认证<br/>详见 8.5"]
    
    Q4 -->|是| Q6{"实例连接是否正常?"}
    Q6 -->|否| A8["检查网络和代理<br/>详见 8.6"]
    
    style Start fill:#fff3cd,stroke:#d4a017
    style A2 fill:#f8d7da,stroke:#721c24
    style A3 fill:#f8d7da,stroke:#721c24
    style A4 fill:#f8d7da,stroke:#721c24
    style A5 fill:#f8d7da,stroke:#721c24
    style A6 fill:#f8d7da,stroke:#721c24
    style A7 fill:#f8d7da,stroke:#721c24
    style A8 fill:#f8d7da,stroke:#721c24
```

### 8.2 Docker Socket 权限问题

**症状**：Settings → 基础设施管理中 Docker 主机测试连接失败，或创建 Docker 实例时报错。

**排查步骤**：

1. **确认 Docker Socket 已挂载**：

```bash
# 检查 Server 容器的 volume 挂载
docker inspect asdm-agentorbit-server --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
# 应该看到: /var/run/docker.sock -> /var/run/docker.sock
```

2. **确认 Docker daemon 运行正常**：

```bash
# 在宿主机上测试
docker info
docker ps
```

3. **确认容器内 Socket 权限**：

```bash
# 进入 Server 容器检查
docker compose exec asdm-agentorbit-server sh -c "ls -la /var/run/docker.sock"
# 应该显示 docker 组可读写

# 检查 nodejs 用户的组成员
docker compose exec asdm-agentorbit-server sh -c "id nodejs"
# 应该包含 docker 或 docker-runtime 组
```

4. **查看 entrypoint 日志**：

```bash
# 查看容器启动日志中关于 Docker Socket 的信息
docker compose logs asdm-agentorbit-server | grep -i "entrypoint\|docker\|socket"
```

**常见修复**：

| 问题 | 修复方式 |
|------|---------|
| Socket 文件不存在 | 确认 Docker daemon 正在运行：`sudo systemctl start docker` |
| 权限不足 | 确认 `docker-entrypoint.sh` 正常执行，检查容器日志 |
| Socket 未挂载 | 确认 `docker-compose.yml` 中有 `- /var/run/docker.sock:/var/run/docker.sock` |
| SELinux 阻止 | CentOS/RHEL 需要 `:z` 或 `:Z` 标签：`/var/run/docker.sock:/var/run/docker.sock:z` |

### 8.3 实例创建失败

**症状**：点击创建实例后，实例一直处于 `creating` 状态或变为 `error` 状态。

**排查步骤**：

1. **检查 Docker 连接状态**：

进入 Settings → 基础设施管理 → 测试 Docker 主机连接。

2. **检查镜像拉取**：

```bash
# 手动拉取镜像测试
docker pull asdmimages.azurecr.io/openclaw/asdm-openclaw:latest

# 如果是私有仓库，确认已登录
docker login asdmimages.azurecr.io
```

3. **检查 Server 日志**：

```bash
docker compose logs -f asdm-agentorbit-server | grep -i "error\|create\|instance"
```

4. **检查资源是否充足**：

```bash
# 检查磁盘空间
df -h

# 检查内存
free -h

# 检查 Docker 磁盘使用
docker system df
```

**常见原因**：

| 原因 | 修复方式 |
|------|---------|
| 镜像拉取失败 | 商业用户：检查网络连接和 ACR 认证，运行 `bash configure-acr.sh`；开源用户：使用 `deploy.sh --mode full` 从源码构建 |
| 端口冲突 | 检查 18800+ 端口是否被占用：`ss -tlnp \| grep 188` |
| 磁盘空间不足 | 清理 Docker 资源：`docker system prune -a` |
| 内存不足 | 释放内存或减少实例数量 |
| Docker Socket 不可用 | 参考 [8.2 Docker Socket 权限问题](#82-docker-socket-权限问题) |

### 8.4 K8s 集群连接问题

**症状**：K8s 集群测试连接失败，或创建 K8s 实例报错。

**排查步骤**：

1. **测试 K8s 连接**：Settings → 基础设施管理 → K8s 集群 → 测试连接

2. **验证 kubeconfig**：

```bash
# 使用相同的 kubeconfig 测试
kubectl --kubeconfig=<kubeconfig-file> get nodes
kubectl --kubeconfig=<kubeconfig-file> get ns
```

3. **检查命名空间**：

```bash
# 确认目标命名空间存在
kubectl get ns asdm-agentorbit
```

4. **检查 RBAC 权限**：

```bash
# 确认 kubeconfig 中的用户有足够权限
kubectl auth can-i create pods -n asdm-agentorbit
kubectl auth can-i create services -n asdm-agentorbit
kubectl auth can-i create persistentvolumeclaims -n asdm-agentorbit
```

5. **查看 K8s 事件**：

```bash
# 查看命名空间内的事件
kubectl get events -n asdm-agentorbit --sort-by='.lastTimestamp'
```

### 8.5 K8s 实例 Gateway 密码不匹配

**症状**：K8s 实例创建成功，但 WebSocket 代理连接 Gateway 时认证失败。

**根因**：WS 代理使用 `instance.token` 作为 Gateway 密码，但 K8s Pod 的 `OPENCLAW_GATEWAY_PASSWORD` 来自镜像配置的 `templateEnvVars`。如果两者不一致，会导致认证失败。

**修复步骤**：

1. 进入 Settings → 镜像配置
2. 编辑对应镜像配置的 `templateEnvVars`
3. 确认 `OPENCLAW_GATEWAY_PASSWORD` 的值与创建实例时生成的 token 一致
4. 修改后，新创建的实例将使用新的密码

> **说明**：`docker-manager.ts` 在创建 Docker 实例时会自动将 `instance.token` 作为 `OPENCLAW_GATEWAY_PASSWORD` 环境变量注入容器。而 K8s 实例的环境变量来自 `imageConfig.templateEnvVars`，因此需要手动确保两者一致。

### 8.6 容器间通信失败

**症状**：Agent 实例运行正常，但 Server 无法连接到实例 Gateway，或前端代理请求超时。

**排查步骤**：

1. **确认网络配置**：

```bash
# 检查 agentorbit-net 网络是否存在
docker network inspect agentorbit-net

# 检查 Server 容器是否在 agentorbit-net 网络中
docker inspect asdm-agentorbit-server --format '{{range $net, $conf := .NetworkSettings.Networks}}{{$net}}{{"\n"}}{{end}}'
```

2. **确认 Agent 实例容器已加入网络**：

```bash
# 查看实例容器的网络
docker inspect <instance-container-name> --format '{{range $net, $conf := .NetworkSettings.Networks}}{{$net}}{{"\n"}}{{end}}'
```

3. **测试容器间连通性**：

```bash
# 从 Server 容器测试到实例容器
docker compose exec asdm-agentorbit-server sh -c \
  "wget -qO- http://<instance-container-name>:18800/health || echo 'Connection failed'"
```

4. **确认 DOCKER_NETWORK 环境变量**：

```bash
# 检查 Server 容器的环境变量
docker inspect asdm-agentorbit-server --format '{{range .Config.Env}}{{println .}}{{end}}' | grep DOCKER_NETWORK
# 应该显示: DOCKER_NETWORK=agentorbit-net
```

**常见原因**：

| 原因 | 修复方式 |
|------|---------|
| `DOCKER_NETWORK` 未设置 | 在 `docker-compose.yml` 或 `.env` 中设置 `DOCKER_NETWORK=agentorbit-net` |
| 实例容器未加入网络 | 检查 `docker-manager.ts` 是否正确将实例容器加入 `agentorbit-net` |
| 网络不存在 | 运行 `docker compose up -d` 自动创建网络 |

### 8.7 端口冲突

**症状**：部署时提示端口被占用，或服务启动后无法访问。

**排查步骤**：

```bash
# 检查 5183 端口占用
ss -tlnp | grep 5183

# 检查 3001 端口占用（开发模式）
ss -tlnp | grep 3001

# 检查 Agent 实例端口占用
ss -tlnp | grep 188
```

**修复方式**：

| 场景 | 修复方式 |
|------|---------|
| Web 端口被占用 | 使用 `--port` 指定其他端口：`bash deploy.sh --port 8080` |
| 实例端口被占用 | 停止占用端口的实例或容器 |
| 开发模式端口冲突 | 使用 `--server-port`：`bash dev-setup.sh --server-port 3002` |

### 8.8 健康检查失败

**症状**：Docker Compose 显示容器状态为 `unhealthy`。

**排查步骤**：

```bash
# 查看容器健康状态
docker compose ps

# 查看健康检查日志
docker inspect asdm-agentorbit-server --format '{{json .State.Health}}' | python3 -m json.tool
docker inspect asdm-agentorbit-web --format '{{json .State.Health}}' | python3 -m json.tool
```

**常见原因**：

| 服务 | 原因 | 修复方式 |
|------|------|---------|
| Server | 应用启动失败 | 查看容器日志：`docker compose logs asdm-agentorbit-server` |
| Server | 端口未就绪 | 等待 `start_period`（15s）后重试 |
| Web | Nginx 配置错误 | 检查 `web/nginx.conf` |
| Web | 静态文件缺失 | 确认 Web 镜像构建正确 |

### 8.9 数据丢失

**症状**：重启容器后，之前创建的实例、配置等数据消失。

**排查步骤**：

```bash
# 检查 named volume 是否存在
docker volume ls | grep agentorbit

# 检查 volume 挂载
docker inspect asdm-agentorbit-server --format '{{range .Mounts}}{{.Type}}: {{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
```

**常见原因**：

| 原因 | 修复方式 |
|------|---------|
| 使用了 `docker compose down -v` | `-v` 会删除 volume，下次部署数据会丢失 |
| bind mount 路径错误 | 确认 `--data-dir` 指向正确目录 |
| volume 被意外删除 | 恢复备份（参考 [7.3 数据备份](#73-数据备份)） |

---

## 9. 安全加固

### 9.1 Gateway 认证

Agent 实例的 Gateway 支持四种认证模式，通过镜像配置的 `templateEnvVars` 设置：

| 认证模式 | `OPENCLAW_GATEWAY_AUTH_MODE` 值 | 说明 |
|---------|------|------|
| 无认证 | `none` | 不推荐，任何人都可访问 Gateway |
| Token 认证 | `token` | 使用 `OPENCLAW_GATEWAY_TOKEN` 验证 |
| 密码认证 | `password`（推荐） | 使用 `OPENCLAW_GATEWAY_PASSWORD` 验证 |
| 可信代理 | `trusted-proxy` | 信任反向代理的认证头 |

**配置方式**：

1. 进入 Settings → 镜像配置
2. 编辑镜像配置的 `templateEnvVars`
3. 添加 `OPENCLAW_GATEWAY_AUTH_MODE` 和对应的密码/Token
4. 保存后新创建的实例将使用新配置

### 9.2 API Key 保护

| 保护措施 | 说明 |
|---------|------|
| 界面脱敏显示 | 模型提供者的 API Key 在界面上以 `sk-***...***` 形式显示 |
| API 响应脱敏 | API 返回的 `apiKey` 字段经过 `maskApiKey` 处理，中间字符用星号替代 |
| 编辑保留原值 | 编辑模型提供者时，如未修改 API Key 字段，保留原值不覆盖 |
| 界面配置优先 | 推荐通过 Settings 界面配置 API Key，而非写入 `.env` 文件 |

### 9.3 非 root 运行

| 容器 | 运行用户 | UID/GID | 说明 |
|------|---------|---------|------|
| Server | `nodejs` | 1001/1001 | 通过 `docker-entrypoint.sh` 先以 root 处理 Docker Socket 权限，再 `su-exec nodejs` 降权 |
| Web | `nginx-app` | 动态分配 | Nginx 以非 root 用户运行，监听 5183 非特权端口 |

### 9.4 网络隔离

| 安全措施 | 说明 |
|---------|------|
| 自定义网络 | `agentorbit-net` bridge 网络，容器间通信需在同一网络 |
| Server 端口不对外 | Server 的 3001 端口仅使用 `expose`，不映射到宿主机 |
| 代理访问实例 | Agent 实例端口不直接暴露，通过 Server 的 `/_instance/` 代理路径访问 |

### 9.5 Docker Socket 安全

挂载 Docker Socket 等效于赋予容器宿主机 root 权限。在安全要求较高的环境中：

- 使用 `--no-docker` 参数禁用 Docker Socket 挂载，将 Agent 实例全部运行在 K8s 集群中，而非本机 Docker 容器
- AgentOrbit 自身仍通过 Docker Compose 部署（Web + Server 容器），只是不再挂载 Docker Socket，因此无法在本机创建 Docker 类型的 Agent 实例
- 限制 Docker API 访问（后续迭代支持 Docker Socket 代理过滤）

---

## 10. 卸载

### 10.1 Docker Compose 方式卸载

**使用 deploy.sh**：

```bash
bash deploy.sh --uninstall
```

脚本会依次执行：
1. 停止所有容器
2. 询问是否删除数据卷（选择 `y` 将删除所有数据，`N` 保留）
3. 询问是否删除安装目录

**手动卸载**：

```bash
# 停止并删除容器（保留数据）
docker compose down

# 停止并删除容器和数据卷（⚠️ 数据将丢失）
docker compose down -v

# 删除安装目录
rm -rf /path/to/agentorbit
```

### 10.2 源码启动方式卸载

```bash
# 使用 dev-setup.sh
bash dev-setup.sh --uninstall

# 或手动停止
bash dev-setup.sh stop

# 清理数据
rm -rf ./data ./logs ./.dev-pids
```

### 10.3 清理 Agent 实例

卸载 AgentOrbit 前建议先清理 Agent 实例容器：

```bash
# 查看所有 Agent 实例容器
docker ps -a --filter "name=openclaw-"

# 停止并删除所有 Agent 实例容器
docker ps -a --filter "name=openclaw-" -q | xargs -r docker rm -f

# 清理 Agent 实例数据卷（如使用了独立数据卷）
docker volume ls | grep openclaw | awk '{print $2}' | xargs -r docker volume rm
```

---

## 附录

### A. deploy.sh 完整参数参考

```
AgentOrbit Deploy Script — Docker Compose (Production Recommended)

USAGE
  bash deploy.sh [OPTIONS]

OPTIONS
  --mode MODE             Deployment mode: build, start, full [default: full]
  --version VERSION       Specify version (git tag or branch) [default: main]
  --port PORT             Web service port [default: 5183]
  --base-path PATH        Deployment sub-path [default: /]
  --data-dir DIR          Data storage directory on host (for bind mount)
  --no-docker             Do not mount Docker Socket (disable local Docker mode)
  --use-bind-mount        Use bind mount instead of named volume (requires --data-dir)
  --skip-check            Skip prerequisite checks
  --non-interactive       Non-interactive mode (CI/CD, use defaults)
  --uninstall             Uninstall AgentOrbit (stop containers, remove data)
  --help                  Show this help message

MODES
  build     Only build and push Docker images (no service startup)
  start     Only start services using pre-built images from registry
  full      Complete deployment (build + start) [default]

SUPPORTED OS
  Ubuntu 22.04+, Debian 12+, CentOS/RHEL 9, Alibaba Cloud Linux 3

REQUIREMENTS
  Docker >= 24.0, Docker Compose >= 2.20, 4+ CPU cores, 16GB+ RAM, 20GB+ disk
```

### B. dev-setup.sh 完整参数参考

```
AgentOrbit Dev Setup Script — Source Code (Development & Testing Only)

⚠️  WARNING: This script is for DEVELOPMENT AND TESTING ONLY.
    For production deployment, use deploy.sh (Docker Compose).

USAGE
  bash dev-setup.sh [OPTIONS]
  bash dev-setup.sh [start|stop|restart|status]

OPTIONS
  --port PORT             Web service port [default: 5183]
  --server-port PORT      Server service port [default: 3001]
  --data-dir DIR          Data storage directory [default: ./data]
  --install-deps          Auto-install missing dependencies (Node.js, pnpm)
  --daemon                Run in background mode (default: foreground)
  --skip-check            Skip prerequisite checks
  --non-interactive       Non-interactive mode
  --uninstall             Stop processes and clean up data
  --help                  Show this help message

REQUIREMENTS
  Node.js >= 20.0, pnpm >= 8.0, Git >= 2.30
```

### C. 常用命令速查

| 操作 | 命令 |
|------|------|
| 查看容器状态 | `docker compose ps` |
| 查看 Server 日志 | `docker compose logs -f asdm-agentorbit-server` |
| 查看 Web 日志 | `docker compose logs -f asdm-agentorbit-web` |
| 重启服务 | `docker compose restart` |
| 进入 Server 容器 | `docker compose exec asdm-agentorbit-server sh` |
| 测试健康检查 | `curl http://localhost:3001/health`（容器内） |
| 测试 Docker 连接 | `curl -X POST http://localhost:5183/api/infrastructures/docker/localhost/test` |
| 查看 Docker 磁盘使用 | `docker system df` |
| 清理 Docker 资源 | `docker system prune -a` |
| 查看端口占用 | `ss -tlnp \| grep 5183` |
