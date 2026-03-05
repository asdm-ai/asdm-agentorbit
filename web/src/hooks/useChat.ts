import { useCallback, useState } from 'react';
import { useChatStore } from '../stores/chatStore';
import type { SendMessageOptions } from '../types/chat';

/**
 * Chat Hook - 处理消息发送和流式响应
 */
export const useChat = () => {
  const { addMessage, updateMessage, setLoading, setStreaming, setError, currentSession } = useChatStore();
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  /**
   * 发送消息
   */
  const sendMessage = useCallback(
    async (content: string, options: SendMessageOptions = {}) => {
      const { onToken, onComplete, onError } = options;

      try {
        setIsLoading(true);
        setIsStreaming(true);
        setLoading(true);
        setStreaming(true);
        setError(null);

        // 创建用户消息
        const userMessage = {
          id: `msg-${Date.now()}`,
          role: 'user' as const,
          content,
          timestamp: new Date(),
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
        };
        addMessage(assistantMessage);

        // 模拟 API 调用和流式响应
        // TODO: 实际项目应该调用后端 API
        let currentContent = '';
        await simulateStreamResponse({
          onToken: (token) => {
            currentContent += token;
            updateMessage(assistantMessageId, {
              content: currentContent,
            });
            onToken?.(token);
          },
          onComplete: () => {
            updateMessage(assistantMessageId, { isStreaming: false });
            setIsStreaming(false);
            setStreaming(false);
            onComplete?.();
          },
          onError: (error) => {
            updateMessage(assistantMessageId, {
              content: error.message,
              isStreaming: false,
              error: true,
            });
            setIsStreaming(false);
            setStreaming(false);
            onError?.(error);
          },
        });
      } catch (error) {
        const err = error as Error;
        setError(err.message);
        onError?.(err);
      } finally {
        setIsLoading(false);
        setLoading(false);
      }
    },
    [addMessage, updateMessage, setLoading, setStreaming, setError]
  );

  /**
   * 停止生成
   */
  const stopGeneration = useCallback(() => {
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

/**
 * 模拟流式响应 (仅用于开发测试)
 * TODO: 替换为实际的 API 调用
 */
interface StreamResponseOptions {
  onToken: (token: string) => void;
  onComplete: () => void;
  onError: (error: Error) => void;
}

async function simulateStreamResponse(options: StreamResponseOptions) {
  const { onToken, onComplete, onError } = options;

  // 模拟的响应内容
  const responses = [
    '您好！我是 OpenClaw AI 助手。',
    '很高兴为您服务。',
    '请问有什么我可以帮助您的吗？',
  ];

  try {
    // 模拟网络延迟
    await new Promise((resolve) => setTimeout(resolve, 500));

    // 逐字输出
    const fullResponse = responses[Math.floor(Math.random() * responses.length)];
    const tokens = fullResponse.split('');

    for (const token of tokens) {
      await new Promise((resolve) => setTimeout(resolve, 30 + Math.random() * 50));
      onToken(token);
    }

    onComplete();
  } catch (error) {
    onError(error as Error);
  }
}
