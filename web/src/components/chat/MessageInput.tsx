import React from 'react';

export interface MessageInputProps {
  onSend?: (message: string) => void;
  disabled?: boolean;
}

export const MessageInput: React.FC<MessageInputProps> = () => {
  return (
    <div className="message-input" style={{ padding: '1rem', borderTop: '1px solid #e5e7eb' }}>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <input
          type="text"
          placeholder="输入消息..."
          style={{
            flex: 1,
            padding: '0.5rem',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            outline: 'none',
          }}
        />
        <button
          style={{
            padding: '0.5rem 1rem',
            backgroundColor: '#3b82f6',
            color: '#ffffff',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          发送
        </button>
      </div>
    </div>
  );
};
