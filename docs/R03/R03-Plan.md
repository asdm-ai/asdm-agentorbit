# ASDM OpenClaw Channel Kubernetes 集成方案

## 项目概述

本文档规划 ASDM OpenClaw Channel 与 Kubernetes 的集成方案，在 Docker 集成（R02）的基础上实现以下目标：

1. **Kubernetes 模式**：在 K8s 集群上创建 Pod，部署 OpenClaw 实例并连接到当前会话
2. **多实例管理**：支持用户创建多个实例并在实例间切换（基础设施已在 R02 Phase 1 中完成）
3. **统一管理**：Docker 和 Kubernetes 实例通过同一套 API 管理

**前置依赖**：

- [R02 Phase 0](../R02/R02-Phase0-TestReport.md) - OpenClaw 镜像已构建并推送到 ACR
- [R02 Phase 1](../R02/R02-Phase1-Implementation.md) - 基础设施（类型系统、API、存储层）已完成
- [R02 Phase 2](../R02/R02-Phase2-TestReport.md) - Docker 集成已完成，可参考 Docker 实现模式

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
│  │  │ DockerManager    │  │ K8sManager       │  ← 本文档重点           │   │
│  │  │ (Docker API)     │  │ (K8s API)        │                        │   │
│  │  └──────────────────┘  └──────────────────┘                        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
           │                                           │
           ▼                                           ▼
┌─────────────────────────┐            ┌─────────────────────────────────────┐
│   Docker Host           │            │   Kubernetes Cluster                │
│  (R02 已实现)           │            │  ┌────────────────────────────────┐ │
│                         │            │  │ Pod 1                          │ │
│                         │            │  │ OpenClaw Gateway              │ │
│                         │            │  │ Port: 18789                    │ │
│                         │            │  └────────────────────────────────┘ │
│                         │            │  ┌────────────────────────────────┐ │
│                         │            │  │ Pod 2                          │ │
│                         │            │  │ OpenClaw Gateway              │ │
│                         │            │  │ Port: 18789                    │ │
│                         │            │  └────────────────────────────────┘ │
└─────────────────────────┘            └─────────────────────────────────────┘
```

---

## 进度概要

| Phase | 任务 | 状态 | 备注 |
|-------|------|------|------|
| **Phase 1** | **Kubernetes 客户端封装** | ⏳ 待开始 | |
| | 任务 1.1: Kubernetes 客户端封装 | ⏳ 待开始 | @kubernetes/client-node |
| | 任务 1.2: 实例生命周期管理 | ⏳ 待开始 | Pod/Service/PVC CRUD |
| | 任务 1.3: 持久化机制（PVC） | ⏳ 待开始 | 配置 + 工作区数据 |
| | 任务 1.4: 部署清单模板 | ⏳ 待开始 | Pod/Service/Ingress 模板 |
| **Phase 2** | **集成测试** | ⏳ 待开始 | |
| | 任务 2.1: 单元测试 | ⏳ 待开始 | K8s 客户端单元测试 |
| | 任务 2.2: 集成测试 | ⏳ 待开始 | 端到端 K8s 流程测试 |
| | 任务 2.3: Gateway 通信测试 | ⏳ 待开始 | WebSocket 端到端验证 |

**状态说明：** ✅ 已完成 | 🔶 部分完成 | ⏳ 待开始

---

## 分阶段实施计划

### Phase 1: Kubernetes 客户端封装与实例管理

**目标**：实现 Kubernetes 集群上的 Pod 管理功能

#### 任务 1.1: Kubernetes 客户端封装

封装 Kubernetes API（使用 `@kubernetes/client-node` 库），提供以下能力：

- 连接 K8s 集群（kubeconfig 或集群内配置）
- Pod 管理（创建、删除、状态查询）
- Service 管理（创建、删除）
- Ingress 管理（可选）
- Pod 日志获取
- 命名空间管理
- PVC 管理（创建、删除、状态查询）

**参考实现**：Docker 客户端封装（`src/services/docker-manager.ts`），采用类似的接口设计模式。

#### 任务 1.2: Kubernetes 实例生命周期管理

实现完整的 K8s 实例管理流程（参考 R02 Docker 实现模式）：

1. **创建实例**：
   - 生成唯一实例 ID：`oc-{timestamp}{random}`
   - 生成认证 Token：`sk-oc-{timestamp}{random}`
   - 创建 PVC（Config + Workspace）
   - 创建 Pod（配置环境变量、资源限制、健康检查、PVC 挂载）
   - 等待 Pod 就绪
   - 创建 ClusterIP Service
   - 保存实例记录

2. **启动实例**：重新创建 Pod（Service 保留）

3. **停止实例**：删除 Pod（保留 Service 和 PVC）

4. **删除实例**：删除 Pod、Service、PVC，可选删除数据（`?removeData=true`），清理记录

5. **状态同步**：定期同步 Pod 状态到实例记录

**Docker → K8s 映射关系**：

| Docker 概念 | K8s 概念 | 说明 |
|-------------|----------|------|
| Container | Pod | 每个实例对应一个 Pod |
| Port mapping | Service (ClusterIP) | Pod 内固定 18789 端口，通过 Service 暴露 |
| Volume mount | PVC | 持久化数据 |
| Docker health check | Liveness/Readiness Probe | 健康检查 |
| docker inspect | Pod status API | 状态查询 |
| docker logs | Pod logs API | 日志获取 |

#### 任务 1.3: Kubernetes 持久化机制（PVC）

使用 PersistentVolumeClaim 实现工作区数据持久化：

**存储设计**：

- 为每个实例创建独立的 PVC
- 使用 StorageClass 动态 provisioning
- 支持 ReadWriteOnce 访问模式

**资源清单**：

| 资源类型 | 名称模式 | 用途 |
|----------|----------|------|
| PVC | `openclaw-{instanceId}-config` | 配置文件存储（1GB） |
| PVC | `openclaw-{instanceId}-workspace` | 工作区数据存储（10GB） |

**实现流程**：

1. **创建实例时**：
   - 创建 Config PVC（存储配置）
   - 创建 Workspace PVC（存储工作区）
   - Pod 挂载两个 PVC

2. **Pod 配置**：
   ```yaml
   volumes:
     - name: config
       persistentVolumeClaim:
         claimName: openclaw-{instanceId}-config
     - name: workspace
       persistentVolumeClaim:
         claimName: openclaw-{instanceId}-workspace

   volumeMounts:
     - name: config
       mountPath: /home/node/.openclaw
     - name: workspace
       mountPath: /home/node/workspace
   ```

   > **注意**：容器以 `node` 用户运行，挂载点必须使用 `/home/node/.openclaw`，不能使用 `/root/.openclaw`（R02 中已验证的权限约束）。

3. **停止实例时**：保留 PVC 数据，Pod 重启后自动挂载

4. **删除实例时**：可选是否删除 PVC（`?removeData=true` 参数控制）

**配置项**：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `K8S_NAMESPACE` | K8s 命名空间 | `default` |
| `STORAGE_CLASS` | StorageClass 名称 | 云厂商默认 |
| `CONFIG_STORAGE_SIZE` | 配置存储大小 | `1Gi` |
| `WORKSPACE_STORAGE_SIZE` | 工作区存储大小 | `10Gi` |
| `OPENCLAW_IMAGE` | OpenClaw 镜像地址 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` |

