/**
 * WebSocket Client
 *
 * 封装 WebSocket 通信,支持自动重连、事件订阅等
 */

export interface WebSocketMessage {
  type: 'connected' | 'start' | 'token' | 'tool_call' | 'tool_result' | 'complete' | 'end' | 'error' | 'gateway_tool_event';
  sessionId?: string;
  runId?: string;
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
  gatewayToolEvent?: {
    type: 'tool_call' | 'tool_result' | 'tool_update';
    runId: string;
    toolCallId: string;
    toolName: string;
    args?: string;
    result?: unknown;
    error?: string;
    meta?: string;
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

export interface SendMessageRequest {
  message: string;
  sessionId?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

type MessageHandler = (message: WebSocketMessage) => void;
type ConnectionHandler = () => void;
type ErrorHandler = (error: Event) => void;

export class WSClient {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectInterval = 3000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isManualClose = false;
  private messageHandlers = new Set<MessageHandler>();
  private connectionHandlers = new Set<ConnectionHandler>();
  private disconnectionHandlers = new Set<ConnectionHandler>();
  private errorHandlers = new Set<ErrorHandler>();

  constructor(url: string) {
    this.url = url;
  }

  private connectionPromise: Promise<void> | null = null;
  private connectionResolver: (() => void) | null = null;

  /**
   * 连接 WebSocket
   */
  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
      return;
    }

    this.isManualClose = false;
    this.ws = new WebSocket(this.url);
    
    // Set binary type to arraybuffer to avoid Blob parsing issues
    this.ws.binaryType = 'arraybuffer';

    // 创建连接 Promise
    this.connectionPromise = new Promise((resolve) => {
      this.connectionResolver = resolve;
    });

    this.ws.onopen = () => {
      console.log('[WS] Connected');
      this.reconnectAttempts = 0;
      this.connectionHandlers.forEach(handler => handler());
      // 解决连接 Promise
      if (this.connectionResolver) {
        this.connectionResolver();
        this.connectionResolver = null;
      }
    };

    this.ws.onmessage = (event) => {
      try {
        let data: string;
        
        // Handle ArrayBuffer data (from binaryType = 'arraybuffer')
        if (event.data instanceof ArrayBuffer) {
          data = new TextDecoder().decode(event.data);
        } else if (typeof event.data === 'string') {
          data = event.data;
        } else {
          console.error('[WS] Unexpected data type:', typeof event.data);
          return;
        }
        
        const message: WebSocketMessage = JSON.parse(data);
        this.messageHandlers.forEach(handler => handler(message));
      } catch (error) {
        console.error('[WS] Failed to parse message:', error);
      }
    };

    this.ws.onclose = () => {
      console.log('[WS] Disconnected');
      this.disconnectionHandlers.forEach(handler => handler());
      this.ws = null;

      // 自动重连
      if (!this.isManualClose && this.reconnectAttempts < this.maxReconnectAttempts) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (error) => {
      console.error('[WS] Error:', error);
      this.errorHandlers.forEach(handler => handler(error));
    };
  }

  /**
   * 调度重连
   */
  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    this.reconnectAttempts++;
    console.log(`[WS] Reconnecting... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, this.reconnectInterval);
  }

  /**
   * 断开连接
   */
  disconnect(): void {
    this.isManualClose = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /**
   * 等待 WebSocket 连接打开
   */
  async waitForOpen(timeout: number = 5000): Promise<void> {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }
    if (!this.connectionPromise) {
      throw new Error('WebSocket is not connecting');
    }
    return Promise.race([
      this.connectionPromise,
      new Promise<void>((_, reject) => {
        setTimeout(() => reject(new Error('WebSocket connection timeout')), timeout);
      }),
    ]);
  }

  /**
   * 发送消息
   */
  send(message: SendMessageRequest): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not connected');
    }

    // 包装为后端期望的格式
    const wrappedMessage = {
      type: 'chat',
      data: message
    };

    this.ws.send(JSON.stringify(wrappedMessage));
  }

  /**
   * 订阅消息
   */
  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  /**
   * 订阅连接事件
   */
  onConnect(handler: ConnectionHandler): () => void {
    this.connectionHandlers.add(handler);
    return () => this.connectionHandlers.delete(handler);
  }

  /**
   * 订阅断开事件
   */
  onDisconnect(handler: ConnectionHandler): () => void {
    this.disconnectionHandlers.add(handler);
    return () => this.disconnectionHandlers.delete(handler);
  }

  /**
   * 订阅错误事件
   */
  onError(handler: ErrorHandler): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }

  /**
   * 获取连接状态
   */
  get connected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * 获取连接状态描述
   */
  get readyState(): string {
    if (!this.ws) return 'DISCONNECTED';

    switch (this.ws.readyState) {
      case WebSocket.CONNECTING:
        return 'CONNECTING';
      case WebSocket.OPEN:
        return 'CONNECTED';
      case WebSocket.CLOSING:
        return 'CLOSING';
      case WebSocket.CLOSED:
        return 'DISCONNECTED';
      default:
        return 'UNKNOWN';
    }
  }
}

let wsClientInstance: WSClient | null = null;

export function getWSClient(url: string): WSClient {
  if (!wsClientInstance) {
    wsClientInstance = new WSClient(url);
  }
  return wsClientInstance;
}

export function resetWSClient(): void {
  if (wsClientInstance) {
    wsClientInstance.disconnect();
    wsClientInstance = null;
  }
}

export default WSClient;
