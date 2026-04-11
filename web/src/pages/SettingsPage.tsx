import React, { useState } from 'react';
import { InfrastructureTab } from '../components/settings/InfrastructureTab';
import { ImageConfigTab } from '../components/settings/ImageConfigTab';
import { ModelConfigTab } from '../components/settings/ModelConfigTab';
import { SystemConfigTab } from '../components/settings/SystemConfigTab';
import { SettingIcon, ComputerIcon, ModelIcon, ImageIcon } from '../icons';

type SettingsTab = 'infrastructure' | 'images' | 'models' | 'system';

const tabs: { id: SettingsTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'infrastructure', label: 'Infrastructure', icon: ComputerIcon },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'models', label: 'Model Config', icon: ModelIcon },
  { id: 'system', label: 'System', icon: SettingIcon },
];

export const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('infrastructure');

  return (
    <div className="flex flex-col h-full w-full min-w-0 overflow-hidden">
      {/* Hero Header - matching ChatPage gradient style */}
      <div className="relative overflow-visible bg-gradient-to-br from-brand-100 via-brand-50 to-purple-100 dark:from-brand-900/40 dark:via-brand-800/30 dark:to-purple-900/40">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-40 -right-40 w-80 h-80 bg-white/40 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-200/30 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-200/20 blur-3xl" />
        </div>

        <div className="relative z-10 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                系统设置
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                管理基础设施、模型配置和系统参数
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tab Navigation + Content */}
      <div className="flex-1 overflow-auto bg-gray-50 dark:bg-gray-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
          {/* Tab bar */}
          <div className="flex border-b border-gray-200 dark:border-gray-700 mb-6">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`
                    flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors -mb-px border-b-2
                    ${isActive
                      ? 'border-brand-500 text-brand-600 dark:text-brand-400'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300 hover:border-gray-300'
                    }
                  `}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab content */}
          <div>
            {activeTab === 'infrastructure' && <InfrastructureTab />}
            {activeTab === 'images' && <ImageConfigTab />}
            {activeTab === 'models' && <ModelConfigTab />}
            {activeTab === 'system' && <SystemConfigTab />}
          </div>
        </div>
      </div>
    </div>
  );
};
