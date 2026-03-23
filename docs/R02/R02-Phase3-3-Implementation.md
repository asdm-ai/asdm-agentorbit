# Phase 3 Task 3.3: 实例切换功能 - 实施文档

## 概述

本文档描述 Phase 3 Task 3.3「实例切换功能」的实现细节。该功能允许用户在聊天界面中快速切换不同的 OpenClaw 实例。

## 实现内容

### 1. 状态管理 - instanceStore

**文件**: `web/src/stores/instanceStore.ts`

创建了专门的实例状态管理 store，包含以下功能：

| 功能 | 说明 |
|------|------|
| 当前实例 | `currentInstance`, `currentInstanceId` |
| 实例列表 | `instances`, `defaultInstance` |
| 状态管理 | `isLoading`, `isSwitching`, `error` |
| 实例操作 | 设置、更新、添加、移除实例 |
| 异步操作 | 获取列表、获取默认实例、切换实例、刷新状态 |

**关键特性**:
- 使用 zustand + persist 中间件持久化当前实例ID
- 自动从服务器获取实例列表
- 切换实例时自动更新当前选中状态

### 2. 实例切换组件 - InstanceSwitcher

**文件**: `web/src/components/chat/InstanceSwitcher.tsx`

实现了一个下拉选择器组件，包含：

| 功能 | 说明 |
|------|------|
| 当前实例指示器 | 显示当前实例名称和状态 |
| 下拉选择列表 | 展示所有可用实例（排除已终止） |
| 状态可视化 | 不同状态使用不同颜色和图标 |
| 自动刷新 | 每10秒自动刷新实例列表 |
| 手动刷新 | 提供刷新按钮 |

**状态显示**:
- 运行中 (running): 绿色指示点
- 创建中 (creating): 蓝色指示点 + 加载动画
- 错误 (error): 红色指示点
- 已停止 (stopped): 灰色指示点

### 3. 实例管理 Hook - useInstance

**文件**: `web/src/hooks/useInstance.ts`

封装了实例管理的核心逻辑：

| 功能 | 说明 |
|------|------|
| 实例切换 | `switchInstance(instanceId)` |
| 自动连接 | 切换到实例后自动连接 Gateway |
| 会话管理 | 切换后自动创建新会话 |
| 状态刷新 | 定时刷新当前实例状态 |

**连接逻辑**:
- 开发环境: 通过 Vite 代理 `/_instance/{port}`
- 生产环境: 通过子路径 `/{baseUrl}/_instance/{port}`
- 自动更新 WebSocket 连接

### 4. 聊天页面集成

**文件**: `web/src/pages/ChatPage.tsx`

在 ChatPage 中集成了实例切换功能：

- **实例信息展示**: 顶部显示当前实例名称和状态
- **InstanceSwitcher**: 提供下拉切换功能
- **跳转功能**: 点击实例信息可跳转到实例管理页面

**文件**: `web/src/App.tsx`

- 添加全局导航事件监听，支持从子组件跳转视图

## 文件变更

### 新增文件

| 文件路径 | 说明 |
|----------|------|
| `web/src/stores/instanceStore.ts` | 实例状态管理 store |
| `web/src/components/chat/InstanceSwitcher.tsx` | 实例切换下拉组件 |
| `web/src/hooks/useInstance.ts` | 实例管理 hook |

### 修改文件

| 文件路径 | 变更内容 |
|----------|----------|
| `web/src/pages/ChatPage.tsx` | 集成实例切换器，显示当前实例信息 |
| `web/src/App.tsx` | 添加导航事件监听 |

## 使用方法

### 在组件中使用实例切换

```tsx
import { useInstance } from '../hooks/useInstance';

const MyComponent = () => {
  const { 
    currentInstance, 
    instances, 
    switchInstance,
    isSwitching 
  } = useInstance({
    autoConnect: true,
    onSwitch: (instance) => {
      console.log('Switched to:', instance.name);
    },
  });

  return (
    <div>
      <p>当前实例: {currentInstance?.name}</p>
      <button onClick={() => switchInstance('instance-id')}>
        切换实例
      </button>
    </div>
  );
};
```

### 使用 InstanceSwitcher 组件

```tsx
import { InstanceSwitcher } from '../components/chat/InstanceSwitcher';

const MyComponent = () => {
  return (
    <InstanceSwitcher 
      onSwitch={(instance) => {
        console.log('Instance switched:', instance.name);
      }}
    />
  );
};
```

## 验收标准

- [x] 在聊天界面显示当前实例指示器
- [x] 提供实例下拉选择列表
- [x] 支持快速切换实例
- [x] 切换后自动重连 Gateway
- [x] 实例状态实时更新
- [x] 只有运行中的实例可以被切换

## 后续优化

1. **错误处理增强**: 添加实例连接失败的错误提示
2. **加载状态优化**: 添加骨架屏或更优雅的加载状态
3. **实例详情弹窗**: 点击实例信息可查看详细信息
4. **快捷键支持**: 添加实例切换的键盘快捷键
