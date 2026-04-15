# AgentOrbit 使用手册

> AgentOrbit 使用手册涵盖系统的部署、配置与日常使用，面向不同角色提供完整的操作指导。所有内容基于已实现的功能编写，与代码实际行为保持一致。

---

## 文档索引

| 文档 | 面向角色 | 内容概要 |
|------|---------|---------|
| [用户操作手册](./user-guide.md) | 终端用户 | 实例管理、智能对话、会话管理、模型配置、设置页面等功能的操作说明 |
| [配置参考手册](./config-reference.md) | 所有用户 | 环境变量、数据模型、API 端点、配置结构及环境变量优先级的技术参考 |
| [管理员部署手册](./admin-guide.md) | 系统管理员 | 部署方式、架构说明、首次配置、日常运维、故障排查、安全加固与卸载 |

---

## 快速导航

### 我是终端用户

阅读 [用户操作手册](./user-guide.md)，了解如何：

1. **创建第一个 Agent 实例** — 在实例管理页面一键创建，选择 Docker 或 Kubernetes 部署
2. **开始对话** — 选择运行中的实例，通过 WebSocket 实时与 AI 交互
3. **管理会话** — 创建、切换、删除会话，每个实例支持多个独立会话
4. **配置模型** — 添加模型提供者（如 Moonshot、OpenAI），设置默认模型
5. **查看资源监控** — CPU/内存使用率实时展示，日志查看与错误高亮

### 我是开发者 / 集成方

阅读 [配置参考手册](./config-reference.md)，获取：

- **环境变量完整列表** — 服务、Docker、Gateway、模型、上传、工具事件、K8s 共 7 大类配置
- **数据模型定义** — TypeScript 接口定义：`Instance`、`ImageConfig`、`ModelProviderConfig`、`K8sClusterConfig` 等
- **API 端点参考** — 实例管理、基础设施、模型配置、聊天、WebSocket、代理等 RESTful API
- **环境变量优先级** — 实例特定配置 > 镜像 templateEnvVars > .env 文件 > 系统默认值

### 我是系统管理员

阅读 [管理员部署手册](./admin-guide.md)，掌握：

1. **部署** — 使用 `deploy.sh` 一键 Docker Compose 部署（推荐生产环境），或 `dev-setup.sh` 源码启动（仅开发测试）
2. **架构理解** — Web + Server 双容器架构，本机 Docker 模式与 K8s 模式并存
3. **首次配置** — 访问 Web 界面 → 添加模型提供者 → 设为默认 → 创建实例
4. **运维操作** — 服务管理、日志查看、数据备份、版本升级
5. **故障排查** — 决策树引导定位问题，覆盖 Docker Socket 权限、实例创建失败、K8s 连接、Gateway 认证等常见问题
6. **安全加固** — Gateway 认证、API Key 保护、非 root 运行、网络隔离

---

## 核心概念速览

```
AgentOrbit
├── 实例 (Instance)         — AI Agent 的运行环境，Docker 容器或 K8s Pod
├── Gateway                 — Agent 实例的 HTTP/WebSocket 服务端点
├── 基础设施 (Infrastructure)
│   ├── Docker 主机        — 本机 Docker Engine，默认启用
│   └── K8s 集群           — Kubernetes 集群，按需配置
├── 镜像配置 (ImageConfig)  — Agent 实例容器的运行时参数（端口、CPU、内存、环境变量等）
└── 模型提供者 (ModelProvider) — LLM API 配置（API Key、Base URL、Model ID 等）
```

**数据流向**：用户通过 Web 界面操作 → Server API 处理请求 → Docker/K8s 管理器创建并运行 Agent 实例 → Gateway 提供 AI 对话服务 → WebSocket 实时传输消息。

---

## 文档约定

- 所有手册内容基于 **已实现的功能** 编写，与系统实际行为保持一致
- 环境变量以反引号标记，如 `` `OPENCLAW_GATEWAY_PASSWORD` ``
- API 端点以路径形式表示，如 `/api/instances`
- 操作步骤使用有序列表，注意事项使用引用块
- 架构图和流程图使用 Mermaid 语法渲染
