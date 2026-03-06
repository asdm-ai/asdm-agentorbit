/**
 * ToolCall 接收示例组件
 *
 * 展示如何使用 useChat Hook 接收和处理 ToolCall 事件
 */

import React, { useState } from 'react';
import { useChat } from '../../hooks/useChat';
import { useChatStore } from '../../stores/chatStore';
import { ToolCallDisplay } from '../chat/ToolCallDisplay';

export const ToolCallExample: React.FC = () => {
  const { sendMessage, isLoading, isStreaming, stopGeneration } = useChat();
  const { currentSession } = useChatStore();
  const [logEntries, setLogEntries] = useState<string[]>([]);

  // 添加日志
  const addLog = (message: string) => {
    const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
    setLogEntries((prev) => [`[${timestamp}] ${message}`, ...prev].slice(0, 50));
  };

  // 发送消息
  const handleSendMessage = async (content: string) => {
    addLog(`📤 发送消息: ${content}`);

    try {
      await sendMessage(content, [], {
        onToken: (token) => {
          // 每 10 个 token 记录一次日志，避免日志过多
          addLog(`📝 收到 token: ${token.substring(0, 20)}...`);
        },

        onComplete: () => {
          addLog('✅ 响应完成');
        },

        onError: (error) => {
          addLog(`❌ 错误: ${error.message}`);
        },
      });

      // 检查是否有工具调用
      const assistantMessage = currentSession?.messages
        .filter((m) => m.role === 'assistant')
        .pop();

      if (assistantMessage?.toolCalls && assistantMessage.toolCalls.length > 0) {
        addLog(`🔧 收到 ${assistantMessage.toolCalls.length} 个工具调用`);
        assistantMessage.toolCalls.forEach((toolCall, index) => {
          addLog(
            `   ${index + 1}. ${toolCall.toolName} (${toolCall.status})`
          );
        });
      }
    } catch (error) {
      addLog(`❌ 发送失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  // 停止生成
  const handleStop = () => {
    stopGeneration();
    addLog('🛑 停止生成');
  };

  // 清空日志
  const clearLogs = () => {
    setLogEntries([]);
  };

  return (
    <div
      style={{
        maxWidth: '800px',
        margin: '0 auto',
        padding: '2rem',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 600, color: '#111827', marginBottom: '0.5rem' }}>
          ToolCall 接收示例
        </h1>
        <p style={{ color: '#6b7280', margin: 0 }}>
          演示如何使用 useChat Hook 接收和显示 ToolCall 事件
        </p>
      </div>

      {/* 控制面板 */}
      <div
        style={{
          padding: '1rem',
          backgroundColor: '#ffffff',
          borderRadius: '0.5rem',
          border: '1px solid #e5e7eb',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', fontSize: '1rem', fontWeight: 600 }}>
          快速测试
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          <button
            onClick={() => handleSendMessage('What is the weather in Beijing?')}
            disabled={isLoading || isStreaming}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: isLoading || isStreaming ? '#9ca3af' : '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: isLoading || isStreaming ? 'not-allowed' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            测试天气查询
          </button>
          <button
            onClick={() => handleSendMessage('Calculate 2 + 2')}
            disabled={isLoading || isStreaming}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: isLoading || isStreaming ? '#9ca3af' : '#10b981',
              color: 'white',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: isLoading || isStreaming ? 'not-allowed' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            测试计算器
          </button>
          <button
            onClick={() => handleSendMessage('Search for latest news about AI')}
            disabled={isLoading || isStreaming}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: isLoading || isStreaming ? '#9ca3af' : '#8b5cf6',
              color: 'white',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: isLoading || isStreaming ? 'not-allowed' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            测试搜索
          </button>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={handleStop}
            disabled={!isStreaming}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: !isStreaming ? '#9ca3af' : '#ef4444',
              color: 'white',
              border: 'none',
              borderRadius: '0.375rem',
              cursor: !isStreaming ? 'not-allowed' : 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            停止生成
          </button>
          <button
            onClick={clearLogs}
            style={{
              padding: '0.5rem 1rem',
              backgroundColor: '#f3f4f6',
              color: '#374151',
              border: '1px solid #e5e7eb',
              borderRadius: '0.375rem',
              cursor: 'pointer',
              fontSize: '0.875rem',
              fontWeight: 500,
            }}
          >
            清空日志
          </button>
        </div>
      </div>

      {/* 状态显示 */}
      <div
        style={{
          padding: '1rem',
          backgroundColor: '#ffffff',
          borderRadius: '0.5rem',
          border: '1px solid #e5e7eb',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', fontSize: '1rem', fontWeight: 600 }}>
          当前状态
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.25rem' }}>
              加载状态
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>
              {isLoading ? '🔄 加载中' : '✓ 空闲'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.25rem' }}>
              流式响应
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>
              {isStreaming ? '📡 响应中' : '✓ 等待'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.25rem' }}>
              消息数量
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>
              {currentSession?.messages.length || 0}
            </div>
          </div>
        </div>
      </div>

      {/* ToolCall 展示 */}
      <div
        style={{
          padding: '1rem',
          backgroundColor: '#ffffff',
          borderRadius: '0.5rem',
          border: '1px solid #e5e7eb',
          marginBottom: '1.5rem',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', fontSize: '1rem', fontWeight: 600 }}>
          最近的消息和 ToolCalls
        </h3>
        {currentSession?.messages.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#9ca3af' }}>
            暂无消息，点击上方按钮发送测试消息
          </div>
        ) : (
          <div>
            {currentSession?.messages.slice(-3).map((message) => (
              <div
                key={message.id}
                style={{
                  padding: '1rem',
                  marginBottom: '1rem',
                  borderRadius: '0.5rem',
                  backgroundColor: message.role === 'user' ? '#eff6ff' : '#ffffff',
                  border: '1px solid #e5e7eb',
                }}
              >
                <div
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: '#6b7280',
                    marginBottom: '0.5rem',
                  }}
                >
                  {message.role === 'user' ? '👤 用户' : '🤖 AI 助手'}
                </div>
                <div style={{ marginBottom: '0.5rem', whiteSpace: 'pre-wrap' }}>
                  {message.content}
                </div>
                {message.toolCalls && message.toolCalls.length > 0 && (
                  <ToolCallDisplay toolCalls={message.toolCalls} />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 日志 */}
      <div
        style={{
          padding: '1rem',
          backgroundColor: '#1f2937',
          borderRadius: '0.5rem',
          border: '1px solid #374151',
        }}
      >
        <h3 style={{ margin: '0 0 1rem 0', fontSize: '1rem', fontWeight: 600, color: '#f9fafb' }}>
          事件日志
        </h3>
        {logEntries.length === 0 ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: '#9ca3af' }}>
            等待事件...
          </div>
        ) : (
          <div
            style={{
              maxHeight: '400px',
              overflowY: 'auto',
              fontFamily: 'monospace',
              fontSize: '0.75rem',
              lineHeight: 1.5,
            }}
          >
            {logEntries.map((log, index) => (
              <div
                key={index}
                style={{
                  padding: '0.25rem 0',
                  color: '#d1d5db',
                  borderBottom: index < logEntries.length - 1 ? '1px solid #374151' : 'none',
                }}
              >
                {log}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolCallExample;
