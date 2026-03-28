/**
 * WebSocket Client with JSON-RPC support
 *
 * Supports OpenClaw Gateway's JSON-RPC protocol for sessions, chat, config, etc.
 * Also supports exponential backoff reconnection and network status detection.
 */

// ─── JSON-RPC Types ───────────────────────────────────────────────

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcSuccessResponse {
  jsonrpc: '2.0';
  id: number;
  result: unknown;
}

export interface JsonRpcErrorResponse {
  jsonrpc: '2.0';
  id: number;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface JsonRpcEvent {
  jsonrpc?: '2.0';
  event: string;
  data?: unknown;
  ts?: number;
  sessionKey?: string;
  [key: string]: unknown;
}

export type JsonRpcMessage = JsonRpcRequest | JsonRpcSuccessResponse | JsonRpcErrorResponse | JsonRpcEvent;

export type EventHandler = (event: JsonRpcEvent) => void;

// ─── Legacy WebSocket message types (kept for backward compat) ──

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

// ─── Reconnect configuration ─────────────────────────────────────

const DEFAULT_BASE_DELAY = 1000;    // 1s
const DEFAULT_MAX_DELAY = 30000;    // 30s
const DEFAULT_MAX_ATTEMPTS = 10;

export class WSClient {
  private ws: WebSocket | null = null;
  private url: string;

  // Reconnect
  private reconnectAttempts = 0;
  private maxReconnectAttempts: number;
  private baseDelay: number;
  private maxDelay: number;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isManualClose = false;

  // Gateway request/response (uses string IDs matching Gateway's frame protocol)
  private nextRequestId = 1;
  private pendingRequests = new Map<string, {
    resolve: (result: unknown) => void;
    reject: (error: Error) => void;
    timeoutTimer: ReturnType<typeof setTimeout>;
  }>();
  private eventHandlers = new Map<string, Set<EventHandler>>();

  // Legacy message handlers (backward compat)
  private messageHandlers = new Set<MessageHandler>();
  private connectionHandlers = new Set<ConnectionHandler>();
  private reconnectionHandlers = new Set<ConnectionHandler>();
  private disconnectionHandlers = new Set<ConnectionHandler>();
  private errorHandlers = new Set<ErrorHandler>();

  // Connection promise
  private connectionPromise: Promise<void> | null = null;
  private connectionResolver: (() => void) | null = null;

  // Network status
  private _isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  constructor(url: string, options?: {
    maxReconnectAttempts?: number;
    baseDelay?: number;
    maxDelay?: number;
  }) {
    this.url = url;
    this.maxReconnectAttempts = options?.maxReconnectAttempts ?? DEFAULT_MAX_ATTEMPTS;
    this.baseDelay = options?.baseDelay ?? DEFAULT_BASE_DELAY;
    this.maxDelay = options?.maxDelay ?? DEFAULT_MAX_DELAY;

    // Listen for network status changes
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }
  }

  // ─── Network status ────────────────────────────────────────────

  private handleOnline = (): void => {
    this._isOnline = true;
    console.log('[WS] Network back online');
    // Reset attempts and try to reconnect immediately
    if (!this.connected && !this.isManualClose) {
      this.reconnectAttempts = 0;
      this.clearReconnectTimer();
      this.connect();
    }
  };

  private handleOffline = (): void => {
    this._isOnline = false;
    console.log('[WS] Network offline, pausing reconnect');
    this.clearReconnectTimer();
  };

  get isOnline(): boolean {
    return this._isOnline;
  }

