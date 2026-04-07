import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChatContainer } from '../components/chat/ChatContainer';
import { MessageList } from '../components/chat/MessageList';
import { MessageInput } from '../components/chat/MessageInput';
import { InstanceSwitcher } from '../components/chat/InstanceSwitcher';
import { SessionList } from '../components/chat/SessionList';
import { LoadingOverlay } from '../components/ui/LoadingOverlay';
import { useChat } from '../hooks/useChat';
import { useChatStore } from '../stores/chatStore';
import { useInstance } from '../hooks/useInstance';
import type { Attachment } from '../types/chat';
import { ChatIcon } from '../icons';

const heroTexts = [
  { title: '智能对话助手', desc: '基于 AI 的智能对话系统，支持多模型切换与流式响应' },
  { title: '你的 AI 灵感伙伴', desc: '随时开启对话，让创意与想法自由碰撞' },
  { title: '跨维度对话引擎', desc: '连接多个 AI 大脑，在一个界面探索无限可能' },
  { title: '思维加速器', desc: '与 AI 深度对话，突破思维的边界' },
  { title: 'AI 随时待命', desc: '从灵感到方案，每一句话都是新的起点' },
  { title: '对话即创造', desc: '用语言构建世界，让 AI 成为你最默契的搭档' },
  { title: '万物皆可聊', desc: '代码、写作、分析、创意——你的全能 AI 对话窗口' },
  { title: '下一个灵感就在这里', desc: '开始一段对话，发现意想不到的答案' },
];

export interface ChatPageProps {}

/**
 * ChatPage - 对话页面
 * 集成了聊天界面的所有组件和逻辑
 */
export const ChatPage: React.FC<ChatPageProps> = () => {
  const { sendMessage, isLoading, isStreaming } = useChat();
  const { currentSession, createSession, currentSessionId, sessionsLoaded, _activeWsClient } = useChatStore();
  
  // Instance management with loading states
  const { 
    currentInstance, 
    instances,
    isSwitching: isInstanceSwitching, 
    isConnecting: isInstanceConnecting 
  } = useInstance({
    onSwitch: (instance) => {
      // NOTE: clearForInstanceSwitch() is already called inside useInstance.switchInstance()
      // before this callback fires. No need to call it again here.
      console.log('[ChatPage] Instance switched:', instance.name);
    },
    autoConnect: true,
  });

  // Determine loading states
  // Don't show loading when there are no instances (instances list is empty)
  const hasInstances = instances.length > 0;
  const isInstanceConnectingOrSwitching = hasInstances && (isInstanceSwitching || isInstanceConnecting);
  // Show sessions loading when: 
  // - We have instances AND
  // - We're either connecting/switching OR have an active WS client but sessions not loaded yet
  const isSessionsLoading = hasInstances && (
    isInstanceConnectingOrSwitching || 
    (!!_activeWsClient && !sessionsLoaded)
  );
  const isPageLoading = isInstanceConnectingOrSwitching || isSessionsLoading;
  
  // Loading text based on current operation
  const getLoadingText = () => {
    if (isInstanceSwitching) {
      return `正在切换到 ${currentInstance?.name || '实例'}...`;
    }
    if (isInstanceConnecting) {
      return `正在连接到 ${currentInstance?.name || '实例'}...`;
    }
    if (isSessionsLoading) {
      return '正在加载会话列表...';
    }
    return '加载中...';
  };

  // Session sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // 解析嵌入模式参数
  const isEmbeddingMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const embedding = params.get('embedding');
    return embedding === 'true' || embedding === '1';
  }, []);

  // Pick a hero text pair once and cache it (avoid re-randomizing on every render)
  const heroText = useMemo(() => {
    const idx = Math.floor(Math.random() * heroTexts.length);
    return heroTexts[idx];
  }, []);

  // 初始化时创建默认会话
  // 仅在没有连接 Gateway 且会话列表已加载完毕且无当前会话时，才创建本地默认会话
  // Gateway 模式下，会话列表由 Gateway 管理，不应创建本地会话
  useEffect(() => {
    if (!sessionsLoaded) return;
    // If connected to Gateway, don't create a local session
    if (_activeWsClient) return;
    if (!currentSessionId) {
      createSession();
    }
  }, [currentSessionId, createSession, sessionsLoaded, _activeWsClient]);

  const handleSendMessage = useCallback(async (content: string, attachments?: Attachment[]) => {
    await sendMessage(content, attachments || [], {
      onComplete: () => {},
      onError: (error) => {
        console.error('Failed to send message:', error);
      },
    });
  }, [sendMessage]);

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
    <div className="flex flex-col h-full w-full min-w-0 overflow-hidden">
      {/* Hero Header Section - Always accessible for instance switching (higher z-index than loading overlay) */}
      <div className="relative overflow-visible bg-gradient-to-br from-brand-100 via-brand-50 to-purple-100 dark:from-brand-900/40 dark:via-brand-800/30 dark:to-purple-900/40" style={{ zIndex: 60 }}>
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-white/40 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-200/30 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-200/20 blur-3xl" />
        </div>

        <div className="relative z-10 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Left side - Title */}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                {heroText.title}
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                {heroText.desc}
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

              {/* Instance Switcher */}
              <InstanceSwitcher
                onSwitch={(instance) => {
                  // NOTE: clearForInstanceSwitch() is already called inside useInstance.switchInstance()
                  // before this callback fires. No need to call it again here.
                  console.log('[ChatPage] Instance switched:', instance.name);
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Chat Content with sidebar */}
      <div className="flex-1 overflow-hidden flex flex-row bg-gray-50 dark:bg-gray-900">
        {/* Session sidebar - always interactive, never blocked by loading overlay */}
        <SessionList
          open={sidebarOpen}
          onToggle={() => setSidebarOpen((v) => !v)}
        />

        {/* Main chat area - loading overlay only covers this section */}
        <div className="flex-1 min-w-0 flex flex-col relative">
          {/* Loading overlay for chat messages area (session list remains accessible) */}
          <LoadingOverlay
            visible={isPageLoading}
            text={getLoadingText()}
            fullscreen={false}
          />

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
    </div>
  );
};
