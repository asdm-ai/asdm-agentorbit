/**
 * Services Index
 *
 * 导出和管理所有服务实例
 */

import { AgentRunner, AgentRunnerOptions } from './agent-runner.js';
import { OpenClawHttpConfig } from './openclaw-http.js';

// ==================== Service Instances ====================

/**
 * 获取 OpenClaw HTTP 配置
 */
function getOpenClawHttpConfig(): OpenClawHttpConfig {
  return {
    baseUrl: process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789',
    token: process.env.OPENCLAW_GATEWAY_TOKEN,
    timeout: parseInt(process.env.REQUEST_TIMEOUT || '60000'),
  };
}

/**
 * 创建 Agent Runner 实例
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
