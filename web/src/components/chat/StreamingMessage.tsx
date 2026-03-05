import React from 'react';

export interface StreamingMessageProps {
  content: string;
  isStreaming?: boolean;
}

export const StreamingMessage: React.FC<StreamingMessageProps> = ({ content, isStreaming = false }) => {
  return (
    <div className="streaming-message" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
      {content}
      {isStreaming && (
        <span
          className="streaming-cursor"
          style={{
            display: 'inline-block',
            width: '2px',
            height: '1.2em',
            marginLeft: '2px',
            backgroundColor: 'currentColor',
            animation: 'blink 1s infinite',
            verticalAlign: 'text-bottom',
          }}
        />
      )}
      <style>{`
        @keyframes blink {
          0%, 50% {
            opacity: 1;
          }
          51%, 100% {
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
};
