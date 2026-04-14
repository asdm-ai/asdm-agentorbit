/**
 * 实例 WebSocket 代理服务
 * 
 * 将前端的 WebSocket 连接代理到 Docker 容器或 K8s Pod 的 Gateway WebSocket
 * 并处理 Gateway 握手协议转换
 * 
 * - Docker: /_instance/{port}/ws -> ws://localhost:{port}/ws
 * - K8s:    /_instance/oc-{id}/ws -> wss://{api-server}/.../proxy/ws (via K8s API Server Proxy)
 */

import { WebSocket, WebSocketServer } from 'ws';
import { Server as HTTPServer } from 'http';
import { randomUUID } from 'crypto';
import { createLogger } from '../utils/logger.js';
import { getInstanceStorage } from './instance-storage.js';
import { getK8sManager, K8sManager } from './k8s-manager.js';
import { getInfrastructureStorage } from './infrastructure-storage.js';
import { getImageConfigStorage } from './image-config-storage.js';

const log = createLogger('InstanceWSProxy');

// 活跃代理连接映射: clientWs -> { containerWs, instanceId, isReady }
interface ProxyConnection {
  containerWs: WebSocket;
  instanceId: string;
  port: number;
  isK8s: boolean;
  isGatewayReady: boolean;
  connectNonce?: string;
  pendingClientMessages: Buffer[];
}

const activeProxies = new Map<WebSocket, ProxyConnection>();

/**
 * 从 URL 路径中提取实例标识符
 * - Docker: "/_instance/18800/ws" -> { instanceId: "18800", isK8s: false }
 * - K8s:    "/_instance/oc-m3abc123/ws" -> { instanceId: "oc-m3abc123", isK8s: true }
 */
function extractInstanceIdFromPath(path: string): { instanceId: string | null; isK8s: boolean } {
  // 匹配 K8s 实例 ID（oc- 前缀）
  const k8sMatch = path.match(/\/\_instance\/(oc-[^/]+)\/ws/);
  if (k8sMatch) {
    return { instanceId: k8sMatch[1], isK8s: true };
  }

  // 匹配 Docker 端口号（纯数字）
  const dockerMatch = path.match(/\/\_instance\/(\d+)\/ws/);
  if (dockerMatch) {
    return { instanceId: dockerMatch[1], isK8s: false };
  }

  return { instanceId: null, isK8s: false };
}

/**
 * 验证实例是否存在且正在运行
 * 先按预期类型查找，找不到时按另一种类型重试
 */
