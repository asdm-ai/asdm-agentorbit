import React from 'react';
import type { Message } from '../../types/chat';
import { StreamingMessage } from './StreamingMessage';
import { ToolCallDisplay } from './ToolCallDisplay';
import { AttachmentDisplay } from './AttachmentDisplay';
import { UserIcon } from '../../icons';

export interface MessageItemProps {
  message: Message;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div className={`py-4 ${isUser ? 'flex justify-end' : ''}`}>
      <div className={`flex gap-4 max-w-3xl ${isUser ? 'flex-row-reverse' : ''} px-4`}>
        {/* Avatar */}
        <div className="flex-shrink-0">
          {isUser ? (
            <div className="w-8 h-8 bg-brand-500 flex items-center justify-center">
              <UserIcon className="w-4 h-4 text-white" />
            </div>
          ) : (
            <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-brand-500 flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Role label */}
          <div className={`text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5 ${isUser ? 'text-right' : ''}`}>
            {isUser ? '你' : 'AI 助手'}
          </div>

          {/* Message content */}
          <div className="text-gray-900 dark:text-gray-100 leading-relaxed">
            {message.isStreaming ? (
              <StreamingMessage content={message.content} isStreaming={message.isStreaming} />
            ) : (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <p className="whitespace-pre-wrap break-words m-0 font-outfit">
                  {message.content}
                </p>
              </div>
            )}
          </div>

          {/* Tool calls */}
          {!isUser && message.toolCalls && message.toolCalls.length > 0 && (
            <ToolCallDisplay toolCalls={message.toolCalls} />
          )}

          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <AttachmentDisplay attachments={message.attachments} />
          )}

          {/* Error */}
          {message.error && (
            <div className="mt-3 px-3 py-2 text-sm text-error-600 bg-error-50 dark:bg-error-500/10 dark:text-error-400">
              {message.content || '发送失败，请重试'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
