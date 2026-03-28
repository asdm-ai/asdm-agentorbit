/**
 * OpenClaw WebSocket Connection Manager
 * Handles connection, auto-reconnect, RPC (JSON-RPC 2.0), event subscriptions, and timeouts
 */

import { WebSocket } from 'ws';
import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import { createLogger } from '../utils/logger.js';

const log = createLogger('OpenClawWs');

// JSON-RPC 2.0 Types
interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params?: unknown;
}

type JsonRpcMessage = JsonRpcRequest | JsonRpcResponse | JsonRpcNotification;

// Configuration options
export interface OpenClawWsOptions {
  url: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  requestTimeout?: number;
  autoConnect?: boolean;
  // Gateway protocol options
  caps?: string[];
  clientId?: string;
  clientVersion?: string;
  role?: string;
  scopes?: string[];
  // Gateway authentication options (use one of these based on Gateway config)
  token?: string;        // Gateway token (auth.token)
  deviceToken?: string;  // Device token for paired devices (auth.deviceToken)
  password?: string;     // Gateway password (auth.password)
}

// Gateway connect parameters
export interface GatewayConnectParams {
  minProtocol: number;
  maxProtocol: number;
  client: {
    id: string;
    displayName?: string;
    version: string;
    platform: string;
    deviceFamily?: string;
    modelIdentifier?: string;
    mode: string;
    instanceId?: string;
  };
  caps?: string[];
  role?: string;
  scopes?: string[];
  auth?: {
    token?: string;
    deviceToken?: string;
    password?: string;
  };
}

// Agent event payload structure
export interface AgentEventPayload {
  runId: string;
  seq: number;
  stream: string;
  ts: number;
  sessionKey?: string;
  data: {
    phase: 'start' | 'update' | 'result';
    name: string;
    toolCallId: string;
    args: Record<string, unknown>;
    meta?: string;
    isError?: boolean;
    result?: unknown;
    partialResult?: unknown;
  };
}

// Pending request tracking
interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: NodeJS.Timeout;
  method: string;
}

export class OpenClawWs extends EventEmitter {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectInterval: number;
  private maxReconnectAttempts: number;
  private requestTimeout: number;
  private reconnectAttempts = 0;
  private isConnecting = false;
  private isClosing = false;
  private pendingRequests = new Map<string | number, PendingRequest>();
  private eventHandlers = new Map<string, Set<(data: unknown) => void>>();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private options: OpenClawWsOptions;
  private gatewayConnected = false;

  constructor(options: OpenClawWsOptions) {
    super();
    this.options = options;
    this.url = options.url;
    this.reconnectInterval = options.reconnectInterval ?? 5000;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 10;
    this.requestTimeout = options.requestTimeout ?? 30000;

    if (options.autoConnect !== false) {
      this.connect();
    }
  }

  /**
   * Check if connected
   */
  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Connect to WebSocket server
   */
  connect(): void {
    if (this.isConnecting || this.connected) {
      return;
    }

    this.isConnecting = true;
    this.emit('connecting');

    try {
      this.ws = new WebSocket(this.url);
      this.setupEventHandlers();
    } catch (error) {
      this.isConnecting = false;
      this.emit('error', error);
      this.scheduleReconnect();
    }
  }

