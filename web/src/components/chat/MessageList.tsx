import React, { useEffect, useRef } from 'react';
import type { Message } from '../../types/chat';
import { MessageItem } from './MessageItem';
import { ChatIcon } from '../../icons';

export interface MessageListProps {
  messages: Message[];
}

export const MessageList: React.FC<MessageListProps> = ({ messages }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 自动滚动到底部
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto flex items-center justify-center">
        <div className="text-center px-4">
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 bg-gradient-to-br from-brand-100 to-purple-100 dark:from-brand-500/20 dark:to-purple-500/20 flex items-center justify-center">
              <ChatIcon className="w-10 h-10 text-brand-500 dark:text-brand-400" />
            </div>
          </div>
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2 font-outfit">
            开始对话吧
          </h3>
          <p className="text-base text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
            输入消息，与 AI 助手开始交流
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      className="flex-1 overflow-y-auto"
    >
      {messages.map((message) => (
        <MessageItem key={message.id} message={message} />
      ))}
      <div ref={messagesEndRef} className="h-4" />
    </div>
  );
};
