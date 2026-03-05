import React from 'react';

export interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp?: number;
}

export interface MessageListProps {
  messages: Message[];
}

export const MessageList: React.FC<MessageListProps> = () => {
  return (
    <div
      className="message-list"
      style={{ flex: 1, padding: '1rem', overflow: 'auto', backgroundColor: '#f9fafb' }}
    >
      <p style={{ color: '#6b7280', textAlign: 'center', marginTop: '2rem' }}>开始对话吧...</p>
    </div>
  );
};
