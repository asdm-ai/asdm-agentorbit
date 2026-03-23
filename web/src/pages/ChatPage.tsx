import React, { useEffect, useMemo } from 'react';
import { ChatContainer } from '../components/chat/ChatContainer';
import { MessageList } from '../components/chat/MessageList';
import { MessageInput } from '../components/chat/MessageInput';
import { ConnectionModeToggle } from '../components/settings/ConnectionModeToggle';
import { ModelSwitcher } from '../components/chat/ModelSwitcher';
import { InstanceSwitcher } from '../components/chat/InstanceSwitcher';
import { useChat } from '../hooks/useChat';
import { useInstance } from '../hooks/useInstance';
import { useChatStore } from '../stores/chatStore';
import type { Attachment } from '../types/chat';
import { ChatIcon, BoxCubeIcon } from '../icons';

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
  
  // 实例管理
  const { 
    currentInstance, 
  } = useInstance({
    autoConnect: true,
    onSwitch: (instance) => {
      console.log('[ChatPage] Switched to instance:', instance.name);
    },
  });

  // 解析嵌入模式参数
  const isEmbeddingMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const embedding = params.get('embedding');
    return embedding === 'true' || embedding === '1';
  }, []);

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
            isStreaming={isStreaming}
          />
        </ChatContainer>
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
            {/* Left side - Title */}
            <div className="flex-1">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                智能对话助手
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                基于 AI 的智能对话系统，支持多模型切换与流式响应
              </p>
            </div>

            {/* Right side - Stats and Controls */}
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              {/* Instance Info */}
              {currentInstance ? (
                <div 
                  className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-white/10 backdrop-blur-sm hover:bg-white/80 dark:hover:bg-white/20 transition-colors cursor-pointer"
                  onClick={() => {
                    // 点击跳转到实例管理页面
                    const event = new CustomEvent('navigate', { detail: { view: 'instances' } });
                    window.dispatchEvent(event);
                  }}
                  title="点击管理实例"
                >
                  <BoxCubeIcon className="w-4 h-4 text-brand-500" />
                  <span className="text-sm font-medium text-gray-900 dark:text-white max-w-[100px] truncate">
                    {currentInstance.name}
                  </span>
                  <span className={`h-1.5 w-1.5 rounded-full ${
                    currentInstance.status === 'running' ? 'bg-success-500' : 
                    currentInstance.status === 'creating' ? 'bg-brand-500' : 
                    currentInstance.status === 'error' ? 'bg-error-500' : 'bg-gray-400'
                  }`} />
                </div>
              ) : (
                <div className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-white/10 backdrop-blur-sm">
                  <BoxCubeIcon className="w-4 h-4 text-gray-400" />
                  <span className="text-sm text-gray-500 dark:text-gray-400">无实例</span>
                </div>
              )}

              {/* Session Stats */}
              <div className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-white/10 backdrop-blur-sm hover:bg-white/80 dark:hover:bg-white/20 transition-colors">
                <ChatIcon className="w-4 h-4 text-gray-600 dark:text-gray-300" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">{messageCount}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">消息</span>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <InstanceSwitcher 
                  onSwitch={(instance) => {
                    console.log('[ChatPage] Instance switched:', instance.name);
                  }}
                />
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
            isStreaming={isStreaming}
          />
        </ChatContainer>
      </div>
    </div>
  );
};
