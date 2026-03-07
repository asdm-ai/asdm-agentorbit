import React from 'react';

export interface StreamingMessageProps {
  content: string;
  isStreaming?: boolean;
}

export const StreamingMessage: React.FC<StreamingMessageProps> = ({ content, isStreaming = false }) => {
  return (
    <div className="whitespace-pre-wrap break-words font-outfit">
      {content}
      {isStreaming && (
        <span className="inline-block w-0.5 h-5 ml-0.5 bg-brand-500 animate-pulse align-bottom" />
      )}
    </div>
  );
};
