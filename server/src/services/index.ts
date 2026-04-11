/**
 * Services Index
 *
 * Export and manage all service instances
 */

import { AgentRunner, AgentRunnerOptions } from './agent-runner.js';
import { OpenClawHttpConfig } from './openclaw-http.js';

// ==================== Service Instances ====================

/**
 * Get OpenClaw HTTP config
 */
function getOpenClawHttpConfig(): OpenClawHttpConfig {
  return {
    baseUrl: process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789',
    token: process.env.OPENCLAW_GATEWAY_TOKEN,
    timeout: parseInt(process.env.REQUEST_TIMEOUT || '60000'),
  };
}

/**
 * Gateway authentication config for WebSocket connections
 * Corresponds to ConnectParams.auth structure in OpenClaw Gateway
 */
export interface GatewayAuthConfig {
  /** Gateway token (auth.token) - used when gateway.auth.mode = "token" */
  token?: string;
  /** Device token (auth.deviceToken) - for paired device authentication */
  deviceToken?: string;
  /** Gateway password (auth.password) - used when gateway.auth.mode = "password" */
  password?: string;
}

/**
 * Get Gateway authentication config from environment variables
 * Priority: OPENCLAW_GATEWAY_TOKEN > OPENCLAW_GATEWAY_DEVICE_TOKEN > OPENCLAW_GATEWAY_PASSWORD
 */
export function getGatewayAuthConfig(): GatewayAuthConfig {
  const token = process.env.OPENCLAW_GATEWAY_TOKEN;
  const deviceToken = process.env.OPENCLAW_GATEWAY_DEVICE_TOKEN;
  const password = process.env.OPENCLAW_GATEWAY_PASSWORD;

  if (token) {
    return { token };
  }
  if (deviceToken) {
    return { deviceToken };
  }
  if (password) {
    return { password };
  }
  return {};
}

/**
 * Create Agent Runner instance
 */
export function createAgentRunner(options?: Partial<AgentRunnerOptions>): AgentRunner {
  const httpConfig = getOpenClawHttpConfig();

  return new AgentRunner({
    http: httpConfig,
    defaultModel: process.env.DEFAULT_MODEL || 'default',
    enableTools: process.env.ENABLE_TOOLS !== 'false',
    ...options,
  });
}

// ==================== Singleton ====================

let agentRunnerInstance: AgentRunner | null = null;

/**
 * 获取 Agent Runner 单例
 */
export function getAgentRunner(): AgentRunner {
  if (!agentRunnerInstance) {
    agentRunnerInstance = createAgentRunner();
  }
  return agentRunnerInstance;
}

/**
 * 重置 Agent Runner 单例（主要用于测试）
 */
export function resetAgentRunner(): void {
  if (agentRunnerInstance) {
    agentRunnerInstance.clearSessions();
    agentRunnerInstance = null;
  }
}

// ==================== Exports ====================

export * from './agent-runner.js';
export * from './auth.js';
export * from './openclaw-http.js';
export * from './openclaw-ws.js';
export * from './openclaw-client.js';
export * from './gateway-tool-events.js';
export * from './instance-storage.js';
export * from './instance-manager.js';
export * from './docker-manager.js';
export * from './k8s-manager.js';
export * from './infrastructure-storage.js';
export * from './model-config-storage.js';

export type {
  AgentRunnerOptions,
  AgentRunOptions,
  AgentStreamOptions,
  AgentRunResult,
  SessionState,
  ToolCallRecord,
  TokenMetadata,
  ToolCallResult,
  ToolCallContext,
  ToolHandler,
  AgentRunnerError,
} from './agent-runner.js';

export type {
  OpenClawHttpConfig,
  ChatMessage,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatCompletionChunk,
  Tool,
  ToolCall,
  ToolCallRequest,
  ToolCallResponse,
  OpenClawError,
} from './openclaw-http.js';

export type {
  OpenClawWsOptions,
} from './openclaw-ws.js';
