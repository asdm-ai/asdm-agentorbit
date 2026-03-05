import React, { useState } from 'react';
import type { ToolCall } from '../../types/chat';

export interface ToolCallDisplayProps {
  toolCalls: ToolCall[];
}

export const ToolCallDisplay: React.FC<ToolCallDisplayProps> = ({ toolCalls }) => {
  const [expandedCalls, setExpandedCalls] = useState<Set<string>>(new Set());

  if (!toolCalls || toolCalls.length === 0) {
    return null;
  }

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
        return '⏳';
      case 'running':
        return '🔄';
      case 'success':
        return '✅';
      case 'error':
        return '❌';
      default:
        return '⚡';
    }
  };

  const getStatusColor = (status?: ToolCall['status']) => {
    switch (status) {
      case 'pending':
        return '#f59e0b';
      case 'running':
        return '#3b82f6';
      case 'success':
        return '#10b981';
      case 'error':
        return '#ef4444';
      default:
        return '#6b7280';
    }
  };

  return (
    <div className="tool-calls-container" style={{ marginTop: '1rem', borderTop: '1px solid #e5e7eb', paddingTop: '1rem' }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 'bold', marginBottom: '0.75rem', color: '#6b7280' }}>
        工具调用 ({toolCalls.length})
      </div>
      <div className="tool-calls-list">
        {toolCalls.map((toolCall) => (
          <div
            key={toolCall.callId}
            className="tool-call-item"
            style={{
              marginBottom: '0.75rem',
              padding: '0.75rem',
              backgroundColor: '#f9fafb',
              borderRadius: '0.5rem',
              border: `1px solid ${getStatusColor(toolCall.status)}`,
              transition: 'all 0.2s',
            }}
          >
            {/* Header */}
            <div
              className="tool-call-header"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                marginBottom: expandedCalls.has(toolCall.callId) ? '0.75rem' : 0,
              }}
              onClick={() => toggleExpand(toolCall.callId)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '1rem' }}>{getStatusIcon(toolCall.status)}</span>
                <span style={{ fontWeight: '600', fontSize: '0.875rem', color: '#1f2937' }}>
                  {toolCall.toolName}
                </span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    padding: '0.125rem 0.5rem',
                    borderRadius: '0.25rem',
                    backgroundColor: getStatusColor(toolCall.status),
                    color: 'white',
                    fontWeight: '500',
                  }}
                >
                  {toolCall.status || 'unknown'}
                </span>
              </div>
              <span style={{ fontSize: '0.75rem', color: '#9ca3af' }}>
                {expandedCalls.has(toolCall.callId) ? '▼' : '▶'}
              </span>
            </div>

            {/* Details */}
            {expandedCalls.has(toolCall.callId) && (
              <div className="tool-call-details">
                {/* Arguments */}
                <div style={{ marginBottom: '0.75rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#6b7280', marginBottom: '0.25rem' }}>
                    参数:
                  </div>
                  <pre
                    style={{
                      padding: '0.5rem',
                      backgroundColor: '#ffffff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '0.375rem',
                      fontSize: '0.75rem',
                      overflow: 'auto',
                      maxHeight: '200px',
                      color: '#374151',
                    }}
                  >
                    {toolCall.args || '{}'}
                  </pre>
                </div>

                {/* Result */}
                {toolCall.status === 'success' && toolCall.result !== undefined && (
                  <div style={{ marginBottom: toolCall.duration !== undefined ? '0.75rem' : 0 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#6b7280', marginBottom: '0.25rem' }}>
                      结果:
                    </div>
                    <pre
                      style={{
                        padding: '0.5rem',
                        backgroundColor: '#ffffff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '0.375rem',
                        fontSize: '0.75rem',
                        overflow: 'auto',
                        maxHeight: '200px',
                        color: '#374151',
                      }}
                    >
                      {typeof toolCall.result === 'string'
                        ? toolCall.result
                        : JSON.stringify(toolCall.result, null, 2)}
                    </pre>
                  </div>
                )}

                {/* Error */}
                {toolCall.status === 'error' && toolCall.error && (
                  <div style={{ marginBottom: toolCall.duration !== undefined ? '0.75rem' : 0 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#6b7280', marginBottom: '0.25rem' }}>
                      错误:
                    </div>
                    <div
                      style={{
                        padding: '0.5rem',
                        backgroundColor: '#fee2e2',
                        border: '1px solid #fecaca',
                        borderRadius: '0.375rem',
                        fontSize: '0.75rem',
                        color: '#dc2626',
                      }}
                    >
                      {toolCall.error}
                    </div>
                  </div>
                )}

                {/* Duration */}
                {toolCall.duration !== undefined && (
                  <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                    耗时: {(toolCall.duration / 1000).toFixed(2)}s
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
