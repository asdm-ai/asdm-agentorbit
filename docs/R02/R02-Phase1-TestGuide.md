# Phase 1: 基础设施搭建 - 快速开始指南

本文档介绍如何快速开始使用 Phase 1 实现的实例管理基础设施。

## 文件结构

```
server/
├── src/
│   ├── types/
│   │   ├── instance.ts           # 实例类型定义
│   │   └── index.ts              # 类型导出
│   ├── services/
│   │   ├── instance-storage.ts   # JSON 存储服务
│   │   ├── instance-manager.ts   # 实例管理服务
│   │   └── index.ts              # 服务导出
│   ├── routes/
│   │   └── instances.ts          # API 路由
│   └── index.ts                  # 主应用入口（已集成）
├── tests/
│   └── integration/
│       └── api-integration.test.sh  # API 集成测试脚本
├── data/
│   └── instances.json            # 实例数据存储
└── TESTS.md                      # 测试文档
```

## 启动服务器

```bash
cd server
npm start
```

服务器将在 `http://localhost:3001` 启动。

## API 端点

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/instances | 获取所有实例列表 |
| POST | /api/instances | 创建新实例 |
| GET | /api/instances/:id | 获取实例详情 |
| POST | /api/instances/:id/start | 启动实例 |
| POST | /api/instances/:id/stop | 停止实例 |
| DELETE | /api/instances/:id | 删除实例 |
| POST | /api/instances/:id/set-default | 设置默认实例 |
| GET | /api/instances/default | 获取默认实例 |
| GET | /api/instances/type/:type | 按类型过滤实例 |
| GET | /api/instances/status/:status | 按状态过滤实例 |

## 使用示例

### 1. 创建实例

```bash
curl -X POST http://localhost:3001/api/instances \
  -H "Content-Type: application/json" \
  -d '{
    "name": "我的 Docker 实例",
    "type": "docker",
    "cpu": "1",
    "memory": "2Gi"
  }'
```

### 2. 获取所有实例

```bash
curl http://localhost:3001/api/instances
```

### 3. 获取实例详情

```bash
curl http://localhost:3001/api/instances/oc-abc123def456
```

### 4. 启动实例

```bash
curl -X POST http://localhost:3001/api/instances/oc-abc123def456/start
```

### 5. 停止实例

```bash
curl -X POST http://localhost:3001/api/instances/oc-abc123def456/stop
```

### 6. 删除实例

```bash
curl -X DELETE http://localhost:3001/api/instances/oc-abc123def456
```

### 7. 按类型过滤

```bash
# 只获取 Docker 实例
curl http://localhost:3001/api/instances/type/docker

# 只获取 Kubernetes 实例
curl http://localhost:3001/api/instances/type/kubernetes
```

### 8. 按状态过滤

```bash
# 获取运行中的实例
curl http://localhost:3001/api/instances/status/running

# 获取已停止的实例
curl http://localhost:3001/api/instances/status/stopped
```

### 9. 获取默认实例

```bash
curl http://localhost:3001/api/instances/default
```

### 10. 设置默认实例

```bash
curl -X POST http://localhost:3001/api/instances/oc-abc123def456/set-default
```

## 数据结构

### 实例对象

```typescript
interface Instance {
  id: string;              // 实例唯一标识
  name: string;            // 实例显示名称
  type: 'docker' | 'kubernetes';  // 部署类型
  status: 'creating' | 'running' | 'stopped' | 'error' | 'terminated';
  endpoint: string;        // Gateway 访问地址
  port: number;            // Gateway 端口
  token: string;           // 认证 Token
  createdAt: string;       // 创建时间 (ISO 8601)
  updatedAt: string;       // 更新时间 (ISO 8601)
  metadata: {
    containerId?: string;  // Docker 容器 ID
    image?: string;        // 镜像地址
    podName?: string;      // K8s Pod 名称
    namespace?: string;    // K8s 命名空间
    cpu?: string;          // CPU 限制
    memory?: string;       // 内存限制
    // ... 其他元数据
  };
}
```

### 创建实例请求

```typescript
interface CreateInstanceRequest {
  name: string;            // 必填：实例名称
  type: 'docker' | 'kubernetes';  // 必填：部署类型
  image?: string;          // 可选：镜像地址（默认 openclaw/openclaw:latest）
  cpu?: string;            // 可选：CPU 限制（默认 "1"）
  memory?: string;         // 可选：内存限制（默认 "2Gi"）
}
```

### API 响应

```typescript
interface ApiResponse<T> {
  success: boolean;        // 请求是否成功
  data?: T;               // 响应数据
  error?: string;         // 错误信息（如果失败）
}
```

## 运行测试

### 单元测试

```bash
cd server
npm test
```

### API 集成测试

```bash
# 确保服务器正在运行
cd server
npm start

# 在另一个终端运行测试脚本
chmod +x tests/integration/api-integration.test.sh
./tests/integration/api-integration.test.sh
```

### 快速验证

```bash
# 确保服务器和 Docker 正在运行
chmod +x tests/integration/quick-verify.sh
./tests/integration/quick-verify.sh
```

## 数据存储

实例数据存储在 `server/data/instances.json` 文件中。

**数据格式示例：**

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
      "token": "sk-oc-1710729600123abc",
      "createdAt": "2026-03-18T10:00:00Z",
      "updatedAt": "2026-03-18T10:30:00Z",
      "metadata": {
        "containerId": "abc123def456",
        "image": "openclaw/openclaw:latest",
        "cpu": "1",
        "memory": "2Gi"
      }
    }
  ]
}
```

## 配置

### 环境变量

可以通过环境变量配置数据目录：

```bash
export OPENCLAW_DATA_DIR=/path/to/data
```

默认值：`./data`

### 端口配置

- 实例端口从 `18789` 开始自动分配
- 系统会自动检测端口冲突并分配下一个可用端口

## 验收标准

Phase 1 已完成以下验收标准：

- ✅ 实例数据类型定义完整
- ✅ 实例 CRUD API 响应正确
- ✅ 实例存储层支持 JSON 文件持久化

## 后续工作

Phase 1 完成后，可以继续：

- **Phase 2**: Docker 集成 - 实现实际的容器管理
- **Phase 3**: Kubernetes 集成 - 实现 Pod 管理
- **Phase 4**: 前端实例管理界面 - 用户友好的 UI

## 注意事项

1. **状态管理**：Phase 1 中启动/停止操作只更新状态标记，实际的容器/Pod 操作在 Phase 2/3 实现
2. **端口管理**：端口自动分配，无需手动指定
3. **Token 生成**：自动生成，格式为 `sk-oc-{timestamp}{random}`
4. **ID 生成**：自动生成，格式为 `oc-{timestamp}{random}`
5. **数据持久化**：所有数据保存在 JSON 文件中

## 故障排查

### 端口冲突

如果遇到端口冲突，系统会自动分配下一个可用端口。检查实例的 `port` 字段确认实际使用的端口。

### 数据文件丢失

如果 `instances.json` 文件丢失，系统会自动创建一个空文件。

### 权限问题

确保服务器进程有读写 `data/` 目录的权限。

## 相关文档

- [R02-Plan.md](./R02-Plan.md) - 完整的项目规划
- [R02-Phase1-Implementation.md](./R02-Phase1-Implementation.md) - Phase 1 详细实施文档