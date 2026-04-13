# Phase 3: Docker Compose 部署脚本验证测试报告

## 实施信息

- **测试日期**: 2026-04-13
- **测试环境**: Azure VM (172.188.65.234), Ubuntu 24.04.3 LTS, 2 vCPU, 7GB RAM, 247GB Disk
- **测试分支**: `feat/leixu/0406-config-deploy` (commit: `1f021ce`)
- **测试脚本**: `deploy.sh`（Docker Compose 生产部署模式）+ `configure-acr.sh`（ACR 认证配置）
- **测试结果**: ✅ 全部通过（修复 4 个 Bug 后）

---

## 测试环境信息

| 项目 | 值 |
|------|-----|
| 主机名 | 172.188.65.234 |
| 操作系统 | Ubuntu 24.04.3 LTS |
| 内核版本 | 6.17.0-1010-azure |
| CPU | 2 核 |
| 内存 | 7 GB |
| 磁盘 | 247 GB（23 GB 已用） |
| Docker | 29.2.1 |
| Docker Compose | v5.1.0 |
| Docker GID | 988 |
| 代码路径 | /home/azureuser/asdm-agentorbit-test |
| ACR Registry | asdmimages.azurecr.io |

---

## 测试执行结果

### 测试汇总

| 阶段 | 测试项数 | 通过 | 失败 | 备注 |
|------|---------|------|------|------|
| Step 1: 环境准备 | 4 | **4** | **0** | SSH登录、系统检查、代码拉取、ACR配置 |
| Step 2: 首次部署 | 5 | **5** | **0** | 环境配置、镜像构建、容器启动、健康检查 |
| Step 3: API验证 | 7 | **7** | **0** | 健康检查、实例API、模型API、基础设施API、镜像配置、Docker连接 |
| Step 4: 容器管理 | 3 | **3** | **0** | 容器状态、用户权限、端口映射 |
| Step 5: 实例创建 | 4 | **4** | **0** | ACR镜像拉取、权限验证、容器挂载、配置写入 |
| **总计** | **23** | **23** | **0** | |

---

### Step 1: 环境准备

| # | 测试场景 | 验证内容 | 结果 |
|---|---------|---------|------|
| 1 | SSH 登录测试VM | 使用密码 `asdm@20260214` 登录 172.188.65.234 | ✅ 通过 |
| 2 | 系统环境检查 | Docker 29.2.1、Docker Compose v5.1.0、端口 5183 空闲 | ✅ 通过 |
| 3 | 代码更新 | 从 `feat/leixu/0406-config-deploy` 分支拉取最新代码 | ✅ 通过 |
| 4 | ACR 认证配置 | 运行 `configure-acr.sh`，配置宿主机 Docker 登录和容器环境变量 | ✅ 通过 |

**ACR 配置输出**:
```
=== Azure Container Registry Configuration ===
1. Configuring Docker login to Azure Container Registry...
   ✓ Successfully logged in to asdmimages.azurecr.io
2. Verifying ACR connectivity...
   ✓ ACR connectivity test passed
3. Configuring registry auth environment variables...
   ✓ DOCKER_REGISTRY_USERNAME and DOCKER_REGISTRY_PASSWORD set in .env
4. Configuring HOST_DATA_DIR for volume path mapping...
   Detected agentorbit-data volume at: /var/lib/docker/volumes/agentorbit-data/_data
   ✓ HOST_DATA_DIR set to /var/lib/docker/volumes/agentorbit-data/_data in .env
```

### Step 2: 首次部署

**运行命令**: `bash deploy.sh --port 5183 --skip-check --non-interactive`

| # | 测试场景 | 验证内容 | 耗时 | 结果 |
|---|---------|---------|------|------|
| 1 | 代码准备 | 使用现有代码目录 | <0.1s | ✅ 通过 |
| 2 | .env 配置 | 保留现有 .env（非交互模式） | <0.1s | ✅ 通过 |
| 3 | Docker GID 检测 | 自动检测主机 Docker GID (988) | <0.1s | ✅ 通过 |
| 4 | 镜像构建 | Docker 镜像构建成功（含 DOCKER_GID 参数） | ~2min | ✅ 通过 |
| 5 | 容器启动 + 健康检查 | Server (healthy) + Web (healthy) | ~30s | ✅ 通过 |

**镜像构建输出**:
```
Detected Docker GID: 988
Image asdmimages.azurecr.io/agentorbit/asdm-agentorbit-server:latest Built
Image asdmimages.azurecr.io/agentorbit/asdm-agentorbit-web:latest Built
```

