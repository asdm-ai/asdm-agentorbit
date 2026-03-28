import React, { useEffect, useRef, useState } from 'react';
import type { Instance, ResourceUsage } from '../../types/instance';
import { TrashBinIcon, LoaderIcon } from '../../icons';
import { formatDate } from '../../utils/helpers';
import { ResourceMonitor } from './ResourceMonitor';

const BoxCubeIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
  </svg>
);

const PlayCircleIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const StopCircleIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
  </svg>
);

const StarOutlineIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
  </svg>
);

export interface InstanceCardProps {
  instance: Instance;
  isDefault: boolean;
  isOperating: boolean;
  stats?: ResourceUsage | null;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onDelete: (id: string) => void;
  onSetDefault: (id: string) => void;
  onViewLogs: (id: string, name: string) => void;
}

const statusConfig: Record<Instance['status'], { label: string; color: string; bgColor: string; dotColor: string; borderColor: string }> = {
  running: { label: '运行中', color: 'text-success-700 dark:text-success-400', bgColor: 'bg-success-50 dark:bg-success-500/10', dotColor: 'bg-success-500', borderColor: 'border-l-success-500' },
  stopped: { label: '已停止', color: 'text-gray-600 dark:text-gray-400', bgColor: 'bg-gray-100 dark:bg-gray-800', dotColor: 'bg-gray-400', borderColor: 'border-l-gray-400' },
  creating: { label: '创建中', color: 'text-brand-600 dark:text-brand-400', bgColor: 'bg-brand-50 dark:bg-brand-500/10', dotColor: 'bg-brand-500', borderColor: 'border-l-brand-500' },
  error: { label: '错误', color: 'text-error-700 dark:text-error-400', bgColor: 'bg-error-50 dark:bg-error-500/10', dotColor: 'bg-error-500', borderColor: 'border-l-error-500' },
  terminated: { label: '已终止', color: 'text-gray-500 dark:text-gray-500', bgColor: 'bg-gray-50 dark:bg-gray-800/50', dotColor: 'bg-gray-300', borderColor: 'border-l-gray-300' },
};

