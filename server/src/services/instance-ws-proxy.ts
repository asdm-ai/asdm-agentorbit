/**
 * 实例 WebSocket 代理服务
 * 
 * 将前端的 WebSocket 连接代理到 Docker 容器的 Gateway WebSocket
 * 并处理 Gateway 握手协议转换
 */

import { WebSocket, WebSocketServer } from 'ws';
import { Server as HTTPServer } from 'http';
import { randomUUID } from 'crypto';
import { createLogger } from '../utils/logger.js';
import { getInstanceStorage } from './instance-storage.js';

const log = createLogger('InstanceWSProxy');

// 活跃代理连接映射: clientWs -> { containerWs, instanceId, isReady }
interface ProxyConnection {
  containerWs: WebSocket;
  instanceId: string;
  port: number;
  isGatewayReady: boolean;
  connectNonce?: string;
  pendingClientMessages: Buffer[];
}

const activeProxies = new Map<WebSocket, ProxyConnection>();

/**
 * 从 URL 路径中提取端口号
 * e.g., "/_instance/18800/ws" -> 18800
 */
function extractPortFromPath(path: string): number | null {
  const match = path.match(/\/\_instance\/(\d+)\/ws/);
  if (match) {
    const port = parseInt(match[1], 10);
    return isNaN(port) ? null : port;
  }
  return null;
}

/**
 * 验证实例是否存在且正在运行
 */
async function validateInstance(port: number): Promise<{ valid: boolean; instanceId?: string; error?: string }> {
  try {
    const instances = await getInstanceStorage().getAllInstances();
    const instance = instances.find(i => i.port === port);
    
    if (!instance) {
      return { valid: false, error: `No instance found for port ${port}` };
    }
    
    if (instance.status !== 'running') {
      return { valid: false, instanceId: instance.id, error: `Instance ${instance.id} is not running (status: ${instance.status})` };
    }
    
    return { valid: true, instanceId: instance.id };
  } catch (error) {
    return { valid: false, error: `Failed to validate instance: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * 建立到容器的 WebSocket 连接并处理 Gateway 握手
 */
function connectToGateway(port: number, instanceId: string, clientWs: WebSocket): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const containerWsUrl = `ws://localhost:${port}/ws`;
    log.info(`[${instanceId}] Connecting to Gateway WebSocket: ${containerWsUrl}`);
    
    const containerWs = new WebSocket(containerWsUrl);
    let handshakeCompleted = false;
    
    const timeout = setTimeout(() => {
      containerWs.terminate();
      reject(new Error('Gateway handshake timeout'));
    }, 15000);
    
    containerWs.on('open', () => {
      log.info(`[${instanceId}] Gateway WebSocket opened, waiting for handshake`);
    });
    
    containerWs.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        
        // 处理 Gateway 握手流程
        if (message.type === 'event' && message.event === 'connect.challenge') {
          log.info(`[${instanceId}] Received connect.challenge, sending connect.request`);
          
          // 发送 connect.request 完成握手
          // 使用 gateway-client 模式，包含 password 认证
          const gatewayPassword = process.env.OPENCLAW_GATEWAY_PASSWORD;
          const connectRequest: any = {
            type: 'req',
            id: randomUUID(),
            method: 'connect',
            params: {
              minProtocol: 3,
              maxProtocol: 3,
              client: {
                id: 'gateway-client',
                version: '1.0.0',
                platform: 'node',
                mode: 'backend'
              },
              caps: ['tool-events'],
              role: 'operator',
              scopes: ['operator.admin']
            }
          };
          
          // 添加 password 认证
          if (gatewayPassword) {
            connectRequest.params.auth = { password: gatewayPassword };
            log.info(`[${instanceId}] Using password authentication`);
          }
          
          containerWs.send(JSON.stringify(connectRequest));
          return;
        }
        
        // 处理 connect 响应
        if (message.type === 'res' && !handshakeCompleted) {
          handshakeCompleted = true;
          clearTimeout(timeout);
          
          if (message.ok) {
            log.info(`[${instanceId}] Gateway handshake successful`);
            resolve(containerWs);
          } else {
            log.error(`[${instanceId}] Gateway handshake failed:`, message.error);
            containerWs.close();
            reject(new Error(`Gateway handshake failed: ${message.error?.message || 'Unknown error'}`));
          }
          return;
        }
        
        // 握手完成后，转发消息给客户端
        if (handshakeCompleted && clientWs.readyState === WebSocket.OPEN) {
          // 转换 Gateway 消息格式为 Channel 格式
          const channelMessage = convertGatewayToChannel(message);
          if (channelMessage) {
            const messageStr = JSON.stringify(channelMessage);
            clientWs.send(messageStr);
            const resLabel = channelMessage.jsonrpc === '2.0'
              ? `JSON-RPC res (id=${channelMessage.id}, ok=${!channelMessage.error})`
              : channelMessage.event
                ? `event:${channelMessage.event}`
                : channelMessage.type;
            log.debug(`[${instanceId}] Gateway -> Client: ${resLabel} (${messageStr.length} bytes)`);
            if (channelMessage.type === 'gateway_tool_event') {
              log.info(`[${instanceId}] Tool event forwarded to client: ${channelMessage.gatewayToolEvent?.type} - ${channelMessage.gatewayToolEvent?.toolName}`);
            }
          } else {
            log.debug(`[${instanceId}] Message filtered (convertGatewayToChannel returned null): ${message.event || message.type}`);
          }
        }
      } catch (error) {
        log.error(`[${instanceId}] Error handling Gateway message:`, error);
      }
    });
    
    containerWs.on('error', (error) => {
      clearTimeout(timeout);
      log.error(`[${instanceId}] Gateway WebSocket error:`, error.message);
      reject(error);
    });
    
    containerWs.on('close', (code, reason) => {
      if (!handshakeCompleted) {
        clearTimeout(timeout);
        reject(new Error(`Gateway closed before handshake: ${reason.toString()}`));
      }
      log.debug(`[${instanceId}] Gateway WebSocket closed: code=${code}, reason=${reason.toString()}`);
    });
  });
}