  /**
   * Connect with Gateway protocol and declare capabilities
   * This is required to receive tool events from OpenClaw Gateway
   */
  async connectWithGateway(): Promise<unknown> {
    // Create a promise that resolves when we get the connect response
    const connectPromise = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Gateway connect timeout'));
      }, this.requestTimeout);

      const onResult = (result: unknown) => {
        cleanup();
        this.gatewayConnected = true;
        log.info('Gateway connected with caps:', this.options.caps);
        this.emit('gateway_connected', result);
        resolve(result);
      };

      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };

      const onDisconnected = () => {
        cleanup();
        reject(new Error('Connection closed during connect'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        this.off('gateway_connected', onResult);
        this.off('error', onError);
        this.off('disconnected', onDisconnected);
      };

      this.once('gateway_connected', onResult);
      this.once('error', onError);
      this.once('disconnected', onDisconnected);
    });

    // Establish WebSocket connection (will wait for challenge)
    this.connect();

    return connectPromise;
  }

  private connectNonce: string | null = null;
  private connectSent = false;

  /**
   * Build auth params for Gateway connection
   * Priority: token > deviceToken > password
   */
  private buildAuthParams(): { token?: string; deviceToken?: string; password?: string } | undefined {
    if (this.options.token) {
      return { token: this.options.token };
    }
    if (this.options.deviceToken) {
      return { deviceToken: this.options.deviceToken };
    }
    if (this.options.password) {
      return { password: this.options.password };
    }
    return undefined;
  }

  /**
   * Send connect frame after receiving challenge
   */
  private sendConnectFrameWithChallenge(): void {
    if (this.connectSent || !this.connectNonce) {
      return;
    }
    this.connectSent = true;

    const connectParams: GatewayConnectParams = {
      minProtocol: 3,
      maxProtocol: 3,
      client: {
        id: this.options.clientId || 'gateway-client', // Must be one of: webchat-ui, openclaw-control-ui, webchat, cli, gateway-client, openclaw-macos, openclaw-ios, openclaw-android, node-host, test, fingerprint, openclaw-probe
        version: this.options.clientVersion || '1.0.0',
        platform: 'node',
        mode: 'backend', // Must be one of: webchat, cli, ui, backend, node, probe, test
      },
      caps: this.options.caps || ['tool-events'],
      role: this.options.role || 'operator',
      scopes: this.options.scopes || ['operator.admin'],
      // Build auth object based on provided credentials
      auth: this.buildAuthParams(),
    };

    const id = randomUUID();
    // Gateway uses its own frame format, not JSON-RPC 2.0
    const request = {
      type: 'req',
      id,
      method: 'connect',
      params: connectParams,
    };

    log.debug('Sending connect frame with auth:', JSON.stringify({ ...connectParams, auth: connectParams.auth ? '[REDACTED]' : undefined }));

    // Store pending request to wait for response
    const timer = setTimeout(() => {
      this.pendingRequests.delete(id);
      this.emit('error', new Error('Gateway connect timeout'));
    }, this.requestTimeout);

    this.pendingRequests.set(id, {
      resolve: (result) => {
        this.gatewayConnected = true;
        log.debug('Connect response:', result);
        this.emit('gateway_connected', result);
      },
      reject: (error) => {
        log.error('Connect failed:', error);
        this.emit('error', error);
      },
      timer,
      method: 'connect',
    });

    try {
      this.ws!.send(JSON.stringify(request));
    } catch (error) {
      clearTimeout(timer);
      this.pendingRequests.delete(id);
      this.emit('error', error);
    }
  }

  /**
   * Setup WebSocket event handlers
   */
  private setupEventHandlers(): void {
    if (!this.ws) return;

    this.ws.on('open', () => {
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      this.emit('connected');
      // Gateway protocol: wait for connect.challenge event
    });

    this.ws.on('message', (data: Buffer) => {
      this.handleMessage(data.toString());
    });

    this.ws.on('close', (code: number, reason: Buffer) => {
      log.debug(`Connection closed: code=${code}, reason=${reason.toString()}`);
      this.isConnecting = false;
      this.gatewayConnected = false;
      // Reset connect state for reconnection
      this.connectSent = false;
      this.connectNonce = null;
      this.emit('disconnected', code, reason.toString());

      // Don't retry on auth failure (1008) or policy violation (1003) — permanent config errors
      if (!this.isClosing && code !== 1008 && code !== 1003) {
        this.scheduleReconnect();
      }
    });

    this.ws.on('error', (error: Error) => {
      this.isConnecting = false;
      this.emit('error', error);
    });

    this.ws.on('ping', () => {
      this.ws?.pong();
    });
  }

  /**
   * Handle incoming WebSocket message
   */
  private handleMessage(data: string): void {
    try {
      // Smart logging: truncate long messages but indicate truncation
      const maxLogLength = 1000;
      if (data.length <= maxLogLength) {
        log.debug('Received message [WS]:', data);
      } else {
        // For long messages (like health events), log a summary
        try {
          const parsed = JSON.parse(data);
          if (parsed.type === 'event' && parsed.event === 'health') {
            log.debug('Received message [WS]: health event, length:', data.length);
          } else {
            log.debug('Received message [WS]:', data.substring(0, maxLogLength), `... (${data.length} chars total)`);
          }
        } catch {
          log.debug('Received message [WS]:', data.substring(0, maxLogLength), `... (${data.length} chars total)`);
        }
      }
      const parsed = JSON.parse(data);

      // Handle Gateway event frame format: {"type":"event","event":"...","payload":{...}}
      if (parsed.type === 'event') {
        if (parsed.event === 'connect.challenge') {
          const payload = parsed.payload as { nonce?: string; ts?: number };
          if (payload.nonce) {
            log.debug('Received connect.challenge, nonce:', payload.nonce.substring(0, 8) + '...');
            this.connectNonce = payload.nonce;
            this.sendConnectFrameWithChallenge();
          }
          return;
        }
        // Handle other events (agent events, etc.)
        this.handleEventFrame(parsed);
        return;
      }

      // Handle Gateway response frame format: {"type":"res","id":"...","ok":true,"payload":{...}}
      if (parsed.type === 'res') {
        this.handleResponseFrame(parsed);
        return;
      }

      // Fallback: Handle JSON-RPC format (for backward compatibility)
      const message = parsed as JsonRpcMessage;

      // Check if it's a response (has id and either result or error)
      if (
        ('id' in message && (message as JsonRpcResponse).result !== undefined) ||
        ('id' in message && (message as JsonRpcResponse).error !== undefined)
      ) {
        this.handleResponse(message as JsonRpcResponse);
      }
      // Check if it's a notification (has method but no id)
      else if ('method' in message && !('id' in message)) {
        this.handleNotification(message as JsonRpcNotification);
      }
    } catch (error) {
      this.emit('error', new Error(`Failed to parse message: ${error}`));
    }
  }

  /**
   * Handle Gateway response frame: {"type":"res","id":"...","ok":true,"payload":{...}}
   */
  private handleResponseFrame(frame: { id: string; ok: boolean; payload?: unknown; error?: { message: string; code?: string } }): void {
    const pending = this.pendingRequests.get(frame.id);
    if (!pending) {
      return;
    }

    // Clear timeout
    clearTimeout(pending.timer);
    this.pendingRequests.delete(frame.id);

    if (!frame.ok || frame.error) {
      const error = new Error(frame.error?.message || 'Unknown error');
      if (frame.error?.code) {
        (error as Error & { code: string }).code = frame.error.code;
      }
      pending.reject(error);
    } else {
      pending.resolve(frame.payload);
    }
  }

  /**
   * Handle Gateway event frame: {"type":"event","event":"...","payload":{...}}
   */
  private handleEventFrame(frame: { event: string; payload?: unknown; seq?: number }): void {
    const eventName = frame.event;
    const params = frame.payload;

    // Special handling for agent events (tool events)
    if (eventName === 'agent' && params && typeof params === 'object') {
      const payload = params as AgentEventPayload;

      // Emit specialized events for tool stream
      if (payload.stream === 'tool') {
        this.emit('agent:tool', payload);
        this.emit(`agent:tool:${payload.data.phase}`, payload);
      }

      // Emit generic agent event
      this.emit('agent:event', payload);
    }

    // Emit as the event name directly (for chat events, etc.)
    this.emit(eventName, params);

    // Emit as generic event
    this.emit('event', eventName, params);
    this.emit(`event:${eventName}`, params);

    // Call registered handlers (legacy support)
    const handlers = this.eventHandlers.get(eventName);
    if (handlers) {
      handlers.forEach((handler) => {
        try {
          handler(params);
        } catch (error) {
          this.emit('error', error);
        }
      });
    }
  }

  /**
   * Handle JSON-RPC response
   */
  private handleResponse(response: JsonRpcResponse): void {
    const pending = this.pendingRequests.get(response.id);
    if (!pending) {
      return;
    }

    // Clear timeout
    clearTimeout(pending.timer);
    this.pendingRequests.delete(response.id);

    if (response.error) {
      const error = new Error(response.error.message);
      (error as Error & { code: number }).code = response.error.code;
      pending.reject(error);
    } else {
      pending.resolve(response.result);
    }
  }

  /**
   * Handle JSON-RPC notification (event)
   */
  private handleNotification(notification: JsonRpcNotification): void {
    const method = notification.method;
    const params = notification.params;

    // Special handling for agent events (tool events)
    if (method === 'agent' && params && typeof params === 'object') {
      const payload = params as AgentEventPayload;

      // Emit specialized events for tool stream
      if (payload.stream === 'tool') {
        this.emit('agent:tool', payload);
        this.emit(`agent:tool:${payload.data.phase}`, payload);
      }

      // Emit generic agent event
      this.emit('agent:event', payload);
    }

    // Emit as the method name directly (for chat events, etc.)
    this.emit(method, params);

    // Emit as generic event
    this.emit('event', method, params);
    this.emit(`event:${method}`, params);

    // Call registered handlers (legacy support)
    const handlers = this.eventHandlers.get(method);
    if (handlers) {
      handlers.forEach((handler) => {
        try {
          handler(params);
        } catch (error) {
          this.emit('error', error);
        }
      });
    }
  }

  /**
   * Schedule reconnection attempt
   */
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit('error', new Error('Max reconnection attempts reached'));
      return;
    }

    this.reconnectAttempts++;
    this.emit('reconnecting', this.reconnectAttempts, this.maxReconnectAttempts);

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, this.reconnectInterval);
  }

  /**
   * Send JSON-RPC request and wait for response
   * @param method - JSON-RPC method name
   * @param params - Method parameters
   * @param timeout - Optional timeout in milliseconds (overrides default)
   */
  async request(method: string, params?: unknown, timeout?: number): Promise<unknown> {
    if (!this.connected) {
      throw new Error('WebSocket not connected');
    }

    const id = randomUUID();
    const request: JsonRpcRequest = {
      jsonrpc: '2.0',
      id,
      method,
      params,
    };

    // Use provided timeout or fall back to default
    const requestTimeout = timeout ?? this.requestTimeout;

    return new Promise((resolve, reject) => {
      // Set timeout
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timeout: ${method}`));
      }, requestTimeout);

      // Store pending request
      this.pendingRequests.set(id, {
        resolve,
        reject,
        timer,
        method,
      });

      // Send request
      try {
        this.ws!.send(JSON.stringify(request));
      } catch (error) {
        clearTimeout(timer);
        this.pendingRequests.delete(id);
        reject(error);
      }
    });
  }

  /**
   * Send JSON-RPC notification (no response expected)
   */
  notify(method: string, params?: unknown): void {
    if (!this.connected) {
      throw new Error('WebSocket not connected');
    }

    const notification: JsonRpcNotification = {
      jsonrpc: '2.0',
      method,
      params,
    };

    this.ws!.send(JSON.stringify(notification));
  }

  /**
   * Subscribe to an event
   */
  subscribe(event: string, handler: (data: unknown) => void): () => void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, new Set());
    }

    this.eventHandlers.get(event)!.add(handler);

    // Return unsubscribe function
    return () => {
      this.eventHandlers.get(event)?.delete(handler);
    };
  }

  /**
   * Close connection
   */
  close(): void {
    this.isClosing = true;

    // Clear reconnect timer
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Reject all pending requests
    for (const [, pending] of this.pendingRequests) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Connection closed'));
    }
    this.pendingRequests.clear();

    // Close WebSocket
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.emit('closed');
  }

  /**
   * Get connection ID (for debugging)
   */
  getConnectionId(): string {
    // Generate a connection ID based on URL
    return `${this.url}-${Date.now()}`;
  }

  /**
   * Check if Gateway protocol is connected
   */
  get isGatewayConnected(): boolean {
    return this.gatewayConnected;
  }

  /**
   * Subscribe to agent tool events
   */
  onAgentToolStart(handler: (payload: AgentEventPayload) => void): () => void {
    this.on('agent:tool:start', handler);
    return () => this.off('agent:tool:start', handler);
  }

  /**
   * Subscribe to agent tool update events
   */
  onAgentToolUpdate(handler: (payload: AgentEventPayload) => void): () => void {
    this.on('agent:tool:update', handler);
    return () => this.off('agent:tool:update', handler);
  }

  /**
   * Subscribe to agent tool result events
   */
  onAgentToolResult(handler: (payload: AgentEventPayload) => void): () => void {
    this.on('agent:tool:result', handler);
    return () => this.off('agent:tool:result', handler);
  }

  /**
   * Subscribe to all agent tool events
   */
  onAgentTool(handler: (payload: AgentEventPayload) => void): () => void {
    this.on('agent:tool', handler);
    return () => this.off('agent:tool', handler);
  }

  // ==================== Gateway Request Methods ====================

  /**
   * Send Gateway-format request and wait for response
   * Gateway uses: {"type":"req","id":"...","method":"...","params":{...}}
   * Response is: {"type":"res","id":"...","ok":true,"payload":{...}}
   */
  async sendGatewayRequest(method: string, params?: unknown, timeout?: number): Promise<unknown> {
    if (!this.connected) {
      throw new Error('WebSocket not connected');
    }

    if (!this.gatewayConnected && method !== 'connect') {
      throw new Error('Gateway not connected - call connectWithGateway() first');
    }

    const id = randomUUID();
    const request = {
      type: 'req',
      id,
      method,
      params,
    };

    const requestTimeout = timeout ?? this.requestTimeout;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Gateway request timeout: ${method}`));
      }, requestTimeout);

      this.pendingRequests.set(id, {
        resolve,
        reject,
        timer,
        method,
      });

      try {
        this.ws!.send(JSON.stringify(request));
      } catch (error) {
        clearTimeout(timer);
        this.pendingRequests.delete(id);
        reject(error);
      }
    });
  }

  /**
   * Send chat.send request via Gateway WebSocket
   * This will register the connection as a tool event recipient
   */
  async chatSend(options: ChatSendOptions): Promise<ChatSendResponse> {
    const params: ChatSendParams = {
      sessionKey: options.sessionKey || 'main',
      message: options.message,
      idempotencyKey: options.idempotencyKey || randomUUID(),
      thinking: options.thinking,
      deliver: options.deliver,
      attachments: options.attachments,
      timeoutMs: options.timeoutMs,
    };

    const response = await this.sendGatewayRequest('chat.send', params, options.timeoutMs);
    return response as ChatSendResponse;
  }

  /**
   * Subscribe to chat events (chat delta, chat final)
   */
  onChatEvent(handler: (payload: ChatEventPayload) => void): () => void {
    this.on('chat', handler);
    return () => this.off('chat', handler);
  }
}

// ==================== Chat Types ====================

export interface ChatSendOptions {
  sessionKey?: string;
  message: string;
  idempotencyKey?: string;
  thinking?: string;
  deliver?: boolean;
  attachments?: Array<{
    type?: string;
    mimeType?: string;
    fileName?: string;
    content?: unknown;
  }>;
  timeoutMs?: number;
}

export interface ChatSendParams {
  sessionKey: string;
  message: string;
  idempotencyKey: string;
  thinking?: string;
  deliver?: boolean;
  attachments?: Array<{
    type?: string;
    mimeType?: string;
    fileName?: string;
    content?: unknown;
  }>;
  timeoutMs?: number;
}

export interface ChatSendResponse {
  runId: string;
  status: 'started' | 'in_flight' | 'ok' | 'error';
  ok?: boolean;
  aborted?: boolean;
  summary?: string;
}

export interface ChatEventPayload {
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

export default OpenClawWs;
