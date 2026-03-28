import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface LogViewerProps {
  instanceId: string;
  instanceName: string;
  open: boolean;
  onClose: () => void;
  fetchLogs: (id: string, tail: number) => Promise<string>;
}

const LogLineIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
  </svg>
);

const RefreshIcon = ({ className = '' }: { className?: string }) => (
  <svg className={`w-4 h-4 ${className}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

const CloseIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const TAIL_OPTIONS = [50, 100, 200, 500];

function highlightLine(line: string): React.ReactNode {
  // Highlight error/warning patterns
  if (/error/i.test(line)) {
    return <span className="text-error-600 dark:text-error-400">{line}</span>;
  }
  if (/warn/i.test(line)) {
    return <span className="text-warning-600 dark:text-warning-400">{line}</span>;
  }
  return line;
}

export const LogViewer: React.FC<LogViewerProps> = ({
  instanceId,
  instanceName,
  open,
  onClose,
  fetchLogs,
}) => {
  const [logs, setLogs] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tail, setTail] = useState(100);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval>>();

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLogs(instanceId, tail);
      setLogs(data);
    } catch (err: any) {
      setError(err.message || '获取日志失败');
    } finally {
      setLoading(false);
    }
  }, [instanceId, tail, fetchLogs]);

  useEffect(() => {
    if (open) {
      loadLogs();
    } else {
      setLogs('');
      setError(null);
      setAutoRefresh(false);
    }
  }, [open, loadLogs]);

  useEffect(() => {
    if (autoRefresh && open) {
      timerRef.current = setInterval(loadLogs, 5000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [autoRefresh, open, loadLogs]);

  // Auto-scroll to bottom on new logs
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const lines = logs.split('\n');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-4xl max-h-[85vh] flex flex-col bg-white dark:bg-gray-800 shadow-xl border border-gray-200 dark:border-gray-700">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <svg className="w-4 h-4 text-gray-500 dark:text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
              {instanceName}
            </h3>
            <span className="text-xs text-gray-400 dark:text-gray-500">容器日志</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 px-5 py-2 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500 dark:text-gray-400">行数:</span>
            {TAIL_OPTIONS.map((opt) => (
              <button
                key={opt}
                onClick={() => setTail(opt)}
                className={`px-2 py-0.5 text-xs font-medium transition-colors ${
                  tail === opt
                    ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors ${
              autoRefresh
                ? 'text-brand-600 bg-brand-50 dark:text-brand-400 dark:bg-brand-500/10'
                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
            }`}
          >
            <RefreshIcon />
            {autoRefresh ? '自动刷新中' : '自动刷新'}
          </button>
          <button
            onClick={loadLogs}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300 transition-colors disabled:opacity-50"
          >
            <RefreshIcon className={loading ? 'animate-spin' : ''} />
            刷新
          </button>
        </div>

        {/* Log Content */}
        <div className="flex-1 overflow-hidden relative">
          {error && (
            <div className="p-4 text-sm text-error-600 dark:text-error-400 bg-error-50 dark:bg-error-500/10">
              {error}
            </div>
          )}

          {loading && !logs && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-gray-800/60">
              <svg className="w-6 h-6 text-brand-500 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            </div>
          )}

          <div
            ref={scrollRef}
            className="h-full overflow-y-auto custom-scrollbar p-4 bg-gray-950 text-gray-300 font-mono text-xs leading-relaxed"
          >
            {lines.map((line, i) => (
              <div key={i} className="flex gap-2 hover:bg-white/5">
                <span className="select-none text-gray-600 w-8 text-right shrink-0">{i + 1}</span>
                <span className="text-gray-500 shrink-0"><LogLineIcon /></span>
                <span className="break-all whitespace-pre-wrap">{highlightLine(line)}</span>
              </div>
            ))}
            {lines.length === 0 && !loading && !error && (
              <div className="text-center text-gray-500 py-8">暂无日志输出</div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-2 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-400 dark:text-gray-500 shrink-0">
          <span>{lines.length} 行</span>
          {autoRefresh && <span className="text-brand-500">每 5 秒自动刷新</span>}
        </div>
      </div>
    </div>
  );
};
