# Phase 1: 可配置性改进 - 实施文档

## 概述

Phase 1 已完成可配置性改进，将 Docker 主机、K8s 集群、镜像配置和模型配置从环境变量/硬编码迁移到持久化存储 + 管理界面，支持动态添加、编辑、删除和测试连接。所有子任务已完成，构建通过。

## 实现内容

### 1. 基础设施配置类型定义 (`server/src/types/infrastructure.ts`)

定义了完整的类型系统：

| 类型 | 说明 |
|------|------|
| `InfrastructureStatus` | 连接状态：`connected` / `disconnected` / `error` |
| `DockerHostConfig` | Docker 主机配置（id 固定 `localhost`，type 固定 `'docker'`） |
| `K8sClusterConfig` | K8s 集群配置（id 格式 `kc-{timestamp}{random}`，含 kubeconfigContent、namespace、skipTlsVerify） |
| `InfrastructureConfig` | 联合类型：`DockerHostConfig | K8sClusterConfig` |
| `CreateK8sClusterRequest` | 创建 K8s 集群请求（name + kubeconfigContent 必填） |
| `UpdateK8sClusterRequest` | 更新 K8s 集群请求（所有字段可选） |
| `TestConnectionResult` | 连接测试结果（success + message + 可选 details） |
| `InfrastructureApiError` | API 错误响应（code + message + 可选 details） |
| `ImageHealthCheck` | Docker 健康检查配置（test 命令、间隔、超时、重试、启动宽限期） |
| `K8sHttpProbe` | K8s HTTP 探针（httpGet 路径/端口、初始延迟、周期、超时、失败阈值） |
| `ImageK8sDefaults` | K8s 默认值（livenessProbe + readinessProbe） |
| `ImageConfig` | 完整镜像配置（17 个字段，含 containerPort、挂载路径、健康检查等） |
| `CreateImageConfigRequest` | 创建镜像配置请求（name + image 必填，其余可选，healthCheck/k8sDefaults 支持 Partial） |
| `UpdateImageConfigRequest` | 更新镜像配置请求（所有字段可选） |

**关键设计**：Docker 主机为系统内置（只读），K8s 集群支持完整 CRUD，镜像配置支持完整 CRUD。

### 2. 基础设施配置存储层 (`server/src/services/infrastructure-storage.ts`)

实现了 JSON 文件存储服务：

**存储文件**：
```
server/data/infrastructures/
├── docker.json          # Docker 主机配置（默认仅 localhost 一条）
├── kubernetes.json      # K8s 集群列表（初始为空 []）
└── images.json          # 镜像配置列表（初始包含 openclaw-latest 默认配置）
```

**核心功能**：
- Docker 主机：`getDockerHost()`、`updateDockerHostStatus()`
- K8s 集群 CRUD：`getAllK8sClusters()`、`getK8sClusterById()`、`createK8sCluster()`、`updateK8sCluster()`、`deleteK8sCluster()`
- 默认集群管理：`getDefaultK8sCluster()`、`setDefaultK8sCluster()`
- 连接状态更新：`updateK8sClusterStatus()`
- 自动初始化：系统启动时自动创建默认 `localhost` Docker 配置

### 3. 镜像配置存储层 (`server/src/services/image-config-storage.ts`)

管理 `data/infrastructures/images.json` 的读写，封装了完整的镜像运行时参数管理。

**硬编码默认配置** `DEFAULT_IMAGE_CONFIG`：

