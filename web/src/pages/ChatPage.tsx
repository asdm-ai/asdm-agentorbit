import React, { useEffect, useState } from 'react';
import { ChatContainer } from '../components/chat/ChatContainer';
import { MessageList } from '../components/chat/MessageList';
import { MessageInput } from '../components/chat/MessageInput';
import { ConnectionModeToggle } from '../components/settings/ConnectionModeToggle';
import { ModelSwitcher } from '../components/chat/ModelSwitcher';
import { useChat } from '../hooks/useChat';
import { useChatStore } from '../stores/chatStore';
import type { Attachment } from '../types/chat';
import { ChatIcon } from '../icons';

export interface ChatPageProps {
  // TODO: 定义页面props
}

/**
 * ChatPage - 对话页面
 * 集成了聊天界面的所有组件和逻辑
 */
export const ChatPage: React.FC<ChatPageProps> = () => {
  const { sendMessage, isLoading, isStreaming } = useChat();
  const { currentSession, createSession, currentSessionId } = useChatStore();

  // 解析嵌入模式参数
  const isEmbeddingMode = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const embedding = params.get('embedding');
    return embedding === 'true' || embedding === '1';
  })[0];

  // 初始化时创建默认会话
  useEffect(() => {
    if (!currentSessionId) {
      createSession();
    }
  }, [currentSessionId, createSession]);

  const handleSendMessage = async (content: string, attachments?: Attachment[]) => {
    await sendMessage(content, attachments || [], {
      onComplete: () => {
        // 流式响应完成
      },
      onError: (error) => {
        console.error('发送消息失败:', error);
      },
    });
  };

  const messageCount = currentSession?.messages?.length || 0;

  // 嵌入模式：只显示对话区域
  if (isEmbeddingMode) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-gray-50 dark:bg-gray-900">
        <ChatContainer>
          <MessageList messages={currentSession?.messages || []} />
          <MessageInput
            onSend={handleSendMessage}
            disabled={isLoading || isStreaming}
          />
        </ChatContainer>

        {/* Loading Overlay */}
        {(isLoading || isStreaming) && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20">
            <div className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 shadow-lg border border-gray-200 dark:border-gray-700">
              <div className="h-3 w-3 border-2 border-brand-200 border-t-brand-600 animate-spin"></div>
              <span className="text-sm text-gray-600 dark:text-gray-300">
                {isStreaming ? '正在生成回复...' : '处理中...'}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Hero Header Section */}
      <div className="relative overflow-visible bg-gradient-to-br from-brand-100 via-brand-50 to-purple-100 dark:from-brand-900/40 dark:via-brand-800/30 dark:to-purple-900/40">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-white/40 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-200/30 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-200/20 blur-3xl" />
        </div>

        <div className="relative z-10 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Left side - Title and status */}
            <div className="flex-1">
              {/* Status Badge */}
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-brand-500/10 backdrop-blur-sm mb-3">
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full bg-green-500 opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 bg-green-500"></span>
                </span>
                <span className="text-brand-700 dark:text-brand-300 text-xs font-medium">
                  已连接
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                智能对话助手
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                基于 AI 的智能对话系统，支持多模型切换与流式响应
              </p>
            </div>

            {/* Right side - Stats and Controls */}
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              {/* Session Stats */}
              <div className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-white/10 backdrop-blur-sm hover:bg-white/80 dark:hover:bg-white/20 transition-colors">
                <ChatIcon className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">{messageCount}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">消息</span>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <ModelSwitcher />
                <ConnectionModeToggle />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chat Content */}
      <div className="flex-1 overflow-hidden flex flex-col bg-gray-50 dark:bg-gray-900">
        <ChatContainer>
          <MessageList messages={currentSession?.messages || []} />
          <MessageInput
            onSend={handleSendMessage}
            disabled={isLoading || isStreaming}
          />
        </ChatContainer>
      </div>

      {/* Loading Overlay */}
      {(isLoading || isStreaming) && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20">
          <div className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 shadow-lg border border-gray-200 dark:border-gray-700">
            <div className="h-3 w-3 border-2 border-brand-200 border-t-brand-600 animate-spin"></div>
            <span className="text-sm text-gray-600 dark:text-gray-300">
              {isStreaming ? '正在生成回复...' : '处理中...'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
