import { Router } from 'express';
import { Server as HTTPServer } from 'http';
import { WebSocket as WSWebSocket } from 'ws';
import { getAgentRunner } from '../services/index.js';

const router: Router = Router();

// 动态导入 WebSocket Server 以避免类型问题
const { Server: WSServer } = require('ws');

// WebSocket 服务器实例
let wss: any | null = null;

// 客户端连接管理
const clients = new Map<WSWebSocket, { id: string; sessionId?: string }>();

// ==================== Types ====================

interface WSMessage {
  type: 'chat' | 'ping';
  data?: {
    message: string;
    sessionId?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    systemPrompt?: string;
  };
}

interface WSResponse {
  type: 'start' | 'token' | 'tool_call' | 'tool_result' | 'complete' | 'end' | 'error';
  sessionId?: string;
  content?: string;
  toolCall?: {
    callId: string;
    toolName: string;
    args: string;
  };
  result?: {
    callId: string;
    toolName: string;
    result: unknown;
  };
  data?: {
    messageId?: string;
    model?: string;
    toolCalls?: unknown[];
    usage?: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
    finishReason: string;
    duration: number;
  };
  error?: string;
}

// ==================== Helper Functions ====================

/**
 * 生成唯一客户端 ID
 */
function generateClientId(): string {
  return `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 发送消息到客户端
 */
function sendToClient(ws: WSWebSocket, response: WSResponse): void {
  if (ws.readyState === WSWebSocket.OPEN) {
    ws.send(JSON.stringify(response));
  }
}

/**
 * 广播消息到所有客户端（可选）
 */
// 保留此函数以备将来使用
// function broadcast(response: WSResponse, excludeWs?: WSWebSocket): void {
//   clients.forEach((_, ws) => {
//     if (ws !== excludeWs && ws.readyState === WSWebSocket.OPEN) {
//       sendToClient(ws, response);
//     }
//   });
// }

// ==================== WebSocket Server Setup ====================

/**
 * 初始化 WebSocket 服务器
 */
export function initializeWebSocket(server: HTTPServer): void {
  if (wss) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] Server already initialized`);
    return;
  }

  wss = new WSServer({ server, path: '/ws' });

  wss.on('connection', (ws: WSWebSocket, req) => {
    const clientId = generateClientId();
    const clientIp = req.socket.remoteAddress || 'unknown';
    clients.set(ws, { id: clientId });

    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] ${clientId} connected from ${clientIp} | Total: ${clients.size}`);

    // 发送欢迎消息
    sendToClient(ws, {
      type: 'start',
      content: 'Connected to ASDM OpenClaw Channel WebSocket',
    });

    // 处理消息
    ws.on('message', async (data: Buffer) => {
      try {
        const message: WSMessage = JSON.parse(data.toString());

        // 处理心跳
        if (message.type === 'ping') {
          sendToClient(ws, { type: 'complete', content: 'pong' });
          return;
        }

        // 处理聊天消息
        if (message.type === 'chat' && message.data) {
          const ts = new Date().toISOString();
          console.log(`[${ts}] [WS][${clientId}] Message: ${message.data.message?.substring(0, 100)} | Session: ${message.data.sessionId || 'new'}`);
          await handleChatMessage(ws, message.data);
        }
      } catch (error) {
        const ts = new Date().toISOString();
        console.error(`[${ts}] [WS][${clientId}] Error: ${error instanceof Error ? error.message : 'Unknown'}`);
        sendToClient(ws, {
          type: 'error',
          error: error instanceof Error ? error.message : 'Failed to process message',
        });
      }
    });

  // 处理错误
  ws.on('error', (error: Error) => {
    const ts = new Date().toISOString();
    console.error(`[${ts}] [WS][${clientId}] Connection error: ${error.message}`);
  });

    // 处理关闭
    ws.on('close', (code, reason) => {
      const ts = new Date().toISOString();
      console.log(`[${ts}] [WS] ${clientId} disconnected | Code: ${code} | Reason: ${reason.toString() || 'none'} | Remaining: ${clients.size - 1}`);
      clients.delete(ws);
    });
  });

  wss?.on('error', (error: Error) => {
    const ts = new Date().toISOString();
    console.error(`[${ts}] [WS] Server error: ${error.message}`);
  });

  wss?.on('listening', () => {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] Server started on /ws`);
  });

  const ts = new Date().toISOString();
  console.log(`[${ts}] [WS] Server initialized`);
}