| 字段 | 值 |
|------|-----|
| id | `openclaw-latest` |
| image | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest`（可通过 `OPENCLAW_IMAGE` 环境变量覆盖） |
| containerPort | 18789 |
| configMountPath | `/home/node/.openclaw` |
| workspaceMountPath | `/home/node/workspace` |
| configFilePath | `/home/node/.openclaw/openclaw.json` |
| defaultCpu | `2` |
| defaultMemory | `4Gi` |
| command | `["node", "openclaw.mjs", "gateway", "--allow-unconfigured", "--bind", "lan"]` |

**核心方法**：
- `getAllImageConfigs()` / `getImageConfigById(id)` / `getDefaultImageConfig()`
- `getImageConfigByReference(imageRef)` — 按镜像地址精确匹配
- **`resolveImageConfig(imageRef?, imageConfigId?)`** — 三级优先解析：
  1. `imageConfigId` → 按 ID 查找（推荐，避免同镜像地址冲突）
  2. `imageRef` → 按镜像地址精确匹配（向下兼容）
  3. 无匹配 → 返回默认配置
- `createImageConfig(request)` — 创建时自动从默认配置继承未指定的字段（深度合并 healthCheck 和 k8sDefaults）
- `updateImageConfig(id, request)` / `deleteImageConfig(id)` / `setDefaultImageConfig(id)`

**单例模式** + **内存缓存**（`cache` 字段），ID 生成格式：`img-{timestamp}{random6chars}`

### 4. 基础设施管理 API (`server/src/routes/infrastructures.ts`)

实现了完整的 RESTful API：

**Docker 主机（只读，系统内置）**：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/infrastructures/docker | 获取本机 Docker 主机配置 |
| POST | /api/infrastructures/docker/:id/test | 测试 Docker 主机连接（仅支持 localhost） |

**K8s 集群**：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/infrastructures/kubernetes | 列出所有 K8s 集群配置 |
| POST | /api/infrastructures/kubernetes | 添加 K8s 集群 |
| PUT | /api/infrastructures/kubernetes/:id | 更新 K8s 集群配置 |
| DELETE | /api/infrastructures/kubernetes/:id | 删除 K8s 集群（运行中实例时返回 409） |
| POST | /api/infrastructures/kubernetes/:id/test | 测试 K8s 集群连接 |
| POST | /api/infrastructures/kubernetes/:id/set-default | 设为默认 K8s 集群 |

**镜像配置**：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/infrastructures/images | 列出所有镜像配置 |
| GET | /api/infrastructures/images/default | 获取默认镜像配置 |
| GET | /api/infrastructures/images/:id | 按 ID 获取镜像配置 |
| POST | /api/infrastructures/images | 创建镜像配置 |
| PUT | /api/infrastructures/images/:id | 更新镜像配置 |
| DELETE | /api/infrastructures/images/:id | 删除镜像配置 |
| POST | /api/infrastructures/images/:id/set-default | 设为默认镜像配置 |

**级联删除策略**：

| 场景 | 处理策略 |
|------|---------|
| 有运行中实例（running） | **拒绝删除**，返回 409 + `K8S_CLUSTER_IN_USE` + 实例 ID 列表 |
| 有已停止实例（stopped/error/terminated） | **允许删除**，返回警告提示孤立实例 |

**测试连接逻辑**：

| 模式 | 测试步骤 |
|------|---------|
| Docker（本地） | 通过 `dockerode` 使用 Docker Socket 调用 `ping()` 验证 |
| K8s | 通过 `@kubernetes/client-node` 加载 kubeconfig，调用 `listNamespace()` 验证 |

### 5. 模型配置类型定义 (`server/src/types/model-config.ts`)

定义了模型配置的完整类型系统：

| 类型 | 说明 |
|------|------|
| `ModelProviderConfig` | 模型提供者配置（id、name、provider、baseUrl、apiKey、modelId、alias、reasoning、contextWindow、maxTokens、isDefault） |
| `AgentGlobalConfig` | Agent 全局配置（maxConcurrent、searchProvider、searchApiKey） |
| `CreateModelProviderRequest` | 创建请求（name/provider/baseUrl/apiKey/modelId 必填） |
| `UpdateModelProviderRequest` | 更新请求（所有字段可选） |
| `ModelEnvVars` | 环境变量映射接口，9 个 `OPENCLAW_MODEL_*` 变量 |

**关键设计**：`ModelEnvVars` 是模型配置注入容器的桥梁，通过 `providerToEnvVars()` 方法将 `ModelProviderConfig` 转换为环境变量格式：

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

### 6. 模型配置存储层 (`server/src/services/model-config-storage.ts`)

实现了 JSON 文件存储服务：

**存储文件**：
```
server/data/models/
├── providers.json        # 模型提供者配置列表
└── agent-config.json     # Agent 全局配置
```

**核心功能**：
- Provider CRUD：`getAllProviders()`、`getProviderById()`、`createProvider()`、`updateProvider()`、`deleteProvider()`
- 默认提供者管理：`getDefaultProvider()`、`setDefaultProvider()`
- Agent 全局配置：`getAgentConfig()`、`updateAgentConfig()`
- 环境变量转换：`providerToEnvVars(provider)` — 将提供者配置转为容器环境变量

**环境变量自动迁移**：

首次初始化时，如果 `providers.json` 为空且 `.env` 中存在模型相关变量，自动创建默认提供者：

```typescript
private createProviderFromEnv(): ModelProviderConfig | null {
  const apiKey = process.env.OPENCLAW_MODEL_API_KEY;
  const modelId = process.env.OPENCLAW_MODEL_ID;
  // 仅当关键变量存在时迁移
  if (!apiKey && !modelId) return null;
  // ... 从 .env 读取所有 OPENCLAW_MODEL_* 变量
}
```

**单例模式**：`getModelConfigStorage(dataDir?)` — 懒初始化单例

### 7. 模型配置管理 API (`server/src/routes/models.ts`)

实现了完整的 RESTful API：

**模型提供者**：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/models/providers | 列出所有模型提供者（API Key 脱敏） |
| POST | /api/models/providers | 添加模型提供者 |
| PUT | /api/models/providers/:id | 更新模型提供者配置 |
| DELETE | /api/models/providers/:id | 删除模型提供者（有实例引用时返回 409） |
| POST | /api/models/providers/:id/set-default | 设为默认模型提供者 |

**Agent 全局配置**：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/models/agent-config | 获取 Agent 全局配置 |
| PUT | /api/models/agent-config | 更新 Agent 全局配置 |

**API Key 脱敏**：

```typescript
function maskApiKey(apiKey: string): string {
  if (!apiKey || apiKey.length <= 8) return apiKey ? '***' : '';
  return `${apiKey.substring(0, 4)}***${apiKey.substring(apiKey.length - 4)}`;
}
```

- GET 请求返回脱敏后的 Key（如 `sk-1***abcd`）
- PUT 请求中如果 Key 包含 `***`，自动保留原有值
- Search API Key 同样脱敏处理

**删除保护**：

删除模型提供者时，检查所有实例的 `metadata.modelProviderId`，如有引用则返回 409 + `PROVIDER_IN_USE`。

### 8. DockerManager 多实例适配 (`server/src/services/docker-manager.ts`)

新增静态测试连接方法：

```typescript
static async testConnection(socketPath: string = '/var/run/docker.sock'): Promise<boolean> {
  try {
    const docker = new Docker({ socketPath });
    await docker.ping();
    return true;
  } catch (error) {
    return false;
  }
}
```

**镜像配置集成**：`createContainer()` 方法调用 `resolveImageConfig(config.image)` 获取完整的镜像运行时配置（端口、挂载路径、健康检查等），不再依赖硬编码参数。

### 9. K8sManager 多实例适配 (`server/src/services/k8s-manager.ts`)

新增两个关键静态方法：

**静态测试连接**：

```typescript
static async testConnection(kubeconfigContent: string, _namespace?: string): Promise<boolean> {
  try {
    const kc = new k8s.KubeConfig();
    kc.loadFromString(kubeconfigContent);
    const coreApi = kc.makeApiClient(k8s.CoreV1Api);
    await coreApi.listNamespace(...);
    return true;
  } catch (error) {
    return false;
  }
}
```

**静态工厂方法（动态集群连接）**：

```typescript
static createFromKubeconfigString(
  kubeconfigContent: string,
  namespace?: string,
  skipTlsVerify?: boolean
): K8sManager {
  const manager = Object.create(K8sManager.prototype) as K8sManager;
  // ... 手动初始化所有属性
  manager.kc = new k8s.KubeConfig();
  manager.kc.loadFromString(kubeconfigContent);
  manager.k8sApi = manager.kc.makeApiClient(k8s.CoreV1Api);
  return manager;
}
```

**镜像配置集成**：`createPod()` 方法调用 `resolveImageConfig(config.image)` 获取完整的镜像运行时配置（端口、挂载路径、健康检查、K8s 探针等），不再依赖硬编码参数。

**关键改进**：使用 `loadFromString()` 替代 `loadFromFile()`，支持从界面提交的 kubeconfig 内容动态创建 K8sManager 实例。

### 10. InstanceManager 适配 (`server/src/services/instance-manager.ts`)

**新增私有方法**：

- `getK8sManagerForCluster(infrastructureId?)` — 根据基础设施 ID 获取对应的 K8sManager（默认返回单例，否则通过 `createFromKubeconfigString()` 创建）
- `getModelEnvVars()` — 从默认模型提供者获取环境变量配置

**createInstance 改造**：

```typescript
async createInstance(request: CreateInstanceRequest): Promise<Instance> {
  // 1. 确定基础设施 ID
  const infrastructureId = request.infrastructureId ||
    (request.type === 'docker' ? 'localhost' : 'default');

  // 2. 获取默认模型配置的环境变量
  const modelEnvVars = await this.getModelEnvVars();

  // 3. 解析镜像配置（三级优先：ID > 引用 > 默认）
  const imageConfig = await imageConfigStorage.resolveImageConfig(
    request.image, request.imageConfigId
  );

  // 4. 创建实例对象（新增 infrastructureId、imageConfigId 字段）
  const instance: Instance = {
    ..., infrastructureId,
    metadata: {
      image: imageConfig.image,
      imageConfigId: imageConfig.id,
      cpu: request.cpu || imageConfig.defaultCpu,
      memory: request.memory || imageConfig.defaultMemory
    }
  };

  // 5. Docker: 注入模型环境变量
  if (request.type === 'docker') {
    await this.dockerManager.createContainer({ ..., envVars: modelEnvVars });
  }

  // 6. K8s: 使用指定集群的 K8sManager + 模型环境变量
  if (request.type === 'kubernetes') {
    const k8sMgr = await this.getK8sManagerForCluster(infrastructureId);
    await this.createK8sInstance(id, token, instance.metadata, k8sMgr, modelEnvVars);
  }
}
```

**createK8sInstance 签名变更**：从接收 `CreateInstanceRequest` 改为接收已解析的 `InstanceMetadata`，确保使用已解析的 `metadata.image` 而非可能为空的 `request.image`，并通过 `...metadata` 展开保留所有恢复所需字段（image、imageConfigId、cpu、memory）。

**全局改造**：所有 K8s 操作（stopInstance、deleteInstance、getInstanceLogs、syncInstanceStatus、getInstanceStats、startInstance）都改为通过 `getK8sManagerForCluster()` 获取正确的 K8sManager，支持多集群场景。startInstance 中 K8s 重启使用 `instance.metadata.image` 重新创建 Pod。

### 11. 实例类型扩展 (`server/src/types/instance.ts`)

新增字段：

| 接口 | 新增字段 | 说明 |
|------|---------|------|
| `Instance` | `infrastructureId?: string` | 实例运行的基础设施 ID（Docker: `'localhost'`，K8s: 集群 ID） |
| `InstanceMetadata` | `imageConfigId?: string` | 镜像配置 ID，用于实例恢复时查找完整运行时配置 |
| `CreateInstanceRequest` | `imageConfigId?: string` | 镜像配置 ID（推荐，作为唯一标识避免同镜像地址冲突） |
| `CreateInstanceRequest` | `infrastructureId?: string` | 创建时指定基础设施 |
| `CreateInstanceRequest` | `modelProviderId?: string` | 创建时指定模型提供者 |
| `ApiResponse` | `code?: string` | 结构化错误码（如 `NO_K8S_CLUSTER`、`K8S_CLUSTER_NOT_FOUND`） |

**imageConfigId 设计说明**：使用 `imageConfigId`（ImageConfig 的 id 字段）而非 `image`（镜像地址字符串）作为唯一标识，因为 `images.json` 中可能存在多个配置使用相同的镜像地址（如不同版本的运行时参数配置）。`resolveImageConfig()` 的解析优先级为：ID > 镜像地址 > 默认配置。

### 12. 实例创建 K8s 集群验证 (`server/src/routes/instances.ts`)

创建实例 API 新增 K8s 集群验证逻辑：

```typescript
// 对于 kubernetes 类型，验证至少有一个已配置的集群
if (type === 'kubernetes') {
  const infraStorage = getInfrastructureStorage();
  const clusters = await infraStorage.getAllK8sClusters();
  if (clusters.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'No Kubernetes cluster configured...',
      code: 'NO_K8S_CLUSTER'
    });
  }
  // 验证 infrastructureId 是否存在
  if (infrastructureId && infrastructureId !== 'default') {
    const cluster = await infraStorage.getK8sClusterById(infrastructureId);
    if (!cluster) {
      return res.status(400).json({
        success: false,
        error: `Kubernetes cluster with ID "${infrastructureId}" not found`,
        code: 'K8S_CLUSTER_NOT_FOUND'
      });
    }
  }
}
```

### 13. 实例存储防御性改进 (`server/src/services/instance-storage.ts`)

`initialize()` 方法新增格式验证逻辑：

- 文件存在时读取并解析 JSON，检查 `data.instances` 是否为数组
- 如果格式不正确（如 `{}` 或损坏的 JSON），自动重置为 `{ instances: [] }`
- 防止启动时因数据格式错误而崩溃

### 14. 服务器启动初始化 (`server/src/index.ts`)

在 `startServer()` 中新增初始化逻辑：

```typescript
// 初始化基础设施配置存储
const infraDataDir = path.join(path.dirname(dataDir), 'infrastructures');
await getInfrastructureStorage(infraDataDir).initialize();

