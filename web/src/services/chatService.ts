/**
 * Chat Service
 *
 * 统一的聊天服务接口,支持 HTTP 和 WebSocket 两种模式
 */

import type {
  SendMessageRequest,
  SendResponse,
  StreamEventData,
} from './apiClient';
import type { WebSocketMessage } from './wsClient';
import { ApiClient } from './apiClient';
import { WSClient } from './wsClient';

export type ConnectionMode = 'http' | 'ws';

export interface ChatServiceOptions {
  mode: ConnectionMode;
  httpBaseUrl: string;
  wsBaseUrl: string;
  token?: string;
}

export interface StreamCallback {
  onToken?: (token: string) => void;
  onToolCall?: (toolCall: any) => void;
  onToolUpdate?: (update: any) => void;
  onToolResult?: (result: any) => void;
  onComplete?: (data: any) => void;
  onError?: (error: Error) => void;
}

/**
 * 聊天服务类
 */
export class ChatService {
  private mode: ConnectionMode;
  private httpClient: ApiClient;
  private wsClient: WSClient | null = null;
  private wsBaseUrl: string | undefined;
  private currentStream: {
    onToken?: (token: string) => void;
    onToolCall?: (toolCall: any) => void;
    onToolUpdate?: (update: any) => void;
    onToolResult?: (result: any) => void;
    onComplete?: (data: any) => void;
    onError?: (error: Error) => void;
  } | null = null;

  constructor(options: ChatServiceOptions) {
    this.mode = options.mode;
    this.httpClient = new ApiClient(options.httpBaseUrl, options.token);

    if (options.mode === 'ws') {
      this.wsClient = new WSClient(options.wsBaseUrl);
      this.setupWSMessageHandlers();
    }
  }

  /**
   * 设置 WebSocket 消息处理器
   */
  private setupWSMessageHandlers(): void {
    if (!this.wsClient) return;

    this.wsClient.onMessage((message: WebSocketMessage) => {
      console.log('[ChatService] Received message:', message.type, message);
      // 根据消息类型处理
      switch (message.type) {
        case 'connected':
          // WebSocket 连接建立的欢迎消息
          console.log('[ChatService] Connected:', message.content);
          break;

        case 'start':
          console.log('[ChatService] Stream started');
          break;

        case 'token':
          // 通知当前活跃的流式响应
          if (this.currentStream?.onToken && message.content) {
            this.currentStream.onToken(message.content);
          }
          break;

        case 'tool_call':
          // 工具调用事件
          if (this.currentStream?.onToolCall && message.toolCall) {
            this.currentStream.onToolCall(message.toolCall);
          }
          break;

        case 'tool_result':
          // 工具结果事件
          if (this.currentStream?.onToolResult && message.result) {
            this.currentStream.onToolResult(message.result);
          }
          break;

        case 'gateway_tool_event':
          // Gateway 工具事件
          if (message.gatewayToolEvent) {
            const toolEvent = message.gatewayToolEvent;
            console.log('[ChatService] Gateway tool event received:', toolEvent.type, toolEvent.toolName, toolEvent);

            if (toolEvent.type === 'tool_call' && this.currentStream?.onToolCall) {
              console.log('[ChatService] Calling onToolCall callback');
              this.currentStream.onToolCall({
                callId: toolEvent.toolCallId,
                toolName: toolEvent.toolName,
                args: toolEvent.args || '{}',
              });
            } else if (toolEvent.type === 'tool_update' && this.currentStream?.onToolUpdate) {
              console.log('[ChatService] Calling onToolUpdate callback');
              this.currentStream.onToolUpdate({
                callId: toolEvent.toolCallId,
                toolName: toolEvent.toolName,
                result: toolEvent.result,
                meta: toolEvent.meta,
              });
            } else if (toolEvent.type === 'tool_result' && this.currentStream?.onToolResult) {
              console.log('[ChatService] Calling onToolResult callback');
              this.currentStream.onToolResult({
                callId: toolEvent.toolCallId,
                toolName: toolEvent.toolName,
                result: toolEvent.result,
                error: toolEvent.error,
              });
            } else {
              console.log('[ChatService] No callback for tool event:', toolEvent.type, 'has onToolCall:', !!this.currentStream?.onToolCall);
            }
          }
          break;

        case 'complete':
          if (this.currentStream?.onComplete && message.data) {
            this.currentStream.onComplete(message.data);
          }
          this.currentStream = null;
          break;

        case 'error': {
          const error = new Error(message.error || 'WebSocket error');
          if (this.currentStream?.onError) {
            this.currentStream.onError(error);
          }
          this.currentStream = null;
          break;
        }

        case 'end':
          this.currentStream = null;
          break;
      }
    });

    this.wsClient.onError((error) => {
      console.error('[ChatService] WebSocket error:', error);
    });

    this.wsClient.onDisconnect(() => {
      console.log('[ChatService] WebSocket disconnected');
      this.currentStream = null;
    });
  }

