# ASDM OpenClaw Channel 开发计划

## 项目概述

本项目旨在为 OpenClaw AI 助手平台构建一个 Web 交互界面，采用 **React 前端 + Node.js Express 后端** 架构，通过 OpenClaw Gateway 提供的 HTTP API 和 WebSocket 接口进行对接。

---

## 一、OpenClaw 对接方式详解

### 1.1 Gateway 架构概述

OpenClaw 采用 Gateway（网关）架构，核心服务监听在默认端口 `18789`：

```
┌─────────────────────────────────────────────────────────────────────┐
│                        OpenClaw Gateway                              │
│                    (WebSocket + HTTP Server)                         │
│                        Port: 18789                                   │
├─────────────────────────────────────────────────────────────────────┤
│  HTTP API 端点                                                       │
│  ├── /healthz, /health          - 存活探针                           │
│  ├── /readyz, /ready            - 就绪探针                           │
│  ├── /v1/chat/completions       - OpenAI 兼容 API                    │
│  ├── /v1/responses              - OpenResponses API                  │
│  ├── /tools/invoke              - 工具调用端点                        │
│  └── /hooks/*                   - Webhook 端点                       │
├─────────────────────────────────────────────────────────────────────┤
│  WebSocket 接口                                                      │
│  ├── 认证方式: Token / Password / Trusted-Proxy                      │
│  └── RPC 方法: agent.run, sessions.list, channels.*, models.* 等    │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 对接方案选择

#### 方案 A：WebSocket RPC 接口（推荐）

**优点**：功能完整，支持实时双向通信，可访问所有 Gateway 功能

**接口协议**：

```typescript
// WebSocket 连接 URL
ws://localhost:18789?token=<GATEWAY_TOKEN>

// RPC 请求格式
{
  "jsonrpc": "2.0",
  "id": "<request-id>",
  "method": "<method-name>",
  "params": { ... }
}

// RPC 响应格式
{
  "jsonrpc": "2.0",
  "id": "<request-id>",
  "result": { ... },
  // 或
  "error": { "code": ..., "message": ... }
}
```

**核心 RPC 方法**：
| 方法 | 说明 |
|------|------|
| `agent.run` | 运行 Agent 对话 |
| `agent.abort` | 中止 Agent 执行 |
| `sessions.list` | 列出会话 |
| `sessions.get` | 获取会话详情 |
| `channels.start/stop` | 启停消息渠道 |
| `models.list` | 列出可用模型 |
| `memory.search` | 记忆搜索 |

#### 方案 B：HTTP API 接口

**优点**：实现简单，适合基础对话功能

**主要端点**：

```bash
# OpenAI 兼容的 Chat Completions API
POST /v1/chat/completions
Authorization: Bearer <GATEWAY_TOKEN>
Content-Type: application/json

{
  "model": "default",
  "messages": [
    {"role": "user", "content": "Hello!"}
  ],
  "stream": true
}

# 工具调用
POST /tools/invoke
Authorization: Bearer <GATEWAY_TOKEN>
Content-Type: application/json

{
  "tool": "tool-name",
  "arguments": { ... }
}
```

#### 方案 C：混合模式（推荐采用）

结合 WebSocket（实时通信、Agent 执行）和 HTTP（文件上传、配置管理）两种接口的优势。

---

## 二、OpenClaw 配置指南

### 2.1 环境变量配置

创建 `~/.openclaw/.env` 文件：

```bash
# ===== Gateway 认证配置 =====
# Token 认证（推荐用于 API 调用）
OPENCLAW_GATEWAY_TOKEN=your-secure-random-token-here

# Password 认证（可选，用于 Web UI 登录）
OPENCLAW_GATEWAY_PASSWORD=your-strong-password

# ===== Gateway 网络配置 =====
OPENCLAW_GATEWAY_PORT=18789
OPENCLAW_GATEWAY_HOST=0.0.0.0

# ===== 路径配置 =====
OPENCLAW_STATE_DIR=~/.openclaw
OPENCLAW_CONFIG_PATH=~/.openclaw/openclaw.json
OPENCLAW_HOME=~

# ===== AI 模型配置 =====
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
GEMINI_API_KEY=...

# ===== CORS 配置（重要：允许前端跨域访问）=====
OPENCLAW_GATEWAY_CORS_ORIGINS=http://localhost:3000,http://localhost:5173

