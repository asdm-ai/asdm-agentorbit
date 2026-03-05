/**
 * OpenClaw WebSocket Connection Manager
 * Handles connection, auto-reconnect, RPC (JSON-RPC 2.0), event subscriptions, and timeouts
 */

import { WebSocket } from 'ws';
import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';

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

  constructor(options: OpenClawWsOptions) {
    super();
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
   * Setup WebSocket event handlers
   */
  private setupEventHandlers(): void {
    if (!this.ws) return;

    this.ws.on('open', () => {
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      this.emit('connected');
    });

    this.ws.on('message', (data: Buffer) => {
      this.handleMessage(data.toString());
    });

    this.ws.on('close', (code: number, reason: Buffer) => {
      this.isConnecting = false;
      this.emit('disconnected', code, reason.toString());

      if (!this.isClosing) {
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
      const message = JSON.parse(data) as JsonRpcMessage;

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
    // Emit as event
    this.emit('event', notification.method, notification.params);
    this.emit(`event:${notification.method}`, notification.params);

    // Call registered handlers
    const handlers = this.eventHandlers.get(notification.method);
    if (handlers) {
      handlers.forEach((handler) => {
        try {
          handler(notification.params);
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
}

export default OpenClawWs;
