# Phase 2: Kubernetes 集成测试指南

本文档说明如何按合理顺序运行 R03 Kubernetes 集成测试，确保完整的功能覆盖。

## 测试分层与执行顺序

Phase 2 测试分为 3 个脚本，按**由浅入深**的顺序执行：

```
k8s-manager.test.ts  →  k8s-integration.test.ts  →  k8s-gateway.test.ts
 (单元测试, ~10s)        (K8s 集群集成测试, 3-5min)   (Gateway WS 端到端测试, ~60s)
```

**必须按此顺序运行**，原因：
- `k8s-manager.test.ts` 为单元测试，使用 mock K8s API，不依赖真实集群，验证核心逻辑正确性
- `k8s-integration.test.ts` 需要连接 AKS 真实集群，创建/删除实际 K8s 资源
- `k8s-gateway.test.ts` 依赖一个 running 的 K8s 实例，验证通过 API Server Proxy 的 WebSocket 端到端通信
- 后续测试依赖前面测试验证的基础能力（K8sManager 方法、Pod/Service/PVC 生命周期）

---

## 前置条件

### 环境要求

1. **AKS 集群可用**（`kubectl get nodes` 返回 Ready）:
   ```bash
   kubectl get nodes
   # 预期输出: 2 nodes, STATUS=Ready
   ```

2. **kubeconfig 已配置**:
   ```bash
   echo $KUBECONFIG
   # 预期: ~/.kube/config 或自定义路径（已设置）
   kubectl cluster-info
   ```

3. **命名空间已创建**（K8sManager 会自动创建，但可提前确认）:
   ```bash
   kubectl get namespace asdm-agentorbit
   ```

4. **imagePullSecret 已配置**（确保 K8s 集群可拉取私有镜像）:
   ```bash
   kubectl get secret regcred -n asdm-agentorbit
   # 如不存在:
   kubectl create secret docker-registry regcred \
     --docker-server=asdmimages.azurecr.io \
     --docker-username=<user> \
     --docker-password=<pass> \
     --namespace=asdm-agentorbit
   ```

5. **StorageClass 可用**:
   ```bash
   kubectl get storageclass managed-csi
   ```

6. **服务器已启动**:
   ```bash
   npm run dev
   ```

7. **依赖工具已安装**: `kubectl`, `jq`, `curl`

8. **TypeScript 运行时已就绪**（项目依赖中包含 `tsx`、`dotenv`、`vitest`）

### 环境变量

| 环境变量 | 说明 | 默认值 |
|----------|------|--------|
| `KUBECONFIG` | kubeconfig 文件路径 | `~/.kube/config` |
| `K8S_NAMESPACE` | K8s 命名空间 | `asdm-agentorbit` |
| `K8S_SKIP_TLS_VERIFY` | 跳过 K8s API Server TLS 验证 | `true` |
| `OPENCLAW_IMAGE` | OpenClaw 容器镜像 | `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` |
| `STORAGE_CLASS` | PVC StorageClass | `managed-csi` |

---

## Step 1: 单元测试 (`k8s-manager.test.ts`)

**用途**: 使用 mock K8s API 测试 K8sManager 各方法，不依赖真实集群（约 10 秒）

**覆盖范围**:

| 测试项 | 验证内容 |
|--------|----------|
| 连接初始化 | kubeconfig 加载、API Server 地址解析、token 获取 |
| Pod 管理 | createPod 参数正确性、deletePod 调用、getPodStatus 状态映射 |
| Service 管理 | createService selector 和 port 正确性 |
| PVC 管理 | createPVC size 和 storageClass 参数、deletePVC 清理 |
| URL 生成 | getServiceProxyUrl/getServiceProxyWsUrl 格式正确性 |
| 状态映射 | Pod phase（Pending/Running/Succeeded/Failed/Unknown）→ 实例状态映射 |
| 错误处理 | K8s API 返回 404/500 时的异常处理、token 过期重试 |
| ConfigMap | 模板渲染、createConfigMapFromTemplate 参数正确性 |

**Pod 状态映射规则**（测试重点）:

| Pod phase / condition | 实例状态 | 说明 |
|----------------------|----------|------|
| `Pending` + `Initialized=True` | `creating` | Pod 已创建，等待调度或镜像拉取 |
| `Running` + `ready=True` | `running` | Pod 运行中，健康检查通过 |
| `Running` + `ready=False` | `starting` | 容器已启动，等待就绪探针通过 |
| `Succeeded` | `stopped` | 正常退出 |
| `Failed` | `error` | 崩溃退出 |
| `Unknown` | `error` | 无法获取状态 |
| Pod 不存在 | `stopped` | Pod 已被删除 |

