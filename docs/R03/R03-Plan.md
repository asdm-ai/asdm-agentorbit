# AgentOrbit Kubernetes 集成方案

## 项目概述

本文档规划 AgentOrbit 与 Kubernetes 的集成方案，在 Docker 集成（R02）的基础上实现以下目标：

1. **Kubernetes 模式**：在 K8s 集群上创建 Pod，部署 ACP 兼容 Agent 实例并连接到当前会话
2. **多实例管理**：支持用户创建多个实例并在实例间切换（基础设施已在 R02 Phase 1 中完成）
3. **统一管理**：Docker 和 Kubernetes 实例通过同一套 API 管理

### 版本要求

| 组件 | 最低版本 | 说明 |
|------|----------|------|
| Kubernetes | **1.22+** | Service Proxy 端点（标准格式）自 K8s 1.0 起可用；1.22+ 移除了已废弃的旧格式 API，确保无兼容性风险 |
| @kubernetes/client-node | **0.20+** | Node.js K8s 客户端库，0.20 版本起稳定支持 K8s 1.22+ API |
| Node.js | **18+** | 与项目现有要求一致 |

### API 版本与废弃说明

本项目使用的所有 K8s API 均为**当前稳定版本（v1）**，不存在废弃风险：

| 使用的 API | API 版本 | 状态 |
|------------|----------|------|
| Service Proxy（网络通信核心） | `/api/v1/namespaces/{ns}/services/{svc}:port/proxy/` | **稳定**，自 K8s 1.0 起，无废弃计划 |
| Pod CRUD | `core/v1` | **稳定** |
| Service CRUD | `core/v1` | **稳定** |
| PVC CRUD | `core/v1` | **稳定** |

> **需避免的废弃路径**：旧格式的 `/api/v1/proxy/namespaces/{ns}/services/{svc}/` 已标记为废弃，本项目统一使用当前标准格式 `/api/v1/namespaces/{ns}/services/{svc}:{port}/proxy/`。

**前置依赖**（R02 全部完成 ✅）：

- [R02 Phase 0](../R02/R02-Phase0-TestReport.md) - OpenClaw 镜像已构建并推送到 ACR
- [R02 Phase 1](../R02/R02-Phase1-Implementation.md) - 基础设施（类型系统、API、存储层）已完成
- [R02 Phase 2](../R02/R02-Phase2-TestReport.md) - Docker 集成已完成，可参考 Docker 实现模式
- [R02 Phase 3](../R02/R02-Phase3-1-Implementation.md) - 前端实例管理界面已完成（管理页面、实例切换、状态监控）
- [R02 Phase 4](../R02/R02-Phase4-TestReport.md) - 连接集成与测试已完成（36/36 测试通过），WebSocket/HTTP 代理、会话管理、错误重连

---

## 测试环境

R03 开发和测试使用 Azure AKS 集群作为 K8s 测试环境。

### 集群信息

| 项目 | 值 |
|------|-----|
| 集群名称 | asdm-agentorbit-cluster01 |
| 云平台 | Azure AKS |
| 区域 | Southeast Asia |
| 资源组 | asdm-agentorbit-k8s-rg01 |
| Kubernetes 版本 | v1.33.7 |
| 节点数量 | 2 |
| 节点 VM 类型 | agentpool（默认） |
| 节点 OS | Ubuntu 22.04.5 LTS |
| 容器运行时 | containerd 1.7.30 |
| 默认 StorageClass | managed-csi（disk.csi.azure.com，WaitForFirstConsumer） |
| API Server | `asdm-agentorbit-cluster01-dns-imibhb63.hcp.southeastasia.azmk8s.io:443` |
| kubeconfig 路径 | `~/.kube/config`（已配置，可通过 kubectl 直接访问） |

### 可用 StorageClass

| StorageClass | Provisioner | 回收策略 | 适用场景 |
|--------------|-------------|----------|----------|
| **managed-csi**（默认） | disk.csi.azure.com | Delete | PVC 持久化（推荐） |
| managed-csi-premium | disk.csi.azure.com | Delete | 高性能 SSD |
| azurefile-csi | file.csi.azure.com | Delete | NFS 文件共享 |

### 访问方式

- Channel Server 运行在 K8s 集群外部的 VM 上，通过 kubeconfig + K8s API Server Proxy 访问 Pod
- kubeconfig 已在开发环境中配置，`kubectl get nodes` 可正常返回结果

### Container Registry 镜像拉取

K8s 集群通过 imagePullSecrets 配置对私有 Docker Registry（`asdmimages.azurecr.io`）的拉取权限。

**配置步骤**：

1. 创建 imagePullSecret：`kubectl create secret docker-registry regcred --docker-server=asdmimages.azurecr.io --docker-username=<user> --docker-password=<pass> --namespace=asdm-agentorbit`
2. 在 Pod 模板的 `imagePullSecrets` 中引用该 Secret（名称：`regcred`）
3. Secret 与实例无关，全局只需创建一次

> **配置验证**：可通过 `kubectl get events` 确认 Pod 创建时无 ImagePullBackOff 错误。

### 环境变量汇总