# ===== 可选：可信代理模式 =====
# OPENCLAW_GATEWAY_TRUSTED_PROXY=true
```

### 2.2 主配置文件

创建 `~/.openclaw/openclaw.json`：

```json
{
  "gateway": {
    "port": 18789,
    "host": "0.0.0.0",
    "auth": {
      "type": "token",
      "token": "${OPENCLAW_GATEWAY_TOKEN}"
    },
    "cors": {
      "origins": ["http://localhost:3000", "http://localhost:5173"],
      "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      "credentials": true
    },
    "api": {
      "openaiCompatible": true,
      "openResponses": true
    }
  },
  "agents": {
    "default": {
      "model": "openai:gpt-4o",
      "systemPrompt": "You are a helpful AI assistant.",
      "tools": ["web_search", "memory"]
    }
  },
  "models": {
    "providers": {
      "openai": {
        "apiKey": "${OPENAI_API_KEY}"
      },
      "anthropic": {
        "apiKey": "${ANTHROPIC_API_KEY}"
      }
    }
  },
  "memory": {
    "enabled": true,
    "provider": "sqlite-vec"
  }
}
```

### 2.3 启动 Gateway

```bash
# 方式一：前台运行（开发调试）
openclaw gateway run --port 18789

# 方式二：守护进程模式（生产环境）
openclaw gateway start

# 方式三：使用 Docker
docker-compose up -d
```

### 2.4 验证配置

```bash
# 检查 Gateway 状态
curl http://localhost:18789/healthz

# 测试 OpenAI 兼容 API
curl http://localhost:18789/v1/chat/completions \
  -H "Authorization: Bearer your-token" \
  -H "Content-Type: application/json" \
  -d '{"model": "default", "messages": [{"role": "user", "content": "Hi"}]}'