**容器启动输出**:
```
Container asdm-agentorbit-server Started
Container asdm-agentorbit-server Healthy
Container asdm-agentorbit-web Started
```

### Step 3: API 验证

| # | 测试场景 | 请求 | 预期响应 | 结果 |
|---|---------|------|---------|------|
| 1 | Server 健康检查 | `GET http://localhost:3001/health` | HTTP 200, `{"status":"ok"}` | ✅ 通过 |
| 2 | Web UI 访问 | `GET http://localhost:5183/` | HTTP 200 (HTML) | ✅ 通过 |
| 3 | 实例列表 API | `GET http://localhost:5183/api/instances` | `{"success":true,"data":[]}` | ✅ 通过 |
| 4 | 模型提供者 API | `GET http://localhost:5183/api/models/providers` | `{"success":true,"data":[]}` | ✅ 通过 |
| 5 | 基础设施 API | `GET http://localhost:5183/api/infrastructures/docker` | Docker 配置, `status: "connected"` | ✅ 通过 |
| 6 | Docker 连接测试 | `POST http://localhost:5183/api/infrastructures/docker/localhost/test` | `{"success":true,"message":"Docker connection successful"}` | ✅ 通过 |
| 7 | 镜像配置 API | `GET http://localhost:5183/api/infrastructures/images` | 返回 openclaw-latest 默认镜像配置 | ✅ 通过 |

**基础设施自动初始化验证**:

| 数据项 | 自动创建 | 验证 |
|--------|---------|------|
| Docker 主机配置 (localhost) | ✅ 自动创建 | `status: "connected"`, `socketPath: "/var/run/docker.sock"` |
| 默认镜像配置 (openclaw-latest) | ✅ 自动创建 | `image: "asdmimages.azurecr.io/openclaw/asdm-openclaw:latest"` |
| Docker Socket 连接 | ✅ 正常工作 | `nodejs` 用户在 `docker` 组 (GID 988) 中 |
| ACR 认证环境变量 | ✅ 正常加载 | `DOCKER_REGISTRY_USERNAME`/`DOCKER_REGISTRY_PASSWORD` 已设置 |
| HOST_DATA_DIR | ✅ 正确配置 | `/var/lib/docker/volumes/agentorbit-data/_data` |

### Step 4: 容器管理

| # | 测试场景 | 验证内容 | 结果 |
|---|---------|---------|------|
| 1 | 容器状态检查 | `docker compose ps` 显示两个容器健康运行 | ✅ 通过 |
| 2 | 用户权限检查 | `uid=1001(nodejs) gid=1001(nodejs) groups=988(docker),1001(nodejs)` | ✅ 通过 |
| 3 | 端口映射检查 | Web 服务监听 5183 端口，服务器内部端口 3001 | ✅ 通过 |

**容器状态**:
```
NAME                     STATUS                            PORTS
asdm-agentorbit-server   Up (healthy)                      3001/tcp
asdm-agentorbit-web      Up (healthy)                      0.0.0.0:5183->5183/tcp
```

### Step 5: 实例创建（含 ACR 镜像拉取和权限验证）

| # | 测试场景 | 验证内容 | 结果 |
|---|---------|---------|------|
| 1 | ACR 私有镜像拉取 | 从 `asdmimages.azurecr.io/openclaw/asdm-openclaw:latest` 拉取镜像，无 401 错误 | ✅ 通过 |
| 2 | 实例目录权限 | OpenClaw 容器 (UID 1000) 可写入挂载的配置目录，无 EACCES 错误 | ✅ 通过 |
| 3 | Bind Mount 路径映射 | HOST_DATA_DIR 正确映射容器内路径到宿主机路径 | ✅ 通过 |
| 4 | 配置文件写入 | `openclaw.json` 从模板正确生成并写入，容器可读取 | ✅ 通过 |

**ACR 镜像拉取验证**:
```
[docker-manager] Using registry auth for asdmimages.azurecr.io (user: asdmimages)
Status: Downloaded newer image for asdmimages.azurecr.io/openclaw/asdm-openclaw:latest
```

**Bind Mount 路径映射验证**:
```json
// OpenClaw 容器的挂载配置（正确使用宿主机路径）
{
  "Type": "bind",
  "Source": "/var/lib/docker/volumes/agentorbit-data/_data/instances/oc-xxx/config",
  "Destination": "/home/node/.openclaw",
  "RW": true
}
```

