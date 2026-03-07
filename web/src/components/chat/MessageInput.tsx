import React, { useState, KeyboardEvent, FormEvent } from 'react';
import { Attachment } from '../../types/chat';
import { AttachmentUpload } from './AttachmentUpload';
import { FileIcon, CloseIcon, SendIcon, LoaderIcon } from '../../icons';

export interface MessageInputProps {
  onSend?: (message: string, attachments?: Attachment[]) => void;
  disabled?: boolean;
}

export const MessageInput: React.FC<MessageInputProps> = ({ onSend, disabled = false }) => {
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);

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

    const response = await fetch('/api/upload', {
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
              placeholder="输入消息... (Enter 发送, Shift+Enter 换行)"
              disabled={disabled}
              className="w-full min-h-[3rem] max-h-48 p-3 border border-gray-300 dark:border-gray-600 resize-y text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed transition-colors"
            />
          </div>
          <AttachmentUpload onUpload={handleUpload} disabled={disabled} />
          <button
            type="submit"
            disabled={disabled || (!message.trim() && attachments.length === 0)}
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