| 环境变量 | 说明 | 默认值 | 配置位置 |
|----------|------|--------|----------|
| `KUBECONFIG` | kubeconfig 文件路径 | `~/.kube/config` | Channel Server |
| `K8S_NAMESPACE` | K8s 命名空间 | `asdm-agentorbit` | Channel Server |
| `K8S_SKIP_TLS_VERIFY` | 跳过 K8s API Server TLS 验证 | `true` | Channel Server |
| `OPENCLAW_IMAGE` | OpenClaw 容器镜像 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` | Channel Server |
| `STORAGE_CLASS` | PVC StorageClass | `managed-csi` | Channel Server |
| `CONFIG_STORAGE_SIZE` | 配置 PVC 大小 | `1Gi` | Channel Server |
| `WORKSPACE_STORAGE_SIZE` | 工作区 PVC 大小 | `10Gi` | Channel Server |
| `IMAGE_PULL_SECRET` | imagePullSecret 名称 | `regcred` | K8s 集群（kubectl 创建） |

---

## 整体架构

```mermaid
graph TB
    subgraph Browser["用户浏览器"]
        subgraph Frontend["React Frontend"]
            CV["Chat View 对话界面\n+ Switcher + SessionList"]
            IM["Instance Manager 实例管理\n+ 资源监控 + 日志查看"]
            ST["Settings 设置页面"]
        end
    end

    subgraph Backend["Node.js Express Backend"]
        subgraph API["API Gateway Layer"]
            AI["/api/instances\n实例管理"]
            AC["/api/chat\n对话接口"]
            AF["/api/config\n配置管理"]
        end
        subgraph Proxy["Instance Proxy Layer — R02 已实现"]
            WSP["instance-ws-proxy\nWebSocket"]
            HTTPP["instance-proxy\nHTTP"]
        end
        subgraph Orchestrator["Container Orchestration Layer"]
            DM["DockerManager\nR02 已实现"]
            KM["K8sManager\nR03 已实现"]
        end
        subgraph Storage["存储层 — R02 已实现，R03 增强软删除"]
            IS["instance-storage\nJSON 文件\n(soft-delete)"]
        end
    end

    subgraph DockerHost["Docker Host — R02 已实现"]
        C1["Container\nOpenClaw Gateway :18789"]
        C2["Container\nOpenClaw Gateway :18789"]
    end

    subgraph K8sCluster["Kubernetes Cluster — R03 已实现"]
        subgraph NS["Namespace: asdm-agentorbit"]
            subgraph P1["Pod: openclaw-{id}"]
                GW1["OpenClaw Gateway :18789"]
            end
            SVC1["Service: openclaw-{id}\nClusterIP :18789"]
            PVC1["PVC: config + workspace"]
            CM1["ConfigMap: openclaw-{id}-configmap"]
            subgraph P2["Pod: openclaw-{id}"]
                GW2["OpenClaw Gateway :18789"]
            end
            SVC2["Service: openclaw-{id}\nClusterIP :18789"]
            PVC2["PVC: config + workspace"]
            APIPROXY["K8s API Server\nService Proxy"]
        end
    end

    Frontend -->|HTTP / WS| API
    AI --> Orchestrator
    WSP -->|WS| WSP_Dest["Docker: localhost:port\nK8s: API Server Proxy"]
    HTTPP -->|HTTP| HTTPP_Dest["Docker: localhost:port\nK8s: API Server Proxy"]
    DM <-->|Docker API| DockerHost
    KM <-->|K8s API| K8sCluster
    IS <-->|读写| AI

    SVC1 --> GW1
    SVC2 --> GW2
    PVC1 -.->|挂载| P1
    PVC2 -.->|挂载| P2
    APIPROXY --> SVC1
    APIPROXY --> SVC2

    style KM fill:#ffe0e0,stroke:#e74c3c
    style K8sCluster fill:#fff5e0,stroke:#e67e22
    style DM fill:#e0f5e0,stroke:#27ae60
    style DockerHost fill:#e0f5e0,stroke:#27ae60
    style Proxy fill:#e0e8ff,stroke:#3498db
    style Storage fill:#f0e0ff,stroke:#8e44ad