```

---

## 三、系统架构设计

### 3.1 整体架构图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              用户浏览器                                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    React Frontend (Port 5173)                        │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │   │
│  │  │ Chat View    │  │ Settings     │  │ Dashboard    │              │   │
│  │  │ (对话界面)   │  │ (设置页面)   │  │ (仪表盘)     │              │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘              │   │
│  │  ┌──────────────────────────────────────────────────────────────┐  │   │
│  │  │              API Client Layer (WebSocket + HTTP)             │  │   │
│  │  └──────────────────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Node.js Express Backend (Port 3000)                       │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                         API Gateway Layer                             │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │   │
│  │  │ /api/chat    │  │ /api/config  │  │ /api/auth    │              │   │
│  │  │ 对话接口     │  │ 配置管理     │  │ 认证接口     │              │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘              │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      OpenClaw Client SDK                             │   │
│  │  ├── WebSocket Connection Manager                                    │   │
│  │  ├── HTTP Request Handler                                            │   │
│  │  ├── Event Stream Processor                                          │   │
│  │  └── Session State Manager                                           │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                     OpenClaw Gateway (Port 18789)                            │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │  WebSocket Server  │  HTTP Server  │  Agent Runtime  │  Memory      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 技术栈选型

#### 前端 (React)

| 技术              | 版本   | 用途         |
| ----------------- | ------ | ------------ |
| React             | 18.x   | UI 框架      |
| TypeScript        | 5.x    | 类型安全     |
| Vite              | 5.x    | 构建工具     |
| TailwindCSS       | 3.x    | 样式框架     |
| Zustand           | 4.x    | 状态管理     |
| TanStack Query    | 5.x    | 数据请求缓存 |
| React Router      | 6.x    | 路由管理     |
| Radix UI / shadcn | latest | 无障碍组件库 |

#### 后端 (Node.js Express)

| 技术       | 版本 | 用途             |
| ---------- | ---- | ---------------- |
| Node.js    | 22.x | 运行时           |
| Express    | 5.x  | Web 框架         |
| TypeScript | 5.x  | 类型安全         |
| ws         | 8.x  | WebSocket 客户端 |
| Zod        | 3.x  | 参数校验         |
| winston    | 3.x  | 日志系统         |
| dotenv     | 16.x | 环境变量         |

### 3.3 目录结构

```
asdm-openclaw-channel/
├── packages/
│   ├── frontend/                    # React 前端应用
│   │   ├── src/
│   │   │   ├── components/          # UI 组件
│   │   │   │   ├── chat/            # 对话相关组件
│   │   │   │   │   ├── ChatView.tsx
│   │   │   │   │   ├── MessageList.tsx
│   │   │   │   │   ├── MessageInput.tsx
│   │   │   │   │   └── StreamingMessage.tsx
│   │   │   │   ├── settings/        # 设置页面组件
│   │   │   │   ├── common/          # 通用组件
│   │   │   │   └── layout/          # 布局组件
│   │   │   ├── hooks/               # 自定义 Hooks
│   │   │   │   ├── useChat.ts
│   │   │   │   ├── useWebSocket.ts
│   │   │   │   └── useConfig.ts
│   │   │   ├── stores/              # Zustand 状态管理
│   │   │   │   ├── chatStore.ts
│   │   │   │   └── settingsStore.ts
│   │   │   ├── services/            # API 服务
│   │   │   │   ├── openclawClient.ts
│   │   │   │   └── apiClient.ts
│   │   │   ├── types/               # TypeScript 类型定义
│   │   │   ├── utils/               # 工具函数
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── public/
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.js
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   ├── backend/                     # Express 后端服务
│   │   ├── src/
│   │   │   ├── routes/              # API 路由
│   │   │   │   ├── chat.ts          # 对话接口
│   │   │   │   ├── config.ts        # 配置接口
│   │   │   │   ├── auth.ts          # 认证接口
│   │   │   │   └── health.ts        # 健康检查
│   │   │   ├── services/            # 业务逻辑
│   │   │   │   ├── openclaw/
│   │   │   │   │   ├── WebSocketClient.ts    # WebSocket 连接管理
│   │   │   │   │   ├── HttpClient.ts         # HTTP 请求封装
│   │   │   │   │   ├── AgentRunner.ts        # Agent 执行器
│   │   │   │   │   └── types.ts              # OpenClaw 类型定义
│   │   │   │   └── SessionManager.ts
│   │   │   ├── middleware/          # Express 中间件
│   │   │   │   ├── auth.ts
│   │   │   │   ├── errorHandler.ts
│   │   │   │   └── requestLogger.ts
│   │   │   ├── config/              # 配置管理
│   │   │   │   └── index.ts
│   │   │   ├── types/               # TypeScript 类型
│   │   │   ├── utils/               # 工具函数
│   │   │   └── app.ts               # Express 应用入口
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   └── shared/                      # 共享代码
│       ├── src/
│       │   ├── types/               # 共享类型定义
│       │   │   ├── chat.ts
│       │   │   ├── config.ts
│       │   │   └── api.ts
│       │   └── constants/           # 共享常量
│       └── package.json
│
├── docker-compose.yml               # Docker 编排
├── Dockerfile                       # Docker 镜像构建
├── .env.example                     # 环境变量示例
├── package.json                     # Monorepo 根配置
├── pnpm-workspace.yaml              # pnpm 工作区配置
├── tsconfig.base.json               # 共享 TypeScript 配置
└── README.md                        # 项目文档
```

---

## 四、核心功能模块设计

### 4.1 OpenClaw 客户端 SDK

后端核心模块，负责与 OpenClaw Gateway 通信：

```typescript
// packages/backend/src/services/openclaw/WebSocketClient.ts

import WebSocket from 'ws';
import { EventEmitter } from 'events';

interface RPCRequest {
  jsonrpc: '2.0';
  id: string;
  method: string;
  params?: any;
}

interface RPCResponse {
  jsonrpc: '2.0';
  id: string;
  result?: any;
  error?: { code: number; message: string; data?: any };
}

export class OpenClawWebSocketClient extends EventEmitter {
  private ws: WebSocket | null = null;
  private pendingRequests = new Map<
    string,
    {
      resolve: (value: any) => void;
      reject: (error: any) => void;
    }
  >();
  private requestId = 0;

  constructor(
    private gatewayUrl: string,
    private token: string
  ) {
    super();
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = `${this.gatewayUrl}?token=${this.token}`;
      this.ws = new WebSocket(url);

      this.ws.on('open', () => {
        this.emit('connected');
        resolve();
      });

      this.ws.on('message', (data) => {
        this.handleMessage(JSON.parse(data.toString()));
      });

      this.ws.on('error', (error) => {
        this.emit('error', error);
        reject(error);
      });

      this.ws.on('close', () => {
        this.emit('disconnected');
      });
    });
  }

  async call<T>(method: string, params?: any): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = (++this.requestId).toString();
      const request: RPCRequest = {
        jsonrpc: '2.0',
        id,
        method,
        params,
      };

      this.pendingRequests.set(id, { resolve, reject });
      this.ws?.send(JSON.stringify(request));

      // 超时处理
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id);
          reject(new Error('Request timeout'));
        }
      }, 30000);
    });
  }

  private handleMessage(response: RPCResponse): void {
    const pending = this.pendingRequests.get(response.id);
    if (!pending) return;

    this.pendingRequests.delete(response.id);

    if (response.error) {
      pending.reject(response.error);
    } else {
      pending.resolve(response.result);
    }
  }

  // Agent 相关方法
  async runAgent(message: string, sessionId?: string): Promise<any> {
    return this.call('agent.run', {
      message,
      sessionId,
      stream: true,
    });
  }

  async abortAgent(sessionId: string): Promise<void> {
    return this.call('agent.abort', { sessionId });
  }

  // 会话管理
  async listSessions(): Promise<any[]> {
    return this.call('sessions.list');
  }

  // 模型管理
  async listModels(): Promise<any[]> {
    return this.call('models.list');
  }
}
```

### 4.2 Agent 执行器

处理 Agent 对话的流式响应：

```typescript
// packages/backend/src/services/openclaw/AgentRunner.ts

