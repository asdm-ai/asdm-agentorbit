import { Router } from 'express';
import { Server as HTTPServer } from 'http';
import { WebSocket as WSWebSocket } from 'ws';
import {
  OpenClawWs,
  OpenClawWsOptions,
  AgentEventPayload,
  ChatEventPayload,
  ChatSendOptions,
} from '../services/openclaw-ws.js';
import { ToolEventFrontend } from '../services/gateway-tool-events.js';
import { getGatewayAuthConfig } from '../services/index.js';

const router: Router = Router();

// Dynamic import for WebSocket Server
const { Server: WSServer } = require('ws');

// WebSocket server instance
let wss: any | null = null;

// Client connection management
const clients = new Map<WSWebSocket, { id: string; sessionId?: string; currentRunId?: string }>();

// Gateway WebSocket client
let gatewayWs: OpenClawWs | null = null;

// Track accumulated text per runId to send only deltas
const runTextAccumulator = new Map<string, string>();

// Track which client initiated each run (runId -> WebSocket mapping)
const runToClient = new Map<string, WSWebSocket>();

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
  type: 'start' | 'token' | 'tool_call' | 'tool_result' | 'complete' | 'end' | 'error' | 'gateway_tool_event';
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
  gatewayToolEvent?: ToolEventFrontend;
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
 * Generate unique client ID
 */
