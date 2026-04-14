import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Instance, InstanceStatus, DeploymentType, ResourceUsage } from '../types/instance';
import type { ModelProviderConfig } from '../types/model-config';
import { getMainApiClient } from '../services/apiClient';
import { InstanceCard } from '../components/instance/InstanceCard';
import { CreateInstanceDialog } from '../components/instance/CreateInstanceDialog';
import { ConfirmDialog } from '../components/instance/ConfirmDialog';
import { LogViewer } from '../components/instance/LogViewer';
import { PlusIcon, RefreshIcon, FilterIcon, BoxCubeIcon, ChevronDownIcon } from '../icons';

type StatusFilter = 'all' | InstanceStatus;
type TypeFilter = 'all' | DeploymentType;

interface FilterOption {
  value: string;
  label: string;
}

const STATUS_OPTIONS: FilterOption[] = [
  { value: 'all', label: '全部状态' },
  { value: 'running', label: '运行中' },
  { value: 'stopped', label: '已停止' },
  { value: 'creating', label: '创建中' },
  { value: 'error', label: '错误' },
  { value: 'terminated', label: '已终止' },
];

const TYPE_OPTIONS: FilterOption[] = [
  { value: 'all', label: '全部类型' },
  { value: 'docker', label: 'Docker' },
  { value: 'kubernetes', label: 'Kubernetes' },
];

// Custom Dropdown Component
interface CustomDropdownProps {
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}

