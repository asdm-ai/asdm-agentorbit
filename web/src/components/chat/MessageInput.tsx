import React, { useState, KeyboardEvent, FormEvent } from 'react';
import { Attachment } from '../../types/chat';
import { AttachmentUpload } from './AttachmentUpload';
import { FileIcon, CloseIcon, SendIcon, LoaderIcon } from '../../icons';
import { useSettingsStore } from '../../stores/settingsStore';
import { useInstanceStore } from '../../stores/instanceStore';
import { useWebSocketStatus } from '../../hooks/useWebSocketStatus';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

export interface MessageInputProps {
  onSend?: (message: string, attachments?: Attachment[]) => void;
  disabled?: boolean;
  isStreaming?: boolean;
}

export const MessageInput: React.FC<MessageInputProps> = ({ onSend, disabled = false, isStreaming = false }) => {
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const { connectionMode } = useSettingsStore();
  const { instances } = useInstanceStore();
  const hasInstances = instances.length > 0;
  const { status: wsStatus, handleReconnect } = useWebSocketStatus();

  // 连接是否可用：HTTP 模式或有实例且 WS 已连接
  const isConnectionReady = connectionMode === 'http' || (hasInstances && wsStatus === 'CONNECTED');

  // 获取状态配置
  const getStatusConfig = () => {
    if (connectionMode === 'http') {
      return {
        color: 'bg-blue-500',
        textColor: 'text-blue-600 dark:text-blue-400',
        bgColor: 'bg-blue-50 dark:bg-blue-500/10',
        label: 'HTTP'
      };
    }
    switch (wsStatus) {
      case 'CONNECTED':
        return {
          color: 'bg-green-500',
          textColor: 'text-green-600 dark:text-green-400',
          bgColor: 'bg-green-50 dark:bg-green-500/10',
          label: '已连接'
        };
      case 'CONNECTING':
        return {
          color: 'bg-yellow-500',
          textColor: 'text-yellow-600 dark:text-yellow-400',
          bgColor: 'bg-yellow-50 dark:bg-yellow-500/10',
          label: '连接中'
        };
      case 'DISCONNECTED':
      case 'CLOSING':
        return {
          color: 'bg-red-500',
          textColor: 'text-red-600 dark:text-red-400',
          bgColor: 'bg-red-50 dark:bg-red-500/10',
          label: '已断开'
        };
      default:
        return {
          color: 'bg-gray-400',
          textColor: 'text-gray-500 dark:text-gray-400',
          bgColor: 'bg-gray-50 dark:bg-gray-500/10',
          label: '未初始化'
        };
    }
  };

  const statusConfig = getStatusConfig();

  const handleSend = () => {
    const trimmed = message.trim();
    if ((!trimmed && attachments.length === 0) || disabled) return;

    onSend?.(trimmed, attachments);
    setMessage('');
    setAttachments([]);
  };

  const handleUpload = async (file: File): Promise<Attachment> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${BASE_URL}/api/upload`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error('Upload failed');
    }

    const result = await response.json();

    const attachment: Attachment = {
      id: result.id || Date.now().toString(),
      fileName: result.fileName || file.name,
      fileType: result.fileType || file.type,
      fileSize: result.fileSize || file.size,
      fileUrl: result.fileUrl,
      uploadStatus: 'completed',
    };

    setAttachments((prev) => [...prev, attachment]);

    return attachment;
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <div className="flex-shrink-0 p-4 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
      <form onSubmit={handleSubmit}>
        {/* 状态栏 */}
        <div className="flex items-center justify-between mb-2 max-w-3xl mx-auto">
          <div className="flex items-center gap-3">
            {/* 连接状态指示器 - 仅当存在实例时显示 */}
            {hasInstances && (
            <div
              onClick={handleReconnect}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 ${statusConfig.bgColor} transition-colors ${connectionMode === 'ws' ? 'cursor-pointer hover:opacity-80' : ''}`}
              title={connectionMode === 'ws' ? '点击重新连接' : ''}
            >
              <span className="relative flex h-2 w-2">
                {wsStatus === 'CONNECTED' && (
                  <span className={`animate-ping absolute inline-flex h-full w-full ${statusConfig.color} opacity-75`}></span>
                )}
                <span className={`relative inline-flex h-2 w-2 ${statusConfig.color}`}></span>
              </span>
              <span className={`text-xs font-medium ${statusConfig.textColor}`}>
                {statusConfig.label}
              </span>
            </div>
            )}
            {/* 生成状态提示 */}
            {isStreaming && (
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-brand-50 dark:bg-brand-500/10 transition-colors">
                <LoaderIcon className="h-3 w-3 animate-spin text-brand-600 dark:text-brand-400" />
                <span className="text-xs font-medium text-brand-600 dark:text-brand-400">
                  正在生成回复...
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-3 items-end max-w-3xl mx-auto">
          <div className="flex-1 flex flex-col gap-2">
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 px-3 py-2"
                  >
                    {attachment.fileType.startsWith('image/') ? (
                      <img
                        src={attachment.fileUrl}
                        alt={attachment.fileName}
                        className="w-8 h-8 object-cover"
                      />
                    ) : (
                      <FileIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                    )}
                    <span className="text-sm text-gray-700 dark:text-gray-300 truncate max-w-[100px]" title={attachment.fileName}>
                      {attachment.fileName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
                      }}
                      className="text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                    >
                      <CloseIcon className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={!hasInstances ? '请先创建实例' : '输入消息... (Enter 发送, Shift+Enter 换行)'}
              disabled={disabled || !isConnectionReady}
              className="w-full min-h-[3rem] max-h-48 p-3 border border-gray-300 dark:border-gray-600 resize-y text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed transition-colors"
            />
          </div>
          <AttachmentUpload onUpload={handleUpload} disabled={disabled || !isConnectionReady} />
          <button
            type="submit"
            disabled={disabled || !isConnectionReady || (!message.trim() && attachments.length === 0)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 disabled:bg-gray-400 transition-colors disabled:cursor-not-allowed"
          >
            {disabled ? (
              <>
                <LoaderIcon className="h-4 w-4 animate-spin" />
                发送中...
              </>
            ) : (
              <>
                <SendIcon className="h-4 w-4" />
                发送
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
