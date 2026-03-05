import React from 'react';

export interface StreamingMessageProps {
  content: string;
  isStreaming?: boolean;
}

export const StreamingMessage: React.FC<StreamingMessageProps> = () => {
  return <div className="streaming-message">{/* TODO: 渲染流式消息内容 */}</div>;
};