```bash
# 运行所有单元测试
cd server
npx vitest run src/__tests__/services/k8s-manager.test.ts

# 查看详细输出
npx vitest run src/__tests__/services/k8s-manager.test.ts --reporter=verbose

# 监听模式（开发期间使用）
npx vitest watch src/__tests__/services/k8s-manager.test.ts
```

> 纯内存测试，不产生任何副作用，不需要集群连接。

---

## Step 2: K8s 集群集成测试 (`k8s-integration.test.ts`)

**用途**: 在 AKS 测试集群上执行端到端实例生命周期测试（3-5 分钟）

**覆盖范围**:

| # | 测试步骤 | 验证内容 |
|---|----------|----------|
| 1 | 创建 K8s 实例 | Pod、Service、PVC（config + workspace）均创建成功，Pod 状态变为 Running |
| 2 | 健康检查 | Liveness/Readiness Probe 通过，`/healthz` 返回 200 |
| 3 | HTTP 代理访问 | 通过 `/_instance/{instanceId}/healthz` 成功转发到 Pod |
| 4 | 持久化数据验证 | Pod 内 `/home/node/.openclaw` 目录结构正确，ConfigMap 注入的 `openclaw.json` 可读 |
| 5 | 停止实例 | Pod 删除，Service 和 PVC 保留，实例状态变为 `stopped` |
| 6 | 启动实例 | Pod 重新创建，数据保留，实例状态变为 `running` |
| 7 | 删除实例（保留数据） | Pod、Service 删除，PVC 保留，实例记录软删除（`deleted: true`） |
| 8 | 删除实例（清除数据） | Pod、Service、PVC 全部删除，实例记录软删除 |
| 9 | 恢复实例 | 软删除实例恢复，状态正确 |
| 10 | 状态同步 | `syncAllInstanceStatus()` 正确反映所有 Pod 状态 |
| 11 | 多实例并行 | 同时创建 2 个实例，各自独立运行互不影响 |
| 12 | 软删除 API | GET `/deleted`、POST `/:id/restore`、DELETE `/:id` API 端点验证 |

**超时配置**（K8s 比 Docker 慢，需更长等待）:

| 操作 | 超时时间 | 说明 |
|------|---------|------|
| 创建实例（Pod Ready） | 180s | 含镜像拉取、调度、initContainer、就绪探针 |
| 停止实例 | 30s | 删除 Pod |
| 启动实例 | 180s | 重新创建 Pod（镜像已缓存，通常更快） |
| 删除实例 | 30s | 删除 Pod + Service + PVC |
| 健康检查轮询 | 每 5s 一次，最多 36 次 | 180s 内等待 Pod Ready |

```bash
# 前台运行
cd server
npx tsx src/__tests__/services/k8s-integration.test.ts

# 后台运行（推荐，测试耗时较长）
npx tsx src/__tests__/services/k8s-integration.test.ts --daemon
tail -f tests/results/k8s-integration/test-k8s.log
npx tsx src/__tests__/services/k8s-integration.test.ts --status
npx tsx src/__tests__/services/k8s-integration.test.ts --stop
```

> 测试结束时自动清理所有 K8s 资源（Pod、Service、PVC）并重置 `instances.json`。结果保存到 `tests/results/k8s-integration/`。

---

## Step 3: Gateway 通信测试 (`k8s-gateway.test.ts`)

**用途**: 验证通过 K8s API Server Proxy 进行的 Gateway WebSocket 端到端通信（约 60 秒）

**覆盖范围**:

| 测试项 | 验证内容 |
|--------|----------|
| WebSocket 连接 | 通过 `/_instance/{instanceId}/ws` 成功建立 WS 连接 |
| 认证转发 | Bearer token 正确传递到 K8s API Server |
| TLS 验证跳过 | K8s API Server 自签证书不影响连接（`rejectUnauthorized: false`） |
| Gateway 握手 | connect.challenge → connect.request → connect.response 完整流程 |
| 双向消息 | 通过代理发送消息并接收流式回复 |
| 连接中断恢复 | 模拟 Pod 重启后 WebSocket 自动重连 |
| 并发连接 | 同一实例支持多个 WebSocket 连接 |
| HTTP 代理健康检查 | `/_instance/{instanceId}/healthz` 通过 K8s API Server Proxy 返回 200 |

**测试链路**:

```
浏览器 → Channel Server → instance-ws-proxy → K8s API Server Proxy → Service → Pod (Gateway :18789)
```

**关键验证点**:
- WebSocket 连接 URL 格式：`wss://{api-server}/api/v1/namespaces/asdm-agentorbit/services/openclaw-{id}/proxy/ws`
- 请求头携带 `Authorization: Bearer {kubeconfig-token}`
- TLS 证书跳过（K8s API Server 自签证书）
- 与 Docker 模式使用相同的 Gateway 握手协议

