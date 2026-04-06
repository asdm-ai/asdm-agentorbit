# Phase 2: Kubernetes 集成测试报告

## 实施信息

- **实施日期**: 2026-04-05
- **测试日期**: 2026-04-05
- **实施环境**: Node.js v22.18.0, TypeScript 5.3.3, Jest 29.7.0
- **测试集群**: Azure AKS (asdm-agentorbit-cluster01), K8s v1.33.7, 3 nodes (agentpool)
- **实施范围**: Phase 2 K8s 集成测试
- **实施结果**: ✅ 全部通过 — 单元测试 50/50，集成测试 18/18，Gateway 测试 12/12

---

## 测试执行结果

### 自动化测试汇总

| 阶段 | 脚本 | 类型 | 测试数 | 通过 | 失败 | 耗时 |
|------|------|------|--------|------|------|------|
| Step 1 单元测试 | `k8s-manager.test.ts` | Jest (mock) | 50 | **50** | **0** | ~0.8s |
| Step 2 集成测试 | `k8s-integration.test.ts` | tsx (daemon) | 18 | **18** | **0** | 418.0s |
| Step 3 Gateway 测试 | `k8s-gateway.test.ts` | tsx (daemon) | 12 | **12** | **0** | 49.6s |
| **总计** | | | **80** | **80** | **0** | **~468.4s** |

### 测试环境

| 项目 | 值 |
|------|-----|
| 集群名称 | asdm-agentorbit-cluster01 |
| Kubernetes 版本 | v1.33.7 |
| 节点数量 | 3 (Ready) |
| 命名空间 | asdm-agentorbit |
| StorageClass | managed-csi |
| 服务器 | localhost:3001 (pnpm run dev) |
| 容器镜像 | asdmimages.azurecr.io/openclaw/asdm-openclaw:latest |

### Step 1: 单元测试结果（k8s-manager.test.ts）

**运行命令**: `node --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/services/k8s-manager.test.ts --verbose`

