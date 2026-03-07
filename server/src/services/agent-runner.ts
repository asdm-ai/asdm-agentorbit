/**
 * Agent Runner Service
 *
 * 提供高级 Agent 执行功能，支持：
 * - 流式响应处理
 * - 会话管理
 * - 工具调用处理
 * - WebSocket 和 HTTP 双协议支持
 * - 回调机制（onToken, onComplete, onError）
 */

import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import {
  OpenClawHttpClient,
  OpenClawHttpConfig,
  ChatMessage,
  ToolCall,
  ChatCompletionChunk,
  ToolCallRequest,
  ToolCallResponse,
  OpenClawError,
} from './openclaw-http.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('AgentRunner');

// 本地 Tool 类型定义（与 openclaw-http.ts 中的一致）
interface Tool {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}
import { OpenClawWs, OpenClawWsOptions } from './openclaw-ws.js';

// ==================== Types ====================

/**
 * Agent Runner 配置选项
 */
export interface AgentRunnerOptions {
  /** WebSocket 配置（优先使用 WebSocket） */
  ws?: OpenClawWsOptions;
  /** HTTP 配置 */
  http?: OpenClawHttpConfig;
  /** 默认模型 */
  defaultModel?: string;
  /** 默认思考级别 */
  defaultThinking?: 'low' | 'medium' | 'high';
  /** 是否启用工具调用 */
  enableTools?: boolean;
  /** 自定义工具处理器 */
  toolHandlers?: Map<string, ToolHandler>;
}

/**
 * 工具处理器函数类型
 */
export type ToolHandler = (
  args: Record<string, unknown>,
  context: ToolCallContext
) => Promise<unknown> | unknown;

/**
 * 工具调用上下文
 */
export interface ToolCallContext {
  callId: string;
  toolName: string;
  sessionId: string;
  messageId: string;
}

/**
 * Agent 运行选项
 */
export interface AgentRunOptions {
  /** 用户消息 */
  message: string;
  /** 会话 ID（不传则创建新会话） */
  sessionId?: string;
  /** 系统提示词 */
  systemPrompt?: string;
  /** 历史消息 */
  history?: ChatMessage[];
  /** 可用工具列表 */
  tools?: Tool[];
  /** 模型名称 */
  model?: string;
  /** 思考级别 */
  thinking?: 'low' | 'medium' | 'high';
  /** 温度参数 */
  temperature?: number;
  /** 最大 token 数 */
  maxTokens?: number;
  /** 是否流式输出 */
  stream?: boolean;
  /** 元数据 */
  metadata?: Record<string, unknown>;
}

/**
 * Agent 流式运行选项
 */
export interface AgentStreamOptions extends AgentRunOptions {
  /** 必须设置为 true */
  stream: true;
  /** Token 回调 */
  onToken?: (token: string, metadata: TokenMetadata) => void | Promise<void>;
  /** 工具调用回调 */
  onToolCall?: (toolCall: ToolCall, context: ToolCallContext) => void | Promise<void>;
  /** 工具结果回调 */
  onToolResult?: (result: ToolCallResult, context: ToolCallContext) => void | Promise<void>;
  /** 完成回调 */
  onComplete?: (result: AgentRunResult) => void | Promise<void>;
  /** 错误回调 */
  onError?: (error: AgentRunnerError) => void | Promise<void>;
}

/**
 * Token 元数据
 */
export interface TokenMetadata {
  messageId: string;
  sessionId: string;
  index: number;
  isFirst: boolean;
  model: string;
}

/**
 * 工具调用结果
 */
export interface ToolCallResult {
  callId: string;
  toolName: string;
  result: unknown;
  success: boolean;
  error?: string;
  duration: number;
}

/**
 * Agent 运行结果
 */
export interface AgentRunResult {
  /** 完整响应文本 */
  response: string;
  /** 会话 ID */
  sessionId: string;
  /** 消息 ID */
  messageId: string;
  /** 使用的模型 */
  model: string;
  /** 工具调用记录 */
  toolCalls: ToolCallRecord[];
  /** Token 使用统计 */
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  /** 完成原因 */
  finishReason: 'stop' | 'length' | 'tool_calls' | 'error' | null;
  /** 元数据 */
  metadata?: Record<string, unknown>;
  /** 运行耗时（毫秒） */
  duration: number;
}