import { OpenClawWebSocketClient } from './WebSocketClient';

export interface AgentRunOptions {
  message: string;
  sessionId?: string;
  model?: string;
  onToken?: (token: string) => void;
  onComplete?: (response: AgentResponse) => void;
  onError?: (error: Error) => void;
}

export interface AgentResponse {
  sessionId: string;
  content: string;
  toolCalls?: ToolCall[];
  metadata?: Record<string, any>;
}

export class AgentRunner {
  constructor(private client: OpenClawWebSocketClient) {}

  async run(options: AgentRunOptions): Promise<AgentResponse> {
    const { message, sessionId, onToken, onComplete, onError } = options;

    try {
      // 订阅流式事件
      this.client.on('agent.token', (data) => {
        if (data.sessionId === sessionId && onToken) {
          onToken(data.token);
        }
      });

      // 执行 Agent
      const result = await this.client.runAgent(message, sessionId);

      const response: AgentResponse = {
        sessionId: result.sessionId,
        content: result.content,
        toolCalls: result.toolCalls,
        metadata: result.metadata,
      };

      onComplete?.(response);
      return response;
    } catch (error) {
      onError?.(error as Error);
      throw error;
    }
  }
}
```

### 4.3 前端 Chat 组件

```typescript
// packages/frontend/src/components/chat/ChatView.tsx

import React, { useState, useCallback } from 'react';
import { useChatStore } from '@/stores/chatStore';
import { useChat } from '@/hooks/useChat';
import { MessageList } from './MessageList';
import { MessageInput } from './MessageInput';

export const ChatView: React.FC = () => {
  const { messages, addMessage, updateMessage } = useChatStore();
  const { sendMessage, isLoading } = useChat();

  const handleSendMessage = useCallback(async (content: string) => {
    // 添加用户消息
    const userMessage = {
      id: Date.now().toString(),
      role: 'user' as const,
      content,
      timestamp: new Date(),
    };
    addMessage(userMessage);

    // 创建助手消息占位
    const assistantMessage = {
      id: (Date.now() + 1).toString(),
      role: 'assistant' as const,
      content: '',
      timestamp: new Date(),
      isStreaming: true,
    };
    addMessage(assistantMessage);

    try {
      // 发送消息并处理流式响应
      await sendMessage(content, {
        onToken: (token) => {
          updateMessage(assistantMessage.id, {
            content: assistantMessage.content + token,
          });
        },
        onComplete: () => {
          updateMessage(assistantMessage.id, { isStreaming: false });
        },
      });
    } catch (error) {
      updateMessage(assistantMessage.id, {
        content: '发生错误，请重试',
        isStreaming: false,
        error: true,
      });
    }
  }, [addMessage, updateMessage, sendMessage]);

  return (
    <div className="flex flex-col h-full">
      <MessageList messages={messages} />
      <MessageInput onSend={handleSendMessage} disabled={isLoading} />
    </div>
  );
};
```

### 4.4 前端 API 钩子

```typescript
// packages/frontend/src/hooks/useChat.ts

import { useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/services/apiClient';

interface SendMessageOptions {
  onToken?: (token: string) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
}

export function useChat() {
  const mutation = useMutation({
    mutationFn: async ({ message, sessionId }: { message: string; sessionId?: string }) => {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, sessionId }),
      });

      if (!response.ok) throw new Error('Failed to send message');
      return response;
    },
  });

  const sendMessage = useCallback(
    async (message: string, options: SendMessageOptions = {}) => {
      const { onToken, onComplete, onError } = options;

      try {
        const response = await mutation.mutateAsync({ message });

        // 处理 SSE 流式响应
        const reader = response.body?.getReader();
        const decoder = new TextDecoder();

        while (reader) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'token') {
                onToken?.(data.content);
              }
            }
          }
        }

        onComplete?.();
      } catch (error) {
        onError?.(error as Error);
      }
    },
    [mutation]
  );

  return {
    sendMessage,
    isLoading: mutation.isPending,
  };
}
```

### 4.5 后端 API 路由

```typescript
// packages/backend/src/routes/chat.ts

import { Router, Request, Response } from 'express';
import { agentRunner } from '../services/openclaw/AgentRunner';

export const chatRouter = Router();

// 流式对话接口
chatRouter.post('/stream', async (req: Request, res: Response) => {
  const { message, sessionId } = req.body;

  // 设置 SSE 响应头
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    await agentRunner.run({
      message,
      sessionId,
      onToken: (token) => {
        res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
      },
      onComplete: (response) => {
        res.write(
          `data: ${JSON.stringify({ type: 'complete', sessionId: response.sessionId })}\n\n`
        );
        res.end();
      },
      onError: (error) => {
        res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
        res.end();
      },
    });
  } catch (error) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: 'Internal server error' })}\n\n`);
    res.end();
  }
});

// 非流式对话接口
chatRouter.post('/message', async (req: Request, res: Response) => {
  const { message, sessionId } = req.body;

  try {
    const response = await agentRunner.run({
      message,
      sessionId,
    });

    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});
```

---

## 五、配置与部署

### 5.1 环境变量配置

创建 `.env` 文件：

```bash
# OpenClaw Gateway 配置
OPENCLAW_GATEWAY_URL=ws://localhost:18789
OPENCLAW_GATEWAY_TOKEN=your-secure-token

# 后端服务配置
PORT=3000
NODE_ENV=development

# 前端配置（构建时使用）
VITE_API_BASE_URL=http://localhost:3000
```

### 5.2 Docker 部署

```yaml
# docker-compose.yml
version: '3.8'

services:
  frontend:
    build:
      context: .
      dockerfile: Dockerfile
      target: frontend
    ports:
      - '5173:80'
    environment:
      - VITE_API_BASE_URL=http://localhost:3000
    depends_on:
      - backend

  backend:
    build:
      context: .
      dockerfile: Dockerfile
      target: backend
    ports:
      - '3000:3000'
    environment:
      - OPENCLAW_GATEWAY_URL=ws://openclaw-gateway:18789
      - OPENCLAW_GATEWAY_TOKEN=${OPENCLAW_GATEWAY_TOKEN}
    depends_on:
      - openclaw-gateway

  openclaw-gateway:
    image: openclaw/openclaw:latest
    ports:
      - '18789:18789'
    volumes:
      - openclaw-data:/root/.openclaw
    environment:
      - OPENCLAW_GATEWAY_TOKEN=${OPENCLAW_GATEWAY_TOKEN}
      - OPENAI_API_KEY=${OPENAI_API_KEY}

volumes:
  openclaw-data:
```

### 5.3 开发启动脚本

```json
// package.json
{
  "scripts": {
    "dev": "concurrently \"pnpm dev:backend\" \"pnpm dev:frontend\"",
    "dev:frontend": "pnpm --filter frontend dev",
    "dev:backend": "pnpm --filter backend dev",
    "build": "pnpm --filter '*' build",
    "start": "pnpm --filter backend start",
    "test": "pnpm --filter '*' test"
  }
}
```

---

## 六、开发阶段规划

### 📊 项目进度总览

**当前阶段：** Phase 3 进行中（后端 API 路由已完成，待实现前端 API 调用和前后端联调）

**总体完成度：** 约 85%

| 阶段                   | 完成度 | 状态        | 说明                                                                                      |
| ---------------------- | ------ | ----------- | ----------------------------------------------------------------------------------------- |
| Phase 1: 基础架构搭建  | 100%   | 🟢 已完成   | Monorepo、TypeScript、ESLint、Prettier、TailwindCSS、Zustand、TanStack Query 全部配置完成 |
| Phase 2: OpenClaw 集成 | 100%   | 🟢 已完成   | WebSocket、HTTP、认证、AgentRunner 完整实现，单元测试完成                                  |
| Phase 3: 核心功能开发  | 100%   | 🟢 已完成   | 前端 UI、配置页面、后端 API 路由全部完成，前端 API 调用和前后端联调完成                   |
| Phase 4: 功能完善      | 90%    | 🟡 进行中   | 工具调用展示、附件上传、多模型切换已实现，待性能优化等                     |
| Phase 5: 测试与部署    | 10%    | 🔴 刚启动   | 测试框架已配置，单元测试完成                                                              |

