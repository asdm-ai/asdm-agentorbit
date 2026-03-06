/**
 * OpenClaw Gateway Tool Event Service
 *
 * Manages connection to OpenClaw Gateway and broadcasts tool events to frontend clients
 */

import { OpenClawWs, OpenClawWsOptions, AgentEventPayload } from './openclaw-ws.js';
import { EventEmitter } from 'events';
import { getGatewayAuthConfig } from './index.js';

export interface GatewayToolEventConfig {
  gatewayUrl?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  autoConnect?: boolean;
  enabled?: boolean;
}

/**
 * Tool event data structure for frontend clients
 */
export interface ToolEventFrontend {
  type: 'tool_call' | 'tool_result' | 'tool_update';
  runId: string;
  toolCallId: string;
  toolName: string;
  args?: string;
  result?: unknown;
  error?: string;
  meta?: string;
}

/**
 * OpenClaw Gateway Tool Event Service
 *
 * Connects to OpenClaw Gateway with tool-events capability and forwards tool events to frontend
 */
export class GatewayToolEventService extends EventEmitter {
  private openclawWs: OpenClawWs | null = null;
  private config: GatewayToolEventConfig;
  private connected = false;

  constructor(config: GatewayToolEventConfig = {}) {
    super();
    this.config = {
      gatewayUrl: config.gatewayUrl || process.env.OPENCLAW_GATEWAY_WS_URL || 'ws://localhost:18789/ws',
      reconnectInterval: config.reconnectInterval || parseInt(process.env.GATEWAY_TOOL_EVENTS_RECONNECT_INTERVAL || '5000'),
      maxReconnectAttempts: config.maxReconnectAttempts || parseInt(process.env.GATEWAY_TOOL_EVENTS_MAX_RECONNECT_ATTEMPTS || '10'),
      autoConnect: config.autoConnect !== false,
      enabled: config.enabled ?? process.env.GATEWAY_TOOL_EVENTS_ENABLED !== 'false',
    };
  }

  /**
   * Start the service and connect to Gateway
   */
  async start(): Promise<void> {
    if (!this.config.enabled) {
      console.log('[GatewayToolEvent] Service is disabled, skipping connection');
      return;
    }

    console.log('[GatewayToolEvent] Starting service...');

    const authConfig = getGatewayAuthConfig();
    const wsOptions: OpenClawWsOptions = {
      url: this.config.gatewayUrl!,
      reconnectInterval: this.config.reconnectInterval,
      maxReconnectAttempts: this.config.maxReconnectAttempts,
      autoConnect: false, // We'll connect with gateway protocol
      caps: ['tool-events'], // Declare tool-events capability
      clientId: 'gateway-client', // Must be a valid GatewayClientId
      clientVersion: '1.0.0',
      role: 'operator',
      scopes: ['operator.admin'],
      ...authConfig,
    };

    this.openclawWs = new OpenClawWs(wsOptions);

    // Setup event handlers
    this.setupEventHandlers();

    // Connect with Gateway protocol
    try {
      await this.openclawWs.connectWithGateway();
      this.connected = true;
      console.log('[GatewayToolEvent] Connected to OpenClaw Gateway with tool-events capability');
      this.emit('started');
    } catch (error) {
      console.error('[GatewayToolEvent] Failed to connect:', error);
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Setup event handlers for OpenClawWs
   */
  private setupEventHandlers(): void {
    if (!this.openclawWs) return;

    // Connection events
    this.openclawWs.on('gateway_connected', (result) => {
      console.log('[GatewayToolEvent] Gateway connected:', result);
      this.emit('gateway_connected', result);
    });

    this.openclawWs.on('connected', () => {
      console.log('[GatewayToolEvent] WebSocket connected');
      this.emit('ws_connected');
    });

    this.openclawWs.on('disconnected', (code, reason) => {
      console.log(`[GatewayToolEvent] Disconnected: ${code} - ${reason}`);
      this.connected = false;
      this.emit('disconnected', code, reason);
    });

    this.openclawWs.on('error', (error) => {
      console.error('[GatewayToolEvent] Error:', error);
      this.emit('error', error);
    });

    // Tool event handlers
    this.openclawWs.onAgentToolStart((payload) => {
      const toolEvent = this.convertToToolEventFrontend(payload, 'tool_call');
      console.log(`[GatewayToolEvent] Tool start: ${toolEvent.toolName}`);
      this.emit('tool_event', toolEvent);
    });

    this.openclawWs.onAgentToolUpdate((payload) => {
      const toolEvent = this.convertToToolEventFrontend(payload, 'tool_update');
      console.log(`[GatewayToolEvent] Tool update: ${toolEvent.toolName}`);
      this.emit('tool_event', toolEvent);
    });

    this.openclawWs.onAgentToolResult((payload) => {
      const toolEvent = this.convertToToolEventFrontend(payload, 'tool_result');
      console.log(`[GatewayToolEvent] Tool result: ${toolEvent.toolName} - ${payload.data.isError ? 'ERROR' : 'SUCCESS'}`);
      this.emit('tool_event', toolEvent);
    });
  }

  /**
   * Convert AgentEventPayload to ToolEventFrontend format
   */
  private convertToToolEventFrontend(payload: AgentEventPayload, type: 'tool_call' | 'tool_result' | 'tool_update'): ToolEventFrontend {
    const toolEvent: ToolEventFrontend = {
      type,
      runId: payload.runId,
      toolCallId: payload.data.toolCallId,
      toolName: payload.data.name,
      meta: payload.data.meta,
    };

    if (payload.data.args) {
      toolEvent.args = JSON.stringify(payload.data.args);
    }

    if (payload.data.result !== undefined) {
      toolEvent.result = payload.data.result;
    }

    if (payload.data.isError) {
      toolEvent.error = 'Tool execution failed';
      if (typeof payload.data.result === 'string') {
        toolEvent.error = payload.data.result;
      }
    }

    return toolEvent;
  }

  /**
   * Subscribe to tool events
   */
  onToolEvent(handler: (event: ToolEventFrontend) => void): () => void {
    this.on('tool_event', handler);
    return () => this.off('tool_event', handler);
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connected && this.openclawWs?.isGatewayConnected === true;
  }

  /**
   * Check if the service is enabled
   */
  isEnabled(): boolean {
    return this.config.enabled ?? true;
  }

  /**
   * Stop the service and disconnect
   */
  stop(): void {
    console.log('[GatewayToolEvent] Stopping service...');
    if (this.openclawWs) {
      this.openclawWs.close();
      this.openclawWs = null;
    }
    this.connected = false;
    console.log('[GatewayToolEvent] Service stopped');
    this.emit('stopped');
  }

  /**
   * Get the underlying OpenClawWs instance
   */
  getOpenClawWs(): OpenClawWs | null {
    return this.openclawWs;
  }
}

// Singleton instance
let gatewayToolEventService: GatewayToolEventService | null = null;

/**
 * Get the singleton instance of GatewayToolEventService
 */
export function getGatewayToolEventService(): GatewayToolEventService {
  if (!gatewayToolEventService) {
    gatewayToolEventService = new GatewayToolEventService();
  }
  return gatewayToolEventService;
}

/**
 * Reset the singleton instance (useful for testing)
 */
export function resetGatewayToolEventService(): void {
  if (gatewayToolEventService) {
    gatewayToolEventService.stop();
    gatewayToolEventService = null;
  }
}

export default GatewayToolEventService;
