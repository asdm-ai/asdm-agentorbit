# Phase 2: 源码部署脚本验证测试报告

## 实施信息

- **测试日期**: 2026-04-12
- **测试环境**: Azure VM (172.188.65.234), Ubuntu 24.04.3 LTS, 2 vCPU, 7GB RAM, 247GB Disk
- **测试分支**: `feat/leixu/0406-config-deploy` (commit: `d3d25b5`)
- **测试脚本**: `dev-setup.sh`（源码部署模式）
- **测试结果**: ✅ 全部通过（修复 3 个 Bug 后）

---

## 测试环境信息

| 项目 | 值 |
|------|-----|
| 主机名 | openclaw-sig-vm001 |
| 操作系统 | Ubuntu 24.04.3 LTS |
| 内核版本 | 6.17.0-1010-azure |
| CPU | 2 核 |
| 内存 | 7 GB |
| 磁盘 | 247 GB（22 GB 已用） |
| Node.js | v22.22.2（通过 nvm 安装） |
| pnpm | 8.15.0（通过 corepack 安装） |
| Git | 2.43.0 |
| 代码路径 | /home/azureuser/asdm-agentorbit-test |

---

## 测试执行结果

### 测试汇总

| 阶段 | 测试项数 | 通过 | 失败 | 备注 |
|------|---------|------|------|------|
| Step 1: 环境准备 | 4 | **4** | **0** | SSH登录、clone源码、切换分支、pull最新代码 |
| Step 2: 首次启动 | 8 | **8** | **0** | 前置检查、依赖安装、构建、服务启动、健康检查 |
| Step 3: API验证 | 6 | **6** | **0** | 健康检查、实例API、模型API、基础设施API、镜像配置 |
| Step 4: 进程管理 | 4 | **4** | **0** | stop、status、重启、端口释放 |
| Step 5: 数据持久化 | 3 | **3** | **0** | 数据目录结构、重启后数据保留 |
| **总计** | **25** | **25** | **0** | |

---

### Step 1: 环境准备

| # | 测试场景 | 验证内容 | 结果 |
|---|---------|---------|------|
| 1 | SSH 登录测试VM | 使用密码 `asdm@20260214` 登录 172.188.65.234 | ✅ 通过 |
| 2 | Clone 源码 | `git clone git@ssh.dev.azure.com:v3/leansoftx/ASDM/asdm-agentorbit` 到 `/home/azureuser/asdm-agentorbit-test` | ✅ 通过 |
| 3 | 切换分支 | `git checkout feat/leixu/0406-config-deploy` | ✅ 通过 |
| 4 | Pull 最新代码 | `git pull origin feat/leixu/0406-config-deploy`（含 Bug 修复提交） | ✅ 通过 |

### Step 2: 首次启动（dev-setup.sh --daemon --non-interactive）

**运行命令**: `bash dev-setup.sh --daemon --non-interactive`

| # | 测试场景 | 验证内容 | 耗时 | 结果 |
|---|---------|---------|------|------|
| 1 | 前置检查 - OS | 输出 Ubuntu 24.04.3 LTS（仅提示） | <0.1s | ✅ 通过 |
| 2 | 前置检查 - Node.js | 版本 >= 20.0（nvm 自动安装 v22.22.2） | ~5s | ✅ 通过 |
| 3 | 前置检查 - pnpm | 版本 >= 8.0（corepack 安装 8.15.0） | <0.1s | ✅ 通过 |
| 4 | 前置检查 - 端口 | 3001 和 5183 端口可用 | <0.1s | ✅ 通过 |
| 5 | .env 配置生成 | 从 `.env.example` 复制，自动设置 NODE_ENV=development | <0.1s | ✅ 通过 |
| 6 | 依赖安装 | `pnpm install`（Lockfile up to date） | ~4s | ✅ 通过 |
| 7 | 项目构建 | `pnpm -r build`（server tsc + web vite build） | ~25s | ✅ 通过 |
| 8 | 服务启动 + 健康检查 | Server (PID, port 3001) + Web (PID, port 5183) + health check | ~3s | ✅ 通过 |

**构建输出**:
```
server build$ tsc → Done
web build$ tsc && vite build → ✓ 1275 modules transformed, ✓ built in ~24s
  - dist/index.html: 0.47 kB
  - dist/assets/index-CStRgnxk.css: 60.98 kB
  - dist/assets/index-CI-ckhDw.js: 1,186.70 kB
```

### Step 3: API 验证