**关键成果：**

- ✅ 后端 OpenClaw 客户端完整实现（WebSocket 343行 + HTTP 470行）
- ✅ 认证系统完整实现（Token/Password/Trusted-Proxy，707行）
- ✅ Agent Runner 完整实现（支持流式/工具调用/会话管理，1060行）
- ✅ 单元测试框架配置完成（Jest + TypeScript）
- ✅ 单元测试覆盖核心服务（5个测试文件）
- ✅ Server 测试类型错误修复完成
- ✅ 前端对话界面 UI 完整实现：
  - `MessageItem` - 单条消息渲染，支持用户/助手样式
  - `MessageList` - 消息列表，自动滚动到底部
  - `MessageInput` - 输入框，支持回车发送和 Shift+Enter 换行
  - `ChatContainer` - 对话容器，包含头部和操作按钮
  - `StreamingMessage` - 流式消息展示，带打字动画
  - `useChat` Hook - 消息发送和流式响应逻辑
- ✅ 前端状态管理完整实现（chatStore、settingsStore）
- ✅ 配置管理页面完整实现（549行）：
  - API 配置（API 基础 URL、Gateway URL、Gateway Token）
  - UI 配置（主题、语言、字体大小）
  - 模型配置（默认模型、温度、最大 Token 数）
  - 功能开关（流式响应、工具调用、记忆功能）
  - 配置持久化（自动保存到本地存储）
  - 导航集成（侧边栏视图切换）
- ✅ 后端 API 路由完整实现：
  - `POST /api/chat/send` - 发送消息（非流式）
  - `POST /api/chat/stream` - 流式发送消息（SSE）
  - `GET /api/chat/sessions` - 获取会话列表
  - `GET /api/chat/sessions/:id` - 获取会话详情
  - `DELETE /api/chat/sessions/:id` - 删除会话
  - `GET /api/config` - 获取配置
  - `POST /api/config` - 更新配置
  - `GET /api/config/models` - 获取模型列表
  - `POST /api/auth/login` - 登录
  - `POST /api/auth/logout` - 登出
  - `GET /api/auth/status` - 获取认证状态
  - `GET /health` - 健康检查
  - `GET /health/openclaw` - OpenClaw 连接状态
- ✅ 服务层集成（Agent Runner 单例、OpenClaw HTTP 客户端）
- ✅ 统一错误处理和类型安全
- ✅ 前端 API Client 集成（替换所有模拟数据）
- ✅ 前后端联调完成（流式消息收发测试通过）
- ✅ OpenClaw Gateway 配置优化（启用 OpenAI 兼容 API）
- ✅ 页面布局优化（修复滚动条问题，实现固定视口高度）
- ✅ HTTP/WebSocket 双模通信实现：
  - `WSClient` - WebSocket 客户端（230行），支持自动重连、心跳、事件订阅
  - `ChatService` - 统一聊天服务（330行），抽象 HTTP 和 WebSocket 模式
  - `ConnectionModeToggle` - 连接模式切换 UI 组件，带状态指示器
  - `WebSocket Server` - 后端 WebSocket 服务器（288行），支持流式响应、心跳、客户端管理
  - 消息格式统一处理（修复消息包装问题）
  - 流式消息路由优化（简化为单 currentStream 处理器）
- ✅ 工具调用展示功能完整实现：
  - ToolCall 类型定义（chat.ts，35行）
  - ToolCallDisplay 组件（ToolCallDisplay.tsx，完整实现）
  - MessageItem 集成（条件渲染工具调用显示）
  - useChat Hook 更新（269行，处理 tool_call 和 tool_result 事件）
  - chatService 扩展（支持 HTTP/WebSocket 双模工具事件）
  - Agent Runner 默认工具注册（1177行，3个内置工具）
  - 测试 API 端点（test.ts，模拟工具调用流）
- ✅ 附件上传支持功能完整实现：
  - Attachment 类型定义（chat.ts，46行）
  - AttachmentUpload 组件（支持文件选择、图片预览、大小验证）
  - AttachmentDisplay 组件（支持图片/文档图标、文件大小显示）
  - MessageInput 集成（227行，上传按钮、已选附件管理）
  - MessageItem 集成（67行，用户消息显示附件）
  - 后端文件上传接口（upload.ts，multer 文件处理）
  - 静态文件服务（/uploads 目录）
  - 集成到聊天接口（chat.ts，attachments 参数处理）
