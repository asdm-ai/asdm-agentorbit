import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChatIcon, BoxCubeIcon, SettingIcon } from '../../icons';

export const Header: React.FC = () => {
  const location = useLocation();
  const isInstances = location.pathname.startsWith('/instances');
  const isSettings = location.pathname.startsWith('/settings');

  return (
    <header className="sticky top-0 flex w-full bg-white border-b border-gray-200 z-99999 dark:border-gray-800 dark:bg-gray-900">
      <div className="flex items-center justify-between w-full px-4 py-3 lg:px-6">
        {/* Left side - Logo and Title */}
        <Link to="/" className="flex items-center gap-3 no-underline">
          <div className="flex size-8 items-center justify-center bg-brand-500">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <h1 className="text-base font-semibold text-gray-900 dark:text-white">
              ASDM AgentOrbit
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 hidden sm:block">
              智能对话平台
            </p>
          </div>
        </Link>

        {/* Center - Navigation Tabs */}
        <div className="flex items-center p-1 bg-gray-100 dark:bg-gray-800">
          <Link
            to="/"
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all no-underline ${
              !isInstances && !isSettings
                ? 'bg-white dark:bg-gray-700 text-brand-600 dark:text-brand-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <ChatIcon className="w-4 h-4" />
            <span className="hidden sm:inline">对话</span>
          </Link>
          <Link
            to="/instances"
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all no-underline ${
              isInstances
                ? 'bg-white dark:bg-gray-700 text-brand-600 dark:text-brand-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <BoxCubeIcon className="w-4 h-4" />
            <span className="hidden sm:inline">实例</span>
          </Link>
          <Link
            to="/settings"
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-all no-underline ${
              isSettings
                ? 'bg-white dark:bg-gray-700 text-brand-600 dark:text-brand-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
            }`}
          >
            <SettingIcon className="w-4 h-4" />
            <span className="hidden sm:inline">设置</span>
          </Link>
        </div>

        {/* Right side - placeholder for balance */}
        <div className="w-20" />
      </div>
    </header>
  );
};