#### 任务 1.4: Kubernetes 部署清单模板

设计 K8s 资源清单模板（参考 R02 的 `config/templates/openclaw.json` 模板机制）：

**Pod 模板**：
```yaml
apiVersion: v1
kind: Pod
metadata:
  name: openclaw-{instanceId}
  namespace: {namespace}
  labels:
    app: openclaw
    instance: {instanceId}
spec:
  containers:
    - name: openclaw
      image: asdmimages.azurecr.io/openclaw/asdm-openclaw:latest
      ports:
        - containerPort: 18789
          name: gateway
      command: ["node", "openclaw.mjs", "gateway", "--allow-unconfigured", "--bind", "lan"]
      env:
        - name: OPENCLAW_CONFIG_PATH
          value: /home/node/.openclaw/openclaw.json
        # ... 其他环境变量从 .env 注入
      resources:
        requests:
          cpu: "2"
          memory: "4Gi"
        limits:
          cpu: "2"
          memory: "4Gi"
      livenessProbe:
        httpGet:
          path: /healthz
          port: 18789
        initialDelaySeconds: 60
        periodSeconds: 30
        timeoutSeconds: 10
        failureThreshold: 3
      readinessProbe:
        httpGet:
          path: /readyz
          port: 18789
        initialDelaySeconds: 10
        periodSeconds: 10
      volumeMounts:
        - name: config
          mountPath: /home/node/.openclaw
        - name: workspace
          mountPath: /home/node/workspace
  volumes:
    - name: config
      persistentVolumeClaim:
        claimName: openclaw-{instanceId}-config
    - name: workspace
      persistentVolumeClaim:
        claimName: openclaw-{instanceId}-workspace
  restartPolicy: Always
```

**Service 模板**：
```yaml
apiVersion: v1
kind: Service
metadata:
  name: openclaw-{instanceId}
  namespace: {namespace}
  labels:
    app: openclaw
    instance: {instanceId}
spec:
  type: ClusterIP
  selector:
    app: openclaw
    instance: {instanceId}
  ports:
    - name: gateway
      port: 18789
      targetPort: 18789
```