| # | 测试场景 | 请求 | 预期响应 | 结果 |
|---|---------|------|---------|------|
| 1 | Server 健康检查 | `GET http://localhost:3001/health` | `{"status":"ok","environment":"development"}` | ✅ 通过 |
| 2 | Web UI 访问 | `GET http://localhost:5183/` | HTTP 200 | ✅ 通过 |
| 3 | 实例列表 API | `GET http://localhost:3001/api/instances` | `{"success":true,"data":[]}` | ✅ 通过 |
| 4 | 模型提供者 API | `GET http://localhost:3001/api/models/providers` | `{"success":true,"data":[]}` | ✅ 通过 |
| 5 | 基础设施 API | `GET http://localhost:3001/api/infrastructures/docker` | `{"success":true,"data":{"id":"localhost","type":"docker",...}}` | ✅ 通过 |
| 6 | 镜像配置 API | `GET http://localhost:3001/api/infrastructures/images` | 返回 openclaw-latest 默认镜像配置 | ✅ 通过 |

**基础设施自动初始化验证**:

| 数据项 | 自动创建 | 验证 |
|--------|---------|------|
| Docker 主机配置 (localhost) | ✅ 自动创建 | `status: "connected"`, `socketPath: "/var/run/docker.sock"` |
| 默认镜像配置 (openclaw-latest) | ✅ 自动创建 | `image: "asdmimages.azurecr.io/openclaw/asdm-openclaw:latest"` |
| 数据目录结构 | ✅ 自动创建 | `data/infrastructures/`, `data/instances/`, `data/models/` |

### Step 4: 进程管理

| # | 测试场景 | 命令 | 验证内容 | 结果 |
|---|---------|------|---------|------|
| 1 | 停止服务 | `bash dev-setup.sh stop` | Server 和 Web 进程停止，PID 文件清理 | ✅ 通过 |
| 2 | 端口释放 | `ss -tlnp | grep 3001/5183` | 端口 3001 和 5183 释放 | ✅ 通过 |
| 3 | 状态查询 | `bash dev-setup.sh status` | 显示 "server: not running", "web: not running" | ✅ 通过 |
| 4 | 重启服务 | `bash dev-setup.sh --daemon --non-interactive` | 重新启动成功，API 正常 | ✅ 通过 |

### Step 5: 数据持久化

| # | 测试场景 | 验证内容 | 结果 |
|---|---------|---------|------|
| 1 | 数据目录结构 | `data/infrastructures/`, `data/instances/`, `data/models/` 存在 | ✅ 通过 |
| 2 | 重启后数据保留 | 停止→重启后，Docker 配置和镜像配置仍存在 | ✅ 通过 |
| 3 | 构建产物大小 | `server/dist/`: 1.2MB, `web/dist/`: 4.9MB | ✅ 合理 |

---

## Bug 修复记录

在测试过程中发现并修复了 3 个 Bug：

| # | 问题 | 影响 | 修复 | 提交 |
|---|------|------|------|------|
| 1 | **TS2742 类型推断错误** — `router` 变量无显式类型注解，导致 TypeScript 无法为导出生成声明文件 | 在测试VM上 `pnpm build` 失败（`infrastructures.ts`, `instances.ts`, `models.ts`） | 为3个路由文件的 `router` 添加显式类型注解：`const router: Router = Router()` | `aacbcc2` |
| 2 | **Web 服务 vite 命令未找到** — daemon 模式使用 `npx vite preview`，但 pnpm workspace 下 npx 找不到 vite | Web 服务启动失败（`vite: not found`） | 改用 `bash web/node_modules/.bin/vite preview` 直接执行 web 子目录的 vite | `b9c5d5e→a2a499c` |
| 3 | **PORT 变量污染** — `start_server()` 中 `export PORT="${SERVER_PORT}"` 覆盖全局 `PORT` 变量，导致 `start_web()` 使用错误端口 | Web 服务监听在 3001 而非 5183 | 改为内联环境变量：`PORT="${SERVER_PORT}" node server/dist/index.js`，不再 export | `d3d25b5` |

### Bug 详情

#### Bug 1: TS2742 类型推断错误

**现象**:
```
src/routes/infrastructures.ts(20,7): error TS2742: The inferred type of 'router' cannot be named without a reference to '.pnpm/@types+express-serve-static-core@4.19.8/node_modules/@types/express-serve-static-core'. This is likely not portable. A type annotation is necessary.
```

