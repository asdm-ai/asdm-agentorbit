import { useCallback, useState, useRef, useEffect } from 'react';
import { useChatStore } from '../stores/chatStore';
import { useSettingsStore } from '../stores/settingsStore';
import { getChatService } from '../services/chatService';
import type { SendMessageOptions, ToolCall, Attachment } from '../types/chat';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

/**
 * Get the active WSClient from ChatService (for auto session creation).
 */
function getActiveWsClient() {
  try {
    const chatService = getChatService();
    return (chatService as any).wsClient || null;
  } catch {
    return null;
  }
}

/**
 * Chat Hook - 处理消息发送和流式响应
 */
export const useChat = () => {
  const {
    addMessage,
    updateMessage,
    setLoading,
    setStreaming,
    setError,
    currentSession,
    updateCurrentSessionId,
  } = useChatStore();
  const { apiBaseUrl, gatewayToken, connectionMode, defaultModel, temperature, maxTokens, enableStreaming } =
    useSettingsStore();

  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // 初始化 Chat Service
  useEffect(() => {
    const chatService = getChatService();

    // 检查是否连接到实例 Gateway（通过 /_instance/ 路径）
    // 如果是，跳过 useChat 的 WebSocket 初始化，由 useInstance 负责连接
    const isInstanceGateway = apiBaseUrl && apiBaseUrl.includes('/_instance/');

    if (isInstanceGateway) {
      return;
    }

    // 如果是 WebSocket 模式,更新配置并连接
    if (connectionMode === 'ws') {
      let wsUrl: string;
      
      if (import.meta.env.DEV) {
        // 开发环境：通过 Vite 代理连接，使用当前页面的 host
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${protocol}//${window.location.host}/ws`;
      } else {
        // 生产环境：检查是否需要忽略 localhost 地址
        if (apiBaseUrl && !apiBaseUrl.includes('localhost') && !apiBaseUrl.includes('127.0.0.1')) {
          wsUrl = apiBaseUrl.replace('http://', 'ws://').replace('https://', 'wss://') + '/ws';
        } else {
          // 使用当前页面的 host，并添加 BASE_URL 前缀（支持 subpath）
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          wsUrl = `${protocol}//${window.location.host}${BASE_URL}/ws`;
        }
      }
      
      console.log('[useChat] Connecting to Channel WebSocket:', wsUrl);
      chatService.switchMode('ws', wsUrl);
    } else {
      chatService.switchMode('http');
    }

    return () => {
      chatService.disconnectWS();
    };
  }, [connectionMode, apiBaseUrl]);

  /**
   * 发送消息
   */
  const sendMessage = useCallback(
    async (content: string, attachments: Attachment[] = [], options: SendMessageOptions = {}) => {
      const { onToken, onComplete, onError } = options;

      try {
        setIsLoading(true);
        setIsStreaming(true);
        setLoading(true);
        setStreaming(true);
        setError(null);

        // 获取 Chat Service
        const chatService = getChatService();
        chatService.updateBaseUrl(apiBaseUrl);
        chatService.updateToken(gatewayToken);

        // Auto-create session if none exists
        let sessionId = useChatStore.getState().currentSessionId;
        if (!sessionId) {
          const wsClient = getActiveWsClient();
          if (wsClient) {
            // Gateway mode: create a session via Gateway RPC
            const newKey = await useChatStore.getState().createGatewaySession(wsClient);
            if (newKey) {
              sessionId = newKey;
            }
          } else {
            // Fallback: create a local session
            useChatStore.getState().createSession();
            sessionId = useChatStore.getState().currentSessionId;
          }
        }

        // 创建用户消息
        const userMessage = {
          id: `msg-${Date.now()}`,
          role: 'user' as const,
          content,
          timestamp: new Date(),
          attachments,
        };
        addMessage(userMessage);

        // 创建助手消息占位
        const assistantMessageId = `msg-${Date.now() + 1}`;
        const assistantMessage = {
          id: assistantMessageId,
          role: 'assistant' as const,
          content: '',
          timestamp: new Date(),
          isStreaming: true,
          toolCalls: [] as ToolCall[],
        };
        addMessage(assistantMessage);

        let currentContent = '';
        const currentToolCalls: ToolCall[] = [];

        // 准备请求参数
        const request = {
          message: content,
          sessionId: sessionId || undefined,
          model: defaultModel || undefined,
          temperature: temperature || undefined,
          attachments,
          maxTokens: maxTokens || undefined,
        };

        // 如果启用流式响应，使用流式 API
        if (enableStreaming) {
          abortControllerRef.current = new AbortController();

          try {
            for await (const event of chatService.streamMessage(request)) {
              // 检查是否中止
              if (abortControllerRef.current?.signal.aborted) {
                break;
              }

              switch (event.type) {
                case 'start':
                  // 开始事件
                  if (event.sessionId) {
                    updateCurrentSessionId(event.sessionId);
                  }
                  // 重置内容累加器，确保新消息从头开始
                  currentContent = '';
                  console.log('[useChat] Start event received, resetting content accumulator');
                  break;

                case 'token':
                  // Token 事件
                  if (event.content) {
                    // 检测 Gateway 发送的是增量文本还是累积文本
                    // 如果新内容以当前内容开头且更长，说明是累积文本
                    if (currentContent.length > 0 && 
                        event.content.length > currentContent.length &&
                        event.content.startsWith(currentContent)) {
                      // 累积文本模式 - 直接使用新内容
                      currentContent = event.content;
                    } else {
                      // 增量文本模式 - 追加内容
                      currentContent += event.content;
                    }
                    
                    updateMessage(assistantMessageId, {
                      content: currentContent,
                    });
                    onToken?.(event.content);
                  }
                  break;

                case 'tool_call':
                  // 工具调用事件
                  console.log('[useChat] Tool call event received:', event.toolCall);
                  if (event.toolCall) {
                    const toolCall: ToolCall = {
                      callId: event.toolCall.callId,
                      toolName: event.toolCall.toolName,
                      args: event.toolCall.args,
                      status: 'running',
                    };
                    currentToolCalls.push(toolCall);
                    console.log('[useChat] Adding tool call to message:', toolCall, 'total:', currentToolCalls.length);
                    updateMessage(assistantMessageId, {
                      toolCalls: [...currentToolCalls],
                    });
                  }
                  break;

                case 'tool_update':
                  // 工具执行进度更新
                  if (event.toolUpdate) {
                    const idx = currentToolCalls.findIndex((tc) => tc.callId === event.toolUpdate!.callId);
                    if (idx !== -1) {
                      currentToolCalls[idx] = {
                        ...currentToolCalls[idx],
                        status: 'running',
                        partialResult: event.toolUpdate.result,
                      };
                      updateMessage(assistantMessageId, {
                        toolCalls: [...currentToolCalls],
                      });
                    }
                  }
                  break;

                case 'tool_result':
                  // 工具结果事件
                  if (event.result) {
                    const idx = currentToolCalls.findIndex((tc) => tc.callId === event.result!.callId);
                    if (idx !== -1) {
                      currentToolCalls[idx] = {
                        ...currentToolCalls[idx],
                        result: event.result.result,
                        status: event.result.error ? 'error' : 'success',
                        error: event.result.error,
                        duration: 0,
                      };
                      updateMessage(assistantMessageId, {
                        toolCalls: [...currentToolCalls],
                      });
                    }
                  }
                  break;

                case 'complete':
                  // 完成事件
                  updateMessage(assistantMessageId, { isStreaming: false });
                  setIsStreaming(false);
                  setStreaming(false);
                  onComplete?.();
                  break;

                case 'error':
                  // 错误事件
                  updateMessage(assistantMessageId, {
                    content: event.error || 'Unknown error',
                    isStreaming: false,
                    error: true,
                  });
                  setIsStreaming(false);
                  setStreaming(false);
                  onError?.(new Error(event.error || 'Unknown error'));
                  break;

                case 'end':
                  // 结束事件
                  updateMessage(assistantMessageId, { isStreaming: false });
                  setIsStreaming(false);
                  setStreaming(false);
                  break;
              }
            }
          } catch (error) {
            const err = error as Error;
            if (err.name !== 'AbortError') {
              updateMessage(assistantMessageId, {
                content: err.message,
                isStreaming: false,
                error: true,
              });
              setIsStreaming(false);
              setStreaming(false);
              onError?.(err);
            }
          } finally {
            abortControllerRef.current = null;
          }
        } else {
          // 非流式响应
          const response = await chatService.sendMessage(request);
          currentContent = response.response;
          updateMessage(assistantMessageId, {
            content: currentContent,
            isStreaming: false,
          });
          updateCurrentSessionId(response.sessionId);
          setIsStreaming(false);
          setStreaming(false);
          onComplete?.();
        }
      } catch (error) {
        const err = error as Error;
        setError(err.message);
        onError?.(err);
      } finally {
        setIsLoading(false);
        setLoading(false);
      }
    },
    [
      addMessage,
      updateMessage,
      setLoading,
      setStreaming,
      setError,
      currentSession,
      updateCurrentSessionId,
      apiBaseUrl,
      gatewayToken,
      defaultModel,
      temperature,
      maxTokens,
      enableStreaming,
    ]
  );

  /**
   * 停止生成
   */
  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setStreaming(false);
    setLoading(false);
    setIsLoading(false);
  }, [setStreaming, setLoading]);

  return {
    sendMessage,
    stopGeneration,
    isLoading,
    isStreaming,
    currentSession,
  };
};

