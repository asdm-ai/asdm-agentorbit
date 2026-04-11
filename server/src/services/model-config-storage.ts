/**
 * Model configuration storage service
 * Manages model provider configurations and agent global settings using JSON file storage
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  ModelProviderConfig,
  AgentGlobalConfig,
  CreateModelProviderRequest,
  UpdateModelProviderRequest,
  ModelEnvVars,
} from '../types/model-config.js';

export class ModelConfigStorage {
  private dataDir: string;
  private providersFilePath: string;
  private agentConfigFilePath: string;

  constructor(dataDir: string = './data/models') {
    this.dataDir = dataDir;
    this.providersFilePath = path.join(dataDir, 'providers.json');
    this.agentConfigFilePath = path.join(dataDir, 'agent-config.json');
  }

  /**
   * Initialize storage - ensure directories and default files exist
   */
  async initialize(): Promise<void> {
    // Ensure data directory exists
    await fs.mkdir(this.dataDir, { recursive: true });

    // Initialize providers.json with empty array if not exists
    try {
      await fs.access(this.providersFilePath);
    } catch {
      await this.writeProvidersData([]);
    }

    // Initialize agent-config.json with defaults if not exists
    try {
      await fs.access(this.agentConfigFilePath);
    } catch {
      // Try to initialize from environment variables
      const initialConfig: AgentGlobalConfig = {
        maxConcurrent: parseInt(process.env.OPENCLAW_MAX_CONCURRENT || '4'),
        searchProvider: process.env.OPENCLAW_SEARCH_PROVIDER || '',
        searchApiKey: process.env.OPENCLAW_SEARCH_API_KEY || '',
      };
      await this.writeAgentConfigData(initialConfig);
    }

    // If no providers exist, try to create one from environment variables
    const providers = await this.readProvidersData();
    if (providers.length === 0) {
      const envProvider = this.createProviderFromEnv();
      if (envProvider) {
        providers.push(envProvider);
        await this.writeProvidersData(providers);
      }
    }
  }

  /**
   * Create a model provider from environment variables (migration support)
   */
  private createProviderFromEnv(): ModelProviderConfig | null {
    const apiKey = process.env.OPENCLAW_MODEL_API_KEY;
    const modelId = process.env.OPENCLAW_MODEL_ID;
    const baseUrl = process.env.OPENCLAW_MODEL_BASE_URL;

    // Only create if essential config exists in env
    if (!apiKey && !modelId) {
      return null;
    }

    const now = new Date().toISOString();
    return {
      id: `mp-${Date.now()}env`,
      name: process.env.OPENCLAW_MODEL_NAME || 'Default Model',
      provider: process.env.OPENCLAW_MODEL_PROVIDER || 'openai',
      baseUrl: baseUrl || 'https://api.openai.com/v1',
      apiKey: apiKey || '',
      modelId: modelId || 'gpt-4o',
      alias: process.env.OPENCLAW_MODEL_ALIAS || '',
      reasoning: process.env.OPENCLAW_MODEL_REASONING === 'true',
      contextWindow: parseInt(process.env.OPENCLAW_MODEL_CONTEXT_WINDOW || '128000'),
      maxTokens: parseInt(process.env.OPENCLAW_MODEL_MAX_TOKENS || '8192'),
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    };
  }

  // ==================== Model Provider Operations ====================

  /**
   * Get all model provider configurations
   */
  async getAllProviders(): Promise<ModelProviderConfig[]> {
    return await this.readProvidersData();
  }

  /**
   * Get a model provider by ID
   */
  async getProviderById(id: string): Promise<ModelProviderConfig | null> {
    const providers = await this.readProvidersData();
    return providers.find(p => p.id === id) || null;
  }

  /**
   * Get the default model provider
   */
  async getDefaultProvider(): Promise<ModelProviderConfig | null> {
    const providers = await this.readProvidersData();
    return providers.find(p => p.isDefault) || providers[0] || null;
  }

  /**
   * Create a new model provider configuration
   */
  async createProvider(request: CreateModelProviderRequest): Promise<ModelProviderConfig> {
    const providers = await this.readProvidersData();

    const now = new Date().toISOString();
    const id = `mp-${Date.now()}${Math.random().toString(36).substring(2, 8)}`;
    const isDefault = request.isDefault ?? (providers.length === 0);

    const provider: ModelProviderConfig = {
      id,
      name: request.name,
      provider: request.provider,
      baseUrl: request.baseUrl,
      apiKey: request.apiKey,
      modelId: request.modelId,
      alias: request.alias || '',
      reasoning: request.reasoning ?? false,
      contextWindow: request.contextWindow ?? 128000,
      maxTokens: request.maxTokens ?? 8192,
      isDefault,
      createdAt: now,
      updatedAt: now,
    };

    // If this is set as default, unset other defaults
    if (isDefault) {
      for (const p of providers) {
        p.isDefault = false;
      }
    }

    providers.push(provider);
    await this.writeProvidersData(providers);
    return provider;
  }

  /**
   * Update a model provider configuration
   */
  async updateProvider(id: string, request: UpdateModelProviderRequest): Promise<ModelProviderConfig> {
    const providers = await this.readProvidersData();
    const index = providers.findIndex(p => p.id === id);
    if (index === -1) {
      throw new Error(`Model provider with ID ${id} not found`);
    }

    // If setting as default, unset other defaults
    if (request.isDefault) {
      for (const p of providers) {
        p.isDefault = false;
      }
    }

    providers[index] = {
      ...providers[index],
      ...request,
      updatedAt: new Date().toISOString(),
    };

    await this.writeProvidersData(providers);
    return providers[index];
  }

  /**
   * Delete a model provider configuration
   */
  async deleteProvider(id: string): Promise<void> {
    const providers = await this.readProvidersData();
    const index = providers.findIndex(p => p.id === id);
    if (index === -1) {
      throw new Error(`Model provider with ID ${id} not found`);
    }

    const wasDefault = providers[index].isDefault;
    providers.splice(index, 1);

    // If we deleted the default, set the first remaining as default
    if (wasDefault && providers.length > 0) {
      providers[0].isDefault = true;
    }

    await this.writeProvidersData(providers);
  }

  /**
   * Set a model provider as default
   */
  async setDefaultProvider(id: string): Promise<ModelProviderConfig> {
    const providers = await this.readProvidersData();
    const index = providers.findIndex(p => p.id === id);
    if (index === -1) {
      throw new Error(`Model provider with ID ${id} not found`);
    }

    // Unset all defaults
    for (const p of providers) {
      p.isDefault = false;
    }

    // Set the target as default
    providers[index].isDefault = true;
    providers[index].updatedAt = new Date().toISOString();

    await this.writeProvidersData(providers);
    return providers[index];
  }

  /**
   * Convert a model provider config to environment variables for instance creation
   */
  providerToEnvVars(provider: ModelProviderConfig): ModelEnvVars {
    return {
      OPENCLAW_MODEL_PROVIDER: provider.provider,
      OPENCLAW_MODEL_BASE_URL: provider.baseUrl,
      OPENCLAW_MODEL_API_KEY: provider.apiKey,
      OPENCLAW_MODEL_ID: provider.modelId,
      OPENCLAW_MODEL_NAME: provider.name,
      OPENCLAW_MODEL_ALIAS: provider.alias,
      OPENCLAW_MODEL_REASONING: String(provider.reasoning),
      OPENCLAW_MODEL_CONTEXT_WINDOW: String(provider.contextWindow),
      OPENCLAW_MODEL_MAX_TOKENS: String(provider.maxTokens),
    };
  }

  // ==================== Agent Global Config Operations ====================

  /**
   * Get agent global configuration
   */
  async getAgentConfig(): Promise<AgentGlobalConfig> {
    return await this.readAgentConfigData();
  }

  /**
   * Update agent global configuration
   */
  async updateAgentConfig(updates: Partial<AgentGlobalConfig>): Promise<AgentGlobalConfig> {
    const current = await this.readAgentConfigData();
    const updated = { ...current, ...updates };
    await this.writeAgentConfigData(updated);
    return updated;
  }

  // ==================== File I/O ====================

  private async readProvidersData(): Promise<ModelProviderConfig[]> {
    try {
      const content = await fs.readFile(this.providersFilePath, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Failed to parse providers.json: Invalid JSON');
      }
      throw error;
    }
  }

  private async writeProvidersData(data: ModelProviderConfig[]): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(this.providersFilePath, content, 'utf-8');
  }

  private async readAgentConfigData(): Promise<AgentGlobalConfig> {
    try {
      const content = await fs.readFile(this.agentConfigFilePath, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Failed to parse agent-config.json: Invalid JSON');
      }
      throw error;
    }
  }

  private async writeAgentConfigData(data: AgentGlobalConfig): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(this.agentConfigFilePath, content, 'utf-8');
  }
}

// Singleton instance
let storageInstance: ModelConfigStorage | null = null;

export function getModelConfigStorage(dataDir?: string): ModelConfigStorage {
  if (!storageInstance) {
    storageInstance = new ModelConfigStorage(dataDir);
  }
  return storageInstance;
}