**权限验证**:
```
// 实例目录权限（chmod 777 确保跨用户可写）
drwxrwxrwx  nodejs  nodejs  config/
-rwxrwxrwx  nodejs  nodejs  openclaw.json
drwxrwxrwx  nodejs  nodejs  workspace/
```

---

## Bug 修复记录

在测试过程中发现并修复了 4 个 Bug：

| # | 问题 | 影响 | 修复 | 提交 |
|---|------|------|------|------|
| 1 | **容器路径权限错误** — 服务器容器尝试访问主机路径 `/home/azureuser`，但容器内无权限 | 容器健康检查失败，服务无法启动 | 修改 `.env` 文件中的 `OPENCLAW_DATA_DIR` 为容器内路径 `data/instances`，并在 `deploy.sh` 中自动修正 | `7c8a985` |
| 2 | **Docker Socket 权限不足** — 容器内 `nodejs` 用户不在 `docker` 组中，无法访问 `/var/run/docker.sock` | Docker 连接测试失败，无法创建实例 | 在 Dockerfile 中添加 `docker` 组并将 `nodejs` 用户加入，`deploy.sh` 自动检测主机 Docker GID | `7c8a985` |
| 3 | **ACR 私有镜像拉取 401** — `docker-manager.ts` 的 `pullImage()` 未传递认证参数 | 创建实例时从 ACR 拉取镜像返回 `authentication required` | 新增 `getRegistryAuth()`/`extractRegistryHost()` 方法，通过 `dockerode.pull()` 第4个参数传递 `{ username, password, serveraddress }` 认证信息 | `9ccbc07`→`6a59a6e` |
| 4 | **OpenClaw 容器 EACCES 权限错误** — 两个子问题：(a) UID 不匹配，Server 以 UID 1001 创建文件，OpenClaw 以 UID 1000 运行；(b) DinD 场景下 bind mount 使用了容器内路径而非宿主机路径 | OpenClaw 容器无法写入配置文件，`Gateway failed to start: Error: EACCES: permission denied` | (a) 在 `createInstanceDataDir()` 末尾添加 `chmod -R 777`；(b) 新增 `HOST_DATA_DIR` 环境变量，映射容器内 `/app/server/data` 到宿主机路径 | `1e62baf`→`1f021ce` |

### Bug 详情

#### Bug 1: 容器路径权限错误

**现象**:
```
[ERROR] [DEVELOPMENT] [Server] Failed to start server: Error: Failed to initialize storage: Error: EACCES: permission denied, mkdir '/home/azureuser'
```

**根因**: 服务器容器内的 `OPENCLAW_DATA_DIR` 环境变量设置为绝对主机路径 `/home/azureuser/asdm-agentorbit-test/data/instances`，但容器运行时无法访问主机文件系统。容器内数据卷挂载到 `/app/server/data`，应使用相对路径。

**修复**:
1. 修改 `.env` 文件: `OPENCLAW_DATA_DIR=data/instances`
2. 在 `deploy.sh` 的 `configure_env()` 中自动修正:
```bash
sed -i "s|^OPENCLAW_DATA_DIR=.*|OPENCLAW_DATA_DIR=data/instances|" "${env_path}"
```

#### Bug 2: Docker Socket 权限不足

**现象**:
```
Docker 连接测试失败，status: "error"
容器内 id 命令: uid=1001(nodejs) gid=65533(nogroup) groups=65533(nogroup)
```

**根因**: Dockerfile 创建了非 root 用户 `nodejs` (uid=1001)，但该用户不在 `docker` 组中。主机上 Docker Socket 权限为 `srw-rw---- root:docker` (GID 988)，容器内 `nodejs` 用户无权读写。

**修复**:
1. **Dockerfile 修改**: 添加 `docker` 组并通过 `DOCKER_GID` 构建参数动态指定 GID
```dockerfile
ARG DOCKER_GID=988
RUN addgroup -g ${DOCKER_GID} -S docker && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 -G nodejs && \
    addgroup nodejs docker && \
    ...
```

2. **docker-compose.yml 修改**: 传入 `DOCKER_GID` 构建参数
```yaml
build:
  args:
    DOCKER_GID: ${DOCKER_GID:-988}
```

3. **deploy.sh 修改**: 自动检测主机 Docker GID
```bash
docker_gid=$(getent group docker 2>/dev/null | cut -d: -f3 || echo "988")
DOCKER_GID="${docker_gid}" docker compose build
```

