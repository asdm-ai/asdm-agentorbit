# Phase 3 Task 3.4: 状态监控展示 - 实施文档

## 概述

本文档描述 Phase 3 Task 3.4「状态监控展示」的实现细节。该功能包括容器日志查看和错误信息详情展示，配合之前已完成的实时状态动画和资源监控，构成完整的实例状态监控体系。

## 实现内容

### 1. 后端：实例日志 API

**文件**: `server/src/routes/instances.ts`

新增日志获取端点：

```
GET /api/instances/:id/logs?tail=100
```

| 参数 | 类型 | 范围 | 说明 |
|------|------|------|------|
| `id` | path | - | 实例 ID |
| `tail` | query | 1-2000 | 返回最近 N 行日志，默认 100 |

**响应格式**:
```json
{
  "success": true,
  "data": {
    "logs": "2026-03-28T10:00:00.000Z [info] Server started on port 18800\n..."
  }
}
```

**错误处理**:
- `400`: tail 参数超出范围
- `500`: 容器不存在或 Docker API 调用失败

**依赖**: 调用 `instance-manager.getInstanceLogs(id, tail)`，底层通过 `docker-manager.getContainerLogs()` 调用 Docker Engine `container.logs()` API。

### 2. 前端 API Client 扩展

**文件**: `web/src/services/apiClient.ts`

新增方法：

```typescript
async getInstanceLogs(id: string, tail: number = 100): Promise<string>
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `id` | string | 实例 ID |
| `tail` | number | 获取最近 N 行日志 |

返回值为日志字符串（`\n` 分隔）。

### 3. LogViewer 日志查看组件

**文件**: `web/src/components/instance/LogViewer.tsx`

深色终端风格的日志查看弹窗，功能完备：

| 功能 | 说明 |
|------|------|
| 日志展示 | 深色背景等宽字体，模拟终端风格 |
| 行号显示 | 左侧固定行号列 |
| 行数选择 | 下拉菜单选择 50 / 100 / 200 / 500 行 |
| 手动刷新 | 点击刷新按钮立即获取最新日志 |
| 自动刷新 | 5 秒间隔自动刷新，可开关 |
| 自动滚底 | 新日志自动滚动到底部 |
| 错误高亮 | 包含 `error` / `ERROR` 的行红色高亮 |
| 警告高亮 | 包含 `warn` / `WARN` 的行黄色高亮 |
| 加载状态 | 数据加载时显示 Loader 动画 |
| 错误提示 | 请求失败时显示错误信息 |

**Props**:

| Prop | 类型 | 说明 |
|------|------|------|
| `instanceId` | string | 实例 ID |
| `instanceName` | string | 实例名称（用于标题） |
| `open` | boolean | 弹窗开关 |
| `onClose` | () => void | 关闭回调 |
| `fetchLogs` | (id: string, tail: number) => Promise<string> | 日志获取函数 |

### 4. InstanceCard 错误详情展示

**文件**: `web/src/components/instance/InstanceCard.tsx`

新增功能：

- **错误详情面板**: `error` 状态的实例自动展示红色错误信息面板
  - 红色背景 + 边框
  - 警告图标
  - 等宽字体显示 `instance.metadata.error` 内容
  - 使用 `Boolean()` 包装避免 `unknown` 类型导致 TSX 渲染错误

- **日志按钮**: running / stopped / error 状态的实例卡片显示"日志"按钮
  - 文档图标 + "日志" 文字
  - 点击触发 `onViewLogs(id, name)` 回调

**新增 Prop**:

| Prop | 类型 | 说明 |
|------|------|------|
| `onViewLogs` | (id: string, name: string) => void | 日志查看回调 |

### 5. InstanceManagerPage 集成

**文件**: `web/src/pages/InstanceManagerPage.tsx`

集成 LogViewer 弹窗：

| 变更 | 说明 |
|------|------|
| 状态 | 新增 `logTarget: { id, name } | null` 管理日志弹窗 |
| 回调 | `handleViewLogs` 设置 logTarget 打开弹窗 |
| 回调 | `fetchLogs` 封装 `api.getInstanceLogs()` 供 LogViewer 调用 |
| 传参 | `InstanceCard` 新增 `onViewLogs={handleViewLogs}` |
| 渲染 | 底部渲染 `<LogViewer>` 组件 |

## 文件变更

### 新增文件

| 文件路径 | 说明 |
|----------|------|
| `web/src/components/instance/LogViewer.tsx` | 容器日志查看弹窗组件 |

### 修改文件

| 文件路径 | 变更内容 |
|----------|----------|
| `server/src/routes/instances.ts` | 新增 `GET /:id/logs` 端点 |
| `web/src/services/apiClient.ts` | 新增 `getInstanceLogs()` 方法 |
| `web/src/components/instance/InstanceCard.tsx` | 新增错误详情面板、日志按钮、`onViewLogs` prop |
| `web/src/pages/InstanceManagerPage.tsx` | 集成 LogViewer 弹窗、日志状态管理 |

## 组件关系

```
InstanceManagerPage
├── InstanceCard (每个实例)
│   ├── 错误详情面板 (error 状态自动显示)
│   ├── 日志按钮 (running/stopped/error 状态显示)
│   └── onViewLogs → 打开 LogViewer
├── CreateInstanceDialog
├── ConfirmDialog
└── LogViewer (弹窗，按需渲染)
    ├── 行数选择
    ├── 自动刷新开关
    ├── 日志内容 (行号 + 高亮)
    └── fetchLogs → apiClient → 后端 /:id/logs
```

## 验收标准

- [x] error 状态的实例自动展示错误详情面板
- [x] 错误信息以等宽字体完整展示
- [x] running/stopped/error 状态的实例显示日志按钮
- [x] 点击日志按钮打开终端风格日志弹窗
- [x] 支持选择日志行数（50/100/200/500）
- [x] 支持手动刷新日志
- [x] 支持自动刷新（5 秒间隔，可开关）
- [x] 错误/警告行自动高亮
- [x] 自动滚动到最新日志
- [x] 请求失败时显示友好错误提示