  /**
   * 切换连接模式
   */
  switchMode(mode: ConnectionMode, wsBaseUrl?: string): void {
    // 如果已经是相同模式且 WS 已连接且 URL 相同，跳过
    if (mode === this.mode && mode === 'ws' && this.wsClient && this.wsBaseUrl === wsBaseUrl) {
      const state = this.wsClient.readyState;
      if (state === 'OPEN' || state === 'CONNECTING') {
        console.log('[ChatService] Already connected/connecting to WS, skipping');
        return;
      }
    }

    // 断开旧的连接
    if (this.wsClient) {
      this.wsClient.disconnect();
      this.wsClient = null;
    }

    // 设置新模式
    this.mode = mode;
    this.wsBaseUrl = wsBaseUrl;

    // 如果切换到 WebSocket 模式
    if (mode === 'ws' && wsBaseUrl) {
      console.log('[ChatService] Switching to WS mode, URL:', wsBaseUrl);
      this.wsClient = new WSClient(wsBaseUrl);
      this.setupWSMessageHandlers();
      this.wsClient.connect();
    } else if (mode === 'ws') {
      console.warn('[ChatService] Switching to WS mode but no wsBaseUrl provided');
    }
  }

  /**
   * 获取当前模式
   */
  getMode(): ConnectionMode {
    return this.mode;
  }

  /**
   * 获取 WebSocket 连接状态
   */
  getWSConnectionState(): string {
    return this.wsClient?.readyState || 'NOT_INITIALIZED';
  }

  /**
   * 连接 WebSocket
   */
  connectWS(): void {
    if (this.mode === 'ws' && this.wsClient) {
      this.wsClient.connect();
    }
  }

  /**
   * 断开 WebSocket
   */
  disconnectWS(): void {
    if (this.wsClient) {
      this.wsClient.disconnect();
    }
  }

  /**
   * 发送消息（非流式）
   */
  async sendMessage(request: SendMessageRequest): Promise<SendResponse['data']> {
    if (this.mode === 'ws') {
      throw new Error('WebSocket mode only supports streaming. Use streamMessage() instead.');
    }

    return this.httpClient.sendMessage(request);
  }

  /**
   * 流式发送消息（HTTP SSE）
   */
  async *streamMessageHTTP(request: SendMessageRequest): AsyncGenerator<StreamEventData, void, unknown> {
    if (this.mode === 'ws') {
      throw new Error('Use streamMessage() for WebSocket mode.');
    }

    yield* this.httpClient.streamMessage(request);
  }

