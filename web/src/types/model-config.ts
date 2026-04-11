/**
 * Model configuration type definitions (frontend)
 */

export interface ModelProviderConfig {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  /** API Key (masked in responses) */
  apiKey: string;
  modelId: string;
  alias: string;
  reasoning: boolean;
  contextWindow: number;
  maxTokens: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentGlobalConfig {
  maxConcurrent: number;
  searchProvider: string;
  /** Search API Key (masked in responses) */
  searchApiKey: string;
}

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
