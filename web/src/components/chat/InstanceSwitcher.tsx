import React, { useState, useRef, useEffect } from 'react';
import { useInstanceStore } from '../../stores/instanceStore';
import type { Instance, InstanceStatus, DeploymentType } from '../../types/instance';
import { ChevronDownIcon, BoxCubeIcon, LoaderIcon, RefreshIcon, PlusIcon } from '../../icons';
import { CreateInstanceDialog } from '../instance/CreateInstanceDialog';
import { getMainApiClient } from '../../services/apiClient';

// 部署类型图标组件
const DeploymentIcon: React.FC<{ type: DeploymentType; className?: string }> = ({ type, className = 'w-4 h-4' }) => {
  if (type === 'kubernetes') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="8" height="8" rx="1" />
      <rect x="14" y="2" width="8" height="8" rx="1" />
      <rect x="2" y="14" width="8" height="8" rx="1" />
      <path d="M14 14h3v3h-3z M18 18h3v3h-3z" />
    </svg>
  );
};

const typeConfig: Record<DeploymentType, { label: string; color: string }> = {
  docker: { label: 'Docker', color: 'text-sky-500 dark:text-sky-400' },
  kubernetes: { label: 'K8s', color: 'text-indigo-500 dark:text-indigo-400' },
};

// 状态配置
const statusConfig: Record<InstanceStatus, { label: string; color: string; bgColor: string; dotColor: string }> = {
  running: { 
    label: '运行中', 
    color: 'text-success-700 dark:text-success-400', 
    bgColor: 'bg-success-50 dark:bg-success-500/10', 
    dotColor: 'bg-success-500' 
  },
  stopped: { 
    label: '已停止', 
    color: 'text-gray-600 dark:text-gray-400', 
    bgColor: 'bg-gray-100 dark:bg-gray-800', 
    dotColor: 'bg-gray-400' 
  },
  creating: { 
    label: '创建中', 
    color: 'text-brand-600 dark:text-brand-400', 
    bgColor: 'bg-brand-50 dark:bg-brand-500/10', 
    dotColor: 'bg-brand-500' 
  },
  error: { 
    label: '错误', 
    color: 'text-error-700 dark:text-error-400', 
    bgColor: 'bg-error-50 dark:bg-error-500/10', 
    dotColor: 'bg-error-500' 
  },
  terminated: { 
    label: '已终止', 
    color: 'text-gray-500 dark:text-gray-500', 
    bgColor: 'bg-gray-50 dark:bg-gray-800/50', 
    dotColor: 'bg-gray-300' 
  },
};

export interface InstanceSwitcherProps {
  onSwitch?: (instance: Instance) => void;
}

