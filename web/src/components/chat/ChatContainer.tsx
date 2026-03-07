import React from 'react';
import { ChatIcon, PlusIcon, TrashBinIcon } from '../../icons';

export interface ChatContainerProps {
  children?: React.ReactNode;
}

export const ChatContainer: React.FC<ChatContainerProps> = ({ children }) => {
  return (
    <div className="flex flex-col h-full bg-white dark:bg-gray-800 shadow-theme-sm overflow-hidden">
      {/* 对话头部 */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand-500 flex items-center justify-center text-white">
            <ChatIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
              OpenClaw AI 助手
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              智能对话 · 实时交互
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            title="新对话"
            className="p-2 bg-transparent border border-gray-200 dark:border-gray-700 cursor-pointer text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white transition-colors"
          >
            <PlusIcon className="w-[18px] h-[18px]" />
          </button>
          <button
            title="清空对话"
            className="p-2 bg-transparent border border-gray-200 dark:border-gray-700 cursor-pointer text-gray-500 dark:text-gray-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:border-red-300 dark:hover:border-red-700 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <TrashBinIcon className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
      {/* 对话内容 */}
      <div className="flex-1 flex flex-col overflow-hidden">{children}</div>
    </div>
  );
};