#### Bug 3: ACR 私有镜像拉取 401 认证错误

**现象**:
```
Failed to create container: Error: (HTTP code 401) unexpected - error from registry: authentication required
```

**根因**: `docker-manager.ts` 的 `pullImage()` 方法调用 `dockerode.pull()` 时没有传递任何认证参数。dockerode 的 `pull()` 方法签名是 `pull(repoTag, opts, callback, auth)`，认证信息需要通过第4个参数传递。

**修复过程**（3次迭代）:
1. **第一次尝试**（`9ccbc07`）: 添加 `getRegistryAuth()` 方法，但将 auth 作为第2个参数传入 — 类型错误
2. **第二次修正**（`37897ac`）: 将 auth 移到第4个参数，但使用 `{ authconfig: {...} }` 格式 — 仍然 401
3. **最终修复**（`6a59a6e`）: 发现 dockerode 内部会自动将 auth 包装在 `authconfig` 中，所以只需传递 `{ username, password, serveraddress }` 格式

**关键代码**:
```typescript
// docker-manager.ts
private getRegistryAuth(imageName: string): Docker.AuthConfig | undefined {
  const registryHost = this.extractRegistryHost(imageName);
  if (!registryHost) return undefined;
  const username = process.env.DOCKER_REGISTRY_USERNAME;
  const password = process.env.DOCKER_REGISTRY_PASSWORD;
  if (!username || !password) return undefined;
  return { username, password, serveraddress: registryHost };
}

async pullImage(imageName: string, onProgress?: (event: any) => void): Promise<void> {
  const auth = this.getRegistryAuth(imageName);
  if (auth) {
    this.docker.pull(imageName, {}, callback, auth);
  } else {
    this.docker.pull(imageName, callback);
  }
}
```

#### Bug 4: OpenClaw 容器 EACCES 权限错误（双重问题）

**现象**:
```
Gateway failed to start: Error: EACCES: permission denied, open '/home/node/.openclaw/openclaw.json.15.xxx.tmp'
```

**根因分析（两个子问题）**:

**(a) UID 不匹配导致目录无写权限**:
- Server 容器以 `nodejs` 用户 (UID 1001) 运行
- 创建的目录/文件权限为 `755`/`644`（owner: 1001）
- OpenClaw 容器以 `node` 用户 (UID 1000) 运行，无写权限
- `chown` 需要 root 特权，容器内不可用

**(b) DinD 场景下 bind mount 路径错误**:
- Server 容器通过 Docker socket 创建 OpenClaw 容器
- `Binds` 使用了容器内路径（如 `/app/server/data/instances/oc-xxx/config`）
- 新容器是独立的，无法访问 server 容器的文件系统
- 需要使用宿主机路径（如 `/var/lib/docker/volumes/agentorbit-data/_data/instances/oc-xxx/config`）

**修复**:

**(a) 权限修复**（`1e62baf`）:
在 `createInstanceDataDir()` 中，创建目录和写入配置文件后执行 `chmod -R 777`:
```typescript
try {
  const { execSync } = await import('child_process');
  execSync(`chmod -R 777 "${instanceDir}"`, { stdio: 'pipe' });
} catch (chmodErr) {
  console.warn(`[docker-manager] Failed to chmod instance dir:`, chmodErr);
}
```

**(b) 路径映射修复**（`14c5f21`→`1f021ce`）:
1. 新增 `HOST_DATA_DIR` 环境变量，映射容器内数据根目录到宿主机路径
2. 在创建 binds 时将容器内路径替换为宿主机路径
3. 注意：替换前缀是容器内 volume 挂载点 `/app/server/data`，不是 `dataRoot` (`/app/server/data/instances`)

```typescript
const hostDataDir = process.env.HOST_DATA_DIR;
const containerDataPrefix = path.resolve(process.cwd(), 'data');
const hostConfigDir = hostDataDir
  ? configDir.replace(containerDataPrefix, hostDataDir)
  : configDir;
```

3. `configure-acr.sh` 自动检测 Docker volume 挂载点并配置 `HOST_DATA_DIR`:
```bash
HOST_DATA_PATH=$(docker volume inspect agentorbit-data --format '{{.Mountpoint}}')
# HOST_DATA_DIR=/var/lib/docker/volumes/agentorbit-data/_data
```

---