export const InstanceSwitcher: React.FC<InstanceSwitcherProps> = ({ onSwitch }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  const {
    currentInstance,
    instances,
    isLoading,
    isSwitching,
    fetchInstances,
    switchInstance,
  } = useInstanceStore();

  // 点击外部关闭下拉框
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Periodically refresh instance list, only when there are instances
  // (initial fetch is handled by useInstance hook)
  useEffect(() => {
    const interval = setInterval(() => {
      if (useInstanceStore.getState().instances.length > 0) {
        fetchInstances();
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchInstances]);

  // 处理实例切换
  const handleSwitch = async (instanceId: string) => {
    if (instanceId === currentInstance?.id) {
      setIsOpen(false);
      return;
    }

    const success = await switchInstance(instanceId);
    if (success) {
      const instance = instances.find((i) => i.id === instanceId);
      if (instance) {
        onSwitch?.(instance);
      }
    }
    setIsOpen(false);
  };

  // 刷新实例列表
  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await fetchInstances();
  };

  // Create instance
  const handleCreateInstance = async (data: { name: string; type: DeploymentType; cpu?: string; memory?: string; imageConfigId?: string; image?: string; infrastructureId?: string }) => {
    setIsCreating(true);
    try {
      const api = getMainApiClient();
      await api.createInstance(data);
      await fetchInstances();
      setShowCreateDialog(false);
      setIsOpen(false);
    } catch (error) {
      console.error('[InstanceSwitcher] Failed to create instance:', error);
    } finally {
      setIsCreating(false);
    }
  };

  // 当前实例状态
  const currentStatus = currentInstance ? statusConfig[currentInstance.status] : null;

  // 过滤可用的实例（排除已终止的）
  const availableInstances = instances.filter((i) => i.status !== 'terminated');

  return (
    <div className="relative" ref={dropdownRef}>
      {/* 当前实例指示器 / 触发按钮 */}
      <button
        onClick={() => {
          // 计算下拉方向：下方空间不足时向上展开
          if (!isOpen && dropdownRef.current) {
            const rect = dropdownRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            setDropUp(spaceBelow < 280);
          }
          setIsOpen(!isOpen);
        }}
        disabled={isSwitching}
        className="flex items-center gap-2 px-3 py-2 text-sm font-medium transition-colors bg-white border border-gray-200 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-700 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSwitching ? (
          <>
            <LoaderIcon className="w-4 h-4 animate-spin text-brand-500" />
            <span className="text-gray-600 dark:text-gray-300">切换中...</span>
          </>
        ) : currentInstance ? (
          <>
            <DeploymentIcon type={currentInstance.type} className={`w-4 h-4 ${typeConfig[currentInstance.type].color}`} />
            <span className="max-w-[120px] truncate text-gray-900 dark:text-white">
              {currentInstance.name}
            </span>
            {currentStatus && (
              <span className={`inline-flex items-center gap-1 text-xs ${currentStatus.color}`}>
                <span className={`h-1.5 w-1.5 ${currentStatus.dotColor}`} />
                {currentStatus.label}
              </span>
            )}
            <ChevronDownIcon className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        ) : (
          <>
            <BoxCubeIcon className="w-4 h-4 text-gray-400" />
            <span className="text-gray-500 dark:text-gray-400">选择实例</span>
            <ChevronDownIcon className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </>
        )}
      </button>

      {/* 下拉选择列表 */}
      {isOpen && (
        <div className={`absolute right-0 z-50 w-72 border border-gray-200 bg-white shadow-theme-lg dark:border-gray-700 dark:bg-gray-800 ${dropUp ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
          {/* 头部 */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 dark:border-gray-700">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              可用实例 ({availableInstances.length})
            </span>
            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="p-1 text-gray-500 hover:text-brand-500 dark:text-gray-400 dark:hover:text-brand-400 disabled:opacity-50"
              title="刷新列表"
            >
              <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* 实例列表 */}
          <div className="max-h-64 overflow-y-auto py-1">
            {availableInstances.length === 0 ? (
              <div className="px-3 py-4 text-center">
                <BoxCubeIcon className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                <p className="text-sm text-gray-500 dark:text-gray-400">暂无可用实例</p>
                <button
                  onClick={(e) => { e.stopPropagation(); setShowCreateDialog(true); }}
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 transition-colors dark:text-brand-400 dark:hover:text-brand-300 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
                >
                  <PlusIcon className="w-3.5 h-3.5" />
                  创建实例
                </button>
              </div>
            ) : (
              availableInstances.map((instance) => {
                const status = statusConfig[instance.status];
                const isCurrent = instance.id === currentInstance?.id;
                const isRunning = instance.status === 'running';

                return (
                  <button
                    key={instance.id}
                    onClick={() => handleSwitch(instance.id)}
                    disabled={!isRunning}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                      isCurrent
                        ? 'bg-brand-50 dark:bg-brand-500/10'
                        : isRunning
                        ? 'hover:bg-gray-50 dark:hover:bg-gray-700'
                        : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    {/* 选中标记 */}
                    <div className="w-4 flex items-center justify-center">
                      {isCurrent && (
                        <svg className="w-4 h-4 text-brand-500" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </div>

                    {/* 实例图标 */}
                    <div className={`flex size-8 items-center justify-center shrink-0 ${status.bgColor}`}>
                      {instance.status === 'creating' ? (
                        <LoaderIcon className="w-4 h-4 animate-spin text-brand-500" />
                      ) : (
                        <DeploymentIcon type={instance.type} className={`w-4 h-4 ${isRunning ? typeConfig[instance.type].color : 'text-gray-400'}`} />
                      )}
                    </div>

                    {/* 实例信息 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-medium truncate ${isCurrent ? 'text-brand-700 dark:text-brand-400' : 'text-gray-900 dark:text-white'}`}>
                          {instance.name}
                        </span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${typeConfig[instance.type].color} bg-gray-100 dark:bg-gray-700/50`}>
                          {typeConfig[instance.type].label}
                        </span>
                        {isCurrent && (
                          <span className="text-xs px-1.5 py-0.5 bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-400">
                            当前
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className={`inline-flex items-center gap-1 text-xs ${status.color}`}>
                          <span className={`h-1.5 w-1.5 ${status.dotColor}`} />
                          {status.label}
                        </span>
                        <span className="text-xs text-gray-400 dark:text-gray-500">
                          端口 {instance.port}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* 底部操作 */}
          <div className="border-t border-gray-200 dark:border-gray-700 px-3 py-2">
            <button
              onClick={(e) => { e.stopPropagation(); setShowCreateDialog(true); }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 transition-colors dark:text-brand-400 dark:hover:text-brand-300 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              创建新实例
            </button>
          </div>
        </div>
      )}

      {/* 创建实例弹窗 */}
      <CreateInstanceDialog
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
        onSubmit={handleCreateInstance}
        isSubmitting={isCreating}
      />
    </div>
  );
};
