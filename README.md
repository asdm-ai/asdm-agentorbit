# ASDM AgentOrbit

[![License](https://img.shields.io/badge/License-AGPL--3.0%20%2B%20Commercial-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js->=18-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker->=24.0-2496ED.svg?logo=docker&logoColor=white)](https://www.docker.com/)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Supported-326CE5.svg?logo=kubernetes&logoColor=white)](https://kubernetes.io/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![pnpm](https://img.shields.io/badge/pnpm-8-F69220.svg?logo=pnpm&logoColor=white)](https://pnpm.io/)

**AI Agent Orchestration & Management Platform** — Create, manage, and interact with AI Agent instances running in Docker containers or Kubernetes pods.

[中文文档](./README_CN.md)

AgentOrbit provides a full-stack web platform for managing OpenClaw Agent instances at scale. It handles the complete lifecycle of AI agents — from provisioning (Docker or Kubernetes) through real-time conversation via WebSocket — with an integrated model provider management system.

**About ASDM** — ASDM (AI-First System Development Methodology & Platform) is an AI-native digital R&D platform with "AI-first" as its core methodology, designed for enterprise-scale software engineering. It is built on two foundational pillars: **Context Engineering** (scenario-based cognition) for precise understanding of development contexts, and **Harness Engineering** (self-closed-loop execution) for autonomous, iterative task execution — spanning the entire lifecycle from coding and debugging to testing and deployment. AgentOrbit is part of the ASDM ecosystem, serving as the AI Agent orchestration and management layer. Learn more at [asdm.ai](https://asdm.ai).

> ⚠️ **Work in Progress**: This project is under rapid iteration. The latest code is on the `feat/leixu/0406-config-deploy` branch, which may be ahead of `main`.

## Features

### Instance Management
- **Docker & Kubernetes** — Deploy Agent instances as Docker containers on the host machine, or as Pods in a K8s cluster. Both modes can coexist.
- **Full Lifecycle** — Create, start, stop, delete instances with real-time status tracking and resource monitoring (CPU / memory).
- **Log Viewer** — Tail container logs from the web UI with error/warning highlighting and auto-refresh.
- **Instance Switcher** — Seamlessly switch between running instances in the chat interface; WebSocket connections are managed automatically.

### Real-time AI Chat
- **WebSocket Streaming** — Low-latency, token-by-token AI responses via WebSocket with connection status indicator.
- **Session Management** — Multiple independent conversation sessions per instance, with history persistence.
- **Tool Call Visualization** — View tool invocations, parameters, results, and execution time inline in the chat.
- **File Attachments** — Upload images, PDFs, and documents (up to 10 MB each) to provide context.
- **Markdown Rendering** — Full GFM support with syntax-highlighted code blocks.
- **Embedding Mode** — Embed the chat interface into external applications via `?embedding=true`.

### Configuration & Settings
- **Model Providers** — Add, edit, and set default LLM providers (Moonshot, OpenAI, Anthropic, etc.) with API key masking.
- **Image Configs** — Define container runtime parameters (port, CPU, memory, health checks, environment variables) per image.
- **Infrastructure** — Built-in local Docker host; add Kubernetes clusters via kubeconfig with connection testing.
- **Template Environment Variables** — Inject Gateway authentication and feature flags into instances at creation time.

### Operations
- **One-command Deployment** — `deploy.sh` for Docker Compose production deployment with version pinning, custom ports, sub-paths, and more.
- **Data Persistence** — Named volumes or bind mounts for configuration, instance data, and uploads.
- **Health Checks** — Docker-native health checks for both Web and Server containers.
- **ACR Integration** — Private image registry authentication for commercial users.

## Architecture

```
Browser → Nginx (Web :5183) → Express (Server :3001) → Docker Engine / K8s API
                                                        ↕
                                              OpenClaw Agent Containers / Pods
```

| Component | Tech Stack |
|-----------|------------|
| **Web** | React 18, Vite 5, Tailwind CSS 4, Zustand, TanStack Query |
| **Server** | Express.js, TypeScript, WebSocket (`ws`), Dockerode, `@kubernetes/client-node` |
| **Agent Runtime** | OpenClaw (standalone Node.js Gateway image) |
| **Deployment** | Docker Compose (2 containers: Web + Server) |

### Project Structure

```
asdm-agentorbit/
├── web/                    # React frontend
│   └── src/
│       ├── components/     # chat, instance, settings, layout, ui
│       ├── hooks/          # useChat, useInstance, useWebSocketStatus
│       ├── pages/          # ChatPage, InstanceManagerPage, SettingsPage
│       ├── services/       # apiClient, chatService, wsClient
│       ├── stores/         # Zustand stores (chat, instance, settings)
│       └── types/          # TypeScript type definitions
├── server/                 # Express backend
│   └── src/
│       ├── routes/         # instances, infrastructures, models, chat, auth, upload, health
│       ├── services/       # docker-manager, k8s-manager, instance-manager, agent-runner, openclaw-ws
│       ├── middleware/     # auth, instance-proxy
│       ├── types/          # TypeScript type definitions
│       └── utils/          # logger
├── docs/                   # Documentation (Chinese)
│   └── handbook/           # User guide, admin guide, config reference
├── deploy.sh               # Production deployment script (Docker Compose)
├── dev-setup.sh            # Development setup script (source code)
├── configure-acr.sh        # ACR private registry configuration
├── docker-compose.yml      # Production Docker Compose config
└── LICENSE                 # AGPL-3.0 + Commercial dual license
```

## Quick Start

### Production Deployment (Recommended)

```bash
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit
bash deploy.sh
```

Access the web UI at `http://<server-ip>:5183`.

<details>
<summary>Common deploy.sh options</summary>

| Option | Default | Description |
|--------|---------|-------------|
| `--mode` | `full` | `build` (images only) / `start` (use pre-built) / `full` (build + start) |
| `--version` | `main` | Git tag or branch |
| `--port` | `5183` | Web service port |
| `--base-path` | `/` | Deployment sub-path |
| `--data-dir` | — | Host data directory (for bind mount, use with `--use-bind-mount`) |
| `--no-docker` | — | Disable Docker Socket mount (K8s-only mode) |
| `--non-interactive` | — | Non-interactive mode for CI/CD |
| `--uninstall` | — | Remove containers and optionally data |

</details>

### Development Setup

```bash
git clone https://github.com/asdm-ai/asdm-agentorbit.git
cd asdm-agentorbit

# Install dependencies
pnpm install

# Start both frontend and backend with hot reload
pnpm dev
```

> **Note**: Development mode is for testing only. Use `deploy.sh` for production.

### First-time Configuration

After deployment, complete these steps to get started:

1. Open `http://<server-ip>:5183` in your browser
2. Navigate to **Settings → Model Config**
3. Add a model provider (e.g., Moonshot, OpenAI) with your API key
4. Set it as the default provider
5. Go to **Instances** and create your first Agent instance
6. Switch to **Chat**, select your running instance, and start a conversation

## Requirements

### Production (Docker Compose)

| Requirement | Minimum |
|------------|---------|
| CPU | 4 cores |
| RAM | 16 GB |
| Disk | 20 GB free |
| Docker Engine | >= 24.0 |
| Docker Compose | >= 2.20 |

### Development (Source Code)

| Requirement | Minimum |
|------------|---------|
| Node.js | >= 18.0 |
| pnpm | >= 8.0 |
| Git | >= 2.30 |

## Scripts

```bash
# Development
pnpm dev              # Start both web and server with hot reload
pnpm dev:web          # Start frontend only
pnpm dev:server       # Start backend only

# Build
pnpm build            # Build both packages

# Code Quality
pnpm typecheck        # TypeScript type checking
pnpm lint             # ESLint
pnpm lint:fix         # ESLint with auto-fix
pnpm format           # Prettier format
pnpm clean            # Remove build artifacts
```

## Documentation

Full documentation is available in `docs/handbook/`:

| Document | Audience | Content |
|----------|----------|---------|
| [User Guide](./docs/handbook/user-guide.md) | End users | Instance management, chat, sessions, model config, settings |
| [Config Reference](./docs/handbook/config-reference.md) | All users | Environment variables, data models, API endpoints, priority rules |
| [Admin Guide](./docs/handbook/admin-guide.md) | Administrators | Deployment, architecture, operations, troubleshooting, security |

## License

This project uses a **dual license** model:

- **AGPL-3.0** — Open source license requiring source code disclosure for network services. See [LICENSE](./LICENSE).
- **ASDM Commercial License** — For organizations needing commercial usage rights without AGPL copyleft obligations, with official support and indemnification. See [LICENSE-COMMERCIAL](./LICENSE-COMMERCIAL).

You may choose either license at your discretion.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

## Contact

For questions, feedback, or commercial licensing inquiries: [Qiangliha@isoftstone.com](mailto:Qiangliha@isoftstone.com)

---

*Built by the [ASDM](https://asdm.ai) team*