| # | 测试分类 | 测试场景 | 结果 |
|---|---------|---------|------|
| 1 | Resource Naming | Pod 名称生成 | ✅ 通过 |
| 2 | Resource Naming | Service 名称生成 | ✅ 通过 |
| 3 | Resource Naming | PVC config 名称生成 | ✅ 通过 |
| 4 | Resource Naming | PVC workspace 名称生成 | ✅ 通过 |
| 5 | Service Proxy URLs | HTTP 代理 URL 生成 | ✅ 通过 |
| 6 | Service Proxy URLs | HTTP 默认路径 URL | ✅ 通过 |
| 7 | Service Proxy URLs | WebSocket 代理 URL 生成 | ✅ 通过 |
| 8 | Service Proxy URLs | WebSocket 默认路径 URL | ✅ 通过 |
| 9 | Service Proxy URLs | HTTPS 前缀验证 | ✅ 通过 |
| 10 | Service Proxy URLs | WSS 前缀转换验证 | ✅ 通过 |
| 11 | Authentication | Auth Token 返回 | ✅ 通过 |
| 12 | Authentication | API Server 地址返回 | ✅ 通过 |
| 13 | Namespace Management | Namespace 已存在时直接通过 | ✅ 通过 |
| 14 | Namespace Management | 404 时自动创建 Namespace | ✅ 通过 |
| 15 | Namespace Management | 403 时尝试创建并容忍 | ✅ 通过 |
| 16 | Namespace Management | 409 时静默处理 | ✅ 通过 |
| 17 | Pod Management | Pod 创建参数正确性 | ✅ 通过 |
| 18 | Pod Management | Pod PVC 卷挂载 | ✅ 通过 |
| 19 | Pod Management | ConfigMap 在 Pod 前创建 | ✅ 通过 |
| 20 | Pod Management | Pod 及 ConfigMap 删除 | ✅ 通过 |
| 21 | Pod Management | 404 删除不存在的 Pod | ✅ 通过 |
| 22 | Pod Management | 404 删除不存在的 ConfigMap | ✅ 通过 |
| 23 | Pod Status | 不存在 Pod 返回 null | ✅ 通过 |
| 24 | Pod Status | Running + Ready 状态解析 | ✅ 通过 |
| 25 | Pod Status | Pending 状态解析 | ✅ 通过 |
| 26 | Pod Status | Failed 状态解析 | ✅ 通过 |
| 27 | Pod Status | 容器 waiting 状态解析 | ✅ 通过 |
| 28 | Instance Status Mapping | Running+Ready → running | ✅ 通过 |
| 29 | Instance Status Mapping | Running+notReady → creating | ✅ 通过 |
| 30 | Instance Status Mapping | Pending → creating | ✅ 通过 |
| 31 | Instance Status Mapping | Succeeded → stopped | ✅ 通过 |
| 32 | Instance Status Mapping | Failed → error | ✅ 通过 |
| 33 | Instance Status Mapping | Unknown → error | ✅ 通过 |
| 34 | Instance Status Mapping | 不存在 Pod → stopped | ✅ 通过 |
| 35 | Service Management | Service selector 和 port 正确性 | ✅ 通过 |
| 36 | Service Management | Service 删除 | ✅ 通过 |
| 37 | Service Management | 404 删除不存在的 Service | ✅ 通过 |
| 38 | PVC Management | PVC size 和 storageClass 参数 | ✅ 通过 |
| 39 | PVC Management | PVC 删除 | ✅ 通过 |
| 40 | PVC Management | 404 删除不存在的 PVC | ✅ 通过 |
| 41 | PVC Management | 批量创建 config + workspace PVC | ✅ 通过 |
| 42 | PVC Management | removeData=false 不删除 PVC | ✅ 通过 |
| 43 | List Pods | labelSelector 过滤 OpenClaw Pod | ✅ 通过 |
| 44 | List Pods | 过滤无 instance 标签的 Pod | ✅ 通过 |
| 45 | Pod Logs | 获取 Pod 日志 | ✅ 通过 |
| 46 | Pod Logs | 404 返回 "Pod not found" | ✅ 通过 |
| 47 | HTTPS Agent | TLS 验证禁用 Agent 创建 | ✅ 通过 |
| 48 | Test Connection | 连接成功返回 true | ✅ 通过 |
| 49 | Test Connection | 连接失败返回 false | ✅ 通过 |
| 50 | Sync All Instance Status | 批量状态同步返回 Map | ✅ 通过 |

### Step 2: 集成测试结果（k8s-integration.test.ts）

**运行命令**: `npx tsx src/__tests__/services/k8s-integration.test.ts --daemon`

| # | 测试场景 | 验证内容 | 耗时 | 结果 |
|---|---------|---------|------|------|
| 1 | Check server status | 服务器健康检查 | 0.0s | ✅ 通过 |
| 2 | Check K8s cluster connectivity | 3 节点 Ready | 0.1s | ✅ 通过 |
| 3 | Clean up stale K8s resources | K8s 资源 + instances.json 清理 | 0.2s | ✅ 通过 |
| 4 | Test 1: Create K8s instance | Pod + Service + PVC (2) 创建成功，Running 状态 | 59.0s | ✅ 通过 |
| 5 | Test 2: Health check | `/healthz` 首次即返回 200 | 0.1s | ✅ 通过 |
| 6 | Test 3: HTTP proxy access | 通过 K8s API Server Proxy 转发 /healthz | 0.1s | ✅ 通过 |
| 7 | Test 4: ConfigMap injection | openclaw.json 存在于 Pod 内，workspace 目录正确 | 0.7s | ✅ 通过 |
| 8 | Test 5: Stop instance | Pod 删除，Service(1) + PVC(2) 保留 | 3.4s | ✅ 通过 |
| 9 | Test 6: Start instance | Pod 重建，数据保留，healthz 通过 | 33.8s | ✅ 通过 |
| 10 | instances.json consistency (after restart) | 启动后实例状态正确（running） | 0.0s | ✅ 通过 |
| 11 | Test 7: Soft delete | Pod+Service 删除，PVC(2) 保留，deleted=true | 3.2s | ✅ 通过 |
| 12 | Test 8: Restore instance | 实例恢复，deleted=false | 0.0s | ✅ 通过 |
| 13 | Test 9: Create + delete (removeData) | 全部 K8s 资源（Pod/Service/PVC）清除 | 67.7s | ✅ 通过 |
| 14 | Test 10: Status sync | syncAllInstanceStatus 正确反映 running | 55.3s | ✅ 通过 |
| 15 | Test 11: Multi-instance creation | 2 个顺序创建的实例独立运行 | 95.4s | ✅ 通过 |
| 16 | Test 12: Soft-delete API | GET /deleted、restore、permanentDelete 全链路 | 43.4s | ✅ 通过 |
| 17 | instances.json consistency (final) | 测试后无残留 active 实例 | 0.0s | ✅ 通过 |