/**
 * 工具调用记录
 */
export interface ToolCallRecord {
  callId: string;
  toolName: string;
  arguments: Record<string, unknown>;
  result: unknown;
  success: boolean;
  error?: string;
  startTime: Date;
  endTime: Date;
  duration: number;
}

/**
 * Agent Runner 错误
 */
export class AgentRunnerError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly sessionId?: string,
    public readonly cause?: Error
  ) {
    super(message);
    this.name = 'AgentRunnerError';
  }
}

/**
 * 会话状态
 */
export interface SessionState {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  messageCount: number;
  messages: ChatMessage[];
  metadata: Record<string, unknown>;
}

// ==================== Agent Runner Class ====================

/**
 * Agent Runner 服务类
 *
 * 提供完整的 Agent 执行功能，支持流式响应和工具调用
 */
export class AgentRunner extends EventEmitter {
  private httpClient: OpenClawHttpClient | null = null;
  private wsClient: OpenClawWs | null = null;
  private options: AgentRunnerOptions;
  private sessions = new Map<string, SessionState>();
  private toolHandlers = new Map<string, ToolHandler>();
  private activeRuns = new Map<string, AbortController>();

  constructor(options: AgentRunnerOptions = {}) {
    super();
    this.options = {
      defaultModel: 'default',
      defaultThinking: 'medium',
      enableTools: true,
      ...options,
    };

    // 初始化 HTTP 客户端
    if (options.http) {
      this.httpClient = new OpenClawHttpClient(options.http);
    }

    // 初始化 WebSocket 客户端
    if (options.ws) {
      this.wsClient = new OpenClawWs(options.ws);
      this.setupWsEventHandlers();
    }

    // 注册自定义工具处理器
    if (options.toolHandlers) {
      for (const [name, handler] of options.toolHandlers) {
        this.registerToolHandler(name, handler);
      }
    }

    // 注册默认工具
    this.registerDefaultTools();
  }

  // ==================== Setup & Lifecycle ====================

  /**
   * 设置 WebSocket 事件处理器
   */
  private setupWsEventHandlers(): void {
    if (!this.wsClient) return;

    this.wsClient.on('connected', () => {
      this.emit('connected');
    });

    this.wsClient.on('disconnected', (code: number, reason: string) => {
      this.emit('disconnected', code, reason);
    });

    this.wsClient.on('error', (error: Error) => {
      this.emit('error', error);
    });
  }

  /**
   * 连接到 Gateway
   */
  async connect(): Promise<void> {
    if (this.wsClient) {
      this.wsClient.connect();
      await this.waitForConnection();
    }
  }

