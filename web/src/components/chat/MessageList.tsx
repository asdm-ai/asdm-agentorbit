import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import type { Message } from '../../types/chat';
import { MessageItem } from './MessageItem';
import { ChatIcon } from '../../icons';

export interface MessageListProps {
  messages: Message[];
}

export const MessageList: React.FC<MessageListProps> = ({ messages }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const isUserScrollingRef = useRef(false);

  // 检测是否滚动到底部
  const isScrolledToBottom = useCallback(() => {
    const list = listRef.current;
    if (!list) return true;
    
    const threshold = 100; // 距离底部的阈值（像素）
    return list.scrollHeight - list.scrollTop - list.clientHeight < threshold;
  }, []);

  // 自动滚动到底部
  const scrollToBottom = useCallback((force = false) => {
    if (force || shouldAutoScroll) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [shouldAutoScroll]);

  // 处理滚动事件
  const handleScroll = useCallback(() => {
    const isAtBottom = isScrolledToBottom();
    
    if (isAtBottom) {
      // 用户滚动到底部，恢复自动滚动
      setShouldAutoScroll(true);
    } else if (!isUserScrollingRef.current) {
      // 用户手动滚动（非到底部），停止自动滚动
      setShouldAutoScroll(false);
    }
  }, [isScrolledToBottom]);

  // 处理鼠标按下
  const handleMouseDown = useCallback(() => {
    isUserScrollingRef.current = true;
  }, []);

  // 处理鼠标抬起
  const handleMouseUp = useCallback(() => {
    isUserScrollingRef.current = false;
    // 鼠标释放后检查是否在底部
    if (isScrolledToBottom()) {
      setShouldAutoScroll(true);
    }
  }, [isScrolledToBottom]);

  // 处理鼠标离开
  const handleMouseLeave = useCallback(() => {
    isUserScrollingRef.current = false;
  }, []);

  // 处理滚轮事件
  const handleWheel = useCallback(() => {
    // 滚轮滚动时检查位置
    if (!isScrolledToBottom()) {
      setShouldAutoScroll(false);
    }
  }, [isScrolledToBottom]);

  // 消息更新时滚动
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // 初始化时滚动到底部
  useEffect(() => {
    scrollToBottom(true);
  }, []);

  // Merge consecutive messages with the same role to avoid duplicate role headers
  const mergedMessages = useMemo(() => {
    if (messages.length === 0) return [];
    const result: Message[] = [];
    for (const msg of messages) {
      const prev = result[result.length - 1];
      if (prev && prev.role === msg.role) {
        prev.content += (prev.content ? '\n\n' : '') + msg.content;
      } else {
        result.push({ ...msg });
      }
    }
    return result;
  }, [messages]);

  if (mergedMessages.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto flex items-center justify-center">
        <div className="text-center px-4">
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 bg-gradient-to-br from-brand-100 to-purple-100 dark:from-brand-500/20 dark:to-purple-500/20 flex items-center justify-center">
              <ChatIcon className="w-10 h-10 text-brand-500 dark:text-brand-400" />
            </div>
          </div>
          <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2 font-outfit">
            DigiWorker 数字分身
          </h3>
          <p className="text-base text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
            基于OpenClaw的专业化AI助理
          </p>
          <p className="text-base text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
            懂你所想，知你所需
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      className="flex-1 overflow-y-auto"
      onScroll={handleScroll}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onWheel={handleWheel}
    >
      {mergedMessages.map((message, index) => (
        <MessageItem key={`${message.id}-${index}`} message={message} />
      ))}
      <div ref={messagesEndRef} className="h-4" />
    </div>
  );
};
