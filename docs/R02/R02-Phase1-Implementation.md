# Phase 1: 基础设施搭建 - 实施文档

## 概述

Phase 1 已完成基础设施搭建，提供了完整的实例管理框架，使用 JSON 文件存储。

## 实现内容

### 1. 类型定义 (`src/types/instance.ts`)

定义了完整的类型系统：
- `DeploymentType`: 部署类型（docker/kubernetes）
- `InstanceStatus`: 实例状态（creating/running/stopped/error/terminated）
- `Instance`: 实例数据结构
- `InstanceMetadata`: 元数据接口
- `CreateInstanceRequest`: 创建实例请求
- `ApiResponse`: API 响应格式

### 2. 存储层 (`src/services/instance-storage.ts`)

实现了 JSON 文件存储服务：

**核心功能：**
- 实例 CRUD 操作
- 按类型/状态筛选
- 端口冲突检测
- 自动端口分配
- 数据备份/恢复

**文件结构：**
```
server/
├── data/
│   └── instances.json          # 实例数据存储
```

**数据格式：**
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
      "metadata": { ... }
    }
  ]
}
```

### 3. 管理服务 (`src/services/instance-manager.ts`)

实现了实例业务逻辑：

**核心功能：**
- 实例创建（自动生成 ID、分配端口、生成 Token）
- 实例启动/停止
- 实例删除
- 默认实例管理
- 实例名称验证
- 元数据更新

### 4. API 路由 (`src/routes/instances.ts`)

实现了完整的 RESTful API：

| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/instances | 获取所有实例列表 |
| GET | /api/instances/type/:type | 按类型过滤实例 |
| GET | /api/instances/status/:status | 按状态过滤实例 |
| GET | /api/instances/default | 获取默认实例 |
| POST | /api/instances | 创建新实例 |
| GET | /api/instances/:id | 获取实例详情 |
| POST | /api/instances/:id/start | 启动实例 |
| POST | /api/instances/:id/stop | 停止实例 |
| DELETE | /api/instances/:id | 删除实例 |
| POST | /api/instances/:id/set-default | 设置默认实例 |

## API 使用示例

### 创建实例

```bash
curl -X POST http://localhost:3001/api/instances \
  -H "Content-Type: application/json" \
  -d '{
    "name": "我的 OpenClaw 实例",
    "type": "docker",
    "cpu": "1",
    "memory": "2Gi"
  }'
```

**响应：**
```json
{
  "success": true,
  "data": {
    "id": "oc-abc123def456",
    "name": "我的 OpenClaw 实例",
    "type": "docker",
    "status": "creating",
    "endpoint": "http://localhost:18789",
    "port": 18789,
    "token": "sk-oc-1710729600123abc",
    "createdAt": "2026-03-19T10:00:00.000Z",
    "updatedAt": "2026-03-19T10:00:00.000Z",
    "metadata": {
      "image": "openclaw/openclaw:latest",
      "cpu": "1",
      "memory": "2Gi"
    }
  }
}
```

### 获取所有实例

```bash
curl http://localhost:3001/api/instances
```

### 启动实例

```bash
curl -X POST http://localhost:3001/api/instances/oc-abc123def456/start
```

### 停止实例

```bash
curl -X POST http://localhost:3001/api/instances/oc-abc123def456/stop
```

### 删除实例

```bash
curl -X DELETE http://localhost:3001/api/instances/oc-abc123def456
```

## 测试

运行测试：

```bash
cd server
npm test
```

测试文件位于：`src/__tests__/routes/instances.test.ts`

## 验收标准检查

- ✅ 实例数据类型定义完整
- ✅ 实例 CRUD API 响应正确
- ✅ 实例存储层支持 JSON 文件持久化

## 后续工作

Phase 1 完成后，可以继续：
- Phase 2: Docker 集成
- Phase 3: Kubernetes 集成
- Phase 4: 前端实例管理界面

## 注意事项

1. **端口管理**：端口从 18789 开始自动分配，系统会检测端口冲突
2. **Token 生成**：Token 格式为 `sk-oc-{timestamp}{random}`
3. **ID 生成**：实例 ID 格式为 `oc-{timestamp}{random}`
4. **状态管理**：Phase 1 中启动/停止操作只更新状态，实际的容器/Pod 操作在 Phase 2/3 实现
5. **数据持久化**：数据存储在 `server/data/instances.json`

## 配置

可以通过环境变量配置数据目录：

```bash
OPENCLAW_DATA_DIR=/path/to/data
```

默认数据目录：`./data`