**根因**: 测试VM 上的 `@types/express-serve-static-core` 版本与本地不同（可能因 pnpm lockfile 差异），导致 TypeScript 无法自动推断 `Router` 类型。

**修复**: 为 `infrastructures.ts`、`instances.ts`、`models.ts` 中的 `router` 添加显式类型注解：
```typescript
// Before
const router = Router();

// After
const router: Router = Router();
```

#### Bug 2: Web 服务 vite 命令未找到

**现象**:
```
sh: 1: vite: not found
```

**根因**: `dev-setup.sh` daemon 模式使用 `npx vite preview`，但 pnpm workspace 模式下 vite 安装在 `web/node_modules/.bin/vite`，根目录的 npx 找不到。

**修复**: 改为直接使用 web 子目录的 vite 二进制：
```bash
# Before
nohup npx vite preview --port "${PORT}" --host > "${LOG_DIR}/web.log" 2>&1 &

# After
cd "${SCRIPT_DIR}/web"
nohup bash node_modules/.bin/vite preview --port "${PORT}" --host > "${LOG_DIR}/web.log" 2>&1 &
cd "${SCRIPT_DIR}"
```

#### Bug 3: PORT 变量污染

**现象**: Web 服务监听在 3001 端口（与 Server 相同），而非默认的 5183。

**根因**: `start_server()` 函数使用 `export PORT="${SERVER_PORT}"`（即 `export PORT=3001`），这覆盖了全局的 `PORT=5183` 变量。后续 `start_web()` 中的 `${PORT}` 引用已是 3001。

**修复**: 改为内联环境变量传递，避免污染全局变量：
```bash
# Before
export PORT="${SERVER_PORT}"
export OPENCLAW_DATA_DIR="${DATA_DIR}/instances"
nohup node server/dist/index.js > "${LOG_DIR}/server.log" 2>&1 &

# After
PORT="${SERVER_PORT}" OPENCLAW_DATA_DIR="${DATA_DIR}/instances" nohup node server/dist/index.js > "${LOG_DIR}/server.log" 2>&1 &
```

---

## 性能指标

| 操作 | 耗时 |
|------|------|
| `pnpm install`（Lockfile up to date） | ~4s |
| `pnpm -r build`（server tsc + web vite） | ~25s |
| Server 启动 + 健康检查通过 | <3s |
| Web (vite preview) 启动 | <3s |
| `dev-setup.sh stop` 停止所有服务 | <2s |
| 完整 `dev-setup.sh --daemon --non-interactive` 流程 | ~35s |

---

## 修改文件清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `server/src/routes/infrastructures.ts` | 修改 | `const router` → `const router: Router`，修复 TS2742 |
| `server/src/routes/instances.ts` | 修改 | `const router` → `const router: express.Router`，修复 TS2742 |
| `server/src/routes/models.ts` | 修改 | `const router` → `const router: Router`，修复 TS2742 |
| `dev-setup.sh` | 修改 | 修复 vite 启动方式 + PORT 变量污染 |

---

## 测试结论

### 通过的验收标准

- ✅ `dev-setup.sh` 在 Ubuntu 24.04 上通过全部验证测试，满足开发测试需求
- ✅ 脚本启动时显示醒目的"仅开发测试"警告，引导用户使用 `deploy.sh` 进行生产部署
- ✅ 前置检查正确检测 Node.js、pnpm、Git 版本和端口可用性
- ✅ `--install-deps` 自动安装缺失依赖（nvm + corepack）
- ✅ `--daemon` 后台运行，日志输出到 `logs/` 目录
- ✅ `--non-interactive` 非交互模式正常工作
- ✅ `stop` 命令正确停止所有进程并释放端口
- ✅ `status` 命令正确显示运行状态
- ✅ Server 健康检查 `/health` 端点正常
- ✅ Web UI 可访问（HTTP 200）
- ✅ 基础设施配置（Docker localhost）自动初始化
- ✅ 镜像配置自动初始化
- ✅ 数据目录结构正确创建
- ✅ 重启后数据持久化

### 待改进项

| # | 问题 | 严重程度 | 建议 |
|---|------|---------|------|
| 1 | `start_web()` 日志输出显示 "Starting web dev server on port 3001"（应为 5183）—— 此问题已在 Bug 3 修复时一并解决 | — | 已修复 |
| 2 | 2核7GB环境偏小（生产建议4核16GB），但开发测试足够 | 低 | 文档中标注推荐配置 |
| 3 | CSS 构建警告 `Unexpected ")"` 不影响功能 | 低 | 后续修复 CSS 兼容性问题 |
