# AgentOrbit 配置参考手册

> 本手册面向所有 AgentOrbit 用户，提供完整的环境变量、数据模型、API 端点和配置结构的详细参考。所有内容均基于已实现的功能编写，与代码实际行为保持一致。

---

## 目录

1. [环境变量完整列表](#1-环境变量完整列表)
2. [docker-compose 配置参考](#2-docker-compose-配置参考)
3. [基础设施配置参考](#3-基础设施配置参考)
4. [镜像配置参考](#4-镜像配置参考)
5. [模型配置参考](#5-模型配置参考)
6. [API 参考](#6-api-参考)
7. [数据目录结构](#7-数据目录结构)
8. [环境变量优先级](#8-环境变量优先级)

---

## 1. 环境变量完整列表

### 1.1 服务配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `PORT` | number | `3001` | ❌ | Server 服务监听端口（容器内部） |
| `NODE_ENV` | string | `production` | ❌ | 运行环境：`development` / `production` |
| `LOG_LEVEL` | string | `info` | ❌ | 日志级别：`debug` / `info` / `warn` / `error` |
| `LOG_COLORIZE` | boolean | `false` | ❌ | 日志是否输出颜色（生产环境建议关闭） |

### 1.2 Docker 配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `DOCKER_SOCKET` | string | `/var/run/docker.sock` | ❌ | Docker Socket 路径 |
| `ENABLE_DOCKER` | boolean | `true` | ❌ | 是否启用本机 Docker 模式 |
| `DOCKER_NETWORK` | string | （空） | ❌ | Docker 网络名称，容器化部署时设为 `agentorbit-net` |
| `HOST_DATA_DIR` | string | （空） | ❌ | 宿主机数据目录路径，容器化部署时需要设置 |
| `OPENCLAW_DATA_DIR` | string | `data/instances` | ❌ | 实例数据存储根目录（容器内相对路径） |
| `OPENCLAW_IMAGE` | string | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` | ❌ | Agent 实例镜像地址（覆盖 images.json 中的默认值） |
| `DOCKER_REGISTRY_USERNAME` | string | （空） | ❌ | Docker Registry 认证用户名（私有仓库需要） |
| `DOCKER_REGISTRY_PASSWORD` | string | （空） | ❌ | Docker Registry 认证密码（私有仓库需要） |

### 1.3 Gateway 配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `OPENCLAW_GATEWAY_URL` | string | `http://localhost:18789` | ❌ | Gateway HTTP URL（单实例直连模式） |
| `OPENCLAW_GATEWAY_WS_URL` | string | `ws://localhost:18789/ws` | ❌ | Gateway WebSocket URL |
| `OPENCLAW_GATEWAY_AUTH_MODE` | string | `password` | ❌ | Gateway 认证模式：`none` / `token` / `password` / `trusted-proxy` |
| `OPENCLAW_GATEWAY_TOKEN` | string | （空） | ❌ | Gateway Token 认证凭据 |
| `OPENCLAW_GATEWAY_PASSWORD` | string | （空） | ❌ | Gateway Password 认证凭据 |
| `OPENCLAW_GATEWAY_DEVICE_TOKEN` | string | （空） | ❌ | Gateway 设备令牌认证凭据 |

### 1.4 模型配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `DEFAULT_MODEL` | string | `default` | ❌ | 默认模型标识 |
| `ENABLE_TOOLS` | boolean | `true` | ❌ | 是否启用工具执行 |
| `DEFAULT_TEMPERATURE` | number | `0.7` | ❌ | 默认温度参数（0.0-2.0） |
| `DEFAULT_MAX_TOKENS` | number | `2048` | ❌ | 默认最大输出 token 数 |
| `REQUEST_TIMEOUT` | number | `60000` | ❌ | 请求超时时间（毫秒） |

### 1.5 上传配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `UPLOAD_DIR` | string | `./uploads` | ❌ | 上传文件存储目录 |
| `MAX_FILE_SIZE` | number | `104857600` | ❌ | 最大文件大小（字节，100 MB） |

### 1.6 工具事件配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `GATEWAY_TOOL_EVENTS_ENABLED` | boolean | `true` | ❌ | 是否启用 Gateway 工具事件 |
| `GATEWAY_TOOL_EVENTS_RECONNECT_INTERVAL` | number | `5000` | ❌ | 工具事件重连间隔（毫秒） |
| `GATEWAY_TOOL_EVENTS_MAX_RECONNECT_ATTEMPTS` | number | `10` | ❌ | 工具事件最大重连次数 |

### 1.7 Kubernetes 配置

| 变量 | 类型 | 默认值 | 必填 | 说明 |
|------|------|--------|------|------|
| `K8S_NAMESPACE` | string | `asdm-agentorbit` | ❌ | K8s 默认命名空间 |
| `K8S_SKIP_TLS_VERIFY` | boolean | `true` | ❌ | 是否跳过 K8s API TLS 验证 |
| `STORAGE_CLASS` | string | `managed-csi` | ❌ | K8s 持久卷存储类 |
| `CONFIG_STORAGE_SIZE` | string | `1Gi` | ❌ | ConfigMap 存储大小 |
| `WORKSPACE_STORAGE_SIZE` | string | `10Gi` | ❌ | 工作空间存储大小 |
| `IMAGE_PULL_SECRET` | string | `regcred` | ❌ | K8s 私有镜像拉取密钥 |

---

## 2. docker-compose 配置参考

### 2.1 完整配置示例

```yaml
services:
  asdm-agentorbit-web:
    image: asdmimages.azurecr.io/agentorbit/asdm-agentorbit-web:${IMAGE_TAG:-latest}
    ports:
      - "${PORT:-5183}:5183"
    depends_on:
      asdm-agentorbit-server:
        condition: service_healthy
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://localhost:5183/ > /dev/null 2>&1 || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
    logging:
      driver: json-file
      options:
        max-size: 10m
        max-file: 3
    networks:
      - agentorbit-net

  asdm-agentorbit-server:
    image: asdmimages.azurecr.io/agentorbit/asdm-agentorbit-server:${IMAGE_TAG:-latest}
    expose:
      - "3001"
    env_file:
      - ./server/.env
    volumes:
      - agentorbit-data:/app/server/data
      - agentorbit-uploads:/app/server/uploads
      - /var/run/docker.sock:/var/run/docker.sock
    restart: unless-stopped
    healthcheck:
      test: ["CMD-SHELL", "node -e \"fetch('http://localhost:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 15s
    logging:
      driver: json-file
      options:
        max-size: 10m
        max-file: 5
    networks:
      - agentorbit-net

volumes:
  agentorbit-data:
  agentorbit-uploads:

networks:
  agentorbit-net:
    driver: bridge
```

### 2.2 配置说明

| 配置项 | 说明 |
|--------|------|
| `IMAGE_TAG` | 镜像标签，通过环境变量注入，默认 `latest` |
| `PORT` | Web 服务端口，通过环境变量注入，默认 `5183` |
| `depends_on` + `condition: service_healthy` | 等待 Server 健康后再启动 Web |
| `healthcheck` | Docker 原生健康检查，与容器内应用健康检查配合 |
| `logging` | 日志轮转策略，防止日志无限增长 |
| `networks` | 自定义 bridge 网络，容器间通信隔离 |
| `volumes` | 数据持久化：配置数据、上传文件、Docker Socket |

---

## 3. 基础设施配置参考

### 3.1 Docker 主机配置（DockerHostConfig）

```typescript
interface DockerHostConfig {
  id: string;                    // 唯一标识，固定值 "localhost"
  name: string;                  // 显示名称，固定值 "Localhost"
  type: 'docker';               // 类型标识
  socketPath?: string;          // Docker Socket 路径，默认 /var/run/docker.sock
  isDefault: boolean;           // 是否为默认基础设施，固定 true
  status: 'connected' | 'disconnected' | 'error'; // 连接状态
  lastTestedAt?: string;        // 上次测试连接时间
  createdAt: string;            // 创建时间
  updatedAt: string;            // 更新时间
}
```

**特性**：
- 系统自动创建，不可修改或删除
- 仅支持本机 Docker 模式（后续迭代支持 SSH 远程模式）
- 连接状态通过 `testConnection()` 方法验证

### 3.2 K8s 集群配置（K8sClusterConfig）

```typescript
interface K8sClusterConfig {
  id: string;                    // 唯一标识，格式 "kc-{timestamp}{random}"
  name: string;                  // 显示名称，如"生产 K8s 集群"
  type: 'kubernetes';           // 类型标识
  kubeconfigContent: string;    // kubeconfig YAML 内容
  namespace?: string;           // 默认命名空间，默认 "asdm-agentorbit"
  skipTlsVerify?: boolean;      // 是否跳过 TLS 验证，默认 true
  isDefault?: boolean;          // 是否为默认 K8s 集群
  status: 'connected' | 'disconnected' | 'error'; // 连接状态
  lastTestedAt?: string;        // 上次测试连接时间
  createdAt: string;            // 创建时间
  updatedAt: string;            // 更新时间
}
```

**级联删除策略**：
- 有运行中实例 → 拒绝删除（409 错误）
- 仅有已停止实例 → 允许删除但警告

---

## 4. 镜像配置参考

### 4.1 镜像配置（ImageConfig）

```typescript
interface ImageConfig {
  id: string;                    // 唯一标识，格式 "img-{timestamp}{random}"
  name: string;                  // 显示名称
  image: string;                 // Docker 镜像完整路径
  isDefault: boolean;            // 是否为默认镜像
  containerPort: number;         // 容器端口，默认 18800
  configMountPath: string;       // 配置挂载路径，默认 "/home/node/.openclaw"
  workspaceMountPath: string;    // 工作空间挂载路径，默认 "/home/node/workspace"
  configFilePath: string;        // 配置文件路径，默认 "/home/node/.openclaw/openclaw.json"
  defaultCpu: number;            // 默认 CPU 核数，默认 1
  defaultMemory: string;         // 默认内存限制，默认 "4Gi"
  restartPolicy: 'no' | 'always' | 'unless-stopped' | 'on-failure'; // 重启策略
  command?: string;              // 启动命令
  healthCheck?: ImageHealthCheck; // 健康检查配置
  k8sDefaults?: ImageK8sDefaults; // K8s 默认配置
  templateEnvVars?: Record<string, string>; // 模板环境变量
  createdAt: string;             // 创建时间
  updatedAt: string;             // 更新时间
}
```

### 4.2 健康检查配置（ImageHealthCheck）

```typescript
interface ImageHealthCheck {
  test: string[];               // 健康检查命令，如 ["CMD", "node", "healthcheck.js"]
  intervalSeconds: number;      // 检查间隔（秒），默认 30
  timeoutSeconds: number;       // 超时时间（秒），默认 5
  retries: number;              // 重试次数，默认 3
  startPeriodSeconds: number;   // 启动宽限期（秒），默认 15
}
```

### 4.3 K8s 默认配置（ImageK8sDefaults）

```typescript
interface ImageK8sDefaults {
  livenessProbe?: K8sHttpProbe;   // 存活探针
  readinessProbe?: K8sHttpProbe;  // 就绪探针
}

interface K8sHttpProbe {
  httpGet: {
    path: string;                // HTTP 路径，默认 "/health"
    port: number;                // 端口，默认 18800
  };
  initialDelaySeconds: number;   // 初始延迟（秒），默认 30
  periodSeconds: number;         // 检查周期（秒），默认 10
  timeoutSeconds: number;        // 超时时间（秒），默认 5
  failureThreshold: number;      // 失败阈值，默认 3
}
```

### 4.4 模板环境变量（templateEnvVars）

`templateEnvVars` 是键值对形式的环境变量，在创建 Agent 实例时注入容器。常用配置：

| 变量名 | 说明 | 示例值 |
|--------|------|--------|
| `OPENCLAW_GATEWAY_AUTH_MODE` | Gateway 认证模式 | `password` |
| `OPENCLAW_GATEWAY_PASSWORD` | Gateway 认证密码 | `your-secure-password` |
| `OPENCLAW_GATEWAY_TOKEN` | Gateway Token 认证 | `your-token` |
| `OPENCLAW_GATEWAY_DEVICE_TOKEN` | 设备令牌 | `your-device-token` |
| `OPENCLAW_MODEL_API_KEY` | 模型 API Key | `sk-xxx` |
| `OPENCLAW_MODEL_BASE_URL` | 模型 API 基础 URL | `https://api.moonshot.cn/v1` |

---

## 5. 模型配置参考

### 5.1 模型提供者配置（ModelProviderConfig）

```typescript
interface ModelProviderConfig {
  id: string;                    // 唯一标识，格式 "mp-{timestamp}{random}"
  name: string;                  // 显示名称，如"Kimi K2.5"
  provider: string;              // 模型商标识，如 "moonshot"、"openai"、"anthropic"
  baseUrl: string;               // 模型 API 基础 URL
  apiKey: string;                // 模型 API Key（API 响应中脱敏）
  modelId: string;               // 模型 ID，如 "kimi-k2.5"、"gpt-4o"
  alias?: string;                // 模型别名（Agent UI 中显示）
  reasoning?: boolean;           // 是否支持推理模式，默认 false
  contextWindow?: number;        // 上下文窗口大小（token），默认 128000
  maxTokens?: number;            // 最大输出 token 数，默认 8192
  isDefault?: boolean;           // 是否为默认模型提供者
  createdAt: string;             // 创建时间
  updatedAt: string;             // 更新时间
}
```

### 5.2 Agent 全局配置（AgentConfig）

```typescript
interface AgentConfig {
  maxConcurrent?: number;        // 最大并发 Agent 数，默认 4
  searchProvider?: string;       // 搜索提供者，如 "brave"、"google"
  searchApiKey?: string;         // 搜索 API Key
}
```

### 5.3 实例创建联动

创建实例时，默认模型提供者的配置会注入到容器环境变量：

| 模型配置字段 | 容器环境变量 |
|-------------|-------------|
| `provider` | `OPENCLAW_MODEL_PROVIDER` |
| `baseUrl` | `OPENCLAW_MODEL_BASE_URL` |
| `apiKey` | `OPENCLAW_MODEL_API_KEY` |
| `modelId` | `OPENCLAW_MODEL_ID` |
| `name` | `OPENCLAW_MODEL_NAME` |
| `alias` | `OPENCLAW_MODEL_ALIAS` |
| `reasoning` | `OPENCLAW_MODEL_REASONING` |
| `contextWindow` | `OPENCLAW_MODEL_CONTEXT_WINDOW` |
| `maxTokens` | `OPENCLAW_MODEL_MAX_TOKENS` |

---

## 6. API 参考

### 6.1 实例管理 API (`/api/instances`)

| 端点 | 方法 | 说明 | 请求体 | 响应格式 |
|------|------|------|--------|---------|
| `/` | GET | 列出所有实例 | - | `{ instances: Instance[] }` |
| `/deleted` | GET | 列出已软删除实例 | - | `{ instances: Instance[] }` |
| `/type/:type` | GET | 按类型查询（docker/kubernetes） | - | `{ instances: Instance[] }` |
| `/:id` | GET | 获取实例详情 | - | `{ instance: Instance }` |
| `/` | POST | 创建实例 | `CreateInstanceRequest` | `{ instance: Instance }` |
| `/:id/start` | POST | 启动实例 | - | `{ instance: Instance }` |
| `/:id/stop` | POST | 停止实例 | - | `{ instance: Instance }` |
| `/:id` | DELETE | 删除实例 | `?removeData=true` | `{ success: boolean }` |
| `/:id/restore` | POST | 恢复已软删除实例 | - | `{ instance: Instance }` |
| `/:id/stats` | GET | 获取资源统计 | - | `{ cpu: number, memory: number }` |
| `/:id/logs` | GET | 获取容器日志 | `?tail=100` | `{ logs: string }` |

**CreateInstanceRequest 示例**：
```json
{
  "name": "happy-eagle-123",
  "type": "docker",
  "imageConfigId": "img-123456",
  "infrastructureId": "localhost",
  "cpu": 2,
  "memory": "4Gi"
}
```

### 6.2 基础设施 API (`/api/infrastructures`)

| 端点 | 方法 | 说明 | 请求体 | 响应格式 |
|------|------|------|--------|---------|
| `/docker` | GET | 获取本机 Docker 主机配置 | - | `{ dockerHost: DockerHostConfig }` |
| `/docker/:id/test` | POST | 测试 Docker 连接 | - | `{ status: string, error?: string }` |
| `/kubernetes` | GET | 列出所有 K8s 集群 | - | `{ clusters: K8sClusterConfig[] }` |
| `/kubernetes` | POST | 添加 K8s 集群 | `K8sClusterConfig` | `{ cluster: K8sClusterConfig }` |
| `/kubernetes/:id` | PUT | 更新 K8s 集群 | `K8sClusterConfig` | `{ cluster: K8sClusterConfig }` |
| `/kubernetes/:id` | DELETE | 删除 K8s 集群 | - | `{ success: boolean }` |
| `/kubernetes/:id/test` | POST | 测试 K8s 连接 | - | `{ status: string, error?: string }` |
| `/kubernetes/:id/set-default` | POST | 设为默认 K8s 集群 | - | `{ cluster: K8sClusterConfig }` |
| `/images` | GET | 列出所有镜像配置 | - | `{ images: ImageConfig[] }` |
| `/images` | POST | 添加镜像配置 | `ImageConfig` | `{ image: ImageConfig }` |
| `/images/:id` | PUT | 更新镜像配置 | `ImageConfig` | `{ image: ImageConfig }` |
| `/images/:id` | DELETE | 删除镜像配置 | - | `{ success: boolean }` |
| `/images/:id/set-default` | POST | 设为默认镜像 | - | `{ image: ImageConfig }` |

### 6.3 模型配置 API (`/api/models`)

| 端点 | 方法 | 说明 | 请求体 | 响应格式 |
|------|------|------|--------|---------|
| `/providers` | GET | 列出模型提供者（API Key 脱敏） | - | `{ providers: ModelProviderConfig[] }` |
| `/providers` | POST | 添加模型提供者 | `ModelProviderConfig` | `{ provider: ModelProviderConfig }` |
| `/providers/:id` | PUT | 更新模型提供者 | `ModelProviderConfig` | `{ provider: ModelProviderConfig }` |
| `/providers/:id` | DELETE | 删除模型提供者 | - | `{ success: boolean }` |
| `/providers/:id/set-default` | POST | 设为默认模型提供者 | - | `{ provider: ModelProviderConfig }` |
| `/agent-config` | GET | 获取 Agent 全局配置 | - | `{ config: AgentConfig }` |
| `/agent-config` | PUT | 更新 Agent 全局配置 | `AgentConfig` | `{ config: AgentConfig }` |

### 6.4 聊天 API (`/api/chat`)

| 端点 | 方法 | 说明 | 请求体 | 响应格式 |
|------|------|------|--------|---------|
| `/` | POST | HTTP SSE 流式聊天 | `ChatRequest` | SSE 流式响应 |

**ChatRequest 示例**：
```json
{
  "instanceId": "inst-123456",
  "sessionId": "sess-789012",
  "message": "你好，请帮我分析这个问题",
  "stream": true
}
```

### 6.5 WebSocket 端点 (`/ws`)

| 端点 | 协议 | 说明 |
|------|------|------|
| `/ws` | WebSocket | 实时双向通信，支持消息收发、工具调用事件 |

### 6.6 实例代理端点 (`/_instance/{port|oc-id}/*`)

| 模式 | 路径格式 | 说明 |
|------|---------|------|
| 端口代理 | `/_instance/18800/*` | 通过端口号代理到对应实例 Gateway |
| OC-ID 代理 | `/_instance/oc-123456/*` | 通过实例 ID 代理到对应实例 Gateway |

### 6.7 其他端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/upload` | POST | 文件上传，支持多文件，最大 100MB |
| `/api/auth` | POST | Token/密码/设备令牌认证 |
| `/health` | GET | 健康检查端点 |

---

## 7. 数据目录结构

### 7.1 完整目录结构

```
server/data/
├── instances/
│   └── instances.json          # 实例列表（含软删除记录）
├── infrastructures/
│   ├── docker.json             # Docker 主机配置（自动创建 localhost）
│   ├── kubernetes.json         # K8s 集群配置列表
│   └── images.json             # 镜像配置列表（含 templateEnvVars）
└── models/
    ├── providers.json          # 模型提供者配置列表
    └── agent-config.json       # Agent 全局配置
```

### 7.2 实例数据文件示例

**instances.json**：
```json
[
  {
    "id": "inst-123456",
    "name": "happy-eagle-123",
    "type": "docker",
    "status": "running",
    "port": 18800,
    "infrastructureId": "localhost",
    "imageConfigId": "img-default",
    "cpu": 1,
    "memory": "4Gi",
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z",
    "deletedAt": null
  }
]
```

### 7.3 镜像配置文件示例

**images.json**：
```json
[
  {
    "id": "img-default",
    "name": "OpenClaw Default",
    "image": "asdmimages.azurecr.io/openclaw/asdm-openclaw:latest",
    "isDefault": true,
    "containerPort": 18800,
    "configMountPath": "/home/node/.openclaw",
    "workspaceMountPath": "/home/node/workspace",
    "configFilePath": "/home/node/.openclaw/openclaw.json",
    "defaultCpu": 1,
    "defaultMemory": "4Gi",
    "restartPolicy": "unless-stopped",
    "command": "node openclaw.mjs gateway --allow-unconfigured --bind lan",
    "healthCheck": {
      "test": ["CMD", "node", "healthcheck.js"],
      "intervalSeconds": 30,
      "timeoutSeconds": 5,
      "retries": 3,
      "startPeriodSeconds": 15
    },
    "k8sDefaults": {
      "livenessProbe": {
        "httpGet": { "path": "/health", "port": 18800 },
        "initialDelaySeconds": 30,
        "periodSeconds": 10,
        "timeoutSeconds": 5,
        "failureThreshold": 3
      }
    },
    "templateEnvVars": {
      "OPENCLAW_GATEWAY_AUTH_MODE": "password",
      "OPENCLAW_GATEWAY_PASSWORD": "${instance.token}"
    },
    "createdAt": "2024-01-01T00:00:00Z",
    "updatedAt": "2024-01-01T00:00:00Z"
  }
]
```

### 7.4 实体关系图

```mermaid
erDiagram
    DockerHostConfig ||--o{ Instance : "hosts"
    K8sClusterConfig ||--o{ Instance : "hosts"
    ImageConfig ||--o{ Instance : "configures"
    ModelProviderConfig ||--o{ Instance : "provides"
    
    DockerHostConfig {
        string id PK
        string name
        string type
        string socketPath
        boolean isDefault
        string status
        string lastTestedAt
        string createdAt
        string updatedAt
    }
    
    K8sClusterConfig {
        string id PK
        string name
        string type
        string kubeconfigContent
        string namespace
        boolean skipTlsVerify
        boolean isDefault
        string status
        string lastTestedAt
        string createdAt
        string updatedAt
    }
    
    ImageConfig {
        string id PK
        string name
        string image
        boolean isDefault
        number containerPort
        string configMountPath
        string workspaceMountPath
        string configFilePath
        number defaultCpu
        string defaultMemory
        string restartPolicy
        string command
        json healthCheck
        json k8sDefaults
        json templateEnvVars
        string createdAt
        string updatedAt
    }
    
    ModelProviderConfig {
        string id PK
        string name
        string provider
        string baseUrl
        string apiKey
        string modelId
        string alias
        boolean reasoning
        number contextWindow
        number maxTokens
        boolean isDefault
        string createdAt
        string updatedAt
    }
    
    Instance {
        string id PK
        string name
        string type
        string status
        number port
        string infrastructureId FK
        string imageConfigId FK
        number cpu
        string memory
        string createdAt
        string updatedAt
        string deletedAt
    }
```

---

## 8. 环境变量优先级

### 8.1 配置优先级层次

Agent 实例启动时，环境变量的优先级从高到低为：

```mermaid
flowchart TD
    A[实例特定配置] --> B[镜像配置 templateEnvVars]
    B --> C[服务器 .env 文件]
    C --> D[系统默认值]
    
    subgraph A [最高优先级]
        A1[实例创建时传入的配置]
        A2[实例 token 等运行时生成的值]
    end
    
    subgraph B [次高优先级]
        B1[镜像配置中的 templateEnvVars]
        B2[Gateway 认证参数]
        B3[模型 API 配置]
    end
    
    subgraph C [中优先级]
        C1[server/.env 文件配置]
        C2[服务部署时的环境变量]
    end
    
    subgraph D [最低优先级]
        D1[代码中的默认值]
        D2[Dockerfile 中的默认值]
    end
```

### 8.2 实际应用示例

以 `OPENCLAW_GATEWAY_PASSWORD` 为例：

| 配置来源 | 值 | 优先级 |
|---------|----|--------|
| 实例特定配置 | `instance.token`（运行时生成） | 最高 |
| 镜像配置 templateEnvVars | `password-123`（配置文件中） | 次高 |
| 服务器 .env 文件 | `env-password`（.env 中） | 中 |
| 系统默认值 | （无） | 最低 |

**最终生效值**：`instance.token`（如果实例创建时生成）

### 8.3 模型配置迁移策略

首次启动时，系统自动将 `.env` 中的模型配置迁移到 `providers.json`：

```mermaid
flowchart LR
    A[server/.env] --> B{存在 OPENCLAW_MODEL_* 变量?}
    B -->|是| C[创建默认模型提供者]
    B -->|否| D[跳过迁移]
    C --> E[写入 providers.json]
    E --> F[删除 .env 中的模型变量（可选）]
    
    style A fill:#fff3cd,stroke:#d4a017
    style C fill:#d4edda,stroke:#28a745
    style E fill:#d4edda,stroke:#28a745
```

迁移后的配置管理优先级：
1. **Settings 界面配置**（最高）
2. `providers.json` 文件配置
3. `.env` 文件中的模型配置（已废弃）

---

## 总结

本配置参考手册提供了 AgentOrbit 系统的完整技术参考，涵盖了环境变量、数据模型、API 端点和配置结构的所有方面。手册内容基于已实现的代码功能，确保与实际系统行为一致。

**关键要点**：
- 环境变量分为 7 个类别，覆盖服务、Docker、Gateway、模型、上传、工具事件和 K8s 配置
- 数据模型采用 JSON 文件存储，支持基础设施、镜像、模型配置的 CRUD 操作
- API 设计遵循 RESTful 规范，提供实例、基础设施、模型、聊天的完整管理能力
- 配置优先级系统确保灵活性和安全性，支持运行时动态配置注入

如需进一步了解特定功能的使用方法，请参考 [用户操作手册](./user-guide.md) 和 [管理员部署手册](./admin-guide.md)。