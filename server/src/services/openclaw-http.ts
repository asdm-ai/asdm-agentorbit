/**
 * OpenClaw HTTP Client
 *
 * 提供与 OpenClaw Gateway 的 HTTP 通信功能：
 * - OpenAI 兼容 API (/v1/chat/completions)
 * - 工具调用端点 (/v1/tools/call)
 * - 认证处理 (Bearer Token)
 * - 流式响应处理 (SSE)
 * - 错误处理
 */

import { createLogger } from '../utils/logger.js';

const log = createLogger('OpenClawHttp');
const GATEWAY_BASE_URL = 'http://localhost:18789';

/**
 * OpenClaw HTTP 客户端配置
 */
export interface OpenClawHttpConfig {
  /** Gateway 基础 URL，默认 http://localhost:18789 */
  baseUrl?: string;
  /** Bearer Token 用于认证 */
  token?: string;
  /** 请求超时时间（毫秒），默认 60000 */
  timeout?: number;
}

/**
 * 聊天消息
 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

/**
 * 工具定义
 */
export interface Tool {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

/**
 * 工具调用
 */
export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

/**
 * 聊天完成请求
 */
export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  tools?: Tool[];
  tool_choice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  stream?: boolean;
  [key: string]: unknown;
}

/**
 * 聊天完成响应选择
 */
export interface ChatCompletionChoice {
  index: number;
  message: ChatMessage;
  finish_reason: 'stop' | 'length' | 'tool_calls' | null;
}

/**
 * 流式聊天完成响应块
 */
export interface ChatCompletionChunk {
  id: string;
  object: 'chat.completion.chunk';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<ChatMessage>;
    finish_reason: 'stop' | 'length' | 'tool_calls' | null;
  }>;
}

/**
 * 聊天完成响应
 */
export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: ChatCompletionChoice[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/**
 * 工具调用请求
 */
export interface ToolCallRequest {
  /** 工具名称 */
  name: string;
  /** 工具参数 */
  arguments: Record<string, unknown>;
  /** 调用 ID */
  callId?: string;
}

/**
 * 工具调用响应
 */
export interface ToolCallResponse {
  /** 调用 ID */
  callId: string;
  /** 工具名称 */
  name: string;
  /** 执行结果 */
  result: unknown;
  /** 是否成功 */
  success: boolean;
  /** 错误信息（如果失败） */
  error?: string;
}

/**
 * OpenClaw API 错误
 */
export class OpenClawError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly code?: string,
    public readonly response?: unknown
  ) {
    super(message);
    this.name = 'OpenClawError';
  }
}

/**
 * OpenClaw HTTP 客户端
 */
export class OpenClawHttpClient {
  private baseUrl: string;
  private token?: string;
  private timeout: number;

  constructor(config: OpenClawHttpConfig = {}) {
    this.baseUrl = config.baseUrl || GATEWAY_BASE_URL;
    this.token = config.token;
    this.timeout = config.timeout || 60000;
  }

  /**
   * 设置认证 Token
   */
  setToken(token: string): void {
    this.token = token;
  }

  /**
   * 清除认证 Token
   */
  clearToken(): void {
    this.token = undefined;
  }