```

---

## 进度概要

| Phase | 任务 | 状态 | 交付物 |
|-------|------|------|--------|
| **Phase 1** | **Kubernetes 客户端与代理层改造** | ✅ 已完成 | |
| | 任务 1.1: K8s 客户端封装 | ✅ 已完成 | `k8s-manager.ts`（1062 行）、`package.json` 依赖 |
| | 任务 1.2: 实例生命周期管理 | ✅ 已完成 | `instance-manager.ts` K8s 分支（create/start/stop/delete 全链路）、`types/instance.ts` 扩展 |
| | 任务 1.3: 持久化机制（PVC） | ✅ 已完成 | PVC 创建/删除逻辑，StorageClass 配置 |
| | 任务 1.4: 部署清单模板 | ✅ 已完成 | `k8s-pod.yaml`、`k8s-service.yaml`（程序化构建 + ConfigMap 注入） |
| | 任务 1.5: 代理层改造（HTTP/WS） | ✅ 已完成 | `instance-proxy.ts`、`instance-ws-proxy.ts` 完整 K8s 支持 |
| **增强** | **软删除与 UI 改进** | ✅ 已完成 | |
| | 软删除机制 | ✅ 已完成 | 存储/路由/API/前端完整链路 |
| | 部署类型图标 | ✅ 已完成 | `InstanceSwitcher.tsx` Docker/K8s 类型图标 |
| **Phase 2** | **集成测试** | ✅ 已完成 | |
| | 任务 2.1: 单元测试 | ✅ 已完成 | `k8s-manager.test.ts`（mock，50/50 通过） |
| | 任务 2.2: 集成测试 | ✅ 已完成 | `k8s-integration.test.ts`（AKS 集群，守护进程模式） |
| | 任务 2.3: Gateway 通信测试 | ✅ 已完成 | `k8s-gateway.test.ts`（WS 端到端，守护进程模式） |

**状态说明：** ✅ 已完成 | 🔶 部分完成 | ⏳ 待开始

---

## K8s 网络通信方案

### 现有 Docker 模式链路（R02 已实现）

浏览器通过 HTTP/WS 连接到 Channel Server，由 instance-proxy（HTTP）和 instance-ws-proxy（WS）通过 `localhost:{port}` 直接转发到 Docker 容器的 Gateway:18789。

- 前端请求 `/_instance/{port}/ws`（WS）或 `/_instance/{port}/*`（HTTP）
- 代理层通过端口号从 `instance-storage` 查找实例，验证状态
- 直接连接 `localhost:{port}`（Docker 端口映射到宿主机）

### K8s 模式链路设计

#### 方案选型

| 方案 | 原理 | 优点 | 缺点 |
|------|------|------|------|
| **A: K8s API Server Proxy（推荐）** | 通过 K8s API Server 的 Service Proxy 端点转发 | 无需暴露 NodePort，安全性高，已有 kubeconfig 认证 | 所有流量经过 API Server，有额外跳数 |
| B: NodePort Service | 每个 Pod 分配 NodePort 端口 | 链路最短，性能好 | 消耗端口范围（30000-32767），需开放防火墙 |
| C: ClusterIP（需 in-cluster） | Channel Server 也部署到 K8s 内部 | 性能最优 | 要求 Channel Server 进入 K8s，改动大 |

**推荐方案 A：K8s API Server Proxy**，原因：
1. Channel Server 当前运行在 K8s 集群外部（VM 上），不需要额外部署
2. 直接复用已有的 kubeconfig 认证，无需开放额外端口
3. 安全性最高，流量始终通过 K8s API Server 转发

#### 方案 A 详细链路

浏览器通过 HTTP/WS 连接到 Channel Server，由 instance-proxy 和 instance-ws-proxy 通过 K8s API Server 的 Service Proxy 端点（`/api/v1/namespaces/{ns}/services/{svc}/proxy/`）转发到 K8s Pod 的 Gateway:18789。认证使用 kubeconfig 中的 token。

**HTTP 代理目标 URL**：`https://{k8s-api-server}/api/v1/namespaces/{K8S_NAMESPACE}/services/openclaw-{instanceId}/proxy/{path}`（`K8S_NAMESPACE` 默认 `asdm-agentorbit`）

**WebSocket 代理目标 URL**：`wss://{k8s-api-server}/api/v1/namespaces/{K8S_NAMESPACE}/services/openclaw-{instanceId}/proxy/ws`

#### 代理路由方案

前端 API 路径保持不变，代理层根据实例类型自动选择后端：

| 实例类型 | 前端请求路径 | 代理层路由目标 |
|----------|-------------|---------------|
| Docker | `/_instance/{port}/ws` | `ws://localhost:{port}/ws` |
| Docker | `/_instance/{port}/*` | `http://localhost:{port}/*` |
| **K8s** | **`/_instance/{instanceId}/ws`** | `wss://{api-server}/api/v1/namespaces/{ns}/services/{svc}/proxy/ws` |
| **K8s** | **`/_instance/{instanceId}/*`** | `https://{api-server}/api/v1/namespaces/{ns}/services/{svc}/proxy/*` |

> **关键设计**：K8s 实例路由使用 `instanceId`（如 `oc-m3abc123`）而非端口号。代理层通过正则 `/_instance/oc-[^/]+` 区分 Docker（纯数字）和 K8s（oc- 前缀）实例。

#### 连接建立流程

1. 前端发送 WS 连接: `ws://channel-server/_instance/oc-m3abc123/ws`
2. instance-ws-proxy 收到 upgrade 请求
3. `extractInstanceId()` 从路径提取 instanceId = "oc-m3abc123"
4. `validateInstance()` 查询 instance-storage：找到实例，确认 `type === 'kubernetes'` 且 `status === 'running'`
5. `K8sManager.getServiceProxyWsUrl(instanceId)` 生成目标 URL
6. 使用 `@kubernetes/client-node` 的 API Server 代理发起 WebSocket 连接，携带 kubeconfig 中的 token 认证
7. 完成 Gateway 握手（connect.challenge → connect.request → connect.response）
8. 双向代理建立，与 Docker 模式完全一致

#### WebSocket 连接时序图

```mermaid
sequenceDiagram
    participant B as 浏览器（前端）
    participant CS as Channel Server
    participant ISP as instance-ws-proxy
    participant IS as instance-storage
    participant KM as K8sManager
    participant AS as K8s API Server
    participant GW as OpenClaw Gateway<br/>（K8s Pod）

    B->>CS: WebSocket Upgrade<br/>/_instance/oc-m3abc123/ws
    CS->>ISP: 转发 Upgrade 请求
    ISP->>ISP: extractInstanceId()<br/>→ instanceId = "oc-m3abc123"
    ISP->>IS: validateInstance(instanceId)
    IS-->>ISP: 实例信息<br/>type: "kubernetes"<br/>status: "running"
    ISP->>KM: getServiceProxyWsUrl(instanceId)
    KM-->>ISP: wss://{api-server}/api/v1/namespaces/<br/>asdm-agentorbit/services/<br/>openclaw-oc-m3abc123/proxy/ws
    ISP->>KM: getAuthToken()
    KM-->>ISP: Bearer token
    ISP->>AS: WebSocket Upgrade<br/>Authorization: Bearer {token}
    Note over ISP,AS: K8s API Server 验证 token 和 RBAC 权限
    AS->>GW: 转发到 Service → Pod
    GW-->>AS: Upgrade 101 Switching Protocols
    AS-->>ISP: WebSocket 连接建立
    ISP-->>CS: WebSocket 连接建立
    CS-->>B: WebSocket 连接建立

    Note over B,GW: === Gateway 握手 ===
    GW->>ISP: connect.challenge
    ISP->>CS: connect.challenge
    CS->>B: connect.challenge
    B->>CS: connect.request
    CS->>ISP: connect.request
    ISP->>GW: connect.request
    GW->>ISP: connect.response
    ISP->>CS: connect.response
    CS->>B: connect.response

    Note over B,GW: === 双向代理（数据传输） ===
    B->>CS: 用户消息
    CS->>ISP: 转发消息
    ISP->>GW: 转发消息
    GW->>ISP: 流式回复
    ISP->>CS: 转发回复
    CS->>B: 转发回复
```

#### HTTP 代理时序图

```mermaid
sequenceDiagram
    participant B as 浏览器（前端）
    participant CS as Channel Server
    participant IP as instance-proxy
    participant IS as instance-storage
    participant KM as K8sManager
    participant AS as K8s API Server
    participant GW as OpenClaw Gateway<br/>（K8s Pod）

    B->>CS: HTTP GET<br/>/_instance/oc-m3abc123/healthz
    CS->>IP: 转发请求
    IP->>IP: extractInstanceId()<br/>→ instanceId = "oc-m3abc123"
    IP->>IS: validateInstance(instanceId)
    IS-->>IP: 实例信息<br/>type: "kubernetes"<br/>status: "running"
    IP->>KM: getServiceProxyUrl(instanceId, "/healthz")
    KM-->>IP: https://{api-server}/api/v1/namespaces/<br/>asdm-agentorbit/services/<br/>openclaw-oc-m3abc123/proxy/healthz
    IP->>AS: HTTP GET<br/>Authorization: Bearer {token}
    Note over IP,AS: K8s API Server 验证 token 和 RBAC 权限
    AS->>GW: 转发到 Service → Pod
    GW-->>AS: HTTP 200 OK
    AS-->>IP: HTTP 200 OK
    IP-->>CS: HTTP 200 OK
    CS-->>B: HTTP 200 OK
```

#### K8sManager 网络相关接口设计

| 方法 | 说明 |
|------|------|
| `getServiceProxyUrl(instanceId, path)` | 返回 HTTP 代理目标 URL（K8s API Server Service Proxy） |
| `getServiceProxyWsUrl(instanceId)` | 返回 WebSocket 代理目标 URL |
| `createProxyWebSocket(instanceId, path)` | 创建携带 kubeconfig token 认证的 WebSocket 连接 |
| `getAuthToken()` | 获取当前 kubeconfig 中的 Bearer token |

#### instance-proxy.ts 修改要点

- 路径解析支持 `oc-` 前缀的 K8s 实例 ID（Docker 为纯数字端口）
- K8s 实例：使用 `K8sManager.getServiceProxyUrl()` 作为目标 URL，请求头携带 Bearer token 认证
- K8s API Server 通常使用自签证书，axios 请求需设置 `rejectUnauthorized: false`

#### instance-ws-proxy.ts 修改要点

- `extractPortFromPath` 改为 `extractInstanceIdFromPath`，支持 Docker（纯数字端口）和 K8s（`oc-` 前缀 ID）两种格式
- K8s 实例：使用 `K8sManager.createProxyWebSocket()` 建立连接，携带认证头 + 跳过 TLS 验证
- 从 `validateInstance` 返回值中获取实例的 `type`，据此选择 Docker 或 K8s 连接方式

#### K8s 认证与环境变量

| 环境变量 | 说明 | 默认值 |
|----------|------|--------|
| `KUBECONFIG` | kubeconfig 文件路径 | `~/.kube/config` |
| `K8S_NAMESPACE` | 目标命名空间 | `asdm-agentorbit` |
| `K8S_API_SERVER` | K8s API Server 地址（可选，kubeconfig 中已包含） | 从 kubeconfig 读取 |
| `K8S_SKIP_TLS_VERIFY` | 跳过 TLS 证书验证 | `true`（开发/测试环境） |

#### K8s Service 模板（更新）

R03 使用 ClusterIP Service + K8s API Server Proxy 方案。Service 仅集群内可访问，集群外部通过 API Server 的 `/api/v1/namespaces/{ns}/services/{svc}/proxy/` 端点转发。

Service 资源：名称为 `openclaw-{instanceId}`，selector 匹配 `app: openclaw, instance: {instanceId}`，暴露 18789 端口（gateway），不指定 type（默认 ClusterIP）。

---

## 文件变更清单

### 新建文件（9 个）

| # | 文件路径 | 对应任务 | 状态 | 说明 |
|---|----------|----------|------|------|
| 1 | `server/src/services/k8s-manager.ts` | 1.1 | ✅ | K8s 客户端封装（1062 行），含 Pod/Service/PVC/ConfigMap CRUD、日志获取、状态查询、API Server Proxy、metrics-server 统计 |
| 2 | `server/config/templates/k8s-pod.yaml` | 1.4 | ✅ | Pod 部署清单模板（参考用），实际使用程序化构建 |
| 3 | `server/config/templates/k8s-service.yaml` | 1.4 | ✅ | ClusterIP Service 模板（参考用），实际使用程序化构建 |
| 4 | `server/src/__tests__/services/k8s-manager.test.ts` | 2.1 | ✅ | K8s 客户端单元测试（mock K8s API，50 个测试用例） |
| 5 | `server/src/__tests__/services/k8s-integration.test.ts` | 2.2 | ✅ | 端到端 K8s 实例生命周期测试（守护进程模式） |
| 6 | `server/src/__tests__/services/k8s-gateway.test.ts` | 2.3 | ✅ | Gateway WebSocket 通信测试（守护进程模式） |
| 7 | `asdm-agentorbit/docs/R03/R03-Phase1-Implementation.md` | Phase 1 | ❌ 未创建 | Phase 1 实施文档（代码细节见 k8s-manager.ts） |
| 8 | `asdm-agentorbit/docs/R03/R03-Phase1-TestReport.md` | Phase 1 | ❌ 未创建 | Phase 1 测试报告（测试结果合并至 Phase 2 报告） |
| 9 | `asdm-agentorbit/docs/R03/R03-Phase2-TestReport.md` | Phase 2 | ✅ | Phase 2 测试报告 |

### 修改文件（8 个）

| # | 文件路径 | 对应任务 | 状态 | 修改内容 |
|---|----------|----------|------|----------|
| 1 | `server/src/services/instance-manager.ts` | 1.2 | ✅ | 引入 `K8sManager`，实现 K8s 实例完整生命周期（createK8sInstance 含失败回滚、start/stop/delete/syncStatus/getStats/getLogs） |
| 2 | `server/src/types/instance.ts` | 1.2 + 增强 | ✅ | `InstanceMetadata` 补充 `pvcConfigName?`、`pvcWorkspaceName?`；`Instance` 添加 `deleted?`、`deletedAt?` 软删除字段 |
| 3 | `server/src/services/instance-storage.ts` | 增强 | ✅ | 软删除机制：`deleteInstance` 改为标记删除，新增 `getDeletedInstances()`、`permanentDeleteInstance()`、`restoreInstance()`，查询方法过滤已删除实例 |
| 4 | `server/src/middleware/instance-proxy.ts` | 1.5 | ✅ | 路径解析支持 `oc-` 前缀 K8s ID；K8s 实例使用 `K8sManager.getServiceProxyUrl()` + Bearer Token + `rejectUnauthorized: false` |
| 5 | `server/src/services/instance-ws-proxy.ts` | 1.5 | ✅ | `extractInstanceIdFromPath` 支持 Docker/K8s；K8s 使用 `K8sManager.createProxyWebSocket()` 建立 WSS 连接 |
| 6 | `server/src/routes/instances.ts` | 增强 | ✅ | 新增软删除 API 端点：`GET /deleted`、`POST /deleted/:id/restore`、`DELETE /deleted/:id` |
| 7 | `server/package.json` | 1.1 | ✅ | 新增依赖 `@kubernetes/client-node`、`https-proxy-agent` |
| 8 | `web/src/**` | 增强 | ✅ | 前端类型同步 `deleted/deletedAt`；`apiClient.ts` 新增 3 个软删除 API 方法；`InstanceSwitcher.tsx` 添加 `DeploymentIcon` Docker/K8s 类型图标 |

### 不需要修改的文件（R02 已完成，直接复用）

| 文件 | 说明 |
|------|------|
| `server/src/services/docker-manager.ts` | Docker 管理器独立运行，不受 K8s 影响 |
| `server/src/config/templates/openclaw.json` | 配置模板通用，Docker/K8s 共用（K8s 通过 ConfigMap 注入） |

---

## 分阶段实施计划

### Phase 1: Kubernetes 客户端与代理层改造

**目标**：实现 K8s 集群上的 Pod 管理，并改造代理层支持 K8s 实例的网络通信

#### 任务 1.1: K8s 客户端封装

封装 Kubernetes API（使用 `@kubernetes/client-node` 库），参考 `docker-manager.ts` 接口设计模式。

**核心能力**：

| 方法 | 功能 | 对应 K8s API |
|------|------|-------------|
| `createPod(instanceId, config)` | 创建 OpenClaw Pod | Pod POST |
| `deletePod(instanceId)` | 删除 Pod | Pod DELETE |
| `getPodStatus(instanceId)` | 查询 Pod 状态 | Pod GET |
| `listPods()` | 列出所有 OpenClaw Pod | Pod LIST（label selector） |
| `createService(instanceId)` | 创建 ClusterIP Service | Service POST |
| `deleteService(instanceId)` | 删除 Service | Service DELETE |
| `createPVC(name, size, storageClass)` | 创建 PVC | PVC POST |
| `deletePVC(name)` | 删除 PVC | PVC DELETE |
| `getPodLogs(instanceId, tailLines)` | 获取 Pod 日志 | Pod LOG |
| `syncAllInstanceStatus()` | 批量同步 Pod 状态 | Pod LIST |

**网络接口**（用于代理层）：

| 方法 | 功能 |
|------|------|
| `getServiceProxyUrl(instanceId, path)` | 返回 HTTP 代理目标 URL（K8s API Server Service Proxy） |
| `getServiceProxyWsUrl(instanceId)` | 返回 WebSocket 代理目标 URL |
| `createProxyWebSocket(instanceId, path)` | 创建携带 kubeconfig token 认证的 WebSocket 连接 |
| `getAuthToken()` | 获取当前 kubeconfig 中的 Bearer token |

**初始化**：

- 从 `KUBECONFIG` 环境变量或默认路径 `~/.kube/config` 加载 kubeconfig
- 从 kubeconfig 中读取 API Server 地址、认证 token、CA 证书
- 自动加载 `K8S_NAMESPACE` 环境变量（默认 `asdm-agentorbit`）

**Pod 状态映射**：

| Pod phase / condition | 实例状态 | 说明 |
|----------------------|----------|------|
| `Pending` + `Initialized=True` | `creating` | Pod 已创建，等待调度或镜像拉取 |
| `Running` + `ready=True` | `running` | Pod 运行中，健康检查通过 |
| `Running` + `ready=False` | `starting` | 容器已启动，等待就绪探针通过 |
| `Succeeded` | `stopped` | 正常退出（R03 不预期，restartPolicy=Always） |
| `Failed` | `error` | 崩溃退出，可能是 OOM 或启动失败 |
| `Unknown` | `error` | 无法获取状态（节点失联等） |
| Pod 不存在 | `stopped` | Pod 已被删除（停止/删除后） |

**交付物**：`server/src/services/k8s-manager.ts`、`server/package.json`（新增 `@kubernetes/client-node` 依赖）

#### 任务 1.2: 实例生命周期管理

在 `instance-manager.ts` 中实现 K8s 实例的完整生命周期，替换所有 `type === 'kubernetes'` 分支中的 `console.log` 占位符。

**创建实例**流程：

1. 生成唯一实例 ID：`oc-{timestamp}{random}`
2. 生成认证 Token：`sk-oc-{timestamp}{random}`
3. 调用 `K8sManager.createPVC()` 创建 Config PVC 和 Workspace PVC
4. 使用任务 1.4 的 Pod 模板创建 Pod
5. 调用 `K8sManager.createService()` 创建 ClusterIP Service
6. 轮询 `K8sManager.getPodStatus()` 等待 Pod Ready（超时 120s）
7. 保存实例记录到 instance-storage，标记状态为 `running`

**其他生命周期操作**：

| 操作 | K8s 行为 | Service | PVC |
|------|---------|---------|-----|
| 启动 | 重新创建 Pod | 保留 | 保留 |
| 停止 | 删除 Pod | 保留 | 保留 |
| 删除 | 删除 Pod + Service | 删除 | 按 `removeData` 参数决定 |
| 状态同步 | 查询 Pod phase/conditions | — | — |

**类型扩展**（`types/instance.ts`）：

`InstanceMetadata` 新增字段：`pvcConfigName?: string`、`pvcWorkspaceName?: string`

**交付物**：`server/src/services/instance-manager.ts`（K8s 分支）、`server/src/types/instance.ts`（扩展）

#### 任务 1.3: 持久化机制（PVC）

使用 AKS 的 `managed-csi` StorageClass（disk.csi.azure.com）动态创建 PV。

**资源清单**：

| PVC 名称模式 | 用途 | 大小 | StorageClass |
|--------------|------|------|-------------|
| `openclaw-{instanceId}-config` | 配置文件 | 1Gi | `managed-csi`（默认） |
| `openclaw-{instanceId}-workspace` | 工作区数据 | 10Gi | `managed-csi`（默认） |

**卷挂载点**：

| PVC | 容器内路径 | 权限 |
|-----|-----------|------|
| config PVC | `/home/node/.openclaw` | node 用户（R02 验证） |
| workspace PVC | `/home/node/workspace` | node 用户 |

> **注意**：容器以 `node` 用户运行，挂载点必须使用 `/home/node/.openclaw`，不能使用 `/root/.openclaw`（R02 中已验证的权限约束）。首次挂载时需在 PVC 初始化脚本中设置 `chown -R node:node` 目录权限。

**配置项**：

| 环境变量 | 说明 | 默认值 |
|----------|------|--------|
| `STORAGE_CLASS` | StorageClass 名称 | `managed-csi` |
| `CONFIG_STORAGE_SIZE` | 配置存储大小 | `1Gi` |
| `WORKSPACE_STORAGE_SIZE` | 工作区存储大小 | `10Gi` |

**交付物**：`k8s-manager.ts` 中的 PVC 管理方法、PVC 初始化权限脚本（initContainer 或 postStart hook）

#### 任务 1.4: 部署清单模板

设计 K8s 资源清单模板（参考 R02 的 `config/templates/openclaw.json` 模板机制）。

**模板加载与渲染机制**：

- K8sManager 在初始化时读取 `config/templates/k8s-pod.yaml` 和 `k8s-service.yaml` 模板文件
- 使用正则替换 `${VAR}` 占位符（与 R02 的 `openclaw.json` 模板机制一致），将 `{instanceId}`、`{namespace}` 等变量替换为实际值
- 渲染后的 YAML 通过 `@kubernetes/client-node` 的 `createNamespacedPod` / `createNamespacedService` API 提交到 K8s 集群

**Pod 模板**（`k8s-pod.yaml`）：

- 名称：`openclaw-{instanceId}`，namespace 从 `K8S_NAMESPACE` 读取
- labels：`app: openclaw, instance: {instanceId}`
- 容器镜像：`OPENCLAW_IMAGE`（默认 `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest`）
- 端口：containerPort 18789（gateway）
- 启动命令：`node openclaw.mjs gateway --allow-unconfigured --bind lan`
- 环境变量：`OPENCLAW_CONFIG_PATH=/home/node/.openclaw/openclaw.json`，其他从 `.env` 注入
- 资源限制：requests/limits 均为 2 CPU / 4Gi 内存
- 健康检查：
  - livenessProbe：`/healthz`，initialDelaySeconds 60，periodSeconds 30，timeoutSeconds 10，failureThreshold 3
  - readinessProbe：`/readyz`，initialDelaySeconds 10，periodSeconds 10
- 卷挂载：config PVC → `/home/node/.openclaw`，workspace PVC → `/home/node/workspace`
- restartPolicy：Always
- imagePullSecrets：引用 `regcred` Secret（用于拉取私有 Registry 镜像）
- **initContainer**：在主容器启动前，将 PVC 挂载目录的所有权设置为 `node:node`（uid:1000, gid:1000），解决容器以非 root 用户运行时的权限问题（参考 R02 经验教训）

**Service 模板**（`k8s-service.yaml`）：

- 名称：`openclaw-{instanceId}`，ClusterIP 类型
- selector：`app: openclaw, instance: {instanceId}`
- 端口：18789 → 18789（gateway）
- 通过 K8s API Server Proxy 从集群外部访问

**交付物**：`server/config/templates/k8s-pod.yaml`、`server/config/templates/k8s-service.yaml`

#### 任务 1.5: 代理层改造（HTTP/WS）

改造 R02 已有的代理层，使其同时支持 Docker 和 K8s 两种实例类型的网络通信。

**路由区分规则**：

- Docker 实例：路径中 ID 为纯数字（如 `/_instance/18800/ws`）
- K8s 实例：路径中 ID 以 `oc-` 为前缀（如 `/_instance/oc-m3abc123/ws`）
- 代理层通过正则 `/_instance/oc-[^/]+` 自动区分

**instance-proxy.ts 修改**：

- `extractPortFromPath` 升级为 `extractInstanceIdFromPath`，返回值同时包含实例 ID 和实例类型标识
- K8s 实例：使用 `K8sManager.getServiceProxyUrl()` 作为目标 URL
- K8s 实例：请求头携带 `Authorization: Bearer {token}` 认证
- K8s API Server 使用自签证书，axios 请求设置 `rejectUnauthorized: false`
- Docker 实例：保持现有逻辑不变（`http://localhost:{port}`）

**instance-ws-proxy.ts 修改**：

- `extractPortFromPath` 升级为 `extractInstanceIdFromPath`
- K8s 实例：使用 `K8sManager.createProxyWebSocket()` 建立连接
- K8s 实例：WebSocket 连接携带认证头 + 跳过 TLS 验证
- Docker 实例：保持现有逻辑不变（`ws://localhost:{port}/ws`）
- `validateInstance` 返回值中需包含实例的 `type` 字段，据此选择连接方式

**交付物**：`server/src/middleware/instance-proxy.ts`、`server/src/services/instance-ws-proxy.ts`

**验收标准（Phase 1 整体）**：

- K8sManager 成功连接到 AKS 测试集群
- 能够创建/删除 Pod、Service 和 PVC
- Pod 健康检查正常（liveness/readiness 通过）
- 实例状态与 Pod 状态同步（creating → running → stopped）
- PVC 持久化数据在 Pod 重启后保留
- `instances.json` 数据在创建/停止/启动/删除后保持一致
- HTTP 代理通过 K8s API Server Proxy 成功转发请求
- WebSocket 代理通过 K8s API Server Proxy 成功建立双向通信

---

### Phase 2: 集成测试

**目标**：在 AKS 测试集群上全面验证 Kubernetes 集成的功能和稳定性

#### 任务 2.1: 单元测试

使用 mock K8s API 测试 K8sManager 的各方法，不依赖真实集群。

**测试覆盖**：

| 测试项 | 验证内容 |
|--------|----------|
| 连接初始化 | kubeconfig 加载、API Server 地址解析、token 获取 |
| Pod 管理 | createPod 参数正确性、deletePod 调用、getPodStatus 状态映射 |
| Service 管理 | createService selector 和 port 正确性 |
| PVC 管理 | createPVC size 和 storageClass 参数、deletePVC 清理 |
| URL 生成 | getServiceProxyUrl/getServiceProxyWsUrl 格式正确性 |
| 状态映射 | Pod phase（Pending/Running/Succeeded/Failed）→ 实例状态映射 |
| 错误处理 | K8s API 返回 404/500 时的异常处理、token 过期重试 |

**交付物**：`server/src/__tests__/services/k8s-manager.test.ts`

#### 任务 2.2: 集成测试

在 AKS 测试集群（asdm-agentorbit-cluster01）上执行端到端实例生命周期测试。

**测试流程**（参考 R02 测试体系，实际实现 18 步，含 setup/cleanup/consistency check）：

| # | 测试步骤 | 验证内容 | 结果 |
|---|----------|----------|------|
| 1 | 创建 K8s 实例 | Pod、Service、PVC (2) 创建成功，Pod 状态变为 Running | ✅ |
| 2 | 健康检查 | Liveness/Readiness Probe 通过，`/healthz` 返回 200 | ✅ |
| 3 | HTTP 代理访问 | 通过 K8s API Server Proxy 转发 `/_instance/{instanceId}/healthz` | ✅ |
| 4 | ConfigMap 注入验证 | openclaw.json 存在于 Pod 内，workspace 目录正确 | ✅ |
| 5 | 停止实例 | Pod 删除，Service 和 PVC 保留，状态变为 `stopped` | ✅ |
| 6 | 启动实例 | Pod 重新创建，数据保留，healthz 通过 | ✅ |
| 7 | 软删除 | Pod+Service 删除，PVC 保留，`deleted=true` | ✅ |
| 8 | 恢复实例 | 实例恢复，`deleted=false` | ✅ |
| 9 | 删除实例（清除数据） | 全部 K8s 资源（Pod/Service/PVC）清除 | ✅ |
| 10 | 状态同步 | `syncAllInstanceStatus()` 正确反映 running 状态 | ✅ |
| 11 | 多实例创建 | 2 个顺序创建的实例独立运行（JSON 文件不支持并发写入） | ✅ |
| 12 | 软删除 API | GET /deleted、restore、permanentDelete 全链路 | ✅ |

**环境要求**：

- AKS 集群可用（`kubectl get nodes` 返回 Ready）
- 镜像可从 Registry 拉取（需确保 K8s 集群的镜像拉取权限已配置）
- StorageClass `managed-csi` 可正常创建 PV

**交付物**：`server/src/__tests__/services/k8s-integration.test.ts`

#### 任务 2.3: Gateway 通信测试

验证通过 K8s API Server Proxy 进行的 Gateway WebSocket 端到端通信。

**测试覆盖**：

| # | 测试项 | 验证内容 | 结果 |
|---|--------|----------|------|
| 1 | WebSocket 连接 | 通过 `/_instance/{instanceId}/ws` 建立 WS 连接 | ✅ |
| 2 | Gateway 握手 | connect.challenge → connect.request → connect.response 完整流程 | ✅ |
| 3 | Bearer token 认证 | K8s API Server 接受 Bearer token | ✅ |
| 4 | TLS 验证跳过 | K8s API Server 自签证书不影响 WS 连接 | ✅ |
| 5 | 双向消息 | chat.send 请求收到响应 | ✅ |
| 6 | 并发连接 | 3 个并发 WS 连接全部建立 | ✅ |
| 7 | HTTP 代理健康检查 | `/_instance/{id}/healthz` 通过 K8s Proxy | ✅ |

**交付物**：`server/src/__tests__/services/k8s-gateway.test.ts`

**验收标准（Phase 2 整体）**：

- 单元测试全部通过（mock 环境）：**50/50** ✅
- 集成测试全部通过（AKS 集群，12 个测试步骤）：**18/18** ✅（含 18 步测试，含实例创建/停止/启动/删除/软删除/恢复/API 全链路）
- Gateway WebSocket 端到端通信正常（7 个测试项）：**12/12** ✅（含 WS 连接/握手/认证/TLS/双向消息/并发连接/HTTP 代理）
- `instances.json` 数据一致性验证通过 ✅
- **总测试数：80/80 全部通过，总耗时 ~468.4s**

---

## 技术选型

| 组件 | 技术选型 | 版本要求 | 说明 |
|------|----------|----------|------|
| K8s SDK | @kubernetes/client-node | 0.20+ | Node.js Kubernetes API 客户端 |
| Kubernetes | — | 1.22+ | API Server Proxy 使用标准格式，无废弃风险 |
| 状态存储 | JSON 文件 | 复用 R02 已实现的 `server/data/instances/` |
| 镜像 | asdmimages.azurecr.io/openclaw/asdm-openclaw:latest | 复用 R02 Phase 0 构建的镜像 |
| 配置模板 | config/templates/ | 复用 R02 的 `${ENV_VAR}` 环境变量注入机制；K8s 通过 ConfigMap + initContainer 注入 |
| 实例代理 | WebSocket + HTTP 代理 | 复用 R02 的 `instance-ws-proxy.ts`（WS）+ `instance-proxy.ts`（HTTP），均已完成 K8s 支持 |
| 前端管理界面 | React + Zustand | 复用 R02 Phase 3 组件，新增 `DeploymentIcon` 类型图标 + 软删除 API 支持 |

## 持久化机制总览

| 部署模式 | 持久化方式 | 数据内容 |
|----------|------------|----------|
| Docker 主机（R02） | 宿主机目录挂载 | 配置文件 + 工作区数据 |
| Kubernetes（R03） | PersistentVolumeClaim | 配置文件 + 工作区数据 |

### 持久化数据内容

- **配置文件**：`openclaw.json`、`.env` 等
- **工作区数据**：
  - 对话历史（memory/history）
  - 向量存储（memory/vectors）
  - 工具配置（tools/）
  - 用户上传文件

### 实例生命周期与数据关系

| 操作 | Docker 数据（R02） | Kubernetes 数据（R03） |
|------|-------------------|----------------------|
| 创建实例 | 创建数据目录 | 创建 PVC |
| 启动实例 | 挂载卷到容器 | Pod 挂载 PVC |
| 停止实例 | 数据保留 | PVC 保留 |
| 删除实例 | 软删除记录 + 可选删除目录 | 软删除记录 + 可选删除 PVC（`?removeData=true`） |
| 恢复实例 | 取消软删除标记 | 取消软删除标记（PVC 仍保留） |
| 永久删除 | 物理移除记录 | 物理移除记录 + 可选删除 PVC |

---

## 实施顺序建议

1. **任务 1.1 优先**：K8s 客户端封装（`k8s-manager.ts`）是所有后续工作的基础
2. **任务 1.4 可与 1.1 并行**：部署清单模板（YAML 文件）不依赖代码，可同步设计
3. **任务 1.2 和 1.3 紧随其后**：生命周期管理依赖 1.1 的 K8sManager 方法，持久化机制与 1.2 紧密关联
4. **任务 1.5 依赖 1.1**：代理层改造需要 K8sManager 的网络接口（getServiceProxyUrl/createProxyWebSocket）
5. **任务 2.1 依赖 1.1**：单元测试可先于完整生命周期实现
6. **任务 2.2 和 2.3 依赖 Phase 1 全部完成**：集成测试和通信测试需要完整的 K8s 实例管理 + 代理层

---

## 风险与挑战

1. **K8s 集群连接**：kubeconfig 配置和权限管理（可参考 R02 的 Docker socket 连接模式）
2. **镜像拉取权限**：私有 Registry 需配置 imagePullSecrets 或集群级别的认证授权，否则 Pod 创建会因 ImagePullBackOff 失败
3. **PVC 首次挂载权限**：Azure Disk PVC 首次挂载时根目录属主为 root，需通过 initContainer 执行 `chown` 解决 node 用户权限问题
4. **Pod 启动时间**：K8s Pod 启动比 Docker 容器慢（镜像拉取、调度、initContainer），创建实例等待超时建议设为 180s（Docker 为 120s）
5. **API Server Proxy 性能**：所有 WebSocket 流量经过 K8s API Server，高并发时可能成为瓶颈（初期实例数量少，影响可控）
6. **kubeconfig token 过期**：Azure AD token 有效期通常 1 小时，需实现 token 刷新机制或使用 kubelogin 自动刷新
7. **资源配额**：K8s namespace 级别的 ResourceQuota 可能限制可创建的 Pod/PVC 数量
8. **容器权限**：与 R02 相同，容器以 `node` 用户运行，挂载点需使用 `/home/node/.openclaw`

## R02 已验证的经验教训（适用于 K8s）

| 问题 | K8s 中的应对 |
|------|-------------|
| 容器内权限错误 | 挂载点使用 `/home/node/.openclaw`（不是 `/root/.openclaw`） |
| Gateway 网络不可达 | CMD 使用 `--bind lan`，配置 `dangerouslyAllowHostHeaderOriginFallback: true` |
| 内存不足导致 OOM | 默认内存设为 4Gi（至少需要 4Gi） |
| 健康检查工具缺失 | 使用 `node -e "fetch(...)"` 替代 curl |
| 配置模板解析失败 | 使用正则 `${VAR}` 替换，确保生成的 JSON5 合法 |
| 删除未清理数据 | 实现 `?removeData=true` 参数控制 PVC 删除 |

---

## Phase 1 实现详情

### K8sManager 核心方法（已实现）

| 分类 | 方法 | 说明 |
|------|------|------|
| **初始化** | `initialize()` | 测试 API Server 连通性 + 自动创建 namespace（含 403/404 处理） |
| | `ensureNamespace()` | 幂等创建 namespace |
| | `testConnection()` | 测试 K8s 连接 |
| | `getClusterInfo()` | 获取集群信息（API Server、版本） |
| **Pod 管理** | `createPod(config)` | 创建 OpenClaw Pod（含 ConfigMap + initContainer + 探针） |
| | `deletePod(instanceId)` | 删除 Pod 及关联 ConfigMap |
| | `getPodStatus(instanceId)` | 查询 Pod 状态（phase、ready、IP、containerStatus） |
| | `listPods()` | 列出所有 OpenClaw Pod（labelSelector=app=openclaw） |
| | `getPodLogs(instanceId, tailLines)` | 获取 Pod 容器日志 |
| | `getPodStats(instanceId)` | 资源统计（优先 metrics-server，降级 limits） |
| | `waitForPodReady(instanceId, timeout)` | 等待 Pod 就绪（最长 180s） |
| | `getInstanceStatus(instanceId)` | Pod 状态 → InstanceStatus 映射 |
| **Service 管理** | `createService(instanceId)` | 创建 ClusterIP Service |
| | `deleteService(instanceId)` | 删除 Service |
| **PVC 管理** | `createPVC(name, size)` | 创建 PVC |
| | `deletePVC(name)` | 删除 PVC |
| | `createInstancePVCs(instanceId)` | 批量创建 config + workspace PVC |
| | `deleteInstancePVCs(instanceId, removeData)` | 按 removeData 参数决定是否删除 PVC |
| **网络代理** | `getServiceProxyUrl(instanceId, path)` | HTTP 代理目标 URL（K8s API Server Service Proxy） |
| | `getServiceProxyWsUrl(instanceId, wsPath)` | WebSocket 代理目标 URL（wss://） |
| | `createProxyWebSocket(instanceId, wsPath)` | 创建到 K8s Pod 的 WSS 连接 |
| | `getAuthToken()` | 获取 Bearer Token |
| | `createHttpsAgent()` | HTTPS Agent（可跳过 TLS） |
| | `createProxyAgent()` | WebSocket 代理 Agent（HttpsProxyAgent） |
| **ConfigMap** | `createConfigMapFromTemplate(...)` | 渲染 openclaw.json 并创建 ConfigMap |
| | `renderOpenclawConfig(envVars)` | 从模板渲染 openclaw.json（替换 `${VAR}`） |
| | `getTemplateEnvVars(config?)` | 收集 19 个模板变量 + 动态变量 |

### 实现与设计差异

| 计划 | 实际实现 | 原因 |
|------|---------|------|
| 读取 YAML 模板文件渲染 | 程序化构建 Pod/Service 对象（TypeScript） | 更灵活，动态计算 CPU/内存比例、堆限制等，避免 YAML 模板变量替换的复杂性 |
| 仅 openclaw.json 模板 | 实际仍读取 `config/templates/openclaw.json` | ConfigMap 注入使用模板渲染机制 |
| 基本的 K8s 统计 | metrics-server 实时统计 + 降级方案 | 通过 `metrics.k8s.io/v1beta1` 获取 CPU/内存使用量，不可用时降级返回 limits |
| 路由使用 `extractPortFromPath` | 改为 `extractInstanceIdFromPath` | 支持 Docker（纯数字端口）和 K8s（oc- 前缀 ID）两种格式 |
| 硬删除实例记录 | 软删除（`deleted: true` + `deletedAt`） | 保留 PVC/Vol 位置信息，支持后续查询和恢复 |

### 软删除机制（增强功能）

删除实例时不再从 `instances.json` 物理移除记录，而是标记 `deleted: true` + `deletedAt` 时间戳，保留 PVC/Vol 位置信息。

**API 端点**：

| 端点 | 方法 | 说明 |
|------|------|------|
| `GET /api/instances/deleted` | GET | 查看已软删除实例（含 PVC/Vol 信息） |
| `POST /api/instances/deleted/:id/restore` | POST | 恢复实例 |
| `DELETE /api/instances/deleted/:id?removeData=true` | DELETE | 永久删除（物理移除记录 + 可选清除 PVC） |

**前端支持**：
- `apiClient.ts` 新增 `getDeletedInstances()`、`restoreInstance()`、`permanentDeleteInstance()`
- `Instance` 类型同步 `deleted` / `deletedAt` 字段

### 部署类型图标（增强功能）

`InstanceSwitcher.tsx` 中添加了 `DeploymentIcon` 组件，区分 Docker 和 K8s 实例：

- **Docker**：蓝色容器格栅图标 + `Docker` 标签
- **K8s**：紫色三层六边形图标 + `K8s` 标签

应用于触发按钮（左侧图标）和下拉列表项（图标 + 标签）。

### Bug 修复

| 问题 | 修复 |
|------|------|
| `ws://localhost:NaN/ws`（Docker 实例 WS 代理 NaN 端口） | `connectToGateway` 和 `instance-proxy` 中 Docker 分支优先使用 `instance.port` 而非 `parseInt(instanceId)` |