```bash
# 前台运行
cd server
npx tsx src/__tests__/services/k8s-gateway.test.ts

# 后台运行（推荐）
npx tsx src/__tests__/services/k8s-gateway.test.ts --daemon
tail -f tests/results/k8s-gateway/test-gateway.log
npx tsx src/__tests__/services/k8s-gateway.test.ts --status
npx tsx src/__tests__/services/k8s-gateway.test.ts --stop
```

> 测试结束时自动清理实例并重置 `instances.json`。结果保存到 `tests/results/k8s-gateway/`。

---

## 一键运行

按顺序依次执行全部测试：

```bash
# 从 server 目录执行
cd server

echo "=== Step 1: K8s 单元测试 ===" && \
npx vitest run src/__tests__/services/k8s-manager.test.ts && \
echo "" && \
echo "=== Step 2: K8s 集群集成测试 ===" && \
npx tsx src/__tests__/services/k8s-integration.test.ts && \
echo "" && \
echo "=== Step 3: Gateway 通信测试 ===" && \
npx tsx src/__tests__/services/k8s-gateway.test.ts
```

任一步骤失败即停止，不会继续执行后续测试。

---

## 测试覆盖矩阵

| 验证维度 | k8s-manager<br>(单元) | k8s-integration<br>(集成) | k8s-gateway<br>(WS) |
|---------|:---:|:---:|:---:|
| K8s 连接初始化 | ✅ | ✅ | ✅ |
| kubeconfig/token 加载 | ✅ | | |
| 创建 Pod | ✅ | ✅ | ✅ |
| 删除 Pod | ✅ | ✅ | |
| Pod 状态查询 | ✅ | ✅ | |
| Pod 状态映射 | ✅ | ✅ | |
| 创建 Service | ✅ | ✅ | ✅ |
| 删除 Service | ✅ | ✅ | |
| 创建 PVC (config + workspace) | ✅ | ✅ | |
| 删除 PVC | ✅ | ✅ | |
| ConfigMap 创建与渲染 | ✅ | ✅ | |
| initContainer 权限设置 | | ✅ | |
| 健康检查 (liveness/readiness) | | ✅ | ✅ |
| 创建 K8s 实例 (全链路) | | ✅ | ✅ |
| 停止实例 (Pod 删除, PVC 保留) | | ✅ | |
| 启动实例 (Pod 重建, 数据保留) | | ✅ | |
| 删除实例 (保留数据) | | ✅ | |
| 删除实例 (清除数据) | | ✅ | |
| 软删除 API (GET/restore/permanentDelete) | | ✅ | |
| 恢复软删除实例 | | ✅ | |
| 状态同步 (syncAllInstanceStatus) | | ✅ | |
| 多实例并行 | | ✅ | |
| HTTP 代理 (API Server Proxy) | | ✅ | ✅ |
| WebSocket 代理 (API Server Proxy) | | | ✅ |
| Bearer Token 认证 | | | ✅ |
| TLS 验证跳过 | | | ✅ |
| Gateway 协议握手 (challenge/connect) | | | ✅ |
| 双向消息通信 | | | ✅ |
| 连接中断恢复 | | | ✅ |
| 并发 WebSocket 连接 | | | ✅ |
| URL 生成格式正确性 | ✅ | | |
| K8s API 错误处理 (404/500) | ✅ | | |
| `instances.json` 数据一致性 | | ✅ | ✅ |

---

## 测试文件说明

| 文件 | 类型 | 依赖 | 说明 |
|------|------|------|------|
| `server/src/__tests__/services/k8s-manager.test.ts` | Vitest (TS) | mock | K8sManager 单元测试，mock 所有 K8s API 调用 |
| `server/src/__tests__/services/k8s-integration.test.ts` | tsx (TS) | AKS 集群 | K8s 端到端实例生命周期测试 |
| `server/src/__tests__/services/k8s-gateway.test.ts` | tsx (TS) | AKS 集群 | Gateway WebSocket 通信测试 |
| `server/tests/results/k8s-integration/` | 目录 | — | K8s 集成测试输出（日志、JSON 结果、PID） |
| `server/tests/results/k8s-gateway/` | 目录 | — | Gateway 测试输出（日志、JSON 结果、PID） |

> 所有中间文件（日志、JSON 结果、临时文件）统一写入 `tests/results/` 下对应的子目录，测试脚本所在目录不产生任何输出文件。

---

## 与 R02 Docker 测试的关系

R02 的 Docker 集成测试与 R03 的 K8s 集成测试**相互独立**，可以并行运行：