/**
 * 处理聊天消息
 */
async function handleChatMessage(ws: WSWebSocket, data: WSMessage['data']): Promise<void> {
  const startTime = Date.now();
  const client = clients.get(ws);
  const clientId = client?.id || 'unknown';

  if (!data) {
    sendToClient(ws, { type: 'error', error: 'Invalid message data' });
    return;
  }

  const { message, sessionId, model, temperature, maxTokens, systemPrompt } = data;

  // 验证必填字段
  if (!message || typeof message !== 'string') {
    sendToClient(ws, { type: 'error', error: 'Message is required and must be a string' });
    return;
  }

  if (!client) {
    sendToClient(ws, { type: 'error', error: 'Client not found' });
    return;
  }

  try {
    const agentRunner = getAgentRunner();

    const modelDisplay = model === 'default' ? `${model} (default)` : model || 'default (default)';
    let ts = new Date().toISOString();
    console.log(`[${ts}] [WS][${clientId}] Processing | Model: ${modelDisplay} | Session: ${sessionId || 'new'}`);

    // 发送开始事件
    sendToClient(ws, { type: 'start', sessionId });

    let tokenCount = 0;
    let toolCallCount = 0;

    // 运行流式 Agent
    const result = await agentRunner.runStream(
      {
        message,
        sessionId,
        model,
        temperature,
        maxTokens: maxTokens,
        systemPrompt,
        stream: true,
        onToken: (token) => {
          tokenCount++;
          // 每 100 个 token 打印一次日志（避免日志过多）
          if (tokenCount % 100 === 0) {
            ts = new Date().toISOString();
            console.log(`[${ts}] [WS][${clientId}] Streaming tokens: ${tokenCount}`);
          }
          // 发送 token 事件
          sendToClient(ws, { type: 'token', content: token });
        },
        onToolCall: (toolCall, _context) => {
          toolCallCount++;
          ts = new Date().toISOString();
          console.log(`[${ts}] [WS][${clientId}] Tool: ${toolCall.function.name}(${toolCall.function.arguments.substring(0, 100)})`);
          // 发送工具调用事件
          sendToClient(ws, {
            type: 'tool_call',
            toolCall: {
              callId: toolCall.id,
              toolName: toolCall.function.name,
              args: toolCall.function.arguments,
            },
          });
        },
        onToolResult: (toolResult, _context) => {
          const resultStr = typeof toolResult.result === 'string'
            ? toolResult.result
            : JSON.stringify(toolResult.result);
          console.log(`[WS][${clientId}] Tool result: ${resultStr.substring(0, 100)}`);
          // 发送工具结果事件
          sendToClient(ws, {
            type: 'tool_result',
            result: {
              callId: toolResult.callId,
              toolName: toolResult.toolName,
              result: toolResult.result,
            },
          });
        },
      }
    );

    const duration = Date.now() - startTime;

    ts = new Date().toISOString();
    console.log(`[${ts}] [WS][${clientId}] Complete | Tokens: ${result.usage?.totalTokens || 'N/A'} | Tools: ${toolCallCount} | Duration: ${duration}ms`);

    // 发送完成事件
    sendToClient(ws, {
      type: 'complete',
      data: {
        messageId: result.messageId,
        model: result.model,
        toolCalls: result.toolCalls,
        usage: result.usage,
        finishReason: result.finishReason || 'stop',
        duration: result.duration,
      },
    });

    // 发送结束事件
    sendToClient(ws, { type: 'end' });
  } catch (error) {
    const duration = Date.now() - startTime;
    ts = new Date().toISOString();
    console.error(`[${ts}] [WS][${clientId}] Failed: ${error instanceof Error ? error.message : 'Unknown'} | Duration: ${duration}ms`);

    // 发送错误事件
    sendToClient(ws, {
      type: 'error',
      error: error instanceof Error ? error.message : 'Failed to process chat message',
    });
  }
}

/**
 * 获取连接统计
 */
export function getConnectionStats(): {
  totalClients: number;
  connectedClients: number;
} {
  let connectedClients = 0;
  clients.forEach((_, ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      connectedClients++;
    }
  });

  return {
    totalClients: clients.size,
    connectedClients,
  };
}

/**
 * 关闭所有连接
 */
export function closeAllConnections(): void {
  if (wss) {
    clients.forEach((_, ws) => {
      if (ws.readyState === WSWebSocket.OPEN) {
        ws.close();
      }
    });
    clients.clear();
  }
}

export default router;