**可选 Ingress 模板**（用于外部访问）：
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: openclaw-{instanceId}
  namespace: {namespace}
spec:
  rules:
    - host: {instanceId}.openclaw.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: openclaw-{instanceId}
                port:
                  number: 18789
```

**验收标准**：

- K8s 客户端成功连接到集群
- 能够创建/删除 Pod、Service 和 PVC
- Pod 健康检查正常
- 实例状态与 Pod 状态同步
- 支持资源限制（CPU/内存）
- PVC 持久化数据在 Pod 重启后保留
- instances.json 数据在创建/停止/启动/删除后保持一致

---

### Phase 2: 集成测试

**目标**：全面验证 Kubernetes 集成的功能和稳定性

#### 任务 2.1: 单元测试

- K8s 客户端方法测试（mock K8s API）
- PVC 创建/删除测试
- 资源清单模板生成测试

#### 任务 2.2: 集成测试

端到端 K8s 流程测试（参考 R02 测试体系）：

1. **创建 K8s 实例** → 验证 Pod、Service、PVC 创建
2. **健康检查** → 验证 Pod 状态为 Running，Liveness/Readiness 通过
3. **Gateway 端点访问** → 通过 Service 访问 `/healthz`
4. **持久化数据验证** → 验证 PVC 数据目录结构
5. **停止实例** → 验证 Pod 删除，Service/PVC 保留
6. **启动实例** → 验证 Pod 重新创建，数据保留
7. **删除实例** → 验证 Pod、Service、PVC 全部清理

#### 任务 2.3: Gateway 通信测试

验证容器内 Gateway 服务的 WebSocket 通信：

- 通过 Service 地址建立 WebSocket 连接
- Gateway 协议握手（`connect.challenge` → `connect` 认证）
- 发送消息并接收流式回复

**验收标准**：

- 全部测试通过
- instances.json 数据一致性验证通过
- Gateway WebSocket 端到端通信正常

---

## 技术选型

| 组件 | 技术选型 | 说明 |
|------|----------|------|
| K8s SDK | @kubernetes/client-node | Node.js Kubernetes API 客户端 |
| 状态存储 | JSON 文件 | 复用 R02 已实现的 `server/data/instances.json` |
| 镜像 | asdmimages.azurecr.io/openclaw/asdm-openclaw:latest | 复用 R02 Phase 0 构建的镜像 |
| 配置模板 | config/templates/ | 复用 R02 的 `${ENV_VAR}` 环境变量注入机制 |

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
| 删除实例 | 可选删除目录（`?removeData=true`） | 可选删除 PVC（`?removeData=true`） |

---

## 实施顺序建议

1. **任务 1.1 优先完成**：K8s 客户端封装是所有后续工作的基础
2. **任务 1.2 和 1.3 可并行**：生命周期管理和持久化机制紧密相关但可同时开发
3. **任务 1.4 依赖 1.2/1.3**：部署清单模板需要整合前两者的设计
4. **Phase 2 依赖 Phase 1**：集成测试需要所有功能就绪

---

## 风险与挑战

1. **K8s 集群连接**：kubeconfig 配置和权限管理（可参考 R02 的 Docker socket 连接模式）
2. **PVC provisioner**：不同云厂商的 StorageClass 行为差异，需测试实际环境
3. **Pod 启动时间**：K8s Pod 启动比 Docker 容器慢（镜像拉取、调度），需调整健康检查等待时间
4. **网络策略**：集群内 Service 网络访问配置，需确认 ClusterIP 是否满足需求
5. **资源配额**：K8s namespace 级别的资源限制可能影响实例创建
6. **容器权限**：与 R02 相同，容器以 `node` 用户运行，挂载点需使用 `/home/node/.openclaw`

## R02 已验证的经验教训（适用于 K8s）

| 问题 | K8s 中的应对 |
|------|-------------|
| 容器内权限错误 | 挂载点使用 `/home/node/.openclaw`（不是 `/root/.openclaw`） |
| Gateway 网络不可达 | CMD 使用 `--bind lan`，配置 `dangerouslyAllowHostHeaderOriginFallback: true` |
| 内存不足导致 OOM | 默认内存设为 4Gi（至少需要 4Gi） |
| 健康检查工具缺失 | 使用 `node -e "fetch(...)"` 替代 curl |
| 配置模板解析失败 | 使用正则 `${VAR}` 替换，确保生成的 JSON5 合法 |
| 删除未清理数据 | 实现 `?removeData=true` 参数控制 PVC 删除 |