**关键性能指标**:

| 操作 | 平均耗时 |
|------|---------|
| 创建 K8s 实例（Pod + Service + PVC + ConfigMap） | ~52-59s |
| 停止实例（删除 Pod + ConfigMap） | ~3.4s |
| 启动实例（重建 Pod，PVC 保留） | ~34-67s |
| 软删除/恢复（仅 JSON 更新） | <0.1s |
| HTTP 代理延迟（通过 K8s API Server） | ~50-110ms |
| 健康检查（Pod Ready 后） | <0.1s |

### Step 3: Gateway 通信测试结果（k8s-gateway.test.ts）

**运行命令**: `npx tsx src/__tests__/services/k8s-gateway.test.ts --daemon`

| # | 测试场景 | 验证内容 | 耗时 | 结果 |
|---|---------|---------|------|------|
| 1 | Check server status | 服务器健康检查 | 0.0s | ✅ 通过 |
| 2 | Check K8s cluster | 集群节点 Ready | 0.2s | ✅ 通过 |
| 3 | Clean up stale resources | K8s 资源清理 | 0.1s | ✅ 通过 |
| 4 | Create K8s instance | 创建 Gateway 测试用实例 | 46.7s | ✅ 通过 |
| 5 | Test 1: WebSocket connection | 通过 K8s API Server Proxy 建立 WS 连接 | <0.1s | ✅ 通过 |
| 6 | Test 2: Gateway handshake | challenge → connect.request → connected | 0.2s | ✅ 通过 |
| 7 | Test 3: Bearer token auth | K8s API Server 接受 Bearer token | 0.1s | ✅ 通过 |
| 8 | Test 4: TLS skip | K8s API Server 自签证书不影响 WS 连接 | <0.1s | ✅ 通过 |
| 9 | Test 5: Bidirectional message | chat.send 请求收到响应 | 0.1s | ✅ 通过 |
| 10 | Test 6: Concurrent connections | 3 个并发 WS 连接全部建立 | 1.0s | ✅ 通过 |
| 11 | Test 7: HTTP proxy health | `/_instance/{id}/healthz` 通过 K8s Proxy | 0.2s | ✅ 通过 |
| 12 | instances.json consistency | 实例类型和状态正确 | <0.1s | ✅ 通过 |

---

## 技术实现细节

### ESM 兼容性解决方案

项目使用 TypeScript ESM 模式（`"module": "ESNext"`），Jest 在 ESM 模式下不支持 `jest.mock()` 和 `jest` 全局变量。通过以下方案解决：

1. **从 `@jest/globals` 导入**: `import { jest, describe, it, expect, beforeEach } from '@jest/globals'`
2. **手动模块 Mock**: 创建 `src/__mocks__/@kubernetes/client-node.ts` 提供不依赖 Jest 的纯函数 stub
3. **moduleNameMapper**: 在 `jest.config.js` 中配置映射，将 `@kubernetes/client-node` 指向 mock 文件
4. **tsconfig 排除测试**: 在 `tsconfig.json` 的 `exclude` 中添加测试文件，避免构建错误

