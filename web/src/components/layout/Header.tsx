import React from 'react';
import { ChatIcon, SettingIcon, BoxCubeIcon } from '../../icons';

export interface HeaderProps {
  currentView: 'chat' | 'instances' | 'settings';
  onViewChange: (view: 'chat' | 'instances' | 'settings') => void;
}

export const Header: React.FC<HeaderProps> = ({ currentView, onViewChange }) => {
  return (
    <header className="sticky top-0 flex w-full bg-white border-b border-gray-200 z-99999 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between w-full px-4 py-3 lg:px-6">
        {/* Left side - Logo and Title */}
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center bg-brand-500">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <h1 className="text-base font-semibold text-gray-900 dark:text-white">
              OpenClaw Channel
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 hidden sm:block">
              AI 智能对话平台
            </p>
          </div>
        </div>

        {/* Center - Navigation Tabs */}
        <div className="flex items-center p-1 bg-gray-100 dark:bg-gray-800">
          <button
            onClick={() => onViewChange('chat')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all ${
              currentView === 'chat'
                ? 'bg-white dark:bg-gray-700 text-brand-600 dark:text-brand-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <ChatIcon className="w-4 h-4" />
            <span className="hidden sm:inline">对话</span>
          </button>
          <button
            onClick={() => onViewChange('instances')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all ${
              currentView === 'instances'
                ? 'bg-white dark:bg-gray-700 text-brand-600 dark:text-brand-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <BoxCubeIcon className="w-4 h-4" />
            <span className="hidden sm:inline">实例</span>
          </button>
          <button
            onClick={() => onViewChange('settings')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all ${
              currentView === 'settings'
                ? 'bg-white dark:bg-gray-700 text-brand-600 dark:text-brand-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <SettingIcon className="w-4 h-4" />
            <span className="hidden sm:inline">设置</span>
          </button>
        </div>

        {/* Right side - Status indicator */}
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-green-50 dark:bg-green-500/10">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full bg-green-500 opacity-75"></span>
              <span className="relative inline-flex h-2 w-2 bg-green-500"></span>
            </span>
            <span className="text-xs font-medium text-green-700 dark:text-green-400">
              在线
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
