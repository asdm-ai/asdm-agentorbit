import React from 'react';
import type { ResourceUsage } from '../../types/instance';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function getBarColor(percent: number): string {
  if (percent < 60) return 'bg-success-500';
  if (percent < 80) return 'bg-warning-500';
  return 'bg-error-500';
}

interface ResourceBarProps {
  label: string;
  percent: number;
  detail: string;
  icon: React.ReactNode;
}

const ResourceBar: React.FC<ResourceBarProps> = ({ label, percent, detail, icon }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-400">
        {icon}
        {label}
      </span>
      <span className="text-xs text-gray-500 dark:text-gray-500">{detail}</span>
    </div>
    <div className="h-1.5 w-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
      <div
        className={`h-full transition-all duration-700 ease-out ${getBarColor(percent)}`}
        style={{ width: `${Math.min(percent, 100)}%` }}
      />
    </div>
  </div>
);

const CpuIcon = () => (
  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
  </svg>
);

const MemoryIcon = () => (
  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
  </svg>
);

export interface ResourceMonitorProps {
  stats: ResourceUsage;
}

export const ResourceMonitor: React.FC<ResourceMonitorProps> = ({ stats }) => {
  const memoryDetail = `${formatBytes(stats.memoryUsage)} / ${formatBytes(stats.memoryLimit)}`;

  return (
    <div className="space-y-3">
      <ResourceBar
        label="CPU"
        percent={stats.cpuPercent}
        detail={`${stats.cpuPercent.toFixed(1)}%`}
        icon={<CpuIcon />}
      />
      <ResourceBar
        label="内存"
        percent={stats.memoryPercent}
        detail={memoryDetail}
        icon={<MemoryIcon />}
      />
      <div className="flex items-center justify-between text-xs text-gray-400 dark:text-gray-500">
        <span>PIDs: {stats.pids}</span>
        <span>内存: {stats.memoryPercent.toFixed(1)}%</span>
      </div>
    </div>
  );
};
