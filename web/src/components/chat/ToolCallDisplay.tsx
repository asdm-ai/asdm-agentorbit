import React, { useState } from 'react';
import type { ToolCall } from '../../types/chat';
import { BoltIcon, CheckLineIcon, CloseLineIcon, LoaderIcon, ChevronDownIcon, ChevronUpIcon } from '../../icons';

export interface ToolCallDisplayProps {
  toolCalls: ToolCall[];
}

export const ToolCallDisplay: React.FC<ToolCallDisplayProps> = ({ toolCalls }) => {
  // 整体折叠状态（默认折叠）
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedCalls, setExpandedCalls] = useState<Set<string>>(new Set());

  if (!toolCalls || toolCalls.length === 0) {
    return null;
  }

  // 切换整体展开/折叠
  const toggleOverallExpand = () => {
    setIsExpanded((prev) => !prev);
  };

  // 切换单个工具调用项的展开/折叠
  const toggleExpand = (callId: string) => {
    setExpandedCalls((prev) => {
      const next = new Set(prev);
      if (next.has(callId)) {
        next.delete(callId);
      } else {
        next.add(callId);
      }
      return next;
    });
  };

  const getStatusIcon = (status?: ToolCall['status']) => {
    switch (status) {
      case 'pending':
        return <LoaderIcon className="w-3.5 h-3.5 animate-spin text-amber-500" />;
      case 'running':
        return <LoaderIcon className="w-3.5 h-3.5 animate-spin text-blue-500" />;
      case 'success':
        return <CheckLineIcon className="w-3.5 h-3.5 text-emerald-500" />;
      case 'error':
        return <CloseLineIcon className="w-3.5 h-3.5 text-red-500" />;
      default:
        return <BoltIcon className="w-3.5 h-3.5 text-gray-400" />;
    }
  };

  const getStatusBorderColor = (status?: ToolCall['status']) => {
    switch (status) {
      case 'pending':
        return 'border-amber-200 dark:border-amber-800/50';
      case 'running':
        return 'border-blue-200 dark:border-blue-800/50';
      case 'success':
        return 'border-emerald-200 dark:border-emerald-800/50';
      case 'error':
        return 'border-red-200 dark:border-red-800/50';
      default:
        return 'border-gray-200 dark:border-gray-700';
    }
  };

  const getStatusTextColor = (status?: ToolCall['status']) => {
    switch (status) {
      case 'pending':
        return 'text-amber-600 dark:text-amber-400';
      case 'running':
        return 'text-blue-600 dark:text-blue-400';
      case 'success':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'error':
        return 'text-red-600 dark:text-red-400';
      default:
        return 'text-gray-500 dark:text-gray-400';
    }
  };

  return (
    <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
      {/* 整体折叠控制标题 */}
      <div
        className="flex items-center justify-between cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50 rounded px-2 py-1.5 -mx-2 transition-colors"
        onClick={toggleOverallExpand}
      >
        <div className="flex items-center gap-1.5">
          <BoltIcon className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
            工具调用 ({toolCalls.length})
          </span>
        </div>
        {isExpanded ? (
          <ChevronUpIcon className="w-3.5 h-3.5 text-gray-400" />
        ) : (
          <ChevronDownIcon className="w-3.5 h-3.5 text-gray-400" />
        )}
      </div>

      {/* 工具调用列表（仅在展开时显示） */}
      {isExpanded && (
        <div className="space-y-2 mt-2">
          {toolCalls.map((toolCall) => (
          <div
            key={toolCall.callId}
            className={`border bg-gray-50/50 dark:bg-gray-800/30 ${getStatusBorderColor(toolCall.status)}`}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-gray-100/50 dark:hover:bg-gray-700/30 transition-colors"
              onClick={() => toggleExpand(toolCall.callId)}
            >
              <div className="flex items-center gap-2">
                {getStatusIcon(toolCall.status)}
                <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  {toolCall.toolName}
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 font-medium ${getStatusTextColor(toolCall.status)}`}>
                  {toolCall.status || 'unknown'}
                </span>
              </div>
              {expandedCalls.has(toolCall.callId) ? (
                <ChevronUpIcon className="w-3.5 h-3.5 text-gray-400" />
              ) : (
                <ChevronDownIcon className="w-3.5 h-3.5 text-gray-400" />
              )}
            </div>

            {/* Details */}
            {expandedCalls.has(toolCall.callId) && (
              <div className="px-3 pb-2 space-y-2">
                {/* Arguments */}
                <div>
                  <div className="text-[10px] font-medium text-gray-400 dark:text-gray-500 mb-1">
                    参数
                  </div>
                  <pre className="text-[11px] text-gray-600 dark:text-gray-400 bg-white dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 p-2 overflow-auto max-h-32">
                    {toolCall.args || '{}'}
                  </pre>
                </div>

                {/* Result */}
                {toolCall.status === 'success' && toolCall.result !== undefined && (
                  <div>
                    <div className="text-[10px] font-medium text-gray-400 dark:text-gray-500 mb-1">
                      结果
                    </div>
                    <pre className="text-[11px] text-gray-600 dark:text-gray-400 bg-white dark:bg-gray-900/50 border border-gray-200 dark:border-gray-700 p-2 overflow-auto max-h-32">
                      {typeof toolCall.result === 'string'
                        ? toolCall.result
                        : JSON.stringify(toolCall.result, null, 2)}
                    </pre>
                  </div>
                )}

                {/* Error */}
                {toolCall.status === 'error' && toolCall.error && (
                  <div>
                    <div className="text-[10px] font-medium text-red-400 dark:text-red-500 mb-1">
                      错误
                    </div>
                    <div className="text-[11px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 p-2">
                      {toolCall.error}
                    </div>
                  </div>
                )}

                {/* Duration */}
                {toolCall.duration !== undefined && (
                  <div className="text-[10px] text-gray-400 dark:text-gray-500">
                    耗时: {(toolCall.duration / 1000).toFixed(2)}s
                  </div>
                )}
              </div>
            )}
          </div>
          ))}
        </div>
      )}
    </div>
  );
};
