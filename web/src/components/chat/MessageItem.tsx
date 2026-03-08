import React from 'react';
import type { Message } from '../../types/chat';
import { StreamingMessage } from './StreamingMessage';
import { ToolCallDisplay } from './ToolCallDisplay';
import { AttachmentDisplay } from './AttachmentDisplay';
import { MarkdownRenderer } from './MarkdownRenderer';
import { UserCircleIcon, LightningIcon } from '../../icons';

export interface MessageItemProps {
  message: Message;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div className={`py-2.5 ${isUser ? 'bg-slate-100 dark:bg-slate-800/50' : ''}`}>
      <div className={`flex gap-4 max-w-4xl mx-auto px-4 ${isUser ? 'flex-row-reverse justify-end' : ''}`}>
        {/* Avatar */}
        <div className="flex-shrink-0">
          {isUser ? (
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-sm">
              <UserCircleIcon className="w-5 h-5 text-white" />
            </div>
          ) : (
            <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-sm">
              <LightningIcon className="w-4 h-4 text-white" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className={`min-w-0 ${isUser ? 'flex-1' : 'flex-1'}`}>
          {/* Role label */}
          <div className={`text-xs font-mono font-semibold mb-1.5 ${isUser ? 'text-right' : ''} text-gray-500 dark:text-gray-400 tracking-tight`}>
            {isUser ? '你' : 'AI 助手'}
          </div>

          {/* Message content */}
          <div className={`leading-relaxed text-gray-900 dark:text-gray-100 ${isUser ? 'text-right' : ''}`}>
            {message.isStreaming ? (
              <StreamingMessage content={message.content} isStreaming={message.isStreaming} />
            ) : isUser ? (
              <div className="prose prose-sm dark:prose-invert max-w-none inline-block text-left">
                <p className="whitespace-pre-wrap break-words m-0 font-mono">
                  {message.content}
                </p>
              </div>
            ) : (
              <MarkdownRenderer content={message.content} />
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