| 维度 | R02 Docker 测试 | R03 K8s 测试 |
|------|----------------|-------------|
| 测试文件 | `docker-integration.test.js` 等 | `k8s-integration.test.ts` 等 |
| 实例类型 | `docker` | `kubernetes` |
| 路由标识 | `/_instance/{port}` (纯数字端口) | `/_instance/oc-{id}` (oc- 前缀) |
| 代理目标 | `localhost:{port}` | K8s API Server Proxy |
| 持久化 | 宿主机目录 | PVC |
| 数据文件 | 共享 `instances.json` | 共享 `instances.json` |
| 清理范围 | Docker 容器 + 目录 | K8s Pod + Service + PVC |

> **注意**: 两者共享 `instances.json`，不要同时运行 R02 和 R03 的测试。如需交替运行，确保前一组测试已清理完毕。

---

## 常见问题

### kubeconfig 未配置

**问题**: `KUBECONFIG not found` 或 `Failed to load kubeconfig`

**解决**:
```bash
# 检查 kubeconfig 是否存在
ls -la ~/.kube/config

# 如果使用 Azure AKS，重新获取凭据
az aks get-credentials --resource-group asdm-agentorbit-k8s-rg01 --name asdm-agentorbit-cluster01

# 验证连接
kubectl get nodes
```

### K8s API Server 连接超时

**问题**: `connection timed out` 或 `ENOTFOUND` 连接 API Server 失败

**解决**:
```bash
# 检查 API Server 地址
kubectl config view --minify | grep server

# 确认网络连通性
curl -k https://<api-server>:443/healthz

# 检查是否需要 VPN 或私有端点访问
```

### 镜像拉取失败 (ImagePullBackOff)

**问题**: Pod 状态卡在 `ImagePullBackOff`，日志显示 `Failed to pull image`

**解决**:
```bash
# 检查 imagePullSecret 是否存在
kubectl get secret regcred -n asdm-agentorbit

# 如不存在，创建 Secret
kubectl create secret docker-registry regcred \
  --docker-server=asdmimages.azurecr.io \
  --docker-username=<user> \
  --docker-password=<pass> \
  --namespace=asdm-agentorbit

# 查看 Pod 事件
kubectl describe pod <pod-name> -n asdm-agentorbit
```

### PVC 绑定失败

**问题**: Pod 状态卡在 `Pending`，事件显示 `persistentvolumeclaim "xxx" not found` 或 `FailedScheduling`

**解决**:
```bash
# 检查 PVC 状态
kubectl get pvc -n asdm-agentorbit

# 检查 StorageClass
kubectl get storageclass

# 检查 Pod 事件
kubectl describe pod <pod-name> -n asdm-agentorbit

# 手动测试 PVC 创建
kubectl apply -f - <<EOF
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: test-pvc
  namespace: asdm-agentorbit
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: managed-csi
  resources:
    requests:
      storage: 1Gi
EOF
```

### Token 过期

**问题**: `401 Unauthorized` 或 `authentication expired`

**解决**:
```bash
# Azure AD token 通常 1 小时过期，重新获取凭据
az aks get-credentials --resource-group asdm-agentorbit-k8s-rg01 --name asdm-agentorbit-cluster01 --overwrite-existing

# 或使用 kubelogin 自动刷新
kubelogin convert-kubeconfig --login azurecli
```

### 实例 ID 格式错误

**问题**: 代理层 404，路径中 instanceId 无法解析

**解决**: 确认 K8s 实例 ID 格式为 `oc-{timestamp}{random}`（以 `oc-` 开头），Docker 实例 ID 为纯数字端口。代理层通过正则 `/_instance/oc-[^/]+` 自动区分。

### Gateway 回复包含 API Key 错误

**现象**: WebSocket 连接和握手成功，但回复内容为 `No API key found for provider "xxx"`

**说明**: 测试正确验证了"通过 K8s 代理收到回复内容非空"。容器内 Agent 的 API Key 未配置导致无法调用大模型，要获得真实回复需在 ConfigMap 中注入对应 provider 的 API Key。

### 前序测试未清理导致失败

**问题**: `k8s-integration.test.ts` 检查失败，提示资源已存在

**解决**: 确保按顺序执行测试，或手动清理:
```bash
# 清理所有 OpenClaw K8s 资源
kubectl delete pod,service,pvc,pvc,configmap -l app=openclaw -n asdm-agentorbit --ignore-not-found

# 重置 instances.json
echo '{"instances":[]}' > server/data/instances.json
```

---

## 相关文档

- [R03-Plan.md](./R03-Plan.md) - R03 完整规划方案
- [R02-Phase2-TestGuide.md](../R02/R02-Phase2-TestGuide.md) - R02 Docker 集成测试指南（参考）
- [R02-Phase2-TestReport.md](../R02/R02-Phase2-TestReport.md) - R02 Phase 2 测试报告
- [R02-Phase4-TestReport.md](../R02/R02-Phase4-TestReport.md) - R02 Phase 4 连接集成测试报告
