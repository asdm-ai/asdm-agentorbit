# Phase 1: 可配置性改进 - 实施文档

## 概述

Phase 1 已完成可配置性改进，将 Docker 主机、K8s 集群和模型配置从环境变量迁移到持久化存储 + 管理界面，支持动态添加、编辑、删除和测试连接。6 个子任务全部完成，构建通过。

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

**关键设计**：Docker 主机为系统内置（只读），K8s 集群支持完整 CRUD。

### 2. 基础设施配置存储层 (`server/src/services/infrastructure-storage.ts`)

实现了 JSON 文件存储服务：

**存储文件**：
```
server/data/infrastructures/
├── docker.json          # Docker 主机配置（默认仅 localhost 一条）
└── kubernetes.json      # K8s 集群列表
```

**核心功能**：
- Docker 主机：`getDockerHost()`、`updateDockerHostStatus()`
- K8s 集群 CRUD：`getAllK8sClusters()`、`getK8sClusterById()`、`createK8sCluster()`、`updateK8sCluster()`、`deleteK8sCluster()`
- 默认集群管理：`getDefaultK8sCluster()`、`setDefaultK8sCluster()`
- 连接状态更新：`updateK8sClusterStatus()`
- 自动初始化：系统启动时自动创建默认 `localhost` Docker 配置

**自动初始化逻辑**：

```json
// docker.json — 系统启动时自动创建
[
  {
    "id": "localhost",
    "name": "Localhost",
    "type": "docker",
    "socketPath": "/var/run/docker.sock",
    "isDefault": true,
    "status": "disconnected",
    "lastTestedAt": null,
    "createdAt": "<system-startup-time>",
    "updatedAt": "<system-startup-time>"
  }
]
```

```json
// kubernetes.json — 初始为空，用户手动添加
[]
```

**单例模式**：`getInfrastructureStorage(dataDir?)` — 懒初始化单例

### 3. 基础设施管理 API (`server/src/routes/infrastructures.ts`)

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

### 4. 模型配置类型定义 (`server/src/types/model-config.ts`)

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

### 5. 模型配置存储层 (`server/src/services/model-config-storage.ts`)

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

### 6. 模型配置管理 API (`server/src/routes/models.ts`)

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

### 7. DockerManager 多实例适配 (`server/src/services/docker-manager.ts`)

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

**说明**：本机 Docker 无需用户配置，系统启动即用。DockerManager 构造函数保持不变，通过已挂载的 Docker Socket 连接。

### 8. K8sManager 多实例适配 (`server/src/services/k8s-manager.ts`)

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

**关键改进**：使用 `loadFromString()` 替代 `loadFromFile()`，支持从界面提交的 kubeconfig 内容动态创建 K8sManager 实例。

### 9. InstanceManager 适配 (`server/src/services/instance-manager.ts`)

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

  // 3. 创建实例对象（新增 infrastructureId 字段）
  const instance: Instance = { ..., infrastructureId, ... };

  // 4. Docker: 注入模型环境变量
  if (request.type === 'docker') {
    await this.dockerManager.createContainer({ ..., envVars: modelEnvVars });
  }

  // 5. K8s: 使用指定集群的 K8sManager + 模型环境变量
  if (request.type === 'kubernetes') {
    const k8sMgr = await this.getK8sManagerForCluster(infrastructureId);
    await this.createK8sInstance(id, token, request, k8sMgr, modelEnvVars);
  }
}
```

**全局改造**：所有 K8s 操作（stopInstance、deleteInstance、getInstanceLogs、syncInstanceStatus、getInstanceStats、startInstance）都改为通过 `getK8sManagerForCluster()` 获取正确的 K8sManager，支持多集群场景。

### 10. 实例类型扩展 (`server/src/types/instance.ts`)

新增字段：

| 接口 | 新增字段 | 说明 |
|------|---------|------|
| `Instance` | `infrastructureId?: string` | 实例运行的基础设施 ID（Docker: `'localhost'`，K8s: 集群 ID） |
| `CreateInstanceRequest` | `infrastructureId?: string` | 创建时指定基础设施 |
| `CreateInstanceRequest` | `modelProviderId?: string` | 创建时指定模型提供者 |

### 11. 服务器启动初始化 (`server/src/index.ts`)

在 `startServer()` 中新增初始化逻辑：

```typescript
// 初始化基础设施配置存储
const infraDataDir = path.join(path.dirname(dataDir), 'infrastructures');
await getInfrastructureStorage(infraDataDir).initialize();

