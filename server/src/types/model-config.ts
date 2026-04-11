/**
 * Model configuration type definitions
 * Supports model provider configuration and agent global settings
 */

// Model provider configuration
export interface ModelProviderConfig {
  /** Unique identifier, format 'mp-{timestamp}{random}' */
  id: string;
  /** Display name, e.g. "Kimi K2.5", "GPT-4o" */
  name: string;
  /** Model provider identifier, e.g. 'moonshot', 'openai', 'anthropic' */
  provider: string;
  /** Model API base URL, e.g. 'https://api.moonshot.cn/v1' */
  baseUrl: string;
  /** Model API Key */
  apiKey: string;
  /** Model ID, e.g. 'kimi-k2.5', 'gpt-4o' */
  modelId: string;
  /** Model alias (displayed in Agent UI) */
  alias: string;
  /** Whether the model supports reasoning mode */
  reasoning: boolean;
  /** Context window size, default 128000 */
  contextWindow: number;
  /** Maximum output token count, default 8192 */
  maxTokens: number;
  /** Whether this is the default model provider */
  isDefault: boolean;
  /** Creation timestamp */
  createdAt: string;
  /** Last update timestamp */
  updatedAt: string;
}

// Agent global configuration
export interface AgentGlobalConfig {
  /** Maximum concurrent Agent count, default 4 */
  maxConcurrent: number;
  /** Search provider, e.g. 'brave', 'google' */
  searchProvider: string;
  /** Search API Key */
  searchApiKey: string;
}

// Create model provider request
export interface CreateModelProviderRequest {
  name: string;
  provider: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  alias?: string;
  reasoning?: boolean;
  contextWindow?: number;
  maxTokens?: number;
  isDefault?: boolean;
}

// Update model provider request
export interface UpdateModelProviderRequest {
  name?: string;
  provider?: string;
  baseUrl?: string;
  apiKey?: string;
  modelId?: string;
  alias?: string;
  reasoning?: boolean;
  contextWindow?: number;
  maxTokens?: number;
  isDefault?: boolean;
}

// Environment variable mapping for instance creation
export interface ModelEnvVars {
  OPENCLAW_MODEL_PROVIDER: string;
  OPENCLAW_MODEL_BASE_URL: string;
  OPENCLAW_MODEL_API_KEY: string;
  OPENCLAW_MODEL_ID: string;
  OPENCLAW_MODEL_NAME: string;
  OPENCLAW_MODEL_ALIAS: string;
  OPENCLAW_MODEL_REASONING: string;
  OPENCLAW_MODEL_CONTEXT_WINDOW: string;
  OPENCLAW_MODEL_MAX_TOKENS: string;
}