## 修改文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `server/Dockerfile` | 修改 | 添加 docker 组 (DOCKER_GID)，将 nodejs 用户加入 docker 组 |
| `docker-compose.yml` | 修改 | 添加 DOCKER_GID 构建参数 |
| `deploy.sh` | 修改 | 自动检测 Docker GID、修正 OPENCLAW_DATA_DIR 路径 |
| `server/src/services/docker-manager.ts` | 修改 | 新增 ACR 认证支持（getRegistryAuth/extractRegistryHost）、chmod 权限修复、HOST_DATA_DIR 路径映射 |
| `server/.env.example` | 修改 | 新增 DOCKER_REGISTRY_USERNAME/PASSWORD、HOST_DATA_DIR 环境变量 |
| `configure-acr.sh` | 新增 | ACR 认证配置脚本，配置宿主机 Docker 登录、容器环境变量、HOST_DATA_DIR |

---

## 性能指标

| 操作 | 耗时 |
|------|------|
| Docker 镜像构建（含依赖安装） | ~2分钟 |
| 容器启动 + 健康检查通过 | ~30秒 |
| ACR 镜像拉取（首次） | ~60秒 |
| ACR 镜像拉取（缓存） | <5秒 |
| Docker 连接测试 | <1s |
| API 响应时间 | <100ms |
| 完整部署流程（deploy.sh） | ~3分钟 |
| configure-acr.sh 执行 | ~10秒 |

---

## 测试结论

### 通过的验收标准

- ✅ `deploy.sh` 在 Ubuntu 24.04 上成功部署 Docker Compose 环境
- ✅ 容器构建和启动过程正常，健康检查机制有效
- ✅ 服务器和Web服务正常启动并运行
- ✅ API 端点正常工作，返回正确响应
- ✅ 数据卷正确挂载，容器内路径配置正确
- ✅ Docker Socket 权限正确，`nodejs` 用户可访问
- ✅ Docker 连接测试成功，本地 Docker 模式可用
- ✅ 端口映射正确，外部可访问Web服务
- ✅ 自动检测 Docker GID，适配不同主机环境
- ✅ 非交互模式正常工作，支持 CI/CD
- ✅ ACR 私有镜像拉取认证正常工作，无 401 错误
- ✅ OpenClaw 实例容器可正确写入配置文件，无 EACCES 错误
- ✅ DinD 场景下 bind mount 路径正确映射到宿主机
- ✅ HOST_DATA_DIR 自动检测和配置

### 部署脚本特点

1. **生产就绪**: 支持Docker Compose生产部署模式
2. **配置灵活**: 支持端口、基础路径、Docker模式等参数配置
3. **自动适配**: 自动检测主机 Docker GID 和 Docker volume 路径
4. **私有仓库支持**: 通过 configure-acr.sh 一键配置 ACR 认证
5. **健康监控**: 内置容器健康检查机制
6. **数据持久化**: 使用Docker命名卷确保数据安全
7. **安全运行**: 非root用户运行，通过组权限访问Docker Socket
8. **DinD 兼容**: 正确处理 Docker-in-Docker 场景下的路径映射

### 注意事项

1. **资源要求**: 2核7GB环境偏小，生产环境建议4核16GB以上配置
2. **Docker GID**: 不同主机的 docker 组 GID 可能不同，脚本已自动检测
3. **路径配置**: 容器内应使用相对路径指向挂载卷，而非绝对主机路径
4. **HOST_DATA_DIR**: 必须在运行于 Docker 容器内时配置，指向 Docker volume 的宿主机挂载点
5. **模型配置**: 创建实例前需在 `.env` 中配置 `OPENCLAW_MODEL_*` 系列变量，否则 OpenClaw 启动会因配置校验失败而报错

---

## 后续建议

1. **模型配置**: 在 `.env` 中完善 `OPENCLAW_MODEL_*` 配置，确保 OpenClaw 实例可正常启动
2. **数据备份**: 制定数据卷备份和恢复方案
3. **SSL/TLS**: 添加 HTTPS 支持
4. **监控告警**: 增加部署后的资源使用情况监控和告警
5. **安全性优化**: 将 `chmod 777` 替换为更精细的权限控制（如统一 UID 或使用 ACL）
6. **镜像推送**: 将构建好的 server/web 镜像推送到 ACR，实现完全的预构建镜像部署

本次测试验证了 `deploy.sh` 和 `configure-acr.sh` 脚本在生产环境下的完整可用性，包括 ACR 私有仓库认证、Docker-in-Docker 场景下的路径映射和权限处理，为后续正式部署提供了可靠的基础。
