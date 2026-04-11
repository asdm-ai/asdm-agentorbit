/**
 * API Client
 *
 * 封装所有后端 API 调用
 */

// ==================== Types ====================

import type { Instance, CreateInstanceRequest, ResourceUsage } from '../types/instance';
import type {
  DockerHostConfig,
  K8sClusterConfig,
  CreateK8sClusterRequest,
  UpdateK8sClusterRequest,
  TestConnectionResult,
  ImageConfig,
  CreateImageConfigRequest,
  UpdateImageConfigRequest,
} from '../types/infrastructure';
import type {
  ModelProviderConfig,
  AgentGlobalConfig,
  CreateModelProviderRequest,
  UpdateModelProviderRequest,
} from '../types/model-config';

export interface SendMessageRequest {
  message: string;
  sessionId?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

export interface SendResponse {
  success: true;
  data: {
    response: string;
    sessionId: string;
    messageId: string;
    model: string;
    toolCalls?: Array<{
      callId: string;
      toolName: string;
      result: unknown;
    }>;
    usage?: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
    finishReason: string;
    duration: number;
  };
}

export interface StreamEventData {
  type: 'start' | 'token' | 'tool_call' | 'tool_update' | 'tool_result' | 'complete' | 'end' | 'error';
  sessionId?: string;
  content?: string;
  toolCall?: {
    callId: string;
    toolName: string;
    args: string;
  };
  toolUpdate?: {
    callId: string;
    toolName: string;
    result: unknown;
    meta?: string;
  };
  result?: {
    callId: string;
    toolName: string;
    result: unknown;
    error?: string;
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

export interface SessionInfo {
  sessionId: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SessionDetail extends SessionInfo {
  messages: Array<{ role: string; content: string }>;
}

export interface ConfigData {
  gatewayUrl: string;
  defaultModel: string;
  enableTools: boolean;
  defaultTemperature: number;
  defaultMaxTokens: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
}

export interface AuthStatus {
  authenticated: boolean;
  gatewayConnected: boolean;
  message: string;
}

export interface HealthStatus {
  status: string;
  timestamp: string;
  uptime: number;
  environment: string;
}

// ==================== API Client Class ====================

export class ApiClient {
  private baseUrl: string;
  private token: string;

  constructor(baseUrl: string, token: string = '') {
    this.baseUrl = baseUrl;
    this.token = token;
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }
    return response.json();
  }

  // ==================== Chat API ====================

  /**
   * 发送消息（非流式）
   */
  async sendMessage(request: SendMessageRequest): Promise<SendResponse['data']> {
    const url = `${this.baseUrl}/api/chat/send`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });

    const result = await this.handleResponse<{ success: true; data: SendResponse['data'] }>(response);
    return result.data;
  }

  /**
   * 流式发送消息
   */
  async *streamMessage(request: SendMessageRequest): AsyncGenerator<StreamEventData, void, unknown> {
    const url = `${this.baseUrl}/api/chat/stream`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Response body is not readable');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data.trim()) {
              try {
                const event: StreamEventData = JSON.parse(data);
                yield event;
              } catch (error) {
                console.error('Failed to parse SSE data:', data, error);
              }
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * 获取会话列表
   */
  async getSessions(): Promise<SessionInfo[]> {
    const url = `${this.baseUrl}/api/chat/sessions`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: SessionInfo[] }>(response);
    return result.data;
  }

  /**
   * 获取会话详情
   */
  async getSession(sessionId: string): Promise<SessionDetail> {
    const url = `${this.baseUrl}/api/chat/sessions/${sessionId}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: SessionDetail }>(response);
    return result.data;
  }

  /**
   * 删除会话
   */
  async deleteSession(sessionId: string): Promise<void> {
    const url = `${this.baseUrl}/api/chat/sessions/${sessionId}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });

    await this.handleResponse<{ success: true }>(response);
  }

  // ==================== Config API ====================

  /**
   * 获取配置
   */
  async getConfig(): Promise<ConfigData> {
    const url = `${this.baseUrl}/api/config`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: ConfigData }>(response);
    return result.data;
  }

  /**
   * 更新配置
   */
  async updateConfig(config: Partial<{
    defaultModel: string;
    temperature: number;
    maxTokens: number;
  }>): Promise<{ defaultModel: string; temperature: number; maxTokens: number }> {
    const url = `${this.baseUrl}/api/config`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(config),
    });

    const result = await this.handleResponse<{ success: true; data: any }>(response);
    return result.data;
  }

  /**
   * 获取模型列表
   */
  async getModels(): Promise<ModelInfo[]> {
    const url = `${this.baseUrl}/api/config/models`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: { models: ModelInfo[] } }>(response);
    return result.data.models;
  }

  // ==================== Auth API ====================

  /**
   * 登录
   */
  async login(): Promise<{ authenticated: boolean; message: string }> {
    const url = `${this.baseUrl}/api/auth/login`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: any }>(response);
    return result.data;
  }

  /**
   * 登出
   */
  async logout(): Promise<{ message: string }> {
    const url = `${this.baseUrl}/api/auth/logout`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: any }>(response);
    return result.data;
  }

  /**
   * 获取认证状态
   */
  async getAuthStatus(): Promise<AuthStatus> {
    const url = `${this.baseUrl}/api/auth/status`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    const result = await this.handleResponse<{ success: true; data: AuthStatus }>(response);
    return result.data;
  }

  // ==================== Health API ====================

  /**
   * 健康检查
   */
  async getHealthStatus(): Promise<HealthStatus> {
    const url = `${this.baseUrl}/health`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    return this.handleResponse<HealthStatus>(response);
  }

  /**
   * OpenClaw 连接状态
   */
  async getOpenClawHealth(): Promise<{
    status: string;
    gatewayUrl: string;
    connected: boolean;
    sessionsCount: number;
  }> {
    const url = `${this.baseUrl}/health/openclaw`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });

    return this.handleResponse<any>(response);
  }

  /**
   * 更新认证令牌
   */
  updateToken(token: string): void {
    this.token = token;
  }

  /**
   * 更新基础 URL
   */
  updateBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl;
  }

  // ==================== Instance API ====================

  /**
   * 获取所有实例
   */
  async getInstances(): Promise<Instance[]> {
    const url = `${this.baseUrl}/api/instances`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance[] }>(response);
    return result.data;
  }

  /**
   * 获取实例详情
   */
  async getInstance(id: string): Promise<Instance> {
    const url = `${this.baseUrl}/api/instances/${id}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 创建实例
   */
  async createInstance(request: CreateInstanceRequest): Promise<Instance> {
    const url = `${this.baseUrl}/api/instances`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 启动实例
   */
  async startInstance(id: string): Promise<Instance> {
    const url = `${this.baseUrl}/api/instances/${id}/start`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 停止实例
   */
  async stopInstance(id: string): Promise<Instance> {
    const url = `${this.baseUrl}/api/instances/${id}/stop`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 删除实例（软删除）
   */
  async deleteInstance(id: string, removeData = false): Promise<void> {
    const url = `${this.baseUrl}/api/instances/${id}?removeData=${removeData}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    await this.handleResponse<{ success: true }>(response);
  }

  /**
   * 获取已软删除的实例列表
   */
  async getDeletedInstances(): Promise<Instance[]> {
    const url = `${this.baseUrl}/api/instances/deleted`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance[] }>(response);
    return result.data;
  }

  /**
   * 恢复已软删除的实例
   */
  async restoreInstance(id: string): Promise<Instance> {
    const url = `${this.baseUrl}/api/instances/deleted/${id}/restore`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 永久删除已软删除的实例
   */
  async permanentDeleteInstance(id: string, removeData = false): Promise<void> {
    const url = `${this.baseUrl}/api/instances/deleted/${id}?removeData=${removeData}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    await this.handleResponse<{ success: true }>(response);
  }

  /**
   * 设置默认实例
   */
  async setDefaultInstance(id: string): Promise<Instance> {
    const url = `${this.baseUrl}/api/instances/${id}/set-default`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 获取默认实例
   */
  async getDefaultInstance(): Promise<Instance | null> {
    const url = `${this.baseUrl}/api/instances/default`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    if (response.status === 404) return null;
    const result = await this.handleResponse<{ success: true; data: Instance }>(response);
    return result.data;
  }

  /**
   * 获取实例容器资源统计
   */
  async getInstanceStats(id: string): Promise<ResourceUsage> {
    const url = `${this.baseUrl}/api/instances/${id}/stats`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: ResourceUsage }>(response);
    return result.data;
  }

  /**
   * 获取实例容器日志
   */
  async getInstanceLogs(id: string, tail: number = 100): Promise<string> {
    const url = `${this.baseUrl}/api/instances/${id}/logs?tail=${tail}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: this.getHeaders(),
    });
    const result = await this.handleResponse<{ success: true; data: { logs: string } }>(response);
    return result.data.logs;
  }

  // ==================== Infrastructure API ====================

  /**
   * Get Docker host configuration
   */
  async getDockerHost(): Promise<DockerHostConfig> {
    const url = `${this.baseUrl}/api/infrastructures/docker`;
    const response = await fetch(url, { method: 'GET', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: DockerHostConfig }>(response);
    return result.data;
  }

  /**
   * Test Docker host connection
   */
  async testDockerConnection(id: string = 'localhost'): Promise<TestConnectionResult> {
    const url = `${this.baseUrl}/api/infrastructures/docker/${id}/test`;
    const response = await fetch(url, { method: 'POST', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: TestConnectionResult }>(response);
    return result.data;
  }

  /**
   * List all K8s clusters
   */
  async getK8sClusters(): Promise<K8sClusterConfig[]> {
    const url = `${this.baseUrl}/api/infrastructures/kubernetes`;
    const response = await fetch(url, { method: 'GET', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: K8sClusterConfig[] }>(response);
    return result.data;
  }

  /**
   * Create K8s cluster
   */
  async createK8sCluster(request: CreateK8sClusterRequest): Promise<K8sClusterConfig> {
    const url = `${this.baseUrl}/api/infrastructures/kubernetes`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: K8sClusterConfig }>(response);
    return result.data;
  }

  /**
   * Update K8s cluster
   */
  async updateK8sCluster(id: string, request: UpdateK8sClusterRequest): Promise<K8sClusterConfig> {
    const url = `${this.baseUrl}/api/infrastructures/kubernetes/${id}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: K8sClusterConfig }>(response);
    return result.data;
  }

  /**
   * Delete K8s cluster
   */
  async deleteK8sCluster(id: string): Promise<void> {
    const url = `${this.baseUrl}/api/infrastructures/kubernetes/${id}`;
    const response = await fetch(url, { method: 'DELETE', headers: this.getHeaders() });
    await this.handleResponse<{ success: true }>(response);
  }

  /**
   * Test K8s cluster connection
   */
  async testK8sConnection(id: string): Promise<TestConnectionResult> {
    const url = `${this.baseUrl}/api/infrastructures/kubernetes/${id}/test`;
    const response = await fetch(url, { method: 'POST', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: TestConnectionResult }>(response);
    return result.data;
  }

  /**
   * Set default K8s cluster
   */
  async setDefaultK8sCluster(id: string): Promise<K8sClusterConfig> {
    const url = `${this.baseUrl}/api/infrastructures/kubernetes/${id}/set-default`;
    const response = await fetch(url, { method: 'POST', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: K8sClusterConfig }>(response);
    return result.data;
  }

  // ==================== Image Config API ====================

  /**
   * List all image configurations
   */
  async getImageConfigs(): Promise<ImageConfig[]> {
    const url = `${this.baseUrl}/api/infrastructures/images`;
    const response = await fetch(url, { method: 'GET', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: ImageConfig[] }>(response);
    return result.data;
  }

  /**
   * Get default image configuration
   */
  async getDefaultImageConfig(): Promise<ImageConfig> {
    const url = `${this.baseUrl}/api/infrastructures/images/default`;
    const response = await fetch(url, { method: 'GET', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: ImageConfig }>(response);
    return result.data;
  }

  /**
   * Create image configuration
   */
  async createImageConfig(request: CreateImageConfigRequest): Promise<ImageConfig> {
    const url = `${this.baseUrl}/api/infrastructures/images`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: ImageConfig }>(response);
    return result.data;
  }

  /**
   * Update image configuration
   */
  async updateImageConfig(id: string, request: UpdateImageConfigRequest): Promise<ImageConfig> {
    const url = `${this.baseUrl}/api/infrastructures/images/${id}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: ImageConfig }>(response);
    return result.data;
  }

  /**
   * Delete image configuration
   */
  async deleteImageConfig(id: string): Promise<void> {
    const url = `${this.baseUrl}/api/infrastructures/images/${id}`;
    const response = await fetch(url, { method: 'DELETE', headers: this.getHeaders() });
    await this.handleResponse<{ success: true }>(response);
  }

  /**
   * Set default image configuration
   */
  async setDefaultImageConfig(id: string): Promise<ImageConfig> {
    const url = `${this.baseUrl}/api/infrastructures/images/${id}/set-default`;
    const response = await fetch(url, { method: 'POST', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: ImageConfig }>(response);
    return result.data;
  }

  // ==================== Model Config API ====================

  /**
   * List all model providers
   */
  async getModelProviders(): Promise<ModelProviderConfig[]> {
    const url = `${this.baseUrl}/api/models/providers`;
    const response = await fetch(url, { method: 'GET', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: ModelProviderConfig[] }>(response);
    return result.data;
  }

  /**
   * Create model provider
   */
  async createModelProvider(request: CreateModelProviderRequest): Promise<ModelProviderConfig> {
    const url = `${this.baseUrl}/api/models/providers`;
    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: ModelProviderConfig }>(response);
    return result.data;
  }

  /**
   * Update model provider
   */
  async updateModelProvider(id: string, request: UpdateModelProviderRequest): Promise<ModelProviderConfig> {
    const url = `${this.baseUrl}/api/models/providers/${id}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });
    const result = await this.handleResponse<{ success: true; data: ModelProviderConfig }>(response);
    return result.data;
  }

  /**
   * Delete model provider
   */
  async deleteModelProvider(id: string): Promise<void> {
    const url = `${this.baseUrl}/api/models/providers/${id}`;
    const response = await fetch(url, { method: 'DELETE', headers: this.getHeaders() });
    await this.handleResponse<{ success: true }>(response);
  }

  /**
   * Set default model provider
   */
  async setDefaultModelProvider(id: string): Promise<ModelProviderConfig> {
    const url = `${this.baseUrl}/api/models/providers/${id}/set-default`;
    const response = await fetch(url, { method: 'POST', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: ModelProviderConfig }>(response);
    return result.data;
  }

  /**
   * Get agent global config
   */
  async getAgentConfig(): Promise<AgentGlobalConfig> {
    const url = `${this.baseUrl}/api/models/agent-config`;
    const response = await fetch(url, { method: 'GET', headers: this.getHeaders() });
    const result = await this.handleResponse<{ success: true; data: AgentGlobalConfig }>(response);
    return result.data;
  }

  /**
   * Update agent global config
   */
  async updateAgentConfig(config: Partial<AgentGlobalConfig>): Promise<AgentGlobalConfig> {
    const url = `${this.baseUrl}/api/models/agent-config`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(config),
    });
    const result = await this.handleResponse<{ success: true; data: AgentGlobalConfig }>(response);
    return result.data;
  }
}

// ==================== Singleton ====================

let apiClientInstance: ApiClient | null = null;

export function getApiClient(): ApiClient {
  if (!apiClientInstance) {
    // 从 localStorage 或环境变量获取配置
    const storedBaseUrl = localStorage.getItem('settings-storage');
    // BASE_URL is automatically set from vite.config.ts `base` option (e.g., '/_digidev' for subpath)
    // 生产环境默认使用 BASE_URL（通过 nginx 代理），开发环境使用 localhost:3001
    const baseFromVite = import.meta.env.BASE_URL.replace(/\/$/, '');
    const defaultBaseUrl = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:3001' : baseFromVite);
    let apiBaseUrl = storedBaseUrl
      ? JSON.parse(storedBaseUrl).state?.apiBaseUrl || defaultBaseUrl
      : defaultBaseUrl;

    // 生产环境：忽略 localStorage 中缓存的 localhost 地址
    const isDev = import.meta.env.DEV;
    if (!isDev && apiBaseUrl && (apiBaseUrl.includes('localhost') || apiBaseUrl.includes('127.0.0.1'))) {
      apiBaseUrl = baseFromVite;
    }

    apiClientInstance = new ApiClient(apiBaseUrl);
  }
  return apiClientInstance;
}

export function resetApiClient(): void {
  apiClientInstance = null;
}

export function createApiClient(baseUrl: string, token: string = ''): ApiClient {
  return new ApiClient(baseUrl, token);
}

/**
 * 获取主服务器 API 客户端（用于实例管理等直接访问主服务器的操作）
 * 忽略 localStorage 中可能被污染的 apiBaseUrl（如 /_instance/{port}）
 */
export function getMainApiClient(): ApiClient {
  const baseFromVite = import.meta.env.BASE_URL.replace(/\/$/, '');
  const defaultBaseUrl = import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:3001' : baseFromVite);
  return new ApiClient(defaultBaseUrl);
}