// 初始化模型配置存储（自动从 .env 迁移）
const modelDataDir = path.join(path.dirname(dataDir), 'models');
await getModelConfigStorage(modelDataDir).initialize();
```

注册新路由：

```typescript
app.use('/api/infrastructures', infrastructuresRouter);
app.use('/api/models', modelsRouter);
```

### 12. 前端类型定义

**`web/src/types/infrastructure.ts`** — 与服务端类型镜像：

- `InfrastructureStatus`、`DockerHostConfig`、`K8sClusterConfig`、`InfrastructureConfig`
- `CreateK8sClusterRequest`、`UpdateK8sClusterRequest`、`TestConnectionResult`

**`web/src/types/model-config.ts`** — 与服务端类型镜像：

- `ModelProviderConfig`（apiKey 标注为"masked in responses"）
- `AgentGlobalConfig`（searchApiKey 标注为"masked in responses"）
- `CreateModelProviderRequest`、`UpdateModelProviderRequest`

### 13. 前端 API Client (`web/src/services/apiClient.ts`)

新增 16 个 API 方法：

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

### 14. 统一配置管理界面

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

### 15. 导航集成

**Header (`web/src/components/layout/Header.tsx`)**：新增 "Settings" 导航标签（齿轮图标）

**App (`web/src/App.tsx`)**：新增 `/settings` 路由指向 `SettingsPage`

## 文件变更清单

### 新建文件

| # | 文件路径 | 任务 | 说明 |
|---|----------|------|------|
| 1 | server/src/types/infrastructure.ts | 1.1 | 基础设施配置类型定义 |
| 2 | server/src/services/infrastructure-storage.ts | 1.1 | 基础设施配置存储层 |
| 3 | server/src/routes/infrastructures.ts | 1.2 | 基础设施管理 API 路由 |
| 4 | server/src/types/model-config.ts | 1.3 | 模型配置类型定义 |
| 5 | server/src/services/model-config-storage.ts | 1.3 | 模型配置存储层 |
| 6 | server/src/routes/models.ts | 1.3 | 模型配置管理 API 路由 |
| 7 | web/src/types/infrastructure.ts | 1.6 | 前端基础设施类型定义 |
| 8 | web/src/types/model-config.ts | 1.6 | 前端模型配置类型定义 |
| 9 | web/src/components/settings/DockerHostCard.tsx | 1.6 | Docker 主机只读卡片 |
| 10 | web/src/components/settings/K8sClusterForm.tsx | 1.6 | K8s 集群配置表单 |
| 11 | web/src/components/settings/ModelProviderForm.tsx | 1.6 | 模型提供者表单 |
| 12 | web/src/components/settings/InfrastructureTab.tsx | 1.6 | 基础设施配置标签页 |
| 13 | web/src/components/settings/ModelConfigTab.tsx | 1.6 | 模型配置标签页 |
| 14 | web/src/components/settings/SystemConfigTab.tsx | 1.6 | 系统配置标签页（预留） |

### 修改文件

| # | 文件路径 | 任务 | 修改内容 |
|---|----------|------|----------|
| 1 | server/src/types/instance.ts | 1.5 | Instance 和 CreateInstanceRequest 新增 infrastructureId、modelProviderId 字段 |
| 2 | server/src/types/index.ts | 1.1/1.3 | 导出 infrastructure 和 model-config 类型 |
| 3 | server/src/services/index.ts | 1.1/1.3 | 导出 infrastructure-storage 和 model-config-storage |
| 4 | server/src/services/docker-manager.ts | 1.4 | 新增 static testConnection() 方法 |
| 5 | server/src/services/k8s-manager.ts | 1.4 | 新增 static testConnection() 和 static createFromKubeconfigString() |
| 6 | server/src/services/instance-manager.ts | 1.4/1.5 | 新增 getK8sManagerForCluster()、getModelEnvVars()；createInstance 注入模型环境变量；所有 K8s 操作改用动态 K8sManager |
| 7 | server/src/index.ts | 1.2/1.3 | 注册基础设施和模型配置路由；初始化存储 |
| 8 | web/src/types/instance.ts | 1.5 | Instance 和 CreateInstanceRequest 新增 infrastructureId 字段 |
| 9 | web/src/types/index.ts | 1.6 | 导出 infrastructure 和 model-config 类型 |
| 10 | web/src/services/apiClient.ts | 1.6 | 新增 16 个 API 方法 |
| 11 | web/src/pages/SettingsPage.tsx | 1.6 | 重写为 3 标签页布局 |
| 12 | web/src/components/layout/Header.tsx | 1.6 | 新增 Settings 导航标签 |
| 13 | web/src/App.tsx | 1.6 | 新增 /settings 路由 |

## 构建问题修复

| 问题 | 修复方式 |
|------|---------|
| 未使用的导入（`DockerHostConfig`、`K8sClusterConfig` 在 infrastructures.ts 中） | 移除未使用的导入 |
| 未使用的常量 `DEFAULT_AGENT_CONFIG` | 移除未使用的常量 |
| `ModelEnvVars` 类型无法直接赋值给 `Record<string, string>` | 使用 `as unknown as Record<string, string>` 类型转换 |
| 未使用的参数 `namespace` | 前缀改为 `_namespace` |

## 验收标准检查

- ✅ 系统启动时自动创建 Localhost Docker 主机配置
- ✅ 本机 Docker 配置不可删除或修改，只能查看状态和测试连接
- ✅ 可通过 API 和界面管理 K8s 集群配置（增删改查）
- ✅ 测试连接功能正确反映 Docker/K8s 的连接状态
- ✅ 创建实例时 Docker 模式自动使用 localhost，K8s 模式可选择集群
- ✅ 自动使用默认模型提供者注入容器环境变量
- ✅ 支持同时管理多个 K8s 集群和多个模型提供者
- ✅ 兼容现有环境变量方式（无配置时自动从 .env 迁移）
- ✅ Agent 全局配置（并发数、搜索配置）可通过界面修改
- ✅ API Key 脱敏显示，编辑时保留原值
- ✅ 级联删除保护（运行中实例时拒绝删除基础设施/模型）

## 后续工作

Phase 1 完成后，可以继续：
- Phase 2: 可部署性改进（Dockerfile 优化、docker-compose 优化、一键部署脚本）
- Phase 3: 用户手册编写

## 注意事项

1. **Docker 主机**：始终为系统内置的 `localhost`，不可添加/编辑/删除，仅支持测试连接
2. **环境变量迁移**：首次启动时如果 `providers.json` 为空，自动从 `.env` 读取模型配置创建默认提供者
3. **K8s 集群管理**：通过 kubeconfig 内容字符串动态创建 `K8sManager` 实例，使用 `loadFromString()` 替代 `loadFromFile()`
4. **API Key 安全**：API 响应中 API Key 脱敏显示（前4后4 + `***`），编辑时发送 `***` 则保留原值
5. **实例-基础设施关联**：`Instance.infrastructureId` 记录实例运行的基础设施，Docker 固定为 `'localhost'`
6. **模型环境变量注入**：创建实例时从默认模型提供者自动生成 `OPENCLAW_MODEL_*` 环境变量注入容器