function generateClientId(): string {
  return `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Send message to client
 */
function sendToClient(ws: WSWebSocket, response: WSResponse): void {
  if (ws.readyState === WSWebSocket.OPEN) {
    const message = JSON.stringify(response);
    // Only log token messages to avoid noise
    if (response.type === 'token') {
      const ts = new Date().toISOString();
      console.log(`[${ts}] [WS] Sending to client | type: ${response.type} | runId: ${response.runId} | content: "${response.content}"`);
    }
    ws.send(message);
  }
}

// ==================== WebSocket Server Setup ====================

/**
 * Initialize WebSocket server
 */
export function initializeWebSocket(server: HTTPServer): void {
  if (wss) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] Server already initialized`);
    return;
  }

  wss = new WSServer({ server, path: '/ws' });

  // Initialize Gateway WebSocket connection
  initializeGatewayConnection();

  wss.on('connection', (ws: WSWebSocket, req: any) => {
    const clientId = generateClientId();
    const clientIp = req?.socket?.remoteAddress || 'unknown';
    clients.set(ws, { id: clientId });

    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] ${clientId} connected from ${clientIp} | Total: ${clients.size}`);

    // Send welcome message (use 'connected' type to avoid confusion with chat 'start')
    sendToClient(ws, {
      type: 'connected',
      content: 'Connected to ASDM OpenClaw Channel WebSocket',
    });

    // Handle messages
    ws.on('message', async (data: Buffer) => {
      try {
        const message: WSMessage = JSON.parse(data.toString());

        // Handle ping
        if (message.type === 'ping') {
          sendToClient(ws, { type: 'complete', content: 'pong' });
          return;
        }

        // Handle chat message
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

    // Handle errors
    ws.on('error', (error: Error) => {
      const ts = new Date().toISOString();
      console.error(`[${ts}] [WS][${clientId}] Connection error: ${error.message}`);
    });

    // Handle close
    ws.on('close', (code, reason) => {
      const ts = new Date().toISOString();
      console.log(`[${ts}] [WS] ${clientId} disconnected | Code: ${code} | Reason: ${reason.toString() || 'none'} | Remaining: ${clients.size - 1}`);
      
      // Get client info before deleting
      const client = clients.get(ws);
      
      // Clean up runId mappings for this client
      if (client?.currentRunId) {
        runToClient.delete(client.currentRunId);
        runTextAccumulator.delete(client.currentRunId);
      }
      
      // Clean up client
      clients.delete(ws);
      
      // Clean up any other runId mappings pointing to this ws
      runToClient.forEach((clientWs, runId) => {
        if (clientWs === ws) {
          runToClient.delete(runId);
          runTextAccumulator.delete(runId);
        }
      });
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
 * Initialize Gateway WebSocket connection
 */
function initializeGatewayConnection(): void {
  const gatewayUrl = process.env.OPENCLAW_GATEWAY_WS_URL;
  const gatewayEnabled = process.env.GATEWAY_TOOL_EVENTS_ENABLED !== 'false';

  if (!gatewayUrl) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] OPENCLAW_GATEWAY_WS_URL not set, skipping Gateway connection`);
    return;
  }

  if (!gatewayEnabled) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS] Gateway tool events disabled, skipping connection`);
    return;
  }

  const reconnectInterval = parseInt(process.env.GATEWAY_TOOL_EVENTS_RECONNECT_INTERVAL || '5000');
  const maxReconnectAttempts = parseInt(process.env.GATEWAY_TOOL_EVENTS_MAX_RECONNECT_ATTEMPTS || '10');

  const authConfig = getGatewayAuthConfig();
  const wsOptions: OpenClawWsOptions = {
    url: gatewayUrl,
    reconnectInterval,
    maxReconnectAttempts,
    autoConnect: false, // We'll use connectWithGateway()
    caps: ['tool-events'], // Declare tool-events capability
    clientId: 'gateway-client',
    clientVersion: '1.0.0',
    role: 'operator',
    scopes: ['operator.admin'],
    ...authConfig,
  };

  gatewayWs = new OpenClawWs(wsOptions);

  // Setup event handlers
  gatewayWs.on('connected', () => {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS][Gateway] WebSocket connected`);
  });

  gatewayWs.on('gateway_connected', (result) => {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS][Gateway] Gateway connected:`, result);
  });

  gatewayWs.on('disconnected', (code, reason) => {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WS][Gateway] Disconnected: ${code} - ${reason}`);
  });

  gatewayWs.on('error', (error: Error) => {
    const ts = new Date().toISOString();
    console.error(`[${ts}] [WS][Gateway] Error:`, error.message);
  });

  // Subscribe to tool events
  gatewayWs.onAgentToolStart((payload: AgentEventPayload) => {
    handleToolEvent('tool_call', payload);
  });

  gatewayWs.onAgentToolUpdate((payload: AgentEventPayload) => {
    handleToolEvent('tool_update', payload);
  });

  gatewayWs.onAgentToolResult((payload: AgentEventPayload) => {
    handleToolEvent('tool_result', payload);
  });

  // Subscribe to chat events
  gatewayWs.onChatEvent((payload: ChatEventPayload) => {
    handleChatEvent(payload);
  });

  // Connect to Gateway
  gatewayWs.connectWithGateway().catch((error: Error) => {
    const ts = new Date().toISOString();
    console.error(`[${ts}] [WS][Gateway] Failed to connect:`, error);
  });

  console.log('[WS] Gateway WebSocket initialized');
}

/**
 * Handle tool event from Gateway
 */