// 初始化镜像配置存储
await getImageConfigStorage(infraDataDir).initialize();

// 初始化模型配置存储（自动从 .env 迁移）
const modelDataDir = path.join(path.dirname(dataDir), 'models');
await getModelConfigStorage(modelDataDir).initialize();
```

注册新路由：

```typescript
app.use('/api/infrastructures', infrastructuresRouter);
app.use('/api/models', modelsRouter);
```

### 15. 前端类型定义

**`web/src/types/infrastructure.ts`** — 与服务端类型镜像：

- `InfrastructureStatus`、`DockerHostConfig`、`K8sClusterConfig`、`InfrastructureConfig`
- `CreateK8sClusterRequest`、`UpdateK8sClusterRequest`、`TestConnectionResult`
- `ImageHealthCheck`、`K8sHttpProbe`、`ImageK8sDefaults`、`ImageConfig`
- `CreateImageConfigRequest`、`UpdateImageConfigRequest`

**`web/src/types/model-config.ts`** — 与服务端类型镜像：

- `ModelProviderConfig`（apiKey 标注为"masked in responses"）
- `AgentGlobalConfig`（searchApiKey 标注为"masked in responses"）
- `CreateModelProviderRequest`、`UpdateModelProviderRequest`

**`web/src/types/instance.ts`** — 实例类型扩展：

- `InstanceMetadata` 新增 `imageConfigId?: string`、`pvcConfigName?: string`、`pvcWorkspaceName?: string`
- `CreateInstanceRequest` 新增 `imageConfigId?: string`（推荐标识）、`image?: string`（向下兼容）

### 16. 前端 API Client (`web/src/services/apiClient.ts`)

新增 22 个 API 方法：

**基础设施 API（8 个）**：

| 方法 | 端点 |
|------|------|
| `getDockerHost()` | GET /api/infrastructures/docker |
| `testDockerConnection(id?)` | POST /api/infrastructures/docker/:id/test |
| `getK8sClusters()` | GET /api/infrastructures/kubernetes |
| `createK8sCluster(request)` | POST /api/infrastructures/kubernetes |
| `updateK8sCluster(id, request)` | PUT /api/infrastructures/kubernetes/:id |
| `deleteK8sCluster(id)` | DELETE /api/infrastructures/kubernetes/:id |
| `testK8sConnection(id)` | POST /api/infrastructures/kubernetes/:id/test |
| `setDefaultK8sCluster(id)` | POST /api/infrastructures/kubernetes/:id/set-default |

**镜像配置 API（6 个）**：

| 方法 | 端点 |
|------|------|
| `getImageConfigs()` | GET /api/infrastructures/images |
| `getDefaultImageConfig()` | GET /api/infrastructures/images/default |
| `createImageConfig(request)` | POST /api/infrastructures/images |
| `updateImageConfig(id, request)` | PUT /api/infrastructures/images/:id |
| `deleteImageConfig(id)` | DELETE /api/infrastructures/images/:id |
| `setDefaultImageConfig(id)` | POST /api/infrastructures/images/:id/set-default |

**模型配置 API（8 个）**：

| 方法 | 端点 |
|------|------|
| `getModelProviders()` | GET /api/models/providers |
| `createModelProvider(request)` | POST /api/models/providers |
| `updateModelProvider(id, request)` | PUT /api/models/providers/:id |
| `deleteModelProvider(id)` | DELETE /api/models/providers/:id |
| `setDefaultModelProvider(id)` | POST /api/models/providers/:id/set-default |
| `getAgentConfig()` | GET /api/models/agent-config |
| `updateAgentConfig(config)` | PUT /api/models/agent-config |

### 17. 创建实例弹窗 (`web/src/components/instance/CreateInstanceDialog.tsx`)

完整的实例创建界面，包含以下交互：

**镜像选择器**：
- 弹窗打开时并行获取 K8s 集群和镜像配置列表
- 自动选中默认镜像配置，选择框显示名称+镜像地址，默认项标注"(默认)"
- 切换镜像时自动更新 CPU/内存为该镜像的 `defaultCpu`/`defaultMemory`
- 选中镜像后显示 CPU/内存/端口概要信息
- 提交时传递 `imageConfigId`（而非 `image` 字符串），确保后端通过 ID 精确查找配置

**K8s 集群选择器**：
- 选择 Kubernetes 部署类型时显示，下拉框展示集群名称+命名空间
- 自动选中默认集群，默认项标注"(默认)"
- 无 K8s 集群时自动切回 Docker 类型，禁用 Kubernetes 单选按钮并显示"未配置"标签
- 提示信息："Docker 可用 · Kubernetes 需先在「设置 → 基础设施」中添加集群配置"

**随机名称生成器**：形容词+名词+三位数字组合（如 `swift-eagle-532`）

**高级设置**：折叠面板，可手动覆盖 CPU/内存

### 18. 统一配置管理界面

**SettingsPage (`web/src/pages/SettingsPage.tsx`)** — 3 标签页布局：

| 标签 | 组件 | 功能 |
|------|------|------|
| Infrastructure | `InfrastructureTab` | Docker 主机查看 + K8s 集群 CRUD |
| Model Config | `ModelConfigTab` | 模型提供者 CRUD + Agent 全局配置 |
| System | `SystemConfigTab` | 预留占位 |

**DockerHostCard (`web/src/components/settings/DockerHostCard.tsx`)**：
- 显示连接状态（彩色标签：绿色已连接、灰色未连接、红色错误）
- 显示 Socket 路径、ID、上次测试时间
- 测试连接按钮
- 系统内置提示（"Cannot be edited or deleted"）

**K8sClusterForm (`web/src/components/settings/K8sClusterForm.tsx`)**：
- 集群名称、kubeconfig 内容（大文本框）、默认命名空间
- Skip TLS Verify / Set as Default 复选框
- 支持新建和编辑模式

**InfrastructureTab (`web/src/components/settings/InfrastructureTab.tsx`)**：
- Docker 主机区域（只读卡片 + 测试按钮）
- K8s 集群列表（卡片展示，含状态、命名空间、TLS 设置）
- 集群操作：Test / Set Default / Edit / Delete
- 删除确认弹窗

**ModelProviderForm (`web/src/components/settings/ModelProviderForm.tsx`)**：
- 显示名称、提供者选择（OpenAI / Anthropic / Moonshot / DeepSeek / Other）
- Base URL、API Key（password 输入框）、Model ID、Alias
- Context Window、Max Tokens、Reasoning / Default 复选框
- 编辑模式：API Key 留空保留原值

**ModelConfigTab (`web/src/components/settings/ModelConfigTab.tsx`)**：
- 模型提供者列表（卡片展示，含 Provider、Model ID、Base URL、API Key 脱敏显示）
- Agent 全局配置区（Max Concurrent、Search Provider、Search API Key）
- 编辑/查看模式切换
- 删除确认弹窗

**SystemConfigTab (`web/src/components/settings/SystemConfigTab.tsx`)**：
- 预留占位组件

### 19. 导航集成

**Header (`web/src/components/layout/Header.tsx`)**：新增 "Settings" 导航标签（齿轮图标）

**App (`web/src/App.tsx`)**：新增 `/settings` 路由指向 `SettingsPage`

## 文件变更清单

### 新建文件

| # | 文件路径 | 任务 | 说明 |
|---|----------|------|------|
| 1 | server/src/types/infrastructure.ts | 1.1 | 基础设施配置 + 镜像配置类型定义 |
| 2 | server/src/services/infrastructure-storage.ts | 1.1 | 基础设施配置存储层 |
| 3 | server/src/services/image-config-storage.ts | 1.1 | 镜像配置存储层（三级优先解析） |
| 4 | server/src/routes/infrastructures.ts | 1.2 | 基础设施 + 镜像配置管理 API 路由 |
| 5 | server/src/types/model-config.ts | 1.3 | 模型配置类型定义 |
| 6 | server/src/services/model-config-storage.ts | 1.3 | 模型配置存储层 |
| 7 | server/src/routes/models.ts | 1.3 | 模型配置管理 API 路由 |
| 8 | web/src/types/infrastructure.ts | 1.6 | 前端基础设施 + 镜像配置类型定义 |
| 9 | web/src/types/model-config.ts | 1.6 | 前端模型配置类型定义 |
| 10 | web/src/components/settings/DockerHostCard.tsx | 1.6 | Docker 主机只读卡片 |
| 11 | web/src/components/settings/K8sClusterForm.tsx | 1.6 | K8s 集群配置表单 |
| 12 | web/src/components/settings/ModelProviderForm.tsx | 1.6 | 模型提供者表单 |
| 13 | web/src/components/settings/InfrastructureTab.tsx | 1.6 | 基础设施配置标签页 |
| 14 | web/src/components/settings/ModelConfigTab.tsx | 1.6 | 模型配置标签页 |
| 15 | web/src/components/settings/SystemConfigTab.tsx | 1.6 | 系统配置标签页（预留） |

### 修改文件

| # | 文件路径 | 任务 | 修改内容 |
|---|----------|------|----------|
| 1 | server/src/types/instance.ts | 1.5 | Instance 新增 infrastructureId；InstanceMetadata 新增 imageConfigId；CreateInstanceRequest 新增 imageConfigId、infrastructureId、modelProviderId；ApiResponse 新增 code |
| 2 | server/src/types/index.ts | 1.1/1.3 | 导出 infrastructure 和 model-config 类型 |
| 3 | server/src/services/index.ts | 1.1/1.3 | 导出 infrastructure-storage、image-config-storage 和 model-config-storage |
| 4 | server/src/services/docker-manager.ts | 1.4 | 新增 static testConnection()；createContainer 集成 resolveImageConfig |
| 5 | server/src/services/k8s-manager.ts | 1.4 | 新增 static testConnection() 和 static createFromKubeconfigString()；createPod 集成 resolveImageConfig |
| 6 | server/src/services/instance-manager.ts | 1.4/1.5 | 新增 getK8sManagerForCluster()、getModelEnvVars()；createInstance 通过 imageConfigId 解析镜像配置、存储 imageConfigId 到 metadata；createK8sInstance 改为接收 InstanceMetadata 确保 image/imageConfigId 不被 undefined 覆盖；所有 K8s 操作改用动态 K8sManager |
| 7 | server/src/services/instance-storage.ts | 1.5 | initialize() 新增格式验证（检查 instances 数组，格式错误时自动重置） |
| 8 | server/src/routes/instances.ts | 1.5 | POST / 新增 K8s 集群验证（NO_K8S_CLUSTER / K8S_CLUSTER_NOT_FOUND）；解构并传递 imageConfigId |
| 9 | server/src/index.ts | 1.2/1.3 | 注册基础设施和模型配置路由；初始化存储（含 imageConfigStorage） |
| 10 | web/src/types/instance.ts | 1.5 | InstanceMetadata 新增 imageConfigId、pvcConfigName、pvcWorkspaceName；CreateInstanceRequest 新增 imageConfigId |
| 11 | web/src/types/index.ts | 1.6 | 导出 infrastructure 和 model-config 类型 |
| 12 | web/src/services/apiClient.ts | 1.6 | 新增 22 个 API 方法（含 6 个镜像配置 API） |
| 13 | web/src/pages/SettingsPage.tsx | 1.6 | 重写为 3 标签页布局 |
| 14 | web/src/components/instance/CreateInstanceDialog.tsx | 1.6 | 新增镜像选择器、K8s 集群选择器、验证逻辑；提交 imageConfigId 而非 image |
| 15 | web/src/pages/InstanceManagerPage.tsx | 1.6 | handleCreate 签名新增 imageConfigId |
| 16 | web/src/components/chat/InstanceSwitcher.tsx | 1.6 | handleCreateInstance 签名新增 imageConfigId |
| 17 | web/src/components/layout/Header.tsx | 1.6 | 新增 Settings 导航标签 |
| 18 | web/src/App.tsx | 1.6 | 新增 /settings 路由 |

## 构建问题修复

| 问题 | 修复方式 |
|------|---------|
| 未使用的导入（`DockerHostConfig`、`K8sClusterConfig` 在 infrastructures.ts 中） | 移除未使用的导入 |
| 未使用的常量 `DEFAULT_AGENT_CONFIG` | 移除未使用的常量 |
| `ModelEnvVars` 类型无法直接赋值给 `Record<string, string>` | 使用 `as unknown as Record<string, string>` 类型转换 |
| 未使用的参数 `namespace` | 前缀改为 `_namespace` |
| `instances.json` 格式损坏导致启动崩溃 | `initialize()` 新增格式验证，格式错误时自动重置为 `{ instances: [] }` |
| K8s 实例创建时 `metadata.image` 被覆盖为 undefined | `createK8sInstance` 改为接收已解析的 `InstanceMetadata`，使用 `...metadata` 展开保留所有字段 |

## 验收标准检查

- ✅ 系统启动时自动创建 Localhost Docker 主机配置
- ✅ 本机 Docker 配置不可删除或修改，只能查看状态和测试连接
- ✅ 可通过 API 和界面管理 K8s 集群配置（增删改查）
- ✅ 可通过 API 管理镜像配置（增删改查，7 个 REST 端点）
- ✅ 测试连接功能正确反映 Docker/K8s 的连接状态
- ✅ 创建实例时 Docker 模式自动使用 localhost，K8s 模式可选择集群
- ✅ 创建实例时通过镜像选择器选择镜像配置，自动填充 CPU/内存默认值
- ✅ 创建实例时使用 `imageConfigId`（而非 `image` 字符串）确保唯一标识
- ✅ 无 K8s 集群时禁用 Kubernetes 选项，提示 Docker 可用
- ✅ 自动使用默认模型提供者注入容器环境变量
- ✅ 支持同时管理多个 K8s 集群和多个模型提供者
- ✅ 兼容现有环境变量方式（无配置时自动从 .env 迁移）
- ✅ Agent 全局配置（并发数、搜索配置）可通过界面修改
- ✅ API Key 脱敏显示，编辑时保留原值
- ✅ 级联删除保护（运行中实例时拒绝删除基础设施/模型）
- ✅ 实例 `metadata.image` 和 `metadata.imageConfigId` 从创建到删除一直保留，支持实例恢复
- ✅ `instances.json` 格式损坏时自动修复而非崩溃

## 后续工作

Phase 1 完成后，可以继续：
- Phase 2: 可部署性改进（Dockerfile 优化、docker-compose 优化、一键部署脚本）
- Phase 3: 用户手册编写
- 镜像配置管理 UI（API 已就绪，InfrastructureTab 待添加 Image Config 管理区域）

## 注意事项

1. **Docker 主机**：始终为系统内置的 `localhost`，不可添加/编辑/删除，仅支持测试连接
2. **环境变量迁移**：首次启动时如果 `providers.json` 为空，自动从 `.env` 读取模型配置创建默认提供者
3. **K8s 集群管理**：通过 kubeconfig 内容字符串动态创建 `K8sManager` 实例，使用 `loadFromString()` 替代 `loadFromFile()`
4. **API Key 安全**：API 响应中 API Key 脱敏显示（前4后4 + `***`），编辑时发送 `***` 则保留原值
5. **实例-基础设施关联**：`Instance.infrastructureId` 记录实例运行的基础设施，Docker 固定为 `'localhost'`
6. **模型环境变量注入**：创建实例时从默认模型提供者自动生成 `OPENCLAW_MODEL_*` 环境变量注入容器
7. **镜像配置唯一标识**：使用 `imageConfigId`（ImageConfig.id）而非 `image`（镜像地址字符串）作为唯一标识，避免多个配置使用相同镜像地址时无法区分
8. **实例恢复信息保留**：`InstanceMetadata.image` 和 `InstanceMetadata.imageConfigId` 在实例全生命周期中保留（包括停止、软删除后），K8s 路径通过 `...metadata` 展开而非逐字段赋值来避免 `undefined` 覆盖