### 集成测试框架

集成测试使用独立的 tsx 守护进程模式（非 Jest），原因：

- 测试需要真实的 K8s 集群和运行中的服务器
- 测试耗时长（创建 Pod 需要 ~55s），不适合 Jest 的同步模式
- 需要完整的 cleanup 机制确保测试后不留残留

**守护进程模式命令**:

```bash
# 启动后台测试
npx tsx src/__tests__/services/k8s-integration.test.ts --daemon

# 查看进度
npx tsx src/__tests__/services/k8s-integration.test.ts --status

# 停止测试
npx tsx src/__tests__/services/k8s-integration.test.ts --stop
```

**输出文件**:

| 文件 | 说明 |
|------|------|
| `tests/results/k8s-integration/test-k8s.log` | 详细测试日志 |
| `tests/results/k8s-integration/test-k8s-result.json` | JSON 格式测试结果 |
| `tests/results/k8s-gateway/test-gateway.log` | Gateway 测试日志 |
| `tests/results/k8s-gateway/test-gateway-result.json` | Gateway JSON 结果 |

### Bug 修复

在测试过程中发现并修复了 3 个问题：

| # | 问题 | 影响 | 修复 |
|---|------|------|------|
| 1 | `ensureNamespace()` 404 路径未处理 409 Conflict | 并发创建 namespace 时异常 | 添加 409 检查，静默处理 |
| 2 | `axiosWithTimeout()` 默认参数覆盖 config.timeout | K8s 创建实例超过 30s 超时 | 改为 `config.timeout ?? timeout ?? 30000` |
| 3 | 测试文件中 `instances.json` 路径错误 | 测试读写到 `data/instances.json` 而非 `data/instances/instances.json` | 修正路径为 `data/instances/instances.json` |

### 新增/修改文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `server/src/__tests__/services/k8s-manager.test.ts` | 新增 | 50 个 Jest 单元测试 |
| `server/src/__tests__/services/k8s-integration.test.ts` | 新增 | 18 步 K8s 集成测试（守护进程模式） |
| `server/src/__tests__/services/k8s-gateway.test.ts` | 新增 | 12 步 Gateway WS 通信测试（守护进程模式） |
| `server/src/__mocks__/@kubernetes/client-node.ts` | 新增 | K8s SDK 手动 Mock 模块 |
| `server/jest.config.js` | 修改 | 添加 moduleNameMapper 指向 K8s mock |
| `server/tsconfig.json` | 修改 | 排除 `__tests__` 和 `*.test.ts` |
| `server/src/services/k8s-manager.ts` | 修改 | 修复 409 namespace 处理 bug |

---

## 与 R02 Docker 测试的对比

| 维度 | R02 Docker | R03 Kubernetes |
|------|-----------|----------------|
| 单元测试 | 无独立 Docker 管理器单元测试 | 50 个 K8sManager 单元测试（mock K8s API） |
| 集成测试 | 12 步 Docker 深度测试 | 18 步 K8s 集群集成测试 |
| Gateway 测试 | 4 步 WebSocket 测试 | 12 步 WebSocket 测试（含 TLS、并发连接） |
| 测试框架 | Bash + Node.js | Jest (单元) + tsx 守护进程 (集成) |
| Mock 方式 | 无 mock（直接操作 Docker） | 手动模块 Mock + 内部 API 替换 |
| 实例创建耗时 | ~20-30s | ~52-59s（含 PVC + ConfigMap） |
| 实例启动耗时 | ~10-15s | ~34-67s（K8s 调度开销） |
| 数据持久化 | 宿主机目录挂载 | PVC（managed-csi） |
| 网络代理 | localhost:{port} 直连 | K8s API Server Service Proxy |
| 总测试数 | 36 | **80** |