function handleToolEvent(type: 'tool_call' | 'tool_result' | 'tool_update', payload: AgentEventPayload): void {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [WS][Gateway] Tool event: ${type} - ${payload.data.name} - runId: ${payload.runId}`);

  // Get the client WebSocket that initiated this run
  const targetClient = runToClient.get(payload.runId);

  if (!targetClient) {
    console.warn(`[${ts}] [WS][Gateway] No client found for tool event runId: ${payload.runId}, skipping`);
    console.warn(`[${ts}] [WS][Gateway] Active runIds:`, Array.from(runToClient.keys()));
    return;
  }

  // Verify the client is still connected
  if (targetClient.readyState !== WSWebSocket.OPEN) {
    console.warn(`[${ts}] [WS][Gateway] Target client not connected for runId: ${payload.runId}, cleaning up`);
    runToClient.delete(payload.runId);
    return;
  }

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

  // Send only to the target client that initiated this run
  const response: WSResponse = {
    type: 'gateway_tool_event',
    runId: payload.runId,
    gatewayToolEvent: toolEvent,
  };

  console.log(`[${ts}] [WS][Gateway] Sending tool event to target client | runId: ${payload.runId} | tool: ${payload.data.name}`);
  sendToClient(targetClient, response);
}

/**
 * Handle chat event from Gateway
 */
function handleChatEvent(payload: ChatEventPayload): void {
  const ts = new Date().toISOString();
  console.log(`[${ts}] [WS][Gateway] Chat event: ${payload.state} - runId: ${payload.runId}`);

  // Get the client WebSocket that initiated this run
  const targetClient = runToClient.get(payload.runId);

  if (!targetClient) {
    console.warn(`[${ts}] [WS][Gateway] No client found for runId: ${payload.runId}, skipping event`);
    return;
  }

  // Send to only the target client
  if (payload.state === 'delta' && payload.message?.content) {
    const fullText = payload.message.content.map(c => c.text).join('');
    // Get previously sent text for this runId
    const previousText = runTextAccumulator.get(payload.runId) || '';
    // Calculate delta (only new text)
    const delta = fullText.slice(previousText.length);

    // Debug logging
    console.log(`[${ts}] [WS][Gateway] Delta debug - runId: ${payload.runId}`);
    console.log(`  - Accumulator initialized: ${runTextAccumulator.has(payload.runId)}`);
    console.log(`  - fullText (${fullText.length} chars): "${fullText.substring(0, 50)}${fullText.length > 50 ? '...' : ''}"`);
    console.log(`  - previousText (${previousText.length} chars): "${previousText.substring(0, 50)}${previousText.length > 50 ? '...' : ''}"`);
    console.log(`  - delta (${delta.length} chars): "${delta.substring(0, 50)}${delta.length > 50 ? '...' : ''}"`);

    // Safety check: if previousText is longer than fullText, reset accumulator
    // This shouldn't happen, but indicates a potential issue
    if (previousText.length > fullText.length) {
      console.warn(`[${ts}] [WS][Gateway] WARNING: previousText longer than fullText, resetting accumulator`);
      runTextAccumulator.set(payload.runId, fullText);
      // Send full text as delta
      sendToClient(targetClient, {
        type: 'token',
        runId: payload.runId,
        sessionId: payload.sessionKey,
        content: fullText,
      });
      return;
    }

    // Update accumulator
    runTextAccumulator.set(payload.runId, fullText);

    // Send only the delta to target client
    if (delta) {
      const sendTs = new Date().toISOString();
      console.log(`[${sendTs}] [WS][Gateway] Sending token to 1 client | runId: ${payload.runId} | delta: "${delta}"`);
      sendToClient(targetClient, {
        type: 'token',
        runId: payload.runId,
        sessionId: payload.sessionKey,
        content: delta,
      });
    }
  } else if (payload.state === 'final') {
    // Clear accumulator for this run
    const wasDeleted = runTextAccumulator.delete(payload.runId);
    // Clear runId to client mapping
    runToClient.delete(payload.runId);
    console.log(`[${ts}] [WS][Gateway] Final - runId: ${payload.runId} | Accumulator deleted: ${wasDeleted}`);

    sendToClient(targetClient, {
      type: 'complete',
      runId: payload.runId,
      sessionId: payload.sessionKey,
      data: {
        finishReason: payload.stopReason || 'stop',
        duration: 0,
      },
    });
    sendToClient(targetClient, { type: 'end' });
  } else if (payload.state === 'error') {
    // Clear accumulator for this run
    runTextAccumulator.delete(payload.runId);
    // Clear runId to client mapping
    runToClient.delete(payload.runId);

    sendToClient(targetClient, {
      type: 'error',
      runId: payload.runId,
      error: payload.errorMessage || 'Unknown error',
    });
  }
}

/**
 * Handle chat message from client
 */
async function handleChatMessage(ws: WSWebSocket, data: WSMessage['data']): Promise<void> {
  const startTime = Date.now();
  const client = clients.get(ws);
  const clientId = client?.id || 'unknown';

  if (!data) {
    sendToClient(ws, { type: 'error', error: 'Invalid message data' });
    return;
  }

  const { message, sessionId } = data;

  // Validate required fields
  if (!message || typeof message !== 'string') {
    sendToClient(ws, { type: 'error', error: 'Message is required and must be a string' });
    return;
  }

  if (!client) {
    sendToClient(ws, { type: 'error', error: 'Client not found' });
    return;
  }

  // Check Gateway connection
  if (!gatewayWs || !gatewayWs.isGatewayConnected) {
    sendToClient(ws, { type: 'error', error: 'Gateway not connected' });
    return;
  }

  try {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [WS][${clientId}] Processing | Session: ${sessionId || 'main'}`);

    // Generate idempotencyKey (this will become the runId)
    const idempotencyKey = `channel-${clientId}-${Date.now()}`;

    // Pre-establish runId to client mapping BEFORE sending request
    // This ensures tool events arriving during request can be routed correctly
    runToClient.set(idempotencyKey, ws);

    console.log(`[${timestamp}] [WS][${clientId}] Pre-mapped runId: ${idempotencyKey} | Active runs: ${runToClient.size}`);

    // Send chat.send request via Gateway WebSocket
    const chatOptions: ChatSendOptions = {
      sessionKey: sessionId || 'main',
      message,
      idempotencyKey,
      timeoutMs: 60000,
    };

    const response = await gatewayWs.chatSend(chatOptions);

    // Verify the runId matches our idempotencyKey
    const runId = response.runId;

    if (runId !== idempotencyKey) {
      console.warn(`[${timestamp}] [WS][${clientId}] WARNING: runId mismatch! Expected: ${idempotencyKey}, Got: ${runId}`);
      // Update mapping with actual runId
      runToClient.delete(idempotencyKey);
      runToClient.set(runId, ws);
    }

    // Clear any previous accumulator for this runId
    runTextAccumulator.delete(runId);

    console.log(`[${timestamp}] [WS][${clientId}] Chat started | runId: ${runId} | Clearing accumulator for fresh start`);
    console.log(`[${timestamp}] [WS][${clientId}] RunId mapping verified | Active runs: ${runToClient.size}`);

    // Send start event with Gateway's runId
    sendToClient(ws, { type: 'start', sessionId, runId });

    const duration = Date.now() - startTime;
    const completeTs = new Date().toISOString();
    console.log(`[${completeTs}] [WS][${clientId}] Chat initialized | Status: ${response.status} | Duration: ${duration}ms`);

    // Store runId for client (for event routing)
    client.sessionId = sessionId;
    client.currentRunId = runId;

  } catch (error) {
    const duration = Date.now() - startTime;
    const errorTs = new Date().toISOString();
    console.error(`[${errorTs}] [WS][${clientId}] Failed: ${error instanceof Error ? error.message : 'Unknown'} | Duration: ${duration}ms`);

    // Send error event
    sendToClient(ws, {
      type: 'error',
      error: error instanceof Error ? error.message : 'Failed to process chat message',
    });
  }
}

/**
 * Get connection statistics
 */
export function getConnectionStats(): {
  totalClients: number;
  connectedClients: number;
  gatewayConnected: boolean;
} {
  let connectedClients = 0;
  clients.forEach((_, ws) => {
    if (ws.readyState === WSWebSocket.OPEN) {
      connectedClients++;
    }
  });

  return {
    totalClients: clients.size,
    connectedClients,
    gatewayConnected: gatewayWs?.isGatewayConnected ?? false,
  };
}

/**
 * Close all connections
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

  if (gatewayWs) {
    gatewayWs.close();
    gatewayWs = null;
  }
}

export default router;