  /**
   * 等待连接建立
   */
  private async waitForConnection(timeout = 10000): Promise<void> {
    if (!this.wsClient) return;
    if (this.wsClient.connected) return;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new AgentRunnerError('Connection timeout', 'CONNECTION_TIMEOUT'));
      }, timeout);

      const onConnected = () => {
        cleanup();
        resolve();
      };

      const onError = (error: Error) => {
        cleanup();
        reject(new AgentRunnerError(error.message, 'CONNECTION_ERROR'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        this.wsClient?.off('connected', onConnected);
        this.wsClient?.off('error', onError);
      };

      this.wsClient?.once('connected', onConnected);
      this.wsClient?.once('error', onError);
    });
  }

  /**
   * 断开连接
   */
  disconnect(): void {
    // 取消所有正在运行的任务
    for (const [runId, controller] of this.activeRuns) {
      controller.abort();
      this.activeRuns.delete(runId);
    }

    this.wsClient?.close();
    this.emit('disconnected');
  }

  // ==================== Tool Management ====================

  /**
   * 注册默认工具
   */
  private registerDefaultTools(): void {
    // 获取当前时间工具
    this.registerToolHandler('get_current_time', async (_args) => {
      const now = new Date();
      return {
        date: now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }),
        time: now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        timestamp: now.getTime(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        weekday: now.toLocaleDateString('zh-CN', { weekday: 'long' }),
      };
    });

    // 获取日期信息工具
    this.registerToolHandler('get_date_info', async (args) => {
      const date = args.date ? new Date(args.date as string) : new Date();
      return {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
        weekday: date.toLocaleDateString('zh-CN', { weekday: 'long' }),
        isoString: date.toISOString(),
      };
    });

    // 简单计算工具
    this.registerToolHandler('calculator', async (args) => {
      const { expression } = args as { expression: string };
      try {
        // 安全的计算，仅支持基本数学运算
        const sanitized = expression.replace(/[^0-9+\-*/().\s]/g, '');
        // eslint-disable-next-line no-new-func
        const result = Function(`"use strict"; return (${sanitized})`)();
        return { expression, result };
      } catch (error) {
        throw new Error(`计算错误: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }

  /**
   * 获取可用工具列表
   */
  getAvailableTools(): Tool[] {
    return Array.from(this.toolHandlers.keys()).map((name) => ({
      type: 'function' as const,
      function: {
        name,
        description: this.getToolDescription(name),
        parameters: this.getToolParameters(name),
      },
    }));
  }

  /**
   * 获取工具描述
   */
  private getToolDescription(name: string): string {
    const descriptions: Record<string, string> = {
      get_current_time: '获取当前日期和时间',
      get_date_info: '获取指定日期的详细信息',
      calculator: '执行数学计算',
    };
    return descriptions[name] || '未知工具';
  }

  /**
   * 获取工具参数
   */
  private getToolParameters(name: string): Record<string, unknown> {
    const parameters: Record<string, Record<string, unknown>> = {
      get_current_time: {
        type: 'object',
        properties: {},
        required: [],
      },
      get_date_info: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: '日期字符串（可选，默认为当前日期）',
          },
        },
        required: [],
      },
      calculator: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: '数学表达式，例如: 2 + 3 * 4',
          },
        },
        required: ['expression'],
      },
    };
    return parameters[name] || { type: 'object', properties: {} };
  }

  // ==================== Session Management ====================

  /**
   * 创建新会话
   */
  createSession(metadata?: Record<string, unknown>): SessionState {
    const sessionId = randomUUID();
    const now = new Date();

    const session: SessionState = {
      id: sessionId,
      createdAt: now,
      updatedAt: now,
      messageCount: 0,
      messages: [],
      metadata: metadata || {},
    };

    this.sessions.set(sessionId, session);
    this.emit('session_created', session);

    return session;
  }

  /**
   * 获取会话
   */
  getSession(sessionId: string): SessionState | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * 获取或创建会话
   */
  getOrCreateSession(sessionId?: string, metadata?: Record<string, unknown>): SessionState {
    if (sessionId) {
      const existing = this.sessions.get(sessionId);
      if (existing) return existing;
    }
    return this.createSession(metadata);
  }

  /**
   * 添加消息到会话
   */
  private addMessageToSession(sessionId: string, message: ChatMessage): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.messages.push(message);
      session.messageCount++;
      session.updatedAt = new Date();
    }
  }

  /**
   * 删除会话
   */
  deleteSession(sessionId: string): boolean {
    const deleted = this.sessions.delete(sessionId);
    if (deleted) {
      this.emit('session_deleted', { sessionId });
    }
    return deleted;
  }

  /**
   * 列出所有会话
   */
  listSessions(): SessionState[] {
    return Array.from(this.sessions.values());
  }

  /**
   * 清空所有会话
   */
  clearSessions(): void {
    this.sessions.clear();
    this.emit('sessions_cleared');
  }

  // ==================== Tool Handlers ====================

  /**
   * 注册工具处理器
   */
  registerToolHandler(name: string, handler: ToolHandler): void {
    this.toolHandlers.set(name, handler);
  }

  /**
   * 注销工具处理器
   */
  unregisterToolHandler(name: string): boolean {
    return this.toolHandlers.delete(name);
  }

  /**
   * 检查是否有工具处理器
   */
  hasToolHandler(name: string): boolean {
    return this.toolHandlers.has(name);
  }

  /**
   * 获取工具处理器
   */
  getToolHandler(name: string): ToolHandler | undefined {
    return this.toolHandlers.get(name);
  }

  // ==================== Core Execution ====================

  /**
   * 运行 Agent（非流式）
   */
  async run(options: AgentRunOptions & { stream?: false }): Promise<AgentRunResult> {
    const startTime = Date.now();
    const messageId = randomUUID();

    try {
      // 获取或创建会话
      const session = this.getOrCreateSession(options.sessionId, options.metadata);
      const sessionId = session.id;

      // 构建消息列表
      const messages = this.buildMessages(options, session);

      // 准备工具（如果没有提供，使用注册的默认工具）
      const tools = this.options.enableTools ? (options.tools || this.getAvailableTools()) : undefined;

      // 使用 HTTP 客户端发送请求
      if (!this.httpClient) {
        throw new AgentRunnerError(
          'HTTP client not initialized',
          'CLIENT_NOT_INITIALIZED',
          sessionId
        );
      }

      const response = await this.httpClient.createChatCompletion({
        model: options.model || this.options.defaultModel!,
        messages,
        tools,
        tool_choice: tools ? 'auto' : undefined,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        stream: false,
      });

      // 处理工具调用
      const toolCalls: ToolCallRecord[] = [];
      let finalResponse = '';
      let finishReason: AgentRunResult['finishReason'] = response.choices[0]?.finish_reason;

      const choice = response.choices[0];
      if (choice?.message.tool_calls && choice.message.tool_calls.length > 0) {
        // 处理工具调用
        finishReason = 'tool_calls';
        const toolResults = await this.executeToolCalls(
          choice.message.tool_calls,
          sessionId,
          messageId
        );
        toolCalls.push(...toolResults);

        // 添加助手消息到会话
        this.addMessageToSession(sessionId, choice.message);

        // 添加工具结果到消息列表并重新请求
        const toolMessages = toolResults.map((record) => ({
          role: 'tool' as const,
          content: JSON.stringify(record.result),
          tool_call_id: record.callId,
        }));

        const finalResponse2 = await this.httpClient.createChatCompletion({
          model: options.model || this.options.defaultModel!,
          messages: [...messages, choice.message, ...toolMessages],
          temperature: options.temperature,
          max_tokens: options.maxTokens,
          stream: false,
        });

        finalResponse = finalResponse2.choices[0]?.message.content || '';
        this.addMessageToSession(sessionId, finalResponse2.choices[0].message);
      } else {
        finalResponse = choice?.message.content || '';
        this.addMessageToSession(sessionId, choice.message);
      }

      const result: AgentRunResult = {
        response: finalResponse,
        sessionId,
        messageId,
        model: response.model,
        toolCalls,
        usage: response.usage
          ? {
              promptTokens: response.usage.prompt_tokens,
              completionTokens: response.usage.completion_tokens,
              totalTokens: response.usage.total_tokens,
            }
          : undefined,
        finishReason,
        metadata: options.metadata,
        duration: Date.now() - startTime,
      };

      this.emit('run_complete', result);
      return result;
    } catch (error) {
      const agentError = this.wrapError(error, options.sessionId);
      this.emit('run_error', agentError);
      throw agentError;
    }
  }

  /**
   * 运行 Agent（流式）
   */
  async runStream(options: AgentStreamOptions): Promise<AgentRunResult> {
    const startTime = Date.now();
    const messageId = randomUUID();
    const runId = randomUUID();

    // 创建中止控制器
    const abortController = new AbortController();
    this.activeRuns.set(runId, abortController);

    try {
      // 获取或创建会话
      const session = this.getOrCreateSession(options.sessionId, options.metadata);
      const sessionId = session.id;

      // 构建消息列表
      const messages = this.buildMessages(options, session);

      // 准备工具（如果没有提供，使用注册的默认工具）
      const tools = this.options.enableTools ? (options.tools || this.getAvailableTools()) : undefined;

      // 检查客户端
      if (!this.httpClient) {
        throw new AgentRunnerError(
          'HTTP client not initialized',
          'CLIENT_NOT_INITIALIZED',
          sessionId
        );
      }

      let fullResponse = '';
      let tokenIndex = 0;
      const toolCalls: ToolCallRecord[] = [];
      const pendingToolCalls: ToolCall[] = [];
      let finishReason: AgentRunResult['finishReason'] = null;
      let model = options.model || this.options.defaultModel!;

      // 发送流式请求
      await this.httpClient.createChatCompletionStream(
        {
          model,
          messages,
          tools,
          tool_choice: tools ? 'auto' : undefined,
          temperature: options.temperature,
          max_tokens: options.maxTokens,
        },
        async (chunk: ChatCompletionChunk) => {
          // 检查是否已中止
          if (abortController.signal.aborted) {
            return;
          }

          const choice = chunk.choices[0];
          if (!choice) return;

          model = chunk.model;

          // 处理 delta
          if (choice.delta) {
            // 处理内容 token
            if (choice.delta.content) {
              const token = choice.delta.content;
              fullResponse += token;

              // 调用 onToken 回调
              if (options.onToken) {
                try {
                  await options.onToken(token, {
                    messageId,
                    sessionId,
                    index: tokenIndex,
                    isFirst: tokenIndex === 0,
                    model,
                  });
                } catch (callbackError) {
                  log.error('Error in onToken callback:', callbackError);
                }
              }

              tokenIndex++;
            }

            // 处理工具调用
            if (choice.delta.tool_calls) {
              for (const toolCallDelta of choice.delta.tool_calls) {
                // 累积工具调用信息
                const existing = pendingToolCalls.find((tc) => tc.id === toolCallDelta.id);
                if (existing) {
                  if (toolCallDelta.function?.name) {
                    existing.function.name += toolCallDelta.function.name;
                  }
                  if (toolCallDelta.function?.arguments) {
                    existing.function.arguments += toolCallDelta.function.arguments;
                  }
                } else {
                  pendingToolCalls.push(toolCallDelta as ToolCall);
                }
              }
            }
          }

          // 处理完成原因
          if (choice.finish_reason) {
            finishReason = choice.finish_reason;

            // 如果是工具调用，执行工具
            if (choice.finish_reason === 'tool_calls' && pendingToolCalls.length > 0) {
              const results = await this.executeToolCalls(
                pendingToolCalls,
                sessionId,
                messageId,
                options.onToolCall,
                options.onToolResult
              );
              toolCalls.push(...results);

              // 添加助手消息（包含工具调用）到会话
              const assistantMessage: ChatMessage = {
                role: 'assistant',
                content: fullResponse,
                tool_calls: pendingToolCalls,
              };
              this.addMessageToSession(sessionId, assistantMessage);

              // 继续获取最终响应
              const toolMessages = results.map((record) => ({
                role: 'tool' as const,
                content: JSON.stringify(record.result),
                tool_call_id: record.callId,
              }));

              // 递归调用获取最终响应
              const finalResult = await this.runStream({
                ...options,
                sessionId,
                history: [...messages, assistantMessage, ...toolMessages],
                stream: true,
              });

              // 合并结果
              fullResponse += finalResult.response;
              toolCalls.push(...finalResult.toolCalls);
              finishReason = finalResult.finishReason;
            }
          }
        }
      );

      // 添加最终助手消息到会话
      const finalAssistantMessage: ChatMessage = {
        role: 'assistant',
        content: fullResponse,
      };
      this.addMessageToSession(sessionId, finalAssistantMessage);

      const result: AgentRunResult = {
        response: fullResponse,
        sessionId,
        messageId,
        model,
        toolCalls,
        finishReason,
        metadata: options.metadata,
        duration: Date.now() - startTime,
      };

      // 调用 onComplete 回调
      if (options.onComplete) {
        try {
          await options.onComplete(result);
        } catch (callbackError) {
          log.error('Error in onComplete callback:', callbackError);
        }
      }

      this.emit('run_complete', result);
      return result;
    } catch (error) {
      const agentError = this.wrapError(error, options.sessionId);

      // 调用 onError 回调
      if (options.onError) {
        try {
          await options.onError(agentError);
        } catch (callbackError) {
          log.error('Error in onError callback:', callbackError);
        }
      }

      this.emit('run_error', agentError);
      throw agentError;
    } finally {
      this.activeRuns.delete(runId);
    }
  }

  /**
   * 中止运行
   */
  abortRun(runId: string): boolean {
    const controller = this.activeRuns.get(runId);
    if (controller) {
      controller.abort();
      this.activeRuns.delete(runId);
      this.emit('run_aborted', { runId });
      return true;
    }
    return false;
  }

  /**
   * 中止所有运行
   */
  abortAllRuns(): void {
    for (const [runId, controller] of this.activeRuns) {
      controller.abort();
      this.activeRuns.delete(runId);
      this.emit('run_aborted', { runId });
    }
  }

  // ==================== Helper Methods ====================

  /**
   * 构建消息列表
   */
  private buildMessages(options: AgentRunOptions, session: SessionState): ChatMessage[] {
    const messages: ChatMessage[] = [];

    // 添加系统提示词
    if (options.systemPrompt) {
      messages.push({
        role: 'system',
        content: options.systemPrompt,
      });
    }

    // 添加历史消息
    if (options.history && options.history.length > 0) {
      messages.push(...options.history);
    } else if (session.messages.length > 0) {
      messages.push(...session.messages);
    }

    // 添加当前用户消息
    messages.push({
      role: 'user',
      content: options.message,
    });

    return messages;
  }

  /**
   * 执行工具调用
   */
  private async executeToolCalls(
    toolCalls: ToolCall[],
    sessionId: string,
    messageId: string,
    onToolCall?: (toolCall: ToolCall, context: ToolCallContext) => void | Promise<void>,
    onToolResult?: (result: ToolCallResult, context: ToolCallContext) => void | Promise<void>
  ): Promise<ToolCallRecord[]> {
    const records: ToolCallRecord[] = [];

    for (const toolCall of toolCalls) {
      const startTime = new Date();
      const context: ToolCallContext = {
        callId: toolCall.id,
        toolName: toolCall.function.name,
        sessionId,
        messageId,
      };

      // 调用 onToolCall 回调
      if (onToolCall) {
        try {
          await onToolCall(toolCall, context);
        } catch (callbackError) {
          log.error('Error in onToolCall callback:', callbackError);
        }
      }

      let result: unknown;
      let success = false;
      let error: string | undefined;

      try {
        // 解析参数
        const args = JSON.parse(toolCall.function.arguments);

        // 查找工具处理器
        const handler = this.toolHandlers.get(toolCall.function.name);
        if (!handler) {
          // 尝试使用 HTTP 客户端调用工具
          if (this.httpClient) {
            const toolResponse = await this.httpClient.callTool({
              name: toolCall.function.name,
              arguments: args,
              callId: toolCall.id,
            });
            result = toolResponse.result;
            success = toolResponse.success;
            error = toolResponse.error;
          } else {
            throw new Error(`Tool handler not found: ${toolCall.function.name}`);
          }
        } else {
          // 使用本地处理器
          result = await handler(args, context);
          success = true;
        }
      } catch (execError) {
        success = false;
        error = execError instanceof Error ? execError.message : String(execError);
        result = { error };
      }

      const endTime = new Date();
      const duration = endTime.getTime() - startTime.getTime();

      const record: ToolCallRecord = {
        callId: toolCall.id,
        toolName: toolCall.function.name,
        arguments: JSON.parse(toolCall.function.arguments || '{}'),
        result,
        success,
        error,
        startTime,
        endTime,
        duration,
      };

      records.push(record);

      // 调用 onToolResult 回调
      if (onToolResult) {
        try {
          await onToolResult(
            {
              callId: toolCall.id,
              toolName: toolCall.function.name,
              result,
              success,
              error,
              duration,
            },
            context
          );
        } catch (callbackError) {
          log.error('Error in onToolResult callback:', callbackError);
        }
      }

      this.emit('tool_executed', record);
    }

    return records;
  }

  /**
   * 包装错误
   */
  private wrapError(error: unknown, sessionId?: string): AgentRunnerError {
    if (error instanceof AgentRunnerError) {
      return error;
    }

    if (error instanceof OpenClawError) {
      return new AgentRunnerError(error.message, error.code || 'OPENCLAW_ERROR', sessionId, error);
    }

    if (error instanceof Error) {
      return new AgentRunnerError(error.message, 'UNKNOWN_ERROR', sessionId, error);
    }

    return new AgentRunnerError(String(error), 'UNKNOWN_ERROR', sessionId);
  }

  // ==================== WebSocket Methods ====================

  /**
   * 通过 WebSocket 发送消息
   */
  async sendWsMessage(method: string, params?: unknown): Promise<unknown> {
    if (!this.wsClient) {
      throw new AgentRunnerError('WebSocket client not initialized', 'WS_NOT_INITIALIZED');
    }

    if (!this.wsClient.connected) {
      throw new AgentRunnerError('WebSocket not connected', 'WS_NOT_CONNECTED');
    }

    return this.wsClient.request(method, params);
  }

  /**
   * 订阅 WebSocket 事件
   */
  subscribeToWsEvent(event: string, handler: (data: unknown) => void): () => void {
    if (!this.wsClient) {
      throw new AgentRunnerError('WebSocket client not initialized', 'WS_NOT_INITIALIZED');
    }

    return this.wsClient.subscribe(event, handler);
  }

  // ==================== HTTP Methods ====================

  /**
   * 直接调用工具（HTTP）
   */
  async callTool(request: ToolCallRequest): Promise<ToolCallResponse> {
    if (!this.httpClient) {
      throw new AgentRunnerError('HTTP client not initialized', 'HTTP_NOT_INITIALIZED');
    }

    return this.httpClient.callTool(request);
  }

  /**
   * 批量调用工具（HTTP）
   */
  async callTools(requests: ToolCallRequest[]): Promise<ToolCallResponse[]> {
    if (!this.httpClient) {
      throw new AgentRunnerError('HTTP client not initialized', 'HTTP_NOT_INITIALIZED');
    }

    return this.httpClient.callTools(requests);
  }

  /**
   * 健康检查
   */
  async healthCheck(): Promise<{ status: string; [key: string]: unknown }> {
    if (!this.httpClient) {
      throw new AgentRunnerError('HTTP client not initialized', 'HTTP_NOT_INITIALIZED');
    }

    return this.httpClient.healthCheck();
  }

  // ==================== Getters ====================

  /**
   * 获取 HTTP 客户端
   */
  get http(): OpenClawHttpClient | null {
    return this.httpClient;
  }

  /**
   * 获取 WebSocket 客户端
   */
  get ws(): OpenClawWs | null {
    return this.wsClient;
  }

  /**
   * 检查是否已连接
   */
  get connected(): boolean {
    return this.wsClient?.connected ?? false;
  }

  /**
   * 获取活跃运行数量
   */
  get activeRunCount(): number {
    return this.activeRuns.size;
  }
}

// ==================== Factory Functions ====================

/**
 * 创建 Agent Runner 实例
 */
export function createAgentRunner(options?: AgentRunnerOptions): AgentRunner {
  return new AgentRunner(options);
}

/**
 * 使用 HTTP 创建 Agent Runner
 */
export function createHttpAgentRunner(httpConfig?: OpenClawHttpConfig): AgentRunner {
  return new AgentRunner({
    http: httpConfig,
  });
}

/**
 * 使用 WebSocket 创建 Agent Runner
 */
export function createWsAgentRunner(wsOptions?: OpenClawWsOptions): AgentRunner {
  return new AgentRunner({
    ws: wsOptions,
  });
}

/**
 * 使用双协议创建 Agent Runner
 */
export function createDualAgentRunner(
  httpConfig?: OpenClawHttpConfig,
  wsOptions?: OpenClawWsOptions
): AgentRunner {
  return new AgentRunner({
    http: httpConfig,
    ws: wsOptions,
  });
}

// 默认导出
export default AgentRunner;
