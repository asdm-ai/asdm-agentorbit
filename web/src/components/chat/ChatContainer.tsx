import React from 'react';

export interface ChatContainerProps {
  children?: React.ReactNode;
}

export const ChatContainer: React.FC<ChatContainerProps> = ({ children }) => {
  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800 shadow-theme-sm overflow-hidden">
      {/* 对话内容 */}
      <div className="flex-1 flex flex-col overflow-hidden">{children}</div>
    </div>
  );
};