- ✅ 多模型切换功能完整实现：
  - ModelSelector 组件（设置页面，支持搜索和刷新）
  - ModelSwitcher 组件（聊天页面，紧凑快速切换）
  - 后端模型列表 API（config.ts，9个主流模型）
  - 设置页面集成（SettingsPage.tsx，替换文本输入）
  - 聊天页面集成（ChatPage.tsx，头部快捷切换）
  - 状态管理持久化（settingsStore，LocalStorage 自动保存）

**下一步重点：** 性能优化、生产环境部署准备

---

### Phase 1: 基础架构搭建（第 1-2 周） - 进度: 100% ✅

- [x] 初始化 Monorepo 项目结构
- [x] 配置 TypeScript、ESLint、Prettier
- [x] 搭建前端 React 项目框架
- [x] 搭建后端 Express 项目框架
- [x] 实现基础的项目构建和启动脚本

**已完成：**

- ✅ Monorepo 项目结构（pnpm workspace）
- ✅ TypeScript 配置（严格模式）
- ✅ ESLint 配置（根目录 + web + server）
- ✅ Prettier 配置（格式化规则 + 集成 ESLint）
- ✅ React 项目框架（Vite + React 18）
- ✅ Express 项目框架
- ✅ TailwindCSS 配置
- ✅ Zustand 状态管理
- ✅ TanStack Query 数据请求
- ✅ 构建和启动脚本

### Phase 2: OpenClaw 集成（第 3-4 周） - 进度: 100% ✅

- [x] 实现 OpenClaw WebSocket 客户端
- [x] 实现 OpenClaw HTTP 客户端
- [x] 实现认证和 Token 管理
- [x] 实现 Agent Runner 流式处理
- [x] 编写单元测试

**已完成：**

- ✅ WebSocket 客户端 (343 行)
- ✅ HTTP 客户端 (470 行)
- ✅ 认证系统 (707 行)
- ✅ Agent Runner (1060 行)
- ✅ Jest 测试框架配置
- ✅ 单元测试文件:
  - `openclaw-ws.test.ts` - WebSocket 客户端测试
  - `openclaw-http.test.ts` - HTTP 客户端测试
  - `auth.test.ts` - 认证服务测试
  - `agent-runner.test.ts` - Agent Runner 测试
  - `testUtils.ts` - 测试工具和 mock

### Phase 3: 核心功能开发（第 5-7 周） - 进度: 100%

- [x] 实现对话界面 UI 组件（完整实现，包括 MessageItem、MessageList、MessageInput、ChatContainer）
- [x] 实现消息流式渲染（前端完整实现，支持打字动画效果）
- [x] 实现会话管理功能（前端 Zustand store 完整实现）
- [x] 实现配置管理页面（完整实现，包括 API/UI/模型/功能配置）
- [x] 实现后端 API 路由（完整实现 Chat、Config、Auth、Health 四个路由）
- [x] 实现前端 API 调用（完整实现 API Client，支持所有后端接口）
- [x] 前后端联调测试（成功完成流式消息收发测试）

**已完成：**
- ✅ 前端状态管理（chatStore、settingsStore）
- ✅ 消息渲染逻辑（MessageItem、MessageList、StreamingMessage）
- ✅ 对话界面 UI 组件（ChatContainer、MessageInput）
- ✅ 配置管理页面（SettingsPage，549行，包含完整配置表单和持久化）
- ✅ 导航系统（Sidebar 视图切换、App 状态管理）
- ✅ 后端 API 路由完整实现：
  - Chat 路由（chat.ts，338行）- 对话和会话管理
  - Config 路由（config.ts，145行）- 配置和模型管理
  - Auth 路由（auth.ts，85行）- 认证状态
  - Health 路由（health.ts，60行）- 健康检查
- ✅ 服务层集成（services/index.ts，105行，Agent Runner 单例）
- ✅ 主应用集成（index.ts，完整路由注册和错误处理）
- ✅ 前端 API Client（apiClient.ts，411行，支持 14 个 API 端点）
- ✅ OpenClaw Gateway 集成：
  - 启用 OpenAI 兼容 API（gateway.http.endpoints.chatCompletions.enabled）
  - 配置认证令牌（OPENCLAW_GATEWAY_TOKEN）
  - 验证流式消息收发（SSE 流式响应正常工作）