  /**
   * 流式发送消息（WebSocket）- 回调版本
   */
  private async streamMessageWithCallback(request: SendMessageRequest, callbacks: StreamCallback): Promise<void> {
    if (this.mode !== 'ws' || !this.wsClient) {
      throw new Error('WebSocket is not initialized');
    }

    // 等待 WebSocket 连接完成
    try {
      await this.wsClient.waitForOpen();
    } catch (error) {
      throw new Error('WebSocket connection failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }

    // 设置当前流处理器
    this.currentStream = callbacks;

    // 发送消息
    try {
      this.wsClient.send(request);
    } catch (error) {
      this.currentStream = null;
      throw error;
    }

    // 设置超时清理（5分钟后自动清理）
    setTimeout(() => {
      if (this.currentStream === callbacks) {
        this.currentStream = null;
      }
    }, 5 * 60 * 1000);
  }

  /**
   * 统一的流式消息接口
   */
  async *streamMessage(request: SendMessageRequest): AsyncGenerator<StreamEventData, void, unknown> {
    if (this.mode === 'ws') {
      // WebSocket 模式:转换为 AsyncGenerator
      const events: StreamEventData[] = [];
      let resolver: ((value: void) => void) | null = null;
      let isComplete = false;

      const callbacks: StreamCallback = {
        onToken: (token) => {
          events.push({ type: 'token', content: token });
          if (resolver) {
            const r = resolver;
            resolver = null;
            r();
          }
        },
        onToolCall: (toolCall) => {
          events.push({ type: 'tool_call', toolCall });
          if (resolver) {
            const r = resolver;
            resolver = null;
            r();
          }
        },
        onToolUpdate: (update) => {
          events.push({ type: 'tool_update', toolUpdate: update });
          if (resolver) {
            const r = resolver;
            resolver = null;
            r();
          }
        },
        onToolResult: (result) => {
          events.push({ type: 'tool_result', result });
          if (resolver) {
            const r = resolver;
            resolver = null;
            r();
          }
        },
        onComplete: (data) => {
          events.push({ type: 'complete', data });
          events.push({ type: 'end' });
          isComplete = true;
          if (resolver) {
            const r = resolver;
            resolver = null;
            r();
          }
        },
        onError: (error) => {
          events.push({ type: 'error', error: error.message });
          isComplete = true;
          if (resolver) {
            const r = resolver;
            resolver = null;
            r();
          }
        },
      };

      // 等待连接并发送消息
      await this.streamMessageWithCallback(request, callbacks);

      // 注意：不在这里发送 start 事件，因为 server 端会发送
      // start 事件会在 WebSocket 消息流中自动到达

      // 生成事件
      while (!isComplete || events.length > 0) {
        if (events.length > 0) {
          yield events.shift()!;
        } else if (!isComplete) {
          await new Promise<void>((resolve) => {
            resolver = resolve;
          });
        } else {
          break;
        }
      }
    } else {
      // HTTP SSE 模式
      yield* this.streamMessageHTTP(request);
    }
  }

  /**
   * 更新认证令牌
   */
  updateToken(token: string): void {
    this.httpClient.updateToken(token);
  }

  /**
   * 更新基础 URL
   */
  updateBaseUrl(baseUrl: string): void {
    this.httpClient.updateBaseUrl(baseUrl);
  }

  /**
   * 获取会话列表
   */
  async getSessions(): Promise<any[]> {
    if (this.mode === 'ws') {
      throw new Error('Sessions API is only available in HTTP mode');
    }
    return this.httpClient.getSessions();
  }

  /**
   * 获取会话详情
   */
  async getSession(sessionId: string): Promise<any> {
    if (this.mode === 'ws') {
      throw new Error('Session API is only available in HTTP mode');
    }
    return this.httpClient.getSession(sessionId);
  }

  /**
   * 删除会话
   */
  async deleteSession(sessionId: string): Promise<void> {
    if (this.mode === 'ws') {
      throw new Error('Session API is only available in HTTP mode');
    }
    return this.httpClient.deleteSession(sessionId);
  }
}

let chatServiceInstance: ChatService | null = null;

export function getChatService(): ChatService {
  if (!chatServiceInstance) {
    // BASE_URL is automatically set from vite.config.ts `base` option (e.g., '/_digidev' for subpath)
    const baseFromVite = import.meta.env.BASE_URL.replace(/\/$/, '');
    const isDev = import.meta.env.DEV;
    const httpBaseUrl = import.meta.env.VITE_API_BASE_URL || (isDev ? 'http://localhost:3001' : baseFromVite);
    const wsBaseUrl = import.meta.env.VITE_WS_BASE_URL || (isDev ? 'ws://localhost:3001' : baseFromVite);
    
    chatServiceInstance = new ChatService({
      mode: 'http',
      httpBaseUrl,
      wsBaseUrl,
    });
  }
  return chatServiceInstance;
}

export function resetChatService(): void {
  chatServiceInstance = null;
}

export default ChatService;