  /**
   * 获取请求头
   */
  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    return headers;
  }

  /**
   * 发送 HTTP 请求
   */
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...this.getHeaders(),
          ...(options.headers || {}),
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorBody = await this.parseErrorResponse(response);
        throw new OpenClawError(
          errorBody?.message || `HTTP ${response.status}: ${response.statusText}`,
          response.status,
          errorBody?.code,
          errorBody
        );
      }

      // 处理空响应
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        return {} as T;
      }

      return (await response.json()) as T;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof OpenClawError) {
        throw error;
      }

      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new OpenClawError('Request timeout', undefined, 'TIMEOUT');
        }
        throw new OpenClawError(error.message, undefined, 'NETWORK_ERROR');
      }

      throw new OpenClawError('Unknown error', undefined, 'UNKNOWN_ERROR');
    }
  }

  /**
   * 解析错误响应
   */
  private async parseErrorResponse(
    response: Response
  ): Promise<{ message?: string; code?: string } | null> {
    try {
      const text = await response.text();
      if (!text) return null;

      try {
        return JSON.parse(text);
      } catch {
        return { message: text };
      }
    } catch {
      return null;
    }
  }

  /**
   * 创建聊天完成（非流式）
   *
   * POST /v1/chat/completions
   */
  async createChatCompletion(
    request: Omit<ChatCompletionRequest, 'stream'> & { stream?: false }
  ): Promise<ChatCompletionResponse> {
    return this.request<ChatCompletionResponse>('/v1/chat/completions', {
      method: 'POST',
      body: JSON.stringify({
        ...request,
        stream: false,
      }),
    });
  }

  /**
   * 创建聊天完成（流式）
   *
   * POST /v1/chat/completions with stream=true
   *
   * @param request 请求参数
   * @param onChunk 处理每个 SSE 数据块的回调函数
   */
  async createChatCompletionStream(
    request: Omit<ChatCompletionRequest, 'stream'>,
    onChunk: (chunk: ChatCompletionChunk) => void | Promise<void>
  ): Promise<void> {
    const url = `${this.baseUrl}/v1/chat/completions`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          ...this.getHeaders(),
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          ...request,
          stream: true,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorBody = await this.parseErrorResponse(response);
        throw new OpenClawError(
          errorBody?.message || `HTTP ${response.status}: ${response.statusText}`,
          response.status,
          errorBody?.code,
          errorBody
        );
      }

      if (!response.body) {
        throw new OpenClawError('Response body is empty', undefined, 'EMPTY_BODY');
      }

      await this.parseSSEStream(response.body, onChunk);
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof OpenClawError) {
        throw error;
      }

      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new OpenClawError('Request timeout', undefined, 'TIMEOUT');
        }
        throw new OpenClawError(error.message, undefined, 'NETWORK_ERROR');
      }

      throw new OpenClawError('Unknown error', undefined, 'UNKNOWN_ERROR');
    }
  }

  /**
   * 解析 SSE 流
   */
  private async parseSSEStream(
    body: ReadableStream<Uint8Array>,
    onChunk: (chunk: ChatCompletionChunk) => void | Promise<void>
  ): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmedLine = line.trim();

          // SSE 格式: data: {...}
          if (trimmedLine.startsWith('data: ')) {
            const data = trimmedLine.slice(6);

            // 流结束标记
            if (data === '[DONE]') {
              return;
            }

            try {
              const chunk = JSON.parse(data) as ChatCompletionChunk;
              await onChunk(chunk);
            } catch (parseError) {
              // 忽略解析错误，继续处理下一行
              log.warn('Failed to parse SSE chunk:', data);
            }
          }
        }
      }

      // 处理剩余缓冲区
      if (buffer.trim()) {
        const trimmedLine = buffer.trim();
        if (trimmedLine.startsWith('data: ')) {
          const data = trimmedLine.slice(6);
          if (data !== '[DONE]') {
            try {
              const chunk = JSON.parse(data) as ChatCompletionChunk;
              await onChunk(chunk);
            } catch {
              // 忽略解析错误
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * 调用工具
   *
   * POST /v1/tools/call
   *
   * @param request 工具调用请求
   * @returns 工具调用响应
   */
  async callTool(request: ToolCallRequest): Promise<ToolCallResponse> {
    return this.request<ToolCallResponse>('/v1/tools/call', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  /**
   * 批量调用工具
   *
   * @param requests 工具调用请求数组
   * @returns 工具调用响应数组
   */
  async callTools(requests: ToolCallRequest[]): Promise<ToolCallResponse[]> {
    return Promise.all(requests.map((req) => this.callTool(req)));
  }

  /**
   * 健康检查
   *
   * GET /
   */
  async healthCheck(): Promise<{ status: string; [key: string]: unknown }> {
    return this.request<{ status: string; [key: string]: unknown }>('/');
  }
}

/**
 * 创建 OpenClaw HTTP 客户端实例（便捷函数）
 */
export function createOpenClawClient(config?: OpenClawHttpConfig): OpenClawHttpClient {
  return new OpenClawHttpClient(config);
}

// 默认导出
export default OpenClawHttpClient;
