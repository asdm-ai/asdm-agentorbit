# AgentOrbit 测试方案总览

> 最近更新：2026-04-05

---

## 1. 简介

### 1.1 目的

本文档定义 AgentOrbit 的整体测试策略。AgentOrbit 是基于 [Agent Client Protocol (ACP)](https://agentclientprotocol.com) 构建的通用 AI Agent 管理与交互平台。测试覆盖所有产品层级（前端、后端、容器编排、代理通信），并与各版本周期（R01–R04）对齐。

### 1.2 测试范围

| 层级 | 组件 | 测试类型 |
|------|------|----------|
| **前端** | React SPA（聊天界面、实例管理、设置） | 单元测试、组件测试、E2E 测试 |
| **后端** | Express API、WebSocket 服务、Agent Runner、认证 | 单元测试、集成测试 |
| **代理层** | instance-ws-proxy（WebSocket）、instance-proxy（HTTP） | 集成测试、E2E 测试 |
| **容器编排** | DockerManager、K8sManager | 单元测试、集成测试、E2E 测试 |
| **跨层** | 前端 ↔ 后端 ↔ 容器端到端 | E2E 测试 |

### 1.3 测试原则

1. **测试左移** — 每个新服务/模块都必须编写单元测试；阶段完成前必须通过集成测试
2. **测试金字塔** — 广泛的单元测试基础、聚焦的集成测试、精选的 E2E 测试
3. **自动化优先** — 所有测试通过脚本执行；CI 流水线中不包含手动步骤
4. **测试隔离** — 测试运行后自行清理；测试之间不共享可变状态
5. **真实环境验证** — 容器编排测试在真实 Docker 主机和 AKS 集群上运行

---

## 2. 测试层级与策略

### 2.1 单元测试

**目标**：在隔离环境中验证各独立模块，使用 mock 依赖。

| 模块 | 框架 | 关键文件 |
|------|------|----------|
| Agent Runner | Jest + ts-jest | `agent-runner.test.ts` |
| 认证服务 | Jest + ts-jest | `auth.test.ts` |
| OpenClaw WebSocket 客户端 | Jest + ts-jest | `openclaw-ws.test.ts` |
| OpenClaw HTTP 客户端 | Jest + ts-jest | `openclaw-http.test.ts` |
| K8s 管理器 | Jest + 手动 mock | `k8s-manager.test.ts`（50 个用例） |

**Mock 策略**：
- 外部服务（Docker 守护进程、K8s API、OpenClaw Gateway）通过手动模块 mock 或 `jest.mock()` 进行模拟
- K8s SDK 使用手工编写的 mock（`src/__mocks__/@kubernetes/client-node.ts`），原因在于 ESM 兼容性约束
- WebSocket 连接使用 `ws` 库的 mock

### 2.2 集成测试

**目标**：验证组件与真实基础设施（Docker、K8s、Gateway）的交互。

| 测试套件 | 运行环境 | 用例数 | 耗时 |
|----------|----------|--------|------|
| Docker 基础冒烟 | Docker 主机 | 6 | ~40s |
| API 契约 | 运行中的服务器 | 9 | ~55s |
| Docker 深度集成 | Docker 主机 + 服务器 | 12 | ~62s |
| Gateway WebSocket | Docker 容器 + 代理 | 4 | ~40s |
| Gateway RPC 协议 | Docker + WS 代理 | 10 | ~52s |
| 会话隔离 | 2 个 Docker 实例 | 15 | ~101s |
| 重连韧性 | Docker + 模拟断连 | 11 | ~46s |
| K8s 集成 | AKS 集群 | 18 | ~418s |
| K8s Gateway WebSocket | AKS 集群 + 代理 | 12 | ~50s |

**执行模式** — 集成测试使用**守护进程模式**运行长时间场景：
```bash
# 后台启动测试
npx tsx src/__tests__/services/k8s-integration.test.ts --daemon

# 查看进度
npx tsx src/__tests__/services/k8s-integration.test.ts --status

# 停止测试
npx tsx src/__tests__/services/k8s-integration.test.ts --stop
```

### 2.3 端到端（E2E）测试

**目标**：验证从浏览器到容器的完整用户工作流。

| 工作流 | 状态 | 范围 |
|--------|------|------|
| 创建 → 连接 → 聊天 → 删除 | 计划中 | 通过浏览器自动化实现完整生命周期 |
| 多实例会话隔离 | 计划中 | 两个实例，跨会话验证 |
| K8s 实例生命周期 | 计划中 | 在 AKS 上创建/停止/启动/删除 |

### 2.4 前端测试

**目标**：验证 React 组件、状态管理和用户交互。

| 类型 | 框架 | 状态 |
|------|------|------|
| 组件渲染 | React Testing Library | 计划中 |
| 状态管理（Zustand Store） | Jest | 计划中 |
| API 客户端方法 | Jest + MSW | 计划中 |
| 用户交互流程 | Playwright / Cypress | 计划中 |

---

## 3. 各版本测试覆盖

### 3.1 R01：OpenClaw Channel 基础功能

| 测试领域 | 类型 | 用例数 | 状态 |
|----------|------|--------|------|
| Agent Runner | 单元测试 | — | 已完成 |
| 认证服务 | 单元测试 | — | 已完成 |
| OpenClaw WS 客户端 | 单元测试 | — | 已完成 |
| OpenClaw HTTP 客户端 | 单元测试 | — | 已完成 |

### 3.2 R02：Docker 容器部署

**总计：67/67 自动化测试通过**

| 阶段 | 测试套件 | 用例数 | 状态 | 报告 |
|------|----------|--------|------|------|
| Phase 0 | 镜像构建与验证 | 6 | 通过 | [R02-Phase0-TestReport.md](../R02/R02-Phase0-TestReport.md) |
| Phase 1 | API 契约 | 9 | 通过 | [R02-Phase1-TestReport.md](../R02/R02-Phase1-TestReport.md) |
| Phase 2 | Docker 集成 | 12 | 通过 | [R02-Phase2-TestReport.md](../R02/R02-Phase2-TestReport.md) |
| Phase 2 | Gateway WebSocket | 4 | 通过 | [R02-Phase2-TestReport.md](../R02/R02-Phase2-TestReport.md) |
| Phase 4 | Gateway RPC 协议 | 10 | 通过 | [R02-Phase4-TestReport.md](../R02/R02-Phase4-TestReport.md) |
| Phase 4 | 会话隔离 | 15 | 通过 | [R02-Phase4-TestReport.md](../R02/R02-Phase4-TestReport.md) |
| Phase 4 | 重连韧性 | 11 | 通过 | [R02-Phase4-TestReport.md](../R02/R02-Phase4-TestReport.md) |

**R02 测试覆盖矩阵**：

| 验证维度 | 冒烟 | API | Docker 深度 | Gateway WS | RPC | 会话 | 重连 |
|----------|:----:|:---:|:-----------:|:----------:|:---:|:----:|:----:|
| 服务器健康检查 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 创建 Docker 实例 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (x2) | ✅ |
| 实例列表/过滤 | — | ✅ | ✅ | — | — | — | — |
| 启动/停止/删除 | ✅ | ✅ | ✅ | — | — | — | — |
| 容器健康检查 | ✅ | — | ✅ | ✅ | ✅ | — | — |
| 数据持久化 | ✅ | — | ✅ | — | — | — | — |
| `instances.json` 一致性 | — | — | ✅ | — | — | — | — |
| Gateway `/healthz` | ✅ | — | ✅ | ✅ | ✅ | — | — |
| WS 代理连接 | — | — | — | ✅ | ✅ | ✅ (x2) | ✅ |
| Gateway 握手 | — | — | — | ✅ | ✅ | ✅ | ✅ |
| `sessions.*` RPC API | — | — | — | — | ✅ | ✅ | ✅ |
| `chat.send` + 流式响应 | — | — | — | ✅ | ✅ | ✅ (x2) | — |
| 多实例隔离 | — | — | — | — | — | ✅ | — |
| 跨实例事件泄漏 | — | — | — | — | — | ✅ | — |
| WebSocket 断连检测 | — | — | — | — | — | — | ✅ |
| 指数退避重连 | — | — | — | — | — | — | ✅ |
| 重连后会话恢复 | — | — | — | — | — | — | ✅ |
| 1008 永久错误处理 | — | — | — | — | — | — | ⏭ 跳过 |

### 3.3 R03：Kubernetes 集成

**总计：80/80 自动化测试通过**

| 测试套件 | 类型 | 用例数 | 状态 | 报告 |
|----------|------|--------|------|------|
| K8s 管理器 | 单元测试（Jest，mock） | 50 | 通过 | [R03-Phase2-TestReport.md](../R03/R03-Phase2-TestReport.md) |
| K8s 实例生命周期 | 集成测试（AKS） | 18 | 通过 | [R03-Phase2-TestReport.md](../R03/R03-Phase2-TestReport.md) |
| K8s Gateway WebSocket | 集成测试（AKS） | 12 | 通过 | [R03-Phase2-TestReport.md](../R03/R03-Phase2-TestReport.md) |

**R03 单元测试分类**（50 个用例）：

| 分类 | 用例数 | 覆盖范围 |
|------|--------|----------|
| 资源命名（Pod/Service/PVC） | 4 | 名称生成正确性 |
| 服务代理 URL | 6 | HTTP/WS URL 格式、HTTPS 前缀 |
| 认证 | 2 | Token 获取、API Server 地址 |
| 命名空间管理 | 4 | 已存在、404、403、409 |
| Pod 管理 | 6 | 创建参数、PVC 挂载、ConfigMap、删除、404 |
| Pod 状态 | 5 | 不存在、Running、Pending、Failed、等待中 |
| 实例状态映射 | 7 | Pod 阶段 → InstanceStatus 转换 |
| Service 管理 | 3 | 创建 selector/port、删除、404 |
| PVC 管理 | 5 | 创建参数、删除、404、批量、removeData |
| 列表/日志/同步 | 4 | Pod 列表过滤、日志获取、批量状态同步 |
| HTTPS Agent / 连接 | 3 | TLS 跳过、连接测试（成功/失败） |

**R03 集成测试步骤**（18 步，AKS 集群）：

| # | 测试步骤 | 验证内容 |
|---|----------|----------|
| 1 | 创建 K8s 实例 | Pod + Service + PVC (x2) 已创建，状态 Running |
| 2 | 健康检查 | `/healthz` 返回 200 |
| 3 | HTTP 代理访问 | K8s API Server 代理转发 `/healthz` |
| 4 | ConfigMap 注入 | Pod 中 `openclaw.json` 存在，工作目录正确 |
| 5 | 停止实例 | Pod 已删除，Service + PVC 保留 |
| 6 | 启动实例 | Pod 重建，数据保留，healthz 通过 |
| 7 | 软删除 | Pod+Service 删除，PVC 保留，`deleted=true` |
| 8 | 恢复实例 | `deleted=false` |
| 9 | 创建 + 删除（removeData） | 所有 K8s 资源（Pod/Service/PVC）已清理 |
| 10 | 状态同步 | `syncAllInstanceStatus()` 反映运行状态 |
| 11 | 多实例创建 | 2 个顺序创建的实例独立运行 |
| 12 | 软删除 API | GET /deleted、恢复、永久删除完整链路 |

**R03 Gateway 通信测试**（12 个测试，AKS 集群）：

| # | 测试项 | 验证内容 |
|---|--------|----------|
| 1 | WebSocket 连接 | 通过 K8s API Server 代理建立 WS 连接 |
| 2 | Gateway 握手 | challenge → connect.request → connected |
| 3 | Bearer Token 认证 | K8s API Server 接受 Token |
| 4 | TLS 跳过 | 自签名证书不影响 WS |
| 5 | 双向消息 | `chat.send` 收到响应 |
| 6 | 并发连接 | 3 个并行 WS 连接 |
| 7 | HTTP 代理健康检查 | `/_instance/{id}/healthz` 通过 K8s 代理访问 |

### 3.4 R04：多 Agent 镜像支持（计划中）

| 测试套件 | 类型 | 用例数 | 状态 |
|----------|------|--------|------|
| ACP 兼容镜像创建 | 集成测试 | 待定 | 计划中 |
| 自定义镜像参数 | 集成测试 | 待定 | 计划中 |
| Agent 能力检测 | 单元测试 + 集成测试 | 待定 | 计划中 |
| 跨 Agent 协议验证 | E2E 测试 | 待定 | 计划中 |

---

## 4. 测试环境

### 4.1 开发环境

| 组件 | 规格 |
|------|------|
| 操作系统 | Linux 6.8.0（Azure 虚拟机） |
| Node.js | v22.18.0 |
| Docker | 28.4.0 |
| pnpm | Workspace monorepo |
| 运行时 | TypeScript 5.x，ESNext 模块 |

### 4.2 Kubernetes 测试集群（AKS）

| 项目 | 值 |
|------|-----|
| 集群名称 | asdm-agentorbit-cluster01 |
| 平台 | Azure AKS |
| 区域 | 东南亚 |
| K8s 版本 | v1.33.7 |
| 节点数 | 3（agentpool） |
| 操作系统 | Ubuntu 22.04.5 LTS |
| 容器运行时 | containerd 1.7.30 |
| StorageClass | managed-csi（默认） |
| 命名空间 | asdm-agentorbit |
| 容器镜像 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` |

### 4.3 测试环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `DOCKER_SOCKET` | Docker 守护进程 socket | `/var/run/docker.sock` |
| `OPENCLAW_IMAGE` | 容器镜像 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` |
| `KUBECONFIG` | kubeconfig 路径 | `~/.kube/config` |
| `K8S_NAMESPACE` | 目标命名空间 | `asdm-agentorbit` |
| `K8S_SKIP_TLS_VERIFY` | 跳过 TLS 验证 | `true` |
| `STORAGE_CLASS` | PVC StorageClass | `managed-csi` |

---

## 5. 测试执行指南

### 5.1 运行单元测试

```bash
cd server

# 运行所有单元测试
node --experimental-vm-modules node_modules/jest/bin/jest.js --verbose

# 运行指定测试文件
node --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/services/k8s-manager.test.ts --verbose
```

### 5.2 运行 Docker 集成测试

```bash
# 步骤 1：冒烟测试
bash tests/integration/quick-verify.sh

# 步骤 2：API 契约测试
bash tests/integration/api-integration.test.sh

# 步骤 3：Docker 深度集成（守护进程模式）
node tests/integration/docker-integration.test.js --daemon
node tests/integration/docker-integration.test.js --status
node tests/integration/docker-integration.test.js --stop

# 步骤 4：Gateway WebSocket 集成
npx tsx tests/integration/openclaw-integration.test.ts --daemon
```

### 5.3 运行 Phase 4 连接测试

```bash
# Gateway RPC 协议（10 个测试）
npx tsx tests/integration/gateway-rpc.test.ts --daemon

# 会话隔离（15 个测试）
npx tsx tests/integration/session-isolation.test.ts --daemon

# 重连韧性（11 个测试）
npx tsx tests/integration/reconnect-resilience.test.ts --daemon
```

### 5.4 运行 K8s 集成测试

```bash
cd server

# 单元测试（mock，无需集群）
node --experimental-vm-modules node_modules/jest/bin/jest.js src/__tests__/services/k8s-manager.test.ts --verbose

# K8s 集成测试（需要 AKS 集群访问权限）
npx tsx src/__tests__/services/k8s-integration.test.ts --daemon
npx tsx src/__tests__/services/k8s-integration.test.ts --status
npx tsx src/__tests__/services/k8s-integration.test.ts --stop

# K8s Gateway WebSocket 通信测试
npx tsx src/__tests__/services/k8s-gateway.test.ts --daemon
npx tsx src/__tests__/services/k8s-gateway.test.ts --status
npx tsx src/__tests__/services/k8s-gateway.test.ts --stop
```

### 5.5 测试结果文件

| 文件 | 说明 |
|------|------|
| `tests/results/*/test-*.log` | 详细测试执行日志 |
| `tests/results/*/test-*.json` | 机器可读的测试结果 |
| `tests/integration/test-docker.pid` | 后台测试进程 PID |
| `tests/integration/test-docker-result.json` | Docker 测试结果 JSON |

---

## 6. 测试指标汇总

### 6.1 累计测试结果

| 版本 | 单元测试 | 集成测试 | E2E | 总计 | 通过率 |
|------|:--------:|:--------:|:---:|:----:|:------:|
| R01 | ~4 个文件 | — | — | ~20+ | 100% |
| R02 | — | 67 | — | 67 | 100%（67/67） |
| R03 | 50 | 30 | — | 80 | 100%（80/80） |
| **累计** | **~70+** | **~97** | **0** | **~167+** | **100%** |

### 6.2 性能基准

| 操作 | Docker 模式 | K8s 模式 |
|------|-------------|----------|
| 创建实例 | ~20-30s | ~52-59s |
| 启动实例 | ~10-15s | ~34-67s |
| 停止实例 | ~3s | ~3s |
| 删除实例 | ~3s | ~3s |
| 软删除/恢复 | <0.1s | <0.1s |
| HTTP 代理延迟 | <10ms（本机） | ~50-110ms（API Server） |
| WS 连接建立 | <100ms | <100ms |

### 6.3 测试超时配置

| 参数 | 值 | 用途 |
|------|-----|------|
| `TIMEOUT` | 300s | 整体测试套件超时 |
| `CREATE_TIMEOUT` | 120s（Docker）/ 180s（K8s） | 容器/Pod 创建 |
| `CHAT_TIMEOUT` | 60s | LLM 响应超时 |
| `WS_CONNECT_TIMEOUT` | 15s | WebSocket 连接 |
| `RPC_TIMEOUT` | 30s | Gateway RPC 请求 |
| `EVENT_WAIT_TIMEOUT` | 5s | 事件监听等待 |
| `RECONNECT_WAIT_TIMEOUT` | 60s | 重连验证 |

---

## 7. 测试缺口与未来工作

### 7.1 当前缺口

| 领域 | 缺口描述 | 优先级 | 目标版本 |
|------|----------|--------|----------|
| **前端单元测试** | 无 React 组件测试 | 高 | R01 Phase 5 |
| **前端 E2E 测试** | 无浏览器自动化测试 | 高 | R02+ |
| **E2E 生命周期测试** | 无完整用户流程 E2E | 中 | R03+ |
| **负载/性能测试** | 无并发用户模拟 | 中 | R04 之后 |
| **安全测试** | 无认证渗透/注入测试 | 中 | R04+ |
| **CI/CD 流水线** | 提交时无自动化测试执行 | 高 | R01 Phase 5 |
| **多 Agent 镜像测试** | 无 ACP 兼容镜像验证 | 中 | R04 Phase 5 |

### 7.2 计划改进

1. **前端测试套件** — 引入 React Testing Library 进行组件渲染测试，Jest 进行 Zustand Store 测试
2. **E2E 自动化** — 引入 Playwright 进行基于浏览器的完整生命周期测试
3. **CI 集成** — GitHub Actions 工作流，PR 时运行单元测试，合并时运行集成测试
4. **负载测试** — 使用 k6 或 Artillery 进行并发 WebSocket 连接模拟
5. **契约测试** — 基于 OpenAPI 规范的 API Schema 验证 + 自动化契约测试
6. **覆盖率报告** — Jest 覆盖率报告 + 阈值强制执行（目标：80%+）

---

## 8. 质量保障流程

### 8.1 阶段准入标准

每个版本阶段在标记为完成前必须满足以下条件：

| 准则 | 验证方式 |
|------|----------|
| 所有计划测试通过 | 自动化测试运行 0 失败 |
| 无回归 | 之前阶段的测试仍然通过 |
| `instances.json` 一致性 | 每个生命周期操作后验证数据完整性 |
| 资源清理 | 测试后无残留容器、Pod、PVC 或 JSON 记录 |
| 错误处理验证 | 失败场景下的优雅降级 |

### 8.2 缺陷发现与修复流程

测试中发现的缺陷记录在对应阶段的测试报告中，包含以下字段：

| 字段 | 说明 |
|------|------|
| 问题 | 可观察到的现象 |
| 根因 | 技术解释 |
| 修复 | 代码变更描述 |
| 涉及文件 | 受影响的源代码文件 |

### 8.3 回归测试

以下情况触发回归测试：
- 共享模块的代码变更（`instance-manager.ts`、`instance-storage.ts`、代理层）
- 依赖版本升级
- 配置模板变更
- 基础设施变更（Docker 版本、K8s 版本）

---

## 9. 测试文件清单

### 9.1 单元测试文件

| 文件 | 位置 | 用例数 | 框架 |
|------|------|--------|------|
| `agent-runner.test.ts` | `server/src/__tests__/services/` | — | Jest |
| `auth.test.ts` | `server/src/__tests__/services/` | — | Jest |
| `openclaw-ws.test.ts` | `server/src/__tests__/services/` | — | Jest |
| `openclaw-http.test.ts` | `server/src/__tests__/services/` | — | Jest |
| `k8s-manager.test.ts` | `server/src/__tests__/services/` | 50 | Jest + 手动 mock |
| `@kubernetes/client-node.ts`（mock） | `server/src/__mocks__/` | — | 手动桩代码 |

### 9.2 集成测试文件

| 文件 | 位置 | 用例数 | 框架 |
|------|------|--------|------|
| `quick-verify.sh` | `tests/integration/` | 6 | Bash + curl |
| `api-integration.test.sh` | `tests/integration/` | 9 | Bash + curl |
| `docker-integration.test.js` | `tests/integration/` | 12 | Node.js（守护进程模式） |
| `openclaw-integration.test.ts` | `tests/integration/` | 4 | tsx（守护进程模式） |
| `gateway-rpc.test.ts` | `tests/integration/` | 10 | tsx（守护进程模式） |
| `session-isolation.test.ts` | `tests/integration/` | 15 | tsx（守护进程模式） |
| `reconnect-resilience.test.ts` | `tests/integration/` | 11 | tsx（守护进程模式） |
| `k8s-integration.test.ts` | `server/src/__tests__/services/` | 18 | tsx（守护进程模式） |
| `k8s-gateway.test.ts` | `server/src/__tests__/services/` | 12 | tsx（守护进程模式） |

---

## 10. 参考文档

| 文档 | 路径 | 说明 |
|------|------|------|
| 总体计划 | [asdm-agentorbit-overall-plan.md](asdm-agentorbit-overall-plan.md) | 产品开发总体规划 |
| 产品计划 | [asdm-agentorbit-product-plan.md](GTM/asdm-agentorbit-product-plan.md) | GTM 与产品需求 |
| R01 计划 | [R01-Plan.md](../R01/R01-Plan.md) | 基础功能开发计划 |
| R02 计划 | [R02-Plan.md](../R02/R02-Plan.md) | Docker 集成计划 |
| R02 Phase 2 测试报告 | [R02-Phase2-TestReport.md](../R02/R02-Phase2-TestReport.md) | Docker 集成测试结果 |
| R02 Phase 4 测试报告 | [R02-Phase4-TestReport.md](../R02/R02-Phase4-TestReport.md) | 连接集成测试结果 |
| R03 计划 | [R03-Plan.md](../R03/R03-Plan.md) | Kubernetes 集成计划 |
| R03 Phase 2 测试报告 | [R03-Phase2-TestReport.md](../R03/R03-Phase2-TestReport.md) | K8s 集成测试结果 |
