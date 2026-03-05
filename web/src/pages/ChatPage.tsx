import React, { useEffect } from 'react';
import { ChatContainer } from '../components/chat/ChatContainer';
import { MessageList } from '../components/chat/MessageList';
import { MessageInput } from '../components/chat/MessageInput';
import { ConnectionModeToggle } from '../components/settings/ConnectionModeToggle';
import { ModelSwitcher } from '../components/chat/ModelSwitcher';
import { useChat } from '../hooks/useChat';
import { useChatStore } from '../stores/chatStore';
import type { Attachment } from '../types/chat';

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

  return (
    <div
      className="chat-page"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '1rem',
        backgroundColor: '#f3f4f6',
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">聊天</h1>
        <div className="flex items-center gap-2">
          <ModelSwitcher />
          <ConnectionModeToggle />
        </div>
      </div>
      <ChatContainer>
        <MessageList messages={currentSession?.messages || []} />
        <MessageInput
          onSend={handleSendMessage}
          disabled={isLoading || isStreaming}
        />
      </ChatContainer>
    </div>
  );
};
