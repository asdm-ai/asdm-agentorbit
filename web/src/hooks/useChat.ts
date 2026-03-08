import { useCallback, useState, useRef, useEffect } from 'react';
import { useChatStore } from '../stores/chatStore';
import { useSettingsStore } from '../stores/settingsStore';
import { getChatService } from '../services/chatService';
import type { SendMessageOptions, ToolCall, Attachment } from '../types/chat';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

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
    const isDev = import.meta.env.DEV;

    console.log('[useChat] Initializing - connectionMode:', connectionMode, 'apiBaseUrl:', apiBaseUrl, 'isDev:', isDev, 'BASE_URL:', BASE_URL);

    // 如果是 WebSocket 模式,更新配置并连接
    if (connectionMode === 'ws') {
      let wsUrl: string;
      
      if (isDev) {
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
      
      console.log('[useChat] Connecting to WebSocket:', wsUrl);
      chatService.switchMode('ws', wsUrl);
    } else {
      chatService.switchMode('http');
    }

    return () => {
      // 清理时断开 WebSocket 连接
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
          sessionId: currentSession?.id,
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
                    // 安全检查：防止重复累加
                    if (currentContent === '' && event.content.length > 0) {
                      console.log('[useChat] First token received, starting accumulation');
                    }
                    
                    console.log('[useChat] Token received:', {
                      content: event.content,
                      currentLength: currentContent.length,
                      newLength: (currentContent + event.content).length,
                      preview: event.content.substring(0, 20),
                    });
                    
                    currentContent += event.content;
                    updateMessage(assistantMessageId, {
                      content: currentContent,
                    });
                    onToken?.(event.content);
                  }
                  break;

                case 'tool_call':
                  // 工具调用事件
                  if (event.toolCall) {
                    const toolCall: ToolCall = {
                      callId: event.toolCall.callId,
                      toolName: event.toolCall.toolName,
                      args: event.toolCall.args,
                      status: 'running',
                    };
                    currentToolCalls.push(toolCall);
                    updateMessage(assistantMessageId, {
                      toolCalls: [...currentToolCalls],
                    });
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
                        status: 'success',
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