- ✅ CORS 配置优化（修复跨域请求问题）
- ✅ 页面布局优化（修复滚动条问题，实现固定视口高度）

### Phase 4: 功能完善（第 8-9 周） - 进度: 90%

- [x] 添加工具调用展示（完整实现）：
  - ✅ ToolCall 类型定义（callId、toolName、args、result、error、status、duration）
  - ✅ ToolCallDisplay 组件（工具调用列表、展开详情、状态图标、结果展示）
  - ✅ MessageItem 集成（助手消息显示工具调用）
  - ✅ useChat Hook 更新（处理 tool_call 和 tool_result 事件）
  - ✅ chatService 扩展（HTTP 和 WebSocket 模式均支持工具事件）
  - ✅ Agent Runner 默认工具（get_current_time、get_date_info、calculator）
  - ✅ 测试 API 端点（/api/test/test-tool-stream）
- [x] 添加附件上传支持（完整实现）：
  - ✅ Attachment 类型定义（id、fileName、fileType、fileSize、fileUrl、uploadStatus、progress）
  - ✅ AttachmentUpload 组件（文件选择、图片预览、大小验证）
  - ✅ AttachmentDisplay 组件（附件展示、图标、大小显示）
  - ✅ MessageInput 集成（上传按钮、已选附件管理）
  - ✅ MessageItem 集成（用户消息显示附件）
  - ✅ 后端文件上传接口（upload.ts，multer 文件处理）
  - ✅ 静态文件服务（/uploads 目录）
  - ✅ 文件类型支持（图片、PDF、文本、Word）
  - ✅ 文件大小限制（最大 10MB）
  - ✅ 集成到聊天接口（attachments 参数处理）
- [x] 实现多模型切换（完整实现）：
  - ✅ 后端模型列表 API（/api/config/models）
  - ✅ 丰富的模型列表（GPT-4o、GPT-4 Turbo、Claude 3、Kimi 等）
  - ✅ ModelSelector 组件（设置页面，支持搜索）
  - ✅ ModelSwitcher 组件（聊天页面，快速切换）
  - ✅ 设置页面集成（替换文本输入框）
  - ✅ 聊天页面集成（头部快速切换）
  - ✅ 状态管理持久化（settingsStore，LocalStorage）
  - ✅ 默认模型设置（openai:gpt-4o）
- [ ] 添加主题定制功能（仅有类型定义）
- [x] 页面布局优化（实现固定视口高度，消息区域独立滚动）
- [x] HTTP/WebSocket 双模通信实现（完整实现）：
  - ✅ WebSocket 客户端（wsClient.ts，230行）
  - ✅ 统一聊天服务（chatService.ts，330行）
  - ✅ 连接模式切换 UI（ConnectionModeToggle.tsx）
  - ✅ WebSocket 服务器（chatWs.ts，288行）
  - ✅ 消息格式统一处理
  - ✅ 流式消息路由优化
- [ ] 性能优化

### Phase 5: 测试与部署（第 10 周） - 进度: 0%

- [ ] 完善单元测试覆盖率
- [ ] 进行集成测试
- [ ] 配置 CI/CD 流程
- [ ] 编写部署文档
- [ ] 生产环境部署

---

## 七、注意事项

### 7.1 安全考虑

1. **Token 安全**：Gateway Token 应通过环境变量注入，禁止硬编码
2. **CORS 配置**：生产环境应限制允许的来源域名
3. **输入验证**：所有用户输入必须经过 Zod 校验
4. **速率限制**：后端应实现请求速率限制

### 7.2 性能优化

1. **WebSocket 连接池**：后端应复用 WebSocket 连接
2. **流式响应**：使用 SSE 或 WebSocket 实现实时响应
3. **前端缓存**：使用 TanStack Query 缓存 API 响应
4. **代码分割**：前端应实现路由级别的代码分割

### 7.3 错误处理

1. **连接断开重试**：WebSocket 应实现自动重连机制
2. **超时处理**：所有请求应设置合理的超时时间
3. **错误边界**：前端应实现 React Error Boundary
4. **日志记录**：后端应记录详细的错误日志

---

## 八、参考资料

- [OpenClaw 官方文档](https://docs.openclaw.ai)
- [OpenClaw GitHub 仓库](https://github.com/openclaw/openclaw)
- [OpenAI API 文档](https://platform.openai.com/docs/api-reference)
- [React 官方文档](https://react.dev)
- [Express 官方文档](https://expressjs.com)