  // ─── Connection ────────────────────────────────────────────────

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
      return;
    }

    // Don't attempt to connect if offline
    if (!this._isOnline) {
      console.log('[WS] Skipping connect — network is offline');
      return;
    }

    this.isManualClose = false;
    this.ws = new WebSocket(this.url);
    this.ws.binaryType = 'arraybuffer';

    // Create connection promise
    this.connectionPromise = new Promise((resolve) => {
      this.connectionResolver = resolve;
    });

    this.ws.onopen = () => {
      const wasReconnect = this.reconnectAttempts > 0;
      console.log(`[WS] Connected${wasReconnect ? ' (reconnected)' : ''}`);
      this.reconnectAttempts = 0;

      // Resolve connection promise
      if (this.connectionResolver) {
        this.connectionResolver();
        this.connectionResolver = null;
      }

      // Notify connection handlers
      this.connectionHandlers.forEach(handler => handler());

      // Notify reconnection handlers (only on reconnect, not first connect)
      if (wasReconnect) {
        this.reconnectionHandlers.forEach(handler => handler());
      }
    };

    this.ws.onmessage = (event) => {
      try {
        let data: string;
        if (event.data instanceof ArrayBuffer) {
          data = new TextDecoder().decode(event.data);
        } else if (typeof event.data === 'string') {
          data = event.data;
        } else {
          return;
        }

        const parsed = JSON.parse(data);
        this.handleIncomingMessage(parsed);
      } catch (error) {
        console.error('[WS] Failed to parse message:', error);
      }
    };

    this.ws.onclose = () => {
      console.log('[WS] Disconnected');
      this.disconnectionHandlers.forEach(handler => handler());

      // Reject all pending requests
      for (const [, entry] of this.pendingRequests) {
        clearTimeout(entry.timeoutTimer);
        entry.reject(new Error('WebSocket disconnected'));
      }
      this.pendingRequests.clear();

      this.ws = null;

      // Auto reconnect if not manual close
      if (!this.isManualClose && this.reconnectAttempts < this.maxReconnectAttempts) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (error) => {
      console.error('[WS] Error:', error);
      this.errorHandlers.forEach(handler => handler(error));
    };
  }

  disconnect(): void {
    this.isManualClose = true;
    this.clearReconnectTimer();

    // Reject all pending requests
    for (const [, entry] of this.pendingRequests) {
      clearTimeout(entry.timeoutTimer);
      entry.reject(new Error('WebSocket manually disconnected'));
    }
    this.pendingRequests.clear();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  updateUrl(url: string): void {
    this.url = url;
  }

  // ─── Gateway RPC methods ──────────────────────────────────────

  /**
   * Send a Gateway RPC request and wait for the response.
   * Uses Gateway's frame protocol: { type: "req", id, method, params }
   * Response frame: { type: "res", id, ok, payload, error }
   */
  async call<T = unknown>(method: string, params?: Record<string, unknown>, timeoutMs: number = 30000): Promise<T> {
    await this.waitForOpen();

    const id = String(this.nextRequestId++);
    const request = {
      type: 'req' as const,
      id,
      method,
      ...(params !== undefined ? { params } : {}),
    };

    return new Promise<T>((resolve, reject) => {
      const timeoutTimer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Gateway request "${method}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pendingRequests.set(id, {
        resolve: resolve as (result: unknown) => void,
        reject,
        timeoutTimer,
      });

      this.sendRaw(request);
    });
  }

  /**
   * Send a Gateway notification (no id, no response expected).
   */
  notify(method: string, params?: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not connected');
    }
    const notification = {
      type: 'req' as const,
      method,
      ...(params !== undefined ? { params } : {}),
    };
    this.sendRaw(notification);
  }

  /**
   * Subscribe to a Gateway event by name (e.g., 'sessions.changed', 'chat', 'session.message').
   */
  onEvent(event: string, handler: EventHandler): () => void {
    let handlers = this.eventHandlers.get(event);
    if (!handlers) {
      handlers = new Set();
      this.eventHandlers.set(event, handlers);
    }
    handlers.add(handler);
    return () => handlers!.delete(handler);
  }

  // ─── Legacy send method (backward compat) ─────────────────────

  send(message: SendMessageRequest): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not connected');
    }
    const wrappedMessage = {
      type: 'chat',
      data: message,
    };
    this.sendRaw(wrappedMessage);
  }

  // ─── Message routing ───────────────────────────────────────────

  private handleIncomingMessage(parsed: unknown): void {
    const msg = parsed as Record<string, unknown>;

    // Gateway response frame: { type: "res", id, ok, payload, error }
    if (msg.type === 'res' && typeof msg.id === 'string') {
      const entry = this.pendingRequests.get(msg.id);
      if (entry) {
        this.pendingRequests.delete(msg.id);
        clearTimeout(entry.timeoutTimer);

        if (msg.error) {
          const err = msg.error as { code?: string | number; message?: string; data?: unknown };
          entry.reject(new Error(`Gateway error ${err.code ?? 'unknown'}: ${err.message ?? JSON.stringify(err)}`));
        } else if (msg.ok) {
          entry.resolve(msg.payload);
        } else {
          entry.reject(new Error(`Gateway request failed: ${JSON.stringify(msg.payload ?? msg.error)}`));
        }
      }
      return;
    }

    // Gateway event frame: { type: "event", event, payload, ... }
    if (typeof msg.event === 'string') {
      const event = msg as JsonRpcEvent;
      const handlers = this.eventHandlers.get(event.event);
      if (handlers) {
        handlers.forEach(handler => handler(event));
      }
      const wildcardHandlers = this.eventHandlers.get('*');
      if (wildcardHandlers) {
        wildcardHandlers.forEach(handler => handler(event));
      }
      return;
    }

    // Legacy message format (has 'type' field but not 'res' or 'event')
    if (typeof msg.type === 'string' && msg.type !== 'res' && msg.type !== 'event') {
      const legacyMsg = msg as unknown as WebSocketMessage;
      this.messageHandlers.forEach(handler => handler(legacyMsg));
      return;
    }

    // Ignore unrecognised frames silently (e.g. 'ack' heartbeats, 'tick' events)
  }

  private sendRaw(data: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket is not connected');
    }
    this.ws.send(JSON.stringify(data));
  }

  // ─── Reconnect with exponential backoff ────────────────────────

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    this.reconnectAttempts++;
    const delay = this.calculateReconnectDelay();

    console.log(`[WS] Reconnecting in ${Math.round(delay / 1000)}s... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  private calculateReconnectDelay(): number {
    // Exponential backoff: baseDelay * 2^(attempt-1), capped at maxDelay
    const exponential = this.baseDelay * Math.pow(2, this.reconnectAttempts - 1);
    const capped = Math.min(exponential, this.maxDelay);
    // Add jitter: ±20%
    const jitter = capped * (0.8 + Math.random() * 0.4);
    return Math.round(jitter);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  get currentReconnectDelay(): number {
    if (this.reconnectAttempts === 0) return 0;
    return this.calculateReconnectDelay();
  }

  // ─── Wait for connection ───────────────────────────────────────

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

  // ─── Event subscriptions ───────────────────────────────────────

  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onConnect(handler: ConnectionHandler): () => void {
    this.connectionHandlers.add(handler);
    return () => this.connectionHandlers.delete(handler);
  }

  onReconnect(handler: ConnectionHandler): () => void {
    this.reconnectionHandlers.add(handler);
    return () => this.reconnectionHandlers.delete(handler);
  }

  onDisconnect(handler: ConnectionHandler): () => void {
    this.disconnectionHandlers.add(handler);
    return () => this.disconnectionHandlers.delete(handler);
  }

  onError(handler: ErrorHandler): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }

  // ─── State getters ─────────────────────────────────────────────

  get connected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  get readyState(): string {
    if (!this.ws) return 'DISCONNECTED';
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING: return 'CONNECTING';
      case WebSocket.OPEN: return 'CONNECTED';
      case WebSocket.CLOSING: return 'CLOSING';
      case WebSocket.CLOSED: return 'DISCONNECTED';
      default: return 'UNKNOWN';
    }
  }

  /**
   * Destroy the client and clean up event listeners.
   */
  destroy(): void {
    this.disconnect();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
    this.eventHandlers.clear();
    this.messageHandlers.clear();
    this.connectionHandlers.clear();
    this.reconnectionHandlers.clear();
    this.disconnectionHandlers.clear();
    this.errorHandlers.clear();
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
    wsClientInstance.destroy();
    wsClientInstance = null;
  }
}

export default WSClient;