/**
 * Gateway Chat Event Payload 结构（参考 openclaw-ws.ts）
 */
interface ChatEventPayload {
  runId: string;
  sessionKey?: string;
  seq?: number;
  state: 'delta' | 'final' | 'error';
  message?: {
    role: 'assistant';
    content: Array<{ type: 'text'; text: string }>;
    timestamp?: number;
  };
  stopReason?: string;
  errorMessage?: string;
}

/**
 * 转换 Gateway 消息格式为 Channel 消息格式
 * 参考 openclaw-ws.ts 中的 handleEventFrame 和 onChatEvent 实现
 */
function convertGatewayToChannel(gatewayMsg: any): any | null {
  // Gateway 事件消息: {"type":"event","event":"...","payload":{...}}
  if (gatewayMsg.type === 'event') {
    const payload = gatewayMsg.payload;
    
    switch (gatewayMsg.event) {
      case 'chat': {
        // Chat 事件 payload 是 ChatEventPayload 结构
        // 根据 state 字段判断消息类型
        const chatPayload = payload as ChatEventPayload;
        
        if (chatPayload.state === 'delta') {
          // 流式增量消息 - 提取文本内容
          const content = chatPayload.message?.content?.[0]?.text || '';
          if (content) {
            log.debug(`[Gateway] Chat delta: ${content.substring(0, 50)}...`);
            return { type: 'token', content };
          }
          return null;
        }
        
        if (chatPayload.state === 'final') {
          // 最终完成消息
          log.debug(`[Gateway] Chat final, stopReason: ${chatPayload.stopReason}`);
          return {
            type: 'complete',
            data: {
              finishReason: chatPayload.stopReason || 'stop',
              duration: 0
            }
          };
        }
        
        if (chatPayload.state === 'error') {
          // 错误消息
          log.error(`[Gateway] Chat error: ${chatPayload.errorMessage}`);
          return {
            type: 'error',
            error: chatPayload.errorMessage || 'Chat error'
          };
        }
        
        log.debug(`[Gateway] Unhandled chat state: ${chatPayload.state}`);
        return null;
      }
      
      case 'agent.start':
        // 对话开始
        return {
          type: 'start',
          sessionId: payload?.sessionKey
        };
        
      case 'chat.delta':
        // 直接的 chat.delta 事件（兼容旧格式）
        return {
          type: 'token',
          content: payload?.delta?.text || ''
        };
        
      case 'chat.final':
        // 直接的 chat.final 事件（兼容旧格式）
        return {
          type: 'complete',
          data: {
            finishReason: payload?.stopReason || 'stop',
            duration: 0
          }
        };
        
      case 'chat.error':
        // 直接的 chat.error 事件（兼容旧格式）
        return {
          type: 'error',
          error: payload?.error || 'Unknown error'
        };
        
      case 'agent': {
        // Agent 工具事件 - 参考 openclaw-ws.ts handleEventFrame 和 chatWs.ts handleToolEvent
        const agentPayload = payload as any;
        log.debug(`[Gateway] Agent event received:`, JSON.stringify({
          stream: agentPayload?.stream,
          hasData: !!agentPayload?.data,
          runId: agentPayload?.runId,
          dataKeys: agentPayload?.data ? Object.keys(agentPayload.data) : []
        }));
        
        if (agentPayload?.stream === 'tool' && agentPayload?.data) {
          const { phase, name, toolCallId, args, result, isError, meta, partialResult } = agentPayload.data;
          log.debug(`[Gateway] Tool event details:`, { phase, name, toolCallId, hasArgs: !!args });
          
          // phase: 'start' - 工具调用开始
          if (phase === 'start') {
            log.info(`[Gateway] Tool start: ${name} (${toolCallId})`);
            return {
              type: 'gateway_tool_event',
              gatewayToolEvent: {
                type: 'tool_call',
                runId: agentPayload.runId,
                toolCallId: toolCallId,
                toolName: name,
                args: args ? (typeof args === 'string' ? args : JSON.stringify(args)) : '{}',
                meta: meta
              }
            };
          }
          
          // phase: 'update' - 工具执行进度更新
          if (phase === 'update') {
            log.info(`[Gateway] Tool update: ${name} (${toolCallId})`);
            return {
              type: 'gateway_tool_event',
              gatewayToolEvent: {
                type: 'tool_update',
                runId: agentPayload.runId,
                toolCallId: toolCallId,
                toolName: name,
                result: partialResult,
                meta: meta
              }
            };
          }
          
          // phase: 'result' - 工具执行完成
          if (phase === 'result') {
            log.info(`[Gateway] Tool result: ${name} (${toolCallId}) - ${isError ? 'ERROR' : 'SUCCESS'}`);
            const toolEvent: any = {
              type: 'tool_result',
              runId: agentPayload.runId,
              toolCallId: toolCallId,
              toolName: name,
              result: result,
              meta: meta
            };
            
            if (isError) {
              toolEvent.error = typeof result === 'string' ? result : 'Tool execution failed';
            }
            
            return {
              type: 'gateway_tool_event',
              gatewayToolEvent: toolEvent
            };
          }
          
          log.debug(`[Gateway] Unhandled tool phase: ${phase}`);
          return null;
        } else {
          log.debug(`[Gateway] Agent event not a tool stream or missing data: stream=${agentPayload?.stream}`);
          return null;
        }
      }
        
      default:
        // sessions.* events: pass through to WSClient as { event, ...payload }
        // Gateway format: { type: 'event', event: 'sessions.changed', payload: { sessionKey, reason, ... } }
        // WSClient expects: { event: 'sessions.changed', sessionKey, reason, ... }
        if (gatewayMsg.event.startsWith('sessions.')) {
          log.debug(`[Gateway] Forwarding sessions event: ${gatewayMsg.event}`);
          return {
            event: gatewayMsg.event,
            ts: gatewayMsg.ts,
            ...(gatewayMsg.payload || {}),
          };
        }
        // 其他事件类型（health, tick 等）不转发
        return null;
    }
  }
  
  // Gateway 响应消息 - 直接透传给前端（前端已使用 Gateway 帧协议）
  if (gatewayMsg.type === 'res') {
    return gatewayMsg;
  }
  
  return null;
}