const CustomDropdown: React.FC<CustomDropdownProps> = ({ value, options, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-2 bg-gray-100 dark:bg-gray-800 px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        <span>{selectedOption?.label || options[0]?.label}</span>
        <ChevronDownIcon className={`size-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
          <div className="absolute left-0 top-full z-50 mt-1 min-w-[120px] border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
            {options.map((option) => (
              <button
                key={option.value}
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={`w-full px-4 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-700 ${
                  value === option.value
                    ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400'
                    : 'text-gray-700 dark:text-gray-300'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const InstanceManagerPage: React.FC = () => {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);  // Only for first load
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [autoRefreshing, setAutoRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [defaultInstanceId, setDefaultInstanceId] = useState<string | null>(null);
  const [operatingId, setOperatingId] = useState<string | null>(null);

  // Dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Instance | null>(null);

  // Log viewer state
  const [logTarget, setLogTarget] = useState<{ id: string; name: string } | null>(null);

  // Resource stats state (keyed by instance id)
  const [statsMap, setStatsMap] = useState<Record<string, ResourceUsage>>({});

  // Filter state
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');

  // Model provider state (for create button validation)
  const [hasModelProvider, setHasModelProvider] = useState<boolean | null>(null);

  // Track if initial fetch has completed at least once
  const hasInitialFetched = useRef(false);
  // Prevent double-fetch in React 18 StrictMode (effects run twice in dev)
  const isFetchingRef = useRef(false);

  const fetchInstances = useCallback(async (isManual = false) => {
    // MUTEX: Prevent duplicate fetches (React 18 StrictMode runs effects twice)
    if (isFetchingRef.current && !isManual) {
      console.log('[InstanceManager] Fetch already in progress, skipping');
      return;
    }
    isFetchingRef.current = true;

    if (isManual) {
      setManualRefreshing(true);
    } else if (!hasInitialFetched.current) {
      // Only show initial loading spinner on first-ever fetch
      setInitialLoading(true);
    } else {
      // Subsequent auto-refreshes: use subtle indicator, not full loading
      setAutoRefreshing(true);
    }
    setError(null);

    try {
      // Add a safety timeout to prevent infinite loading if API hangs
      const api = getMainApiClient();
      const result = await Promise.race([
        Promise.all([
          api.getInstances(),
          api.getDefaultInstance().catch(() => null),
          api.getModelProviders().catch(() => [] as ModelProviderConfig[]),
        ]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Request timeout after 15s')), 15000)
        ),
      ]);
      const [instanceList, defaultInstance, modelProviders] = result;
      setInstances(instanceList);
      setHasModelProvider(modelProviders.length > 0);
      if (defaultInstance) {
        setDefaultInstanceId(defaultInstance.id);
      }
    } catch (err: any) {
      console.error('[InstanceManager] fetchInstances error:', err);
      // Only show error on manual refresh or before initial fetch completed
      if (hasInitialFetched.current) {
        setError(null); // Silently ignore auto-refresh errors
      } else {
        // For initial load failure, still clear loading to show empty state
        setError(null); // Don't show error for empty list - just show empty state
      }
      // Even on error, set empty instances to allow empty state to render
      if (!hasInitialFetched.current) {
        setInstances([]); // Ensure instances is at least an empty array
      }
    } finally {
      // CRITICAL: Always clear loading states to prevent infinite loading
      hasInitialFetched.current = true;
      isFetchingRef.current = false; // Release mutex
      setInitialLoading(false);       // ← MUST execute: prevents "加载中" stuck
      setManualRefreshing(false);
      setAutoRefreshing(false);
    }
  }, []);

  // Fetch stats for all running instances
  const fetchStats = useCallback(async () => {
    const runningIds = instances.filter(i => i.status === 'running').map(i => i.id);
    if (runningIds.length === 0) {
      setStatsMap({});
      return;
    }
    const api = getMainApiClient();
    const results = await Promise.allSettled(
      runningIds.map(id => api.getInstanceStats(id))
    );
    const newMap: Record<string, ResourceUsage> = {};
    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        newMap[runningIds[idx]] = result.value;
      }
    });
    setStatsMap(prev => {
      // Only update if there are actual changes to avoid unnecessary re-renders
      const changed = JSON.stringify(prev) !== JSON.stringify(newMap);
      return changed ? newMap : prev;
    });
  }, [instances]);

  useEffect(() => {
    // Initial fetch - guarded by mutex to prevent React 18 StrictMode double-execution
    // Only fetch if we haven't fetched before AND no fetch is currently in progress
    if (!hasInitialFetched.current && !isFetchingRef.current) {
      fetchInstances();
    }

    // Auto-refresh every 10s ONLY when there are instances
    // Don't set up interval for empty list (avoids unnecessary API calls)
    let timer: ReturnType<typeof setInterval> | null = null;
    if (hasInitialFetched.current && instances.length > 0) {
      timer = setInterval(() => fetchInstances(false), 10000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [fetchInstances, instances.length]);

  // Fetch stats for running instances every 5s
  useEffect(() => {
    fetchStats();
    const timer = setInterval(fetchStats, 5000);
    return () => clearInterval(timer);
  }, [fetchStats]);

  const filteredInstances = instances.filter((inst) => {
    if (statusFilter !== 'all' && inst.status !== statusFilter) return false;
    if (typeFilter !== 'all' && inst.type !== typeFilter) return false;
    return true;
  });

  const [creatingName, setCreatingName] = useState<string | null>(null);

  const handleCreate = useCallback(async (data: { name: string; type: DeploymentType; cpu?: string; memory?: string; imageConfigId?: string; image?: string; infrastructureId?: string }) => {
    console.log('[handleCreate] called with:', data);
    setCreating(true);
    setCreatingName(data.name);
    try {
      const api = getMainApiClient();
      console.log('[handleCreate] api.baseUrl:', api['baseUrl']);
      console.log('[handleCreate] calling createInstance...');
      const result = await api.createInstance(data);
      console.log('[handleCreate] createInstance result:', result);
      // Close dialog on success
      setCreateDialogOpen(false);
      // Refresh immediately and then again to catch status transitions
      fetchInstances();
      setTimeout(fetchInstances, 2000);
      setTimeout(fetchInstances, 5000);
    } catch (err: any) {
      console.error('[handleCreate] error:', err);
      setError(err.message || '创建实例失败');
    } finally {
      setCreating(false);
      // Keep creatingName visible until the creating instance appears in list as running/error
    }
  }, [fetchInstances]);

  // Auto-dismiss creating banner once no instances are in 'creating' state
  useEffect(() => {
    if (creatingName && !creating) {
      const hasCreating = instances.some((i) => i.status === 'creating');
      if (!hasCreating) {
        // Wait a tick so the user sees the success
        const timer = setTimeout(() => setCreatingName(null), 3000);
        return () => clearTimeout(timer);
      }
    }
  }, [creatingName, creating, instances]);

  const handleStart = useCallback(async (id: string) => {
    setOperatingId(id);
    try {
      const api = getMainApiClient();
      await api.startInstance(id);
      fetchInstances();
      setTimeout(fetchInstances, 3000);
    } catch (err: any) {
      setError(err.message || '启动实例失败');
    } finally {
      setOperatingId(null);
    }
  }, [fetchInstances]);

  const handleStop = useCallback(async (id: string) => {
    setOperatingId(id);
    try {
      const api = getMainApiClient();
      await api.stopInstance(id);
      fetchInstances();
    } catch (err: any) {
      setError(err.message || '停止实例失败');
    } finally {
      setOperatingId(null);
    }
  }, [fetchInstances]);

  const handleDelete = useCallback((id: string) => {
    const instance = instances.find((i) => i.id === id);
    if (instance) setDeleteTarget(instance);
  }, [instances]);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    setOperatingId(id);
    try {
      const api = getMainApiClient();
      await api.deleteInstance(id);
      fetchInstances();
    } catch (err: any) {
      setError(err.message || '删除实例失败');
    } finally {
      setOperatingId(null);
    }
  }, [deleteTarget, fetchInstances]);

  const handleSetDefault = useCallback(async (id: string) => {
    setOperatingId(id);
    try {
      const api = getMainApiClient();
      await api.setDefaultInstance(id);
      setDefaultInstanceId(id);
      fetchInstances();
    } catch (err: any) {
      setError(err.message || '设置默认实例失败');
    } finally {
      setOperatingId(null);
    }
  }, [fetchInstances]);

  const handleViewLogs = useCallback((id: string, name: string) => {
    setLogTarget({ id, name });
  }, []);

  const fetchLogs = useCallback(async (id: string, tail: number) => {
    const api = getMainApiClient();
    return await api.getInstanceLogs(id, tail);
  }, []);

  // Status summary counts
  const statusCounts = {
    total: instances.length,
    running: instances.filter((i) => i.status === 'running').length,
    stopped: instances.filter((i) => i.status === 'stopped').length,
    error: instances.filter((i) => i.status === 'error').length,
    creating: instances.filter((i) => i.status === 'creating').length,
  };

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

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Left side - Title */}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <BoxCubeIcon className="w-6 h-6" />
                实例管理
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                管理 OpenClaw Docker 容器实例
              </p>
            </div>

            {/* Right side - Stats and Controls */}
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              {/* Stats */}
              <div className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-white/10 backdrop-blur-sm hover:bg-white/80 dark:hover:bg-white/20 transition-colors">
                <span className="h-1.5 w-1.5 rounded-full bg-success-500" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">{statusCounts.running}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">运行中</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 bg-white/60 dark:bg-white/10 backdrop-blur-sm hover:bg-white/80 dark:hover:bg-white/20 transition-colors">
                <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
                <span className="text-sm font-medium text-gray-900 dark:text-white">{statusCounts.stopped}</span>
                <span className="text-xs text-gray-600 dark:text-gray-300">已停止</span>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCreateDialogOpen(true)}
                  disabled={hasModelProvider === false}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 transition-colors shadow-theme-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PlusIcon className="w-4 h-4" />
                  创建实例
                </button>
                {hasModelProvider === false && (
                  <span className="text-xs text-warning-600 dark:text-warning-400">
                    请先配置模型服务
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Actions */}
      <div className="shrink-0 px-4 sm:px-6 py-3 bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700">
        <div className="mx-auto max-w-7xl flex items-center gap-3">
          <div className="flex items-center gap-2">
            <FilterIcon className="w-4 h-4 text-gray-400" />
            <CustomDropdown
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={(value) => setStatusFilter(value as StatusFilter)}
            />
            <CustomDropdown
              value={typeFilter}
              options={TYPE_OPTIONS}
              onChange={(value) => setTypeFilter(value as TypeFilter)}
            />
          </div>
          <button
            onClick={() => fetchInstances(true)}
            disabled={manualRefreshing}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${
              autoRefreshing
                ? 'text-brand-600 bg-brand-50 dark:text-brand-400 dark:bg-brand-500/10'
                : 'text-gray-600 bg-gray-100 hover:bg-gray-200 dark:text-gray-400 dark:bg-gray-700 dark:hover:bg-gray-600'
            }`}
          >
            <RefreshIcon className={`w-4 h-4 ${manualRefreshing || autoRefreshing ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar bg-gray-50 dark:bg-gray-900">
        <div className="mx-auto max-w-7xl p-4 sm:p-6">
        {/* Creating Progress Banner */}
        {(creatingName || statusCounts.creating > 0) && (
          <div className="mb-4 px-4 py-3 bg-brand-50 border border-brand-200 dark:bg-brand-500/10 dark:border-brand-500/20">
            <div className="flex items-center gap-3">
              {creating && (
                <svg className="w-5 h-5 text-brand-500 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              )}
              {!creating && statusCounts.creating > 0 && (
                <svg className="w-5 h-5 text-brand-500 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              )}
              <div className="flex-1 min-w-0">
                {creating ? (
                  <p className="text-sm font-medium text-brand-700 dark:text-brand-300">
                    正在创建实例「{creatingName}」，请稍候...
                  </p>
                ) : statusCounts.creating > 0 ? (
                  <p className="text-sm font-medium text-brand-700 dark:text-brand-300">
                    实例正在启动中，容器拉取镜像并初始化...
                  </p>
                ) : (
                  <p className="text-sm font-medium text-success-700 dark:text-success-300">
                    实例「{creatingName}」已创建完成
                  </p>
                )}
              </div>
              {!creating && statusCounts.creating === 0 && creatingName && (
                <button
                  onClick={() => setCreatingName(null)}
                  className="shrink-0 text-brand-500 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="mb-4 px-4 py-3 bg-error-50 border border-error-200 text-sm text-error-700 dark:bg-error-500/10 dark:border-error-500/20 dark:text-error-400">
            {error}
            <button
              onClick={() => setError(null)}
              className="ml-2 underline hover:no-underline"
            >
              关闭
            </button>
          </div>
        )}

        {/* Loading State - ONLY show for initial first-ever load, not for empty list */}
        {initialLoading && instances.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20">
            <svg className="w-10 h-10 text-brand-500 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">加载实例列表...</p>
          </div>
        )}

        {/* Empty State - show when initial loading is done (success or error) */}
        {!initialLoading && filteredInstances.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="flex size-16 items-center justify-center bg-gray-100 dark:bg-gray-700">
              <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </div>
            <h3 className="mt-4 text-base font-medium text-gray-900 dark:text-white">
              {instances.length === 0 ? '暂无实例' : '无匹配实例'}
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {instances.length === 0
                ? '点击"创建实例"按钮来部署你的第一个 OpenClaw 实例'
                : '尝试调整筛选条件'}
            </p>
            {instances.length === 0 && (
              <button
                onClick={() => setCreateDialogOpen(true)}
                disabled={hasModelProvider === false}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 transition-colors shadow-theme-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <PlusIcon className="w-4 h-4" />
                创建实例
              </button>
            )}
            {instances.length === 0 && hasModelProvider === false && (
              <p className="mt-2 text-sm text-warning-600 dark:text-warning-400">
                请先在「设置 → 模型配置」中添加模型服务
              </p>
            )}
          </div>
        )}

        {/* Instance Grid */}
        {filteredInstances.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredInstances.map((instance) => (
              <InstanceCard
                key={instance.id}
                instance={instance}
                isDefault={instance.id === defaultInstanceId}
                isOperating={operatingId === instance.id}
                stats={statsMap[instance.id] || null}
                onStart={handleStart}
                onStop={handleStop}
                onDelete={handleDelete}
                onSetDefault={handleSetDefault}
                onViewLogs={handleViewLogs}
              />
            ))}
          </div>
        )}
        </div>
      </div>
      <CreateInstanceDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onSubmit={handleCreate}
        isSubmitting={creating}
      />

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="删除实例"
        message={`确定要删除实例「${deleteTarget?.name}」吗？删除后容器将被移除，相关数据将被保留。`}
        confirmLabel="确认删除"
        cancelLabel="取消"
        variant="danger"
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      {/* Log Viewer Dialog */}
      {logTarget && (
        <LogViewer
          instanceId={logTarget.id}
          instanceName={logTarget.name}
          open={!!logTarget}
          onClose={() => setLogTarget(null)}
          fetchLogs={fetchLogs}
        />
      )}
    </div>
  );
};
