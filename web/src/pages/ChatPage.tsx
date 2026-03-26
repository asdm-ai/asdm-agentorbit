import React, { useEffect, useMemo } from 'react';
import { ChatContainer } from '../components/chat/ChatContainer';
import { MessageList } from '../components/chat/MessageList';
import { MessageInput } from '../components/chat/MessageInput';
import { InstanceSwitcher } from '../components/chat/InstanceSwitcher';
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

  // 使用 useInstance hook 管理实例状态和连接
  // 关键逻辑：
  // 1. 首先检查实例下拉列表中是否存在可用实例
  // 2. 如果存在，则立即开始连接测试
  // 3. 如果不存在，MessageInput 中的连接状态指示器会显示断开状态
  const {
    currentInstance,
    instances,
    isLoading: isInstancesLoading,
    reconnectToInstance,
  } = useInstance({
    onSwitch: (instance) => {
      console.log('[ChatPage] Instance switched:', instance.name);
    },
    autoConnect: true, // 自动连接到实例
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

  // 过滤可用的实例（排除已终止的）
  const availableInstances = useMemo(() => {
    return instances.filter((i) => i.status !== 'terminated');
  }, [instances]);

  // 监听实例初始化：当实例列表加载完成后
  // 1. 如果存在可用实例且有当前实例，会通过 useInstance 自动连接
  // 2. 如果不存在可用实例，ConnectionModeToggle 会显示断开状态
  useEffect(() => {
    if (!isInstancesLoading && availableInstances.length === 0) {
      console.log('[ChatPage] No available instances, WS indicator will show disconnected state');
    } else if (!isInstancesLoading && currentInstance) {
      console.log('[ChatPage] Instance available, WS connection should be active:', currentInstance.name);
    }
  }, [isInstancesLoading, availableInstances.length, currentInstance]);

  // 监听实例切换：当 InstanceSwitcher 切换实例后，确保连接到新实例
  // InstanceSwitcher 使用 useInstanceStore.switchInstance 更新 store，
  // 这里监听 currentInstance 变化并触发重新连接
  const previousInstanceIdRef = React.useRef<string | null>(null);
  useEffect(() => {
    // 跳过初始加载（previousInstanceIdRef 还未设置）
    if (previousInstanceIdRef.current === null) {
      previousInstanceIdRef.current = currentInstance?.id || null;
      return;
    }

    // 实例 ID 发生变化
    if (currentInstance?.id !== previousInstanceIdRef.current) {
      console.log('[ChatPage] Instance changed from', previousInstanceIdRef.current, 'to', currentInstance?.id);
      previousInstanceIdRef.current = currentInstance?.id || null;

      // 如果有新实例且是 running 状态，触发重新连接
      if (currentInstance && currentInstance.status === 'running') {
        reconnectToInstance(currentInstance);
      }
    }
  }, [currentInstance, reconnectToInstance]);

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
    <div className="flex flex-col h-full w-full min-w-0 overflow-hidden">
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
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                {heroTexts[Math.floor(Math.random() * heroTexts.length)].title}
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                {heroTexts[Math.floor(Math.random() * heroTexts.length)].desc}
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
                  console.log('[ChatPage] Instance switched:', instance.name);
                }}
              />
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