/**
 * 转换 Channel 消息格式为 Gateway 消息格式
 * 
 * 前端现在直接使用 Gateway 帧协议 ({ type: "req", ... })，
 * 所以大多数消息可以直接透传。此函数仅处理遗留的 JSON-RPC 和 Channel 格式。
 */
function convertChannelToGateway(channelMsg: any, instanceId: string): any | null {
  // Gateway 原生 req 格式 - 直接透传
  if (channelMsg.type === 'req' && channelMsg.method) {
    log.debug(`[${instanceId}] Passing through Gateway req: ${channelMsg.method}`);
    return channelMsg;
  }

  // JSON-RPC 2.0 request → convert to Gateway req format (backward compat)
  if (channelMsg.jsonrpc === '2.0' && channelMsg.method) {
    log.debug(`[${instanceId}] Converting JSON-RPC 2.0 request: ${channelMsg.method}`);
    return {
      type: 'req',
      id: channelMsg.id,
      method: channelMsg.method,
      params: channelMsg.params || {},
    };
  }

  // Channel 聊天消息 (legacy)
  if (channelMsg.type === 'chat' && channelMsg.data) {
    log.info(`[${instanceId}] Converting chat message: ${channelMsg.data.message?.substring(0, 50)}`);
    return {
      type: 'req',
      id: randomUUID(),
      method: 'chat.send',
      params: {
        sessionKey: channelMsg.data.sessionId || 'main',
        message: channelMsg.data.message,
        idempotencyKey: `channel-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      }
    };
  }
  
  log.warn(`[${instanceId}] Unsupported message format:`, channelMsg.type);
  return null;
}

/**
 * 在两个 WebSocket 之间建立双向代理，处理协议转换
 */
async function setupProxy(clientWs: WebSocket, port: number, instanceId: string): Promise<void> {
  log.info(`[${instanceId}] Setting up WebSocket proxy with protocol translation`);
  
  try {
    // 连接到 Gateway 并完成握手
    const containerWs = await connectToGateway(port, instanceId, clientWs);
    
    // 创建代理连接记录
    const proxy: ProxyConnection = {
      containerWs,
      instanceId,
      port,
      isGatewayReady: true,
      pendingClientMessages: []
    };
    
    activeProxies.set(clientWs, proxy);
    
    // 发送连接成功消息给客户端（Channel 格式）
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({
        type: 'connected',
        content: `Connected to instance ${instanceId} on port ${port}`
      }));
    }
    
    // 客户端 -> Gateway（转换协议）
    clientWs.on('message', (data: Buffer) => {
      if (containerWs.readyState === WebSocket.OPEN) {
        try {
          const channelMsg = JSON.parse(data.toString());
          const msgType = channelMsg.jsonrpc === '2.0' ? `JSON-RPC ${channelMsg.method}` : channelMsg.type === 'req' ? `Gateway req ${channelMsg.method}` : channelMsg.type;
          log.debug(`[${instanceId}] Received client message: ${msgType}`);
          const gatewayMsg = convertChannelToGateway(channelMsg, instanceId);
          
          if (gatewayMsg) {
            containerWs.send(JSON.stringify(gatewayMsg));
            log.info(`[${instanceId}] Forwarded to Gateway: ${gatewayMsg.method}`);
          } else {
            log.warn(`[${instanceId}] Unsupported client message format:`, channelMsg.type);
          }
        } catch (error) {
          log.error(`[${instanceId}] Error converting client message:`, error);
        }
      } else {
        log.warn(`[${instanceId}] Gateway WebSocket not open, dropping message`);
      }
    });
    
    // Gateway 消息处理已经在 connectToGateway 中设置
    // 只需要处理 Gateway 关闭事件
    containerWs.on('close', (code, reason) => {
      log.info(`[${instanceId}] Gateway disconnected: code=${code}, reason=${reason.toString()}`);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1000, 'Gateway disconnected');
      }
      cleanupProxy(clientWs);
    });
    
    containerWs.on('error', (error) => {
      log.error(`[${instanceId}] Gateway WebSocket error:`, error);
    });
    
    // 客户端关闭时清理
    clientWs.on('close', (code, reason) => {
      log.info(`[${instanceId}] Client disconnected: code=${code}, reason=${reason.toString()}`);
      cleanupProxy(clientWs);
    });
    
    clientWs.on('error', (error) => {
      log.error(`[${instanceId}] Client WebSocket error:`, error);
    });
    
  } catch (error) {
    log.error(`[${instanceId}] Failed to setup proxy:`, error);
    if (clientWs.readyState === WebSocket.OPEN) {
      // WebSocket close reason max 123 bytes
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      const shortReason = errorMsg.length > 100 ? errorMsg.substring(0, 100) + '...' : errorMsg;
      clientWs.close(1011, shortReason);
    }
  }
}

/**
 * 清理代理连接
 */
function cleanupProxy(clientWs: WebSocket): void {
  const proxy = activeProxies.get(clientWs);
  if (!proxy) return;
  
  log.debug(`[${proxy.instanceId}] Cleaning up proxy connection`);
  
  activeProxies.delete(clientWs);
  
  if (proxy.containerWs.readyState === WebSocket.OPEN || proxy.containerWs.readyState === WebSocket.CONNECTING) {
    proxy.containerWs.terminate();
  }
  
  if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
    clientWs.terminate();
  }
}

/**
 * 初始化实例 WebSocket 代理服务器
 */
export function initializeInstanceWSProxy(server: HTTPServer): void {
  const wss = new WebSocketServer({ noServer: true });
  
  log.info('Instance WebSocket Proxy initialized, waiting for connections on /_instance/*/ws');
  
  wss.on('connection', async (clientWs: WebSocket, req: any) => {
    const path = req.url || '';
    const clientIp = req.socket?.remoteAddress || 'unknown';
    
    log.info(`WebSocket connection request: ${path} from ${clientIp}`);
    
    const port = extractPortFromPath(path);
    if (!port) {
      log.error(`Invalid instance path: ${path}`);
      clientWs.close(1002, 'Invalid instance path');
      return;
    }
    
    const validation = await validateInstance(port);
    if (!validation.valid) {
      log.error(`Instance validation failed: ${validation.error}`);
      const errorMsg = validation.error || 'Instance not available';
      const shortError = errorMsg.length > 100 ? errorMsg.substring(0, 100) + '...' : errorMsg;
      clientWs.close(1008, shortError);
      return;
    }
    
    const instanceId = validation.instanceId!;
    
    // 设置代理（包含 Gateway 握手）
    await setupProxy(clientWs, port, instanceId);
  });
  
  server.on('upgrade', (request, socket, head) => {
    const pathname = request.url || '';
    
    if (pathname.startsWith('/_instance/') && pathname.endsWith('/ws')) {
      log.debug(`Upgrade request for instance proxy: ${pathname}`);
      
      wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
        wss.emit('connection', ws, request);
      });
    }
  });
  
  log.info('Instance WebSocket Proxy upgrade handler registered');
}

/**
 * 获取代理统计信息
 */
export function getProxyStats(): {
  activeConnections: number;
  activeProxies: string[];
} {
  const proxyList: string[] = [];
  activeProxies.forEach((proxy, clientWs) => {
    const readyState = ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'][clientWs.readyState] || 'UNKNOWN';
    proxyList.push(`Client(${readyState}) -> ${proxy.instanceId}:${proxy.port}`);
  });
  
  return {
    activeConnections: activeProxies.size,
    activeProxies: proxyList,
  };
}

/**
 * 关闭所有代理连接
 */
export function closeAllProxies(): void {
  log.info(`Closing all ${activeProxies.size} proxy connections`);
  
  activeProxies.forEach((proxy, clientWs) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.close(1000, 'Server shutting down');
    }
    if (proxy.containerWs.readyState === WebSocket.OPEN) {
      proxy.containerWs.terminate();
    }
  });
  
  activeProxies.clear();
}
