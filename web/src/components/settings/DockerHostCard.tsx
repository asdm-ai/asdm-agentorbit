import React from 'react';
import { DockerHostConfig, InfrastructureStatus } from '../../types/infrastructure';

interface DockerHostCardProps {
  host: DockerHostConfig;
  onTestConnection: () => Promise<void>;
  testing: boolean;
}

const statusStyles: Record<InfrastructureStatus, { dot: string; bg: string; text: string }> = {
  connected: { dot: 'bg-success-500', bg: 'bg-success-50 dark:bg-success-500/10', text: 'text-success-700 dark:text-success-400' },
  disconnected: { dot: 'bg-gray-400', bg: 'bg-gray-50 dark:bg-gray-500/10', text: 'text-gray-600 dark:text-gray-400' },
  error: { dot: 'bg-error-500', bg: 'bg-error-50 dark:bg-error-500/10', text: 'text-error-700 dark:text-error-400' },
};

const statusLabels: Record<InfrastructureStatus, string> = {
  connected: 'Connected',
  disconnected: 'Disconnected',
  error: 'Error',
};

export const DockerHostCard: React.FC<DockerHostCardProps> = ({ host, onTestConnection, testing }) => {
  const status = statusStyles[host.status];

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-base font-semibold text-gray-900 dark:text-white">{host.name}</span>
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${status.bg} ${status.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
              {statusLabels[host.status]}
            </span>
            {host.isDefault && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                Default
              </span>
            )}
          </div>
          <div className="space-y-1 text-sm text-gray-500 dark:text-gray-400">
            <div>Socket: <span className="font-mono text-gray-700 dark:text-gray-300">{host.socketPath}</span></div>
            <div>ID: <span className="font-mono text-gray-700 dark:text-gray-300">{host.id}</span></div>
            {host.lastTestedAt && (
              <div>Last tested: {new Date(host.lastTestedAt).toLocaleString()}</div>
            )}
          </div>
        </div>

        <button
          onClick={onTestConnection}
          disabled={testing}
          className="ml-4 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-500 hover:bg-brand-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
        >
          {testing ? 'Testing...' : 'Test Connection'}
        </button>
      </div>

      <div className="mt-3 px-3 py-2 bg-blue-50 dark:bg-blue-500/10 text-xs text-blue-700 dark:text-blue-400">
        System built-in infrastructure. Cannot be edited or deleted.
      </div>
    </div>
  );
};
