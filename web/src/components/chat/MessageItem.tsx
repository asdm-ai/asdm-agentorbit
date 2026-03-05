import React from 'react';
import type { Message } from '../../types/chat';
import { StreamingMessage } from './StreamingMessage';

export interface MessageItemProps {
  message: Message;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div
      className={`message-item ${isUser ? 'message-user' : 'message-assistant'}`}
      style={{
        display: 'flex',
        marginBottom: '1rem',
        padding: '0.75rem 1rem',
        borderRadius: '0.75rem',
        backgroundColor: isUser ? '#3b82f6' : '#ffffff',
        color: isUser ? '#ffffff' : '#1f2937',
        maxWidth: '80%',
        marginLeft: isUser ? 'auto' : '0',
        marginRight: isUser ? '0' : 'auto',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
        border: isUser ? 'none' : '1px solid #e5e7eb',
      }}
    >
      <div className="message-header" style={{ marginBottom: '0.25rem', fontSize: '0.75rem', opacity: 0.8 }}>
        {isUser ? '你' : 'AI 助手'}
      </div>
      {message.isStreaming ? (
        <StreamingMessage content={message.content} isStreaming={message.isStreaming} />
      ) : (
        <div className="message-content" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {message.content}
        </div>
      )}
      {message.error && (
        <div
          className="message-error"
          style={{
            marginTop: '0.5rem',
            padding: '0.5rem',
            backgroundColor: '#fee2e2',
            color: '#dc2626',
            borderRadius: '0.375rem',
            fontSize: '0.875rem',
          }}
        >
          {message.content || '发送失败，请重试'}
        </div>
      )}
    </div>
  );
};