async function validateInstance(instanceId: string, isK8s: boolean): Promise<{ valid: boolean; instance?: any; error?: string; actualK8s?: boolean }> {
  try {
    const instances = await getInstanceStorage().getAllInstances();

    let instance;
    let actualK8s = isK8s;

    if (isK8s) {
      instance = instances.find(i => i.id === instanceId);
    } else {
      const port = parseInt(instanceId, 10);
      instance = instances.find(i => i.port === port);
      // 即使按端口匹配到了，也要检查实际类型
      if (instance) {
        actualK8s = instance.type === 'kubernetes';
      }
    }

    if (!instance) {
      return { valid: false, error: `No instance found for ${instanceId}` };
    }

    if (instance.status !== 'running') {
      return { valid: false, instance, error: `Instance ${instance.id} is not running (status: ${instance.status})` };
    }

    return { valid: true, instance, actualK8s };
  } catch (error) {
    return { valid: false, error: `Failed to validate instance: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * 建立到 Gateway 的 WebSocket 连接并处理握手
 * 支持 Docker (ws://localhost:port/ws 或 ws://containerName:internalPort/ws) 和 K8s (wss://api-server/.../proxy/ws)
 */
function connectToGateway(instanceId: string, isK8s: boolean, instance: any, clientWs: WebSocket): Promise<WebSocket> {
  return new Promise(async (resolve, reject) => {
    let containerWs: WebSocket;

    // Resolve Gateway password before establishing connection
    // - Docker: instance.token is set as OPENCLAW_GATEWAY_PASSWORD at creation time
    // - K8s: OPENCLAW_GATEWAY_PASSWORD comes from imageConfig.templateEnvVars (may differ from instance.token)
    let gatewayPassword = instance.token;
    if (isK8s) {
      try {
        const imageConfigStorage = getImageConfigStorage();
        const imageConfigId = instance.metadata?.imageConfigId;
        if (imageConfigId) {
          const imageConfig = await imageConfigStorage.getImageConfigById(imageConfigId);
          if (imageConfig?.templateEnvVars?.OPENCLAW_GATEWAY_PASSWORD) {
            gatewayPassword = imageConfig.templateEnvVars.OPENCLAW_GATEWAY_PASSWORD;
            log.info(`[${instance.id}] Using OPENCLAW_GATEWAY_PASSWORD from imageConfig for Gateway auth`);
          }
        }
      } catch (e) {
        log.warn(`[${instance.id}] Failed to read imageConfig for Gateway password, falling back to instance.token`);
      }
    }

    if (isK8s) {
      // K8s: connect via API Server Service Proxy using the correct cluster's K8sManager
      const infraId = instance.infrastructureId;
      let k8sManager: K8sManager;
      if (infraId && infraId !== 'default') {
        const infraStorage = getInfrastructureStorage();
        const cluster = await infraStorage.getK8sClusterById(infraId);
        if (!cluster) {
          reject(new Error(`K8s cluster ${infraId} not found`));
          return;
        }
        k8sManager = K8sManager.createFromKubeconfigString(cluster.kubeconfigContent, cluster.namespace, cluster.skipTlsVerify);
      } else {
        k8sManager = getK8sManager();
      }
      containerWs = k8sManager.createProxyWebSocket(instanceId, '/ws');
    } else {
      // Docker: choose connection mode based on DOCKER_NETWORK
      const dockerNetwork = process.env.DOCKER_NETWORK;
      const containerName = instance.metadata?.containerName;

      let containerWsUrl: string;
      if (dockerNetwork && containerName) {
        // Containerized deployment: use Docker network DNS
        const ports = instance.metadata?.ports || {};
        const internalPort = Object.keys(ports).find(k => ports[k] === instance.port) || '18789';
        containerWsUrl = `ws://${containerName}:${internalPort}/ws`;
      } else {
        // Host deployment: use localhost
        const port = instance.port || parseInt(instanceId, 10);
        containerWsUrl = `ws://localhost:${port}/ws`;
      }
      containerWs = new WebSocket(containerWsUrl);
    }

    const resolvedId = instance.id;
    log.info(`[${resolvedId}] Connecting to Gateway WebSocket (type: ${isK8s ? 'kubernetes' : 'docker'})`);

    let handshakeCompleted = false;

    const timeout = setTimeout(() => {
      containerWs.terminate();
      reject(new Error('Gateway handshake timeout'));
    }, 15000);

    containerWs.on('open', () => {
      log.info(`[${resolvedId}] Gateway WebSocket opened, waiting for handshake`);
    });

    containerWs.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());

        // 处理 Gateway 握手流程
        if (message.type === 'event' && message.event === 'connect.challenge') {
          log.info(`[${resolvedId}] Received connect.challenge, sending connect.request`);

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
            log.info(`[${resolvedId}] Using password authentication`);
          }

          containerWs.send(JSON.stringify(connectRequest));
          return;
        }

        // 处理 connect 响应
        if (message.type === 'res' && !handshakeCompleted) {
          handshakeCompleted = true;
          clearTimeout(timeout);

          if (message.ok) {
            log.info(`[${resolvedId}] Gateway handshake successful`);
            resolve(containerWs);
          } else {
            log.error(`[${resolvedId}] Gateway handshake failed:`, message.error);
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
            log.debug(`[${resolvedId}] Gateway -> Client: ${resLabel} (${messageStr.length} bytes)`);
            if (channelMessage.type === 'gateway_tool_event') {
              log.info(`[${resolvedId}] Tool event forwarded to client: ${channelMessage.gatewayToolEvent?.type} - ${channelMessage.gatewayToolEvent?.toolName}`);
            }
          } else {
            log.debug(`[${resolvedId}] Message filtered (convertGatewayToChannel returned null): ${message.event || message.type}`);
          }
        }
      } catch (error) {
        log.error(`[${resolvedId}] Error handling Gateway message:`, error);
      }
    });

    containerWs.on('error', (error) => {
      clearTimeout(timeout);
      log.error(`[${resolvedId}] Gateway WebSocket error:`, error.message);
      reject(error);
    });

    containerWs.on('close', (code, reason) => {
      if (!handshakeCompleted) {
        clearTimeout(timeout);
        reject(new Error(`Gateway closed before handshake: ${reason.toString()}`));
      }
      log.debug(`[${resolvedId}] Gateway WebSocket closed: code=${code}, reason=${reason.toString()}`);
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
async function setupProxy(clientWs: WebSocket, instanceId: string, isK8s: boolean, instance: any): Promise<void> {
  const resolvedId = instance.id;
  const port = instance.port;
  log.info(`[${resolvedId}] Setting up WebSocket proxy (type: ${isK8s ? 'kubernetes' : 'docker'})`);

  try {
    // 连接到 Gateway 并完成握手
    const containerWs = await connectToGateway(instanceId, isK8s, instance, clientWs);

    // 创建代理连接记录
    const proxy: ProxyConnection = {
      containerWs,
      instanceId: resolvedId,
      port,
      isK8s,
      isGatewayReady: true,
      pendingClientMessages: []
    };

    activeProxies.set(clientWs, proxy);

    // 发送连接成功消息给客户端（Channel 格式）
    if (clientWs.readyState === WebSocket.OPEN) {
      const connInfo = isK8s
        ? `Connected to K8s instance ${resolvedId}`
        : `Connected to instance ${resolvedId} on port ${port}`;
      clientWs.send(JSON.stringify({
        type: 'connected',
        content: connInfo
      }));
    }

    // 客户端 -> Gateway（转换协议）
    clientWs.on('message', (data: Buffer) => {
      if (containerWs.readyState === WebSocket.OPEN) {
        try {
          const channelMsg = JSON.parse(data.toString());
          const msgType = channelMsg.jsonrpc === '2.0' ? `JSON-RPC ${channelMsg.method}` : channelMsg.type === 'req' ? `Gateway req ${channelMsg.method}` : channelMsg.type;
          log.debug(`[${resolvedId}] Received client message: ${msgType}`);
          const gatewayMsg = convertChannelToGateway(channelMsg, resolvedId);

          if (gatewayMsg) {
            containerWs.send(JSON.stringify(gatewayMsg));
            log.info(`[${resolvedId}] Forwarded to Gateway: ${gatewayMsg.method}`);
          } else {
            log.warn(`[${resolvedId}] Unsupported client message format:`, channelMsg.type);
          }
        } catch (error) {
          log.error(`[${resolvedId}] Error converting client message:`, error);
        }
      } else {
        log.warn(`[${resolvedId}] Gateway WebSocket not open, dropping message`);
      }
    });

    // Gateway 消息处理已经在 connectToGateway 中设置
    // 只需要处理 Gateway 关闭事件
    containerWs.on('close', (code, reason) => {
      log.info(`[${resolvedId}] Gateway disconnected: code=${code}, reason=${reason.toString()}`);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1000, 'Gateway disconnected');
      }
      cleanupProxy(clientWs);
    });

    containerWs.on('error', (error) => {
      log.error(`[${resolvedId}] Gateway WebSocket error:`, error);
    });

    // 客户端关闭时清理
    clientWs.on('close', (code, reason) => {
      log.info(`[${resolvedId}] Client disconnected: code=${code}, reason=${reason.toString()}`);
      cleanupProxy(clientWs);
    });

    clientWs.on('error', (error) => {
      log.error(`[${resolvedId}] Client WebSocket error:`, error);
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

  log.info('Instance WebSocket Proxy initialized, waiting for connections on /_instance/*/ws (Docker + K8s)');

  wss.on('connection', async (clientWs: WebSocket, req: any) => {
    const path = req.url || '';
    const clientIp = req.socket?.remoteAddress || 'unknown';

    log.info(`WebSocket connection request: ${path} from ${clientIp}`);

    const { instanceId, isK8s } = extractInstanceIdFromPath(path);
    if (!instanceId) {
      log.error(`Invalid instance path: ${path}`);
      clientWs.close(1002, 'Invalid instance path');
      return;
    }

    const validation = await validateInstance(instanceId, isK8s);
    if (!validation.valid) {
      log.error(`Instance validation failed: ${validation.error}`);
      const errorMsg = validation.error || 'Instance not available';
      const shortError = errorMsg.length > 100 ? errorMsg.substring(0, 100) + '...' : errorMsg;
      clientWs.close(1008, shortError);
      return;
    }

    const instance = validation.instance!;
    const actualK8s = validation.actualK8s ?? isK8s;

    // 设置代理（包含 Gateway 握手）
    await setupProxy(clientWs, instance.id, actualK8s, instance);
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
    const typeLabel = proxy.isK8s ? 'K8s' : `Docker:${proxy.port}`;
    proxyList.push(`Client(${readyState}) -> ${proxy.instanceId} (${typeLabel})`);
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