export const InstanceCard: React.FC<InstanceCardProps> = ({
  instance,
  isDefault,
  isOperating,
  stats,
  onStart,
  onStop,
  onDelete,
  onSetDefault,
  onViewLogs,
}) => {
  const status = statusConfig[instance.status];
  const canStart = instance.status === 'stopped' || instance.status === 'error';
  const canStop = instance.status === 'running';
  const canDelete = instance.status !== 'creating';

  // Status change animation: detect status transitions via instance.updatedAt
  const prevStatusRef = useRef(instance.status);
  const [statusChanged, setStatusChanged] = useState(false);
  const statusChangeTimerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (prevStatusRef.current !== instance.status) {
      setStatusChanged(true);
      prevStatusRef.current = instance.status;
      if (statusChangeTimerRef.current) clearTimeout(statusChangeTimerRef.current);
      statusChangeTimerRef.current = setTimeout(() => setStatusChanged(false), 2000);
    }
    return () => {
      if (statusChangeTimerRef.current) clearTimeout(statusChangeTimerRef.current);
    };
  }, [instance.status]);

  return (
    <div
      className={`relative flex flex-col border-l-4 border border-gray-200 bg-white p-5 shadow-theme-xs transition-all duration-300 hover:shadow-theme-sm dark:border-gray-700 dark:bg-gray-800 ${status.borderColor} ${statusChanged ? 'ring-2 ring-brand-300 dark:ring-brand-600' : ''}`}
    >
      {/* Default badge */}
      {isDefault && (
        <div className="absolute top-3 right-3">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-warning-50 text-warning-700 dark:bg-warning-500/10 dark:text-warning-400">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
              <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
            </svg>
            默认
          </span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start gap-3 mb-4">
        <div className={`flex size-10 items-center justify-center shrink-0 transition-colors duration-300 ${status.bgColor}`}>
          {instance.status === 'creating' ? (
            <LoaderIcon className="w-5 h-5 animate-spin text-brand-500" />
          ) : instance.status === 'error' ? (
            <svg className="w-5 h-5 text-error-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          ) : (
            <BoxCubeIcon className={`w-5 h-5 ${instance.status === 'running' ? 'text-brand-500' : 'text-gray-400'}`} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate" title={instance.name}>
            {instance.name}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-mono truncate" title={instance.id}>
            {instance.id}
          </p>
        </div>
      </div>

      {/* Status */}
      <div className="flex items-center gap-3 mb-4">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors duration-300 ${status.color} ${status.bgColor}`}>
          {instance.status === 'creating' && (
            <LoaderIcon className="w-3 h-3 animate-spin" />
          )}
          <span className={`h-1.5 w-1.5 transition-colors duration-300 ${status.dotColor}`} />
          {status.label}
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-700/50">
          <BoxCubeIcon className="w-3 h-3" />
          {instance.type}
        </span>
      </div>

      {/* Resource Monitor (running instances only) */}
      {instance.status === 'running' && stats && (
        <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700">
          <ResourceMonitor stats={stats} />
        </div>
      )}

      {/* Error Details (error instances only) */}
      {instance.status === 'error' && Boolean(instance.metadata?.error) && (
        <div className="mb-4 p-3 bg-error-50 dark:bg-error-500/10 border border-error-200 dark:border-error-500/20">
          <div className="flex items-start gap-2">
            <svg className="w-4 h-4 text-error-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-error-700 dark:text-error-400 mb-1">错误信息</p>
              <p className="text-xs text-error-600 dark:text-error-400 font-mono break-all">{String(instance.metadata.error)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Info grid */}
      <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
        <div>
          <span className="text-gray-500 dark:text-gray-400">端口</span>
          <p className="font-medium text-gray-900 dark:text-white">{instance.port}</p>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400">规格</span>
          <p className="font-medium text-gray-900 dark:text-white">
            {instance.metadata?.cpu || '-'} / {instance.metadata?.memory || '-'}
          </p>
        </div>
        <div className="col-span-2">
          <span className="text-gray-500 dark:text-gray-400">镜像</span>
          <p className="font-mono text-gray-900 dark:text-white truncate" title={instance.metadata?.image || instance.endpoint}>
            {instance.metadata?.image || '-'}
          </p>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400">创建时间</span>
          <p className="font-medium text-gray-900 dark:text-white">{formatDate(instance.createdAt)}</p>
        </div>
        <div>
          <span className="text-gray-500 dark:text-gray-400">更新时间</span>
          <p className="font-medium text-gray-900 dark:text-white">{formatDate(instance.updatedAt)}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 mt-auto pt-4 border-t border-gray-100 dark:border-gray-700">
        {(instance.status === 'running' || instance.status === 'stopped' || instance.status === 'error') && (
          <button
            onClick={() => onViewLogs(instance.id, instance.name)}
            disabled={isOperating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-50 hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:text-gray-400 dark:bg-gray-700/50 dark:hover:bg-gray-700"
            title="查看容器日志"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            日志
          </button>
        )}
        {canStart && (
          <button
            onClick={() => onStart(instance.id)}
            disabled={isOperating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-success-700 bg-success-50 hover:bg-success-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:text-success-400 dark:bg-success-500/10 dark:hover:bg-success-500/20"
          >
            <PlayCircleIcon />
            启动
          </button>
        )}
        {canStop && (
          <button
            onClick={() => onStop(instance.id)}
            disabled={isOperating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning-700 bg-warning-50 hover:bg-warning-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:text-warning-400 dark:bg-warning-500/10 dark:hover:bg-warning-500/20"
          >
            <StopCircleIcon />
            停止
          </button>
        )}
        {!isDefault && (
          <button
            onClick={() => onSetDefault(instance.id)}
            disabled={isOperating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:text-brand-400 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
            title="设为默认实例"
          >
            <StarOutlineIcon />
            默认
          </button>
        )}
        {canDelete && (
          <button
            onClick={() => onDelete(instance.id)}
            disabled={isOperating}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-error-700 bg-error-50 hover:bg-error-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:text-error-400 dark:bg-error-500/10 dark:hover:bg-error-500/20 ml-auto"
          >
            <TrashBinIcon className="w-3.5 h-3.5" />
            删除
          </button>
        )}
        {instance.status === 'creating' && (
          <div className="flex items-center gap-1.5 ml-auto text-xs text-brand-600 dark:text-brand-400">
            <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
            创建中...
          </div>
        )}
      </div>
    </div>
  );
};
