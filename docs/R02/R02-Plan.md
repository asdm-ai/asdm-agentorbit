# ASDM OpenClaw Channel 容器化部署方案

## 项目概述

本文档规划 ASDM OpenClaw Channel 与 Docker 和 Kubernetes 的集成方案，实现以下目标：

1. **Docker 主机模式**：在 Docker 主机上创建容器，部署 OpenClaw 实例并连接到当前会话
2. **Kubernetes 模式**：在 K8s 集群上创建 Pod，部署 OpenClaw 实例并连接到当前会话
3. **多实例管理**：支持用户创建多个实例并在实例间切换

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
│  │  │ DockerManager    │  │ K8sManager       │                        │   │
│  │  │ (Docker API)     │  │ (K8s API)        │                        │   │
│  │  └──────────────────┘  └──────────────────┘                        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
           │                                           │
           ▼                                           ▼
┌─────────────────────────┐            ┌─────────────────────────────────────┐
│   Docker Host           │            │   Kubernetes Cluster                │
│ ┌─────────────────────┐ │            │  ┌────────────────────────────────┐ │
│ │ Container 1        │ │            │  │ Pod 1                          │ │
│ │ OpenClaw Gateway   │ │            │  │ OpenClaw Gateway              │ │
│ │ Port: 18789         │ │            │  │ Port: 18789                    │ │
│ └─────────────────────┘ │            │  └────────────────────────────────┘ │
│ ┌─────────────────────┐ │            │  ┌────────────────────────────────┐ │
│ │ Container 2        │ │            │  │ Pod 2                          │ │
│ │ OpenClaw Gateway   │ │            │  │ OpenClaw Gateway              │ │
│ │ Port: 18790        │ │            │  │ Port: 18789                    │ │
│ └─────────────────────┘ │            │  └────────────────────────────────┘ │
└─────────────────────────┘            └─────────────────────────────────────┘
```

---

## 进度概要

| Phase | 任务 | 状态 | 备注 |
|-------|------|------|------|
| **Phase 0** | **OpenClaw 镜像构建** | ✅ 已完成 | [测试报告](./R02-Phase0-TestReport.md) |
| | 任务 0.1: 检查现有 Dockerfile | ✅ 已完成 | 多阶段构建，Node.js 24 + pnpm，非 root 用户运行 |
| | 任务 0.2: 构建镜像并推送 ACR | ✅ 已完成 | asdmimages.azurecr.io/openclaw/asdm-openclaw，三个标签已推送 |
| | 任务 0.3: 验证镜像 | ✅ 已完成 | Docker 健康检查通过 (healthy)，Gateway 端口可访问 |
| **Phase 1** | **基础设施搭建** | ✅ 已完成 | |
| | 任务 1.1: 实例数据模型设计 | ✅ 已完成 | TypeScript 类型系统完整 |
| | 任务 1.2: 实例管理 API 设计 | ✅ 已完成 | 10 个 RESTful API 端点 |
| | 任务 1.3: 实例存储层实现 | ✅ 已完成 | JSON 文件存储 |
| **Phase 2** | **Docker 集成** | ⏳ 待开始 | |
| | 任务 2.1: Docker 客户端封装 | ⏳ 待开始 | |
| | 任务 2.2: Docker 实例生命周期管理 | ⏳ 待开始 | |
| | 任务 2.3: Docker 持久化机制 | ⏳ 待开始 | |
| | 任务 2.4: Docker 连接配置 | ⏳ 待开始 | |
| **Phase 3** | **Kubernetes 集成** | ⏳ 待开始 | |
| | 任务 3.1: Kubernetes 客户端封装 | ⏳ 待开始 | |
| | 任务 3.2: Kubernetes 实例生命周期管理 | ⏳ 待开始 | |
| | 任务 3.3: Kubernetes 持久化机制（PVC） | ⏳ 待开始 | |
| | 任务 3.4: Kubernetes 部署清单 | ⏳ 待开始 | |
| **Phase 4** | **前端实例管理界面** | ⏳ 待开始 | |
| | 任务 4.1: 实例管理页面 | ⏳ 待开始 | |
| | 任务 4.2: 创建实例表单 | ⏳ 待开始 | |
| | 任务 4.3: 实例切换功能 | ⏳ 待开始 | |
| | 任务 4.4: 状态监控展示 | ⏳ 待开始 | |
| **Phase 5** | **连接集成与测试** | 🔶 部分完成 | |
| | 任务 5.1: 实例连接集成 | 🔶 部分完成 | Gateway 连接已有，实例集成待实现 |
| | 任务 5.2: 多实例会话管理 | 🔶 部分完成 | 会话 API 已有，实例隔离待实现 |
| | 任务 5.3: 错误处理与重试 | ✅ 已完成 | 完善的错误处理机制 |
| | 任务 5.4: 集成测试 | 🔶 部分完成 | API 测试已有，容器集成测试待实现 |
| **Phase 6** | **生产环境优化** | 🔶 部分完成 | |
| | 任务 6.1: 资源配置优化 | ⏳ 待开始 | |
| | 任务 6.2: 安全加固 | 🔶 部分完成 | 认证机制已有，多租户待实现 |
| | 任务 6.3: 监控与告警 | 🔶 部分完成 | 日志和健康检查已有，指标告警待实现 |
| | 任务 6.4: 部署文档 | ✅ 已完成 | 完整文档 |

**状态说明：** ✅ 已完成 | 🔶 部分完成 | ⏳ 待开始

---

## 分阶段实施计划

### Phase 0: OpenClaw 镜像构建

**目标**：基于 openclaw 源码构建 Docker 镜像并推送到 Azure Container Registry

**项目信息**：

- **源码位置**：`/home/azureuser/source/openclaw/openclaw`
- **版本**：2026.3.14
- **技术栈**：Node.js 24 + pnpm 10.23.0 + TypeScript
- **现有 Dockerfile**：`openclaw/Dockerfile`（已存在，无需创建）

#### 任务 0.1: 检查现有 Dockerfile

项目已有完整的 Dockerfile，特性包括：

- 多阶段构建，基于 `node:24-bookworm`
- 使用 pnpm 管理依赖
- 非 root 用户（node）运行
- 支持可选扩展（OPENCLAW_EXTENSIONS）
- 支持浏览器自动化（OPENCLAW_INSTALL_BROWSER）
- 健康检查端点：`/healthz`、`/readyz`
- 端口：18789（Gateway）、18790（Bridge）

#### 任务 0.2: 构建镜像并推送 ACR

构建并推送镜像到 Azure Container Registry：

- **镜像地址**：`asdmimages.azurecr.io/openclaw/asdm-openclaw`
- **标签策略**：
  - `latest` - 最新版本
  - `v{version}` - 版本号（如 v2026.3.14）
  - `{commit-sha}` - Git commit SHA（前7位）

**可选构建参数**：

| 参数 | 说明 |
|------|------|
| `OPENCLAW_EXTENSIONS` | 指定需要包含的扩展（如 openai,anthropic,telegram） |
| `OPENCLAW_INSTALL_BROWSER` | 安装 Chromium 用于浏览器自动化 |
| `OPENCLAW_INSTALL_DOCKER_CLI` | 安装 Docker CLI（沙箱模式） |

#### 任务 0.3: 验证镜像

验证构建的镜像：

- 本地运行容器测试
- 健康检查：访问 `/healthz` 端点
- 端口连通性测试：18789 端口

**验收标准**：

- Dockerfile 构建成功
- 镜像推送到 `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest`
- 容器启动后健康检查通过
- Gateway 端口 18789 可访问

---

### Phase 1: 基础设施搭建

**目标**：搭建容器编排服务的基础框架，提供统一的实例管理接口

#### 任务 1.1: 实例数据模型设计

定义实例的数据结构，包含以下字段：

- **实例标识**：唯一 ID、显示名称
- **部署类型**：Docker 或 Kubernetes
- **运行状态**：创建中、运行中、已停止、错误、已终止
- **网络信息**：访问地址、端口、认证 Token
- **时间戳**：创建时间、更新时间
- **元数据**：容器 ID、Pod 名称、命名空间、资源限制等

#### 任务 1.2: 实例管理 API 设计

设计 RESTful API 端点：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/instances | 获取用户所有实例列表 |
| POST | /api/instances | 创建新实例 |
| GET | /api/instances/:id | 获取实例详情 |
| POST | /api/instances/:id/start | 启动实例 |
| POST | /api/instances/:id/stop | 停止实例 |
| DELETE | /api/instances/:id | 删除实例 |
| POST | /api/instances/:id/set-default | 设置默认实例 |

#### 任务 1.3: 实例存储层实现

实现实例数据的持久化存储：

- **开发/测试环境**：JSON 文件存储（默认）
- **生产环境**：MySQL 数据库存储

**JSON 存储格式**：

```json
{
  "instances": [
    {
      "id": "oc-abc123def456",
      "name": "我的 OpenClaw 实例",
      "type": "docker",
      "status": "running",
      "endpoint": "http://localhost:18789",
      "port": 18789,
      "token": "sk-oc-xxxxx",
      "createdAt": "2026-03-18T10:00:00Z",
      "updatedAt": "2026-03-18T10:30:00Z",
      "metadata": {
        "containerId": "abc123def456",
        "image": "openclaw/openclaw:latest",
        "cpu": "1",
        "memory": "2Gi"
      }
    },
    {
      "id": "oc-789xyz012345",
      "name": "K8s 测试实例",
      "type": "kubernetes",
      "status": "stopped",
      "endpoint": "http://openclaw-789xyz.default.svc.cluster.local:18789",
      "port": 18789,
      "token": "sk-oc-yyyyy",
      "createdAt": "2026-03-17T08:00:00Z",
      "updatedAt": "2026-03-17T20:00:00Z",
      "metadata": {
        "podName": "openclaw-789xyz",
        "namespace": "default",
        "serviceName": "openclaw-789xyz",
        "cpu": "2",
        "memory": "4Gi"
      }
    }
  ]
}
```

**MySQL 表结构**：

```sql
CREATE TABLE `instances` (
  `id` VARCHAR(64) NOT NULL PRIMARY KEY COMMENT '实例唯一标识',
  `name` VARCHAR(128) NOT NULL COMMENT '实例显示名称',
  `type` ENUM('docker', 'kubernetes') NOT NULL DEFAULT 'docker' COMMENT '部署类型',
  `status` ENUM('creating', 'running', 'stopped', 'error', 'terminated') NOT NULL DEFAULT 'creating' COMMENT '实例状态',
  `endpoint` VARCHAR(512) NOT NULL COMMENT 'Gateway 访问地址',
  `port` INT NOT NULL COMMENT 'Gateway 端口',
  `token` VARCHAR(256) NOT NULL COMMENT 'Gateway 认证 Token',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  `metadata` JSON COMMENT '元数据 JSON',
  
  INDEX `idx_type` (`type`),
  INDEX `idx_status` (`status`),
  INDEX `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='OpenClaw 实例表';
```

| 字段 | 类型 | 可空 | 默认值 | 说明 |
|------|------|------|--------|------|
| id | VARCHAR(64) | NO | - | 实例唯一标识 |
| name | VARCHAR(128) | NO | - | 实例显示名称 |
| type | ENUM | NO | docker | 部署类型：docker 或 kubernetes |
| status | ENUM | NO | creating | 实例状态 |
| endpoint | VARCHAR(512) | NO | - | Gateway 访问地址 |
| port | INT | NO | - | Gateway 端口 |
| token | VARCHAR(256) | NO | - | Gateway 认证 Token |
| created_at | DATETIME | NO | CURRENT_TIMESTAMP | 创建时间 |
| updated_at | DATETIME | NO | CURRENT_TIMESTAMP | 更新时间 |
| metadata | JSON | YES | NULL | 元数据（容器 ID、Pod 信息、资源限制等） |

**验收标准**：

- 实例数据类型定义完整
- 实例 CRUD API 响应正确
- 实例存储层支持 JSON 文件持久化

---

### Phase 2: Docker 集成（第 2-3 周）

**目标**：实现 Docker 主机上的容器管理功能

#### 任务 2.1: Docker 客户端封装

封装 Docker Engine API，提供以下能力：

- 连接 Docker daemon（Unix socket 或 TCP）
- 镜像管理（列出、拉取）
- 容器生命周期（创建、启动、停止、删除）
- 容器状态查询
- 容器日志获取
- 端口分配管理

#### 任务 2.2: Docker 实例生命周期管理

实现完整的实例管理流程：

1. **创建实例**：
   - 生成唯一实例 ID
   - 自动分配可用端口
   - 生成认证 Token
   - 拉取 OpenClaw 镜像
   - 创建并启动容器
   - 等待容器就绪
   - 保存实例记录

2. **启动实例**：启动已停止的容器

3. **停止实例**：优雅停止容器

4. **删除实例**：强制删除容器、释放端口、清理记录

5. **状态同步**：定期同步容器状态到实例记录

#### 任务 2.3: Docker 持久化机制

实现工作区数据持久化，确保实例重启后数据可恢复：

**挂载卷设计**：

- **配置目录**：`/root/.openclaw` - 存储 OpenClaw 配置文件（openclaw.json、.env）
- **工作区目录**：`/root/workspace` - 存储对话历史、记忆数据、工具配置等

**目录映射策略**：

| 宿主机路径 | 容器内路径 | 用途 |
|------------|------------|------|
| `{DATA_DIR}/{instanceId}/config` | `/root/.openclaw` | 配置文件 |
| `{DATA_DIR}/{instanceId}/workspace` | `/root/workspace` | 工作区数据 |

**实现要点**：

1. **数据目录结构**：
   ```
   {DATA_DIR}/
   ├── {instanceId-1}/
   │   ├── config/
   │   │   ├── openclaw.json
   │   │   └── .env
   │   └── workspace/
   │       ├── memory/
   │       ├── history/
   │       └── tools/
   ├── {instanceId-2}/
   │   └── ...
   ```

2. **实例创建时**：自动创建对应的数据目录

3. **实例启动时**：挂载对应卷到容器

4. **实例停止时**：数据保留在宿主机

5. **实例删除时**：可选是否删除数据（增加确认提示）

**配置项**：

- `OPENCLAW_DATA_DIR`：宿主机数据根目录（默认 `/var/lib/openclaw/instances`）

#### 任务 2.4: Docker 连接配置

配置项说明：

- Docker daemon 连接方式（socket 或 TCP）
- OpenClaw 镜像地址
- 默认资源限制（CPU、内存）
- 用户实例数量上限

**验收标准**：

- Docker 客户端成功连接到 Docker daemon
- 能够拉取 OpenClaw 镜像
- 创建的容器可以正常启动并响应健康检查
- 实例状态与容器状态同步
- 能够启动、停止、删除容器
- 持久化配置和工作区数据在实例重启后保留

---

### Phase 3: Kubernetes 集成

**目标**：实现 Kubernetes 集群上的 Pod 管理功能

#### 任务 3.1: Kubernetes 客户端封装

封装 Kubernetes API，提供以下能力：

- 连接 K8s 集群（kubeconfig 或集群内配置）
- Pod 管理（创建、删除、状态查询）
- Service 管理（创建、删除）
- Ingress 管理（可选）
- Pod 日志获取
- 命名空间管理

#### 任务 3.2: Kubernetes 实例生命周期管理

实现完整的 K8s 实例管理流程：

1. **创建实例**：
   - 生成唯一实例 ID
   - 生成认证 Token
   - 创建 Pod（配置环境变量、资源限制、健康检查）
   - 等待 Pod 就绪
   - 创建 ClusterIP Service
   - 保存实例记录

2. **启动实例**：重新创建 Pod

3. **停止实例**：删除 Pod（保留 Service）

4. **删除实例**：删除 Pod 和 Service，清理记录

5. **状态同步**：定期同步 Pod 状态到实例记录

#### 任务 3.3: Kubernetes 持久化机制（PVC）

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
       mountPath: /root/.openclaw
     - name: workspace
       mountPath: /root/workspace
   ```

3. **停止实例时**：保留 PVC 数据，Pod 重启后自动挂载

4. **删除实例时**：可选是否删除 PVC（增加确认提示）

**配置项**：

- `STORAGE_CLASS`：StorageClass 名称（默认 `standard` 或云厂商默认）
- `CONFIG_STORAGE_SIZE`：配置存储大小（默认 1Gi）
- `WORKSPACE_STORAGE_SIZE`：工作区存储大小（默认 10Gi）

#### 任务 3.4: Kubernetes 部署清单

设计 K8s 资源清单模板：

- Pod 配置：镜像、环境变量、资源限制、健康检查
- Service 配置：ClusterIP 类型、端口映射
- 可选：Ingress 配置（用于外部访问）

**验收标准**：

- K8s 客户端成功连接到集群
- 能够创建/删除 Pod 和 Service
- Pod 健康检查正常
- 实例状态与 Pod 状态同步
- 支持资源限制（CPU/内存）
- PVC 持久化数据在 Pod 重启后保留

---

### Phase 4: 前端实例管理界面

**目标**：提供用户友好的实例管理 UI

#### 任务 4.1: 实例管理页面

创建实例管理前端页面：

- 实例列表展示（卡片或表格形式）
- 实例状态可视化（运行中/已停止/错误）
- 快捷操作按钮（启动/停止/删除/设为默认）
- 刷新实例列表
- 分页或无限滚动

#### 任务 4.2: 创建实例表单

创建实例创建对话框：

- 实例名称输入
- 部署类型选择（Docker/Kubernetes）
- 镜像地址输入（可选，默认值）
- 资源限制配置（CPU、内存）
- 环境变量配置（可选）
- 表单验证和错误提示

#### 任务 4.3: 实例切换功能

在聊天界面添加实例切换器：

- 当前实例指示器
- 实例下拉选择列表
- 快速切换实例
- 切换后自动重连

#### 任务 4.4: 状态监控展示

增强实例状态展示：

- 实时状态更新
- 容器/Pod 资源使用情况
- 最近操作日志
- 错误信息展示

**验收标准**：

- 用户可以查看所有实例
- 用户可以创建新实例
- 用户可以启动/停止/删除实例
- 用户可以切换当前使用的实例
- 实例状态实时更新显示

---

### Phase 5: 连接集成与测试（第 5-6 周）

**目标**：将实例管理集成到主聊天流程，进行全面测试

#### 任务 5.1: 实例连接集成

修改现有聊天流程：

- 用户连接时自动选择默认实例
- 支持动态切换实例
- 切换实例时重新建立 Gateway 连接
- 处理实例不可用情况

#### 任务 5.2: 多实例会话管理

支持多实例会话：

- 每个实例独立的会话列表
- 实例间的会话隔离
- 会话历史保留（实例重启后）

#### 任务 5.3: 错误处理与重试

完善错误处理：

- 容器/Pod 创建失败处理
- 网络连接失败重试
- 实例超时自动清理
- 资源不足提示

#### 任务 5.4: 集成测试

全面测试：

- Docker 部署流程测试
- Kubernetes 部署流程测试
- 多实例并发测试
- 实例切换测试
- 异常情况测试

**验收标准**：

- 新用户连接自动创建实例
- 实例切换后聊天功能正常
- 多实例并发使用稳定
- 错误情况处理正确

---

### Phase 6: 生产环境优化

**目标**：优化生产环境部署和运维

#### 任务 6.1: 资源配置优化

优化资源使用：

- 默认资源限制调优
- 自动扩缩容策略（K8s）
- 资源配额管理

#### 任务 6.2: 安全加固

增强安全性：

- 实例间网络隔离
- 敏感信息加密存储
- 访问控制列表
- 审计日志

#### 任务 6.3: 监控与告警

运维监控：

- 实例运行状态监控
- 资源使用告警
- 操作日志记录
- 健康检查端点

#### 任务 6.4: 部署文档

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
| K8s SDK | @kubernetes/client-node | Node.js Kubernetes API 客户端 |
| 状态存储 | SQLite | 生产环境持久化存储 |
| 前端状态 | React Query | 实例数据缓存和同步 |

## 持久化机制总览

| 部署模式 | 持久化方式 | 数据内容 |
|----------|------------|----------|
| Docker 主机 | 宿主机目录挂载 | 配置文件 + 工作区数据 |
| Kubernetes | PersistentVolumeClaim | 配置文件 + 工作区数据 |

### 持久化数据内容

- **配置文件**：`openclaw.json`、`.env` 等
- **工作区数据**：
  - 对话历史（memory/history）
  - 向量存储（memory/vectors）
  - 工具配置（tools/）
  - 用户上传文件

### 实例生命周期与数据关系

| 操作 | Docker 数据 | Kubernetes 数据 |
|------|-------------|-----------------|
| 创建实例 | 创建数据目录 | 创建 PVC |
| 启动实例 | 挂载卷到容器 | Pod 挂载 PVC |
| 停止实例 | 数据保留 | PVC 保留 |
| 删除实例 | 可选删除目录 | 可选删除 PVC |

---

## 实施顺序建议

1. **Phase 1 优先完成**：基础框架是后续所有工作的前提
2. **Phase 2 与 Phase 3 可并行进行**：两个编排系统独立开发
3. **Phase 4 依赖 Phase 2/3**：需要后端 API 就绪
4. **Phase 5 需要所有前期工作**：集成测试是最终验证
5. **Phase 6 可与生产部署同步进行**

---

## 风险与挑战

1. **端口冲突**：需要有效的端口分配和冲突检测机制
2. **资源限制**：防止单用户过度占用资源
3. **网络配置**：容器/Pod 网络访问配置
4. **状态同步**：实时同步容器/Pod 状态到应用层
5. **清理机制**：实例异常终止后的资源清理
