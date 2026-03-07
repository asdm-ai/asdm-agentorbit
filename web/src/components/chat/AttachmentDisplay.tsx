import React from 'react';
import { Attachment } from '../../types/chat';
import { ImageIcon, FileIcon } from '../../icons';

interface AttachmentDisplayProps {
  attachments: Attachment[];
}

export const AttachmentDisplay: React.FC<AttachmentDisplayProps> = ({ attachments }) => {
  if (!attachments || attachments.length === 0) {
    return null;
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  const getFileIcon = (fileType: string): React.ReactNode => {
    if (fileType.startsWith('image/')) {
      return <ImageIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />;
    } else if (fileType === 'application/pdf') {
      return <FileIcon className="h-5 w-5 text-red-500" />;
    } else {
      return <FileIcon className="h-5 w-5 text-brand-500" />;
    }
  };

  const isImage = (fileType: string) => fileType.startsWith('image/');

  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 p-2"
        >
          <div className="flex items-center gap-1">
            {isImage(attachment.fileType) ? (
              <img
                src={attachment.fileUrl}
                alt={attachment.fileName}
                className="w-10 h-10 object-cover"
              />
            ) : (
              <div className="w-10 h-10 flex items-center justify-center bg-gray-100 dark:bg-gray-600">
                {getFileIcon(attachment.fileType)}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium text-gray-900 dark:text-white truncate" title={attachment.fileName}>
              {attachment.fileName}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{formatFileSize(attachment.fileSize)}</div>
          </div>
          {attachment.uploadStatus === 'uploading' && (
            <div className="text-xs text-brand-500">
              {attachment.progress !== undefined ? `${attachment.progress}%` : '上传中...'}
            </div>
          )}
          {attachment.uploadStatus === 'error' && (
            <div className="text-xs text-red-500">上传失败</div>
          )}
        </div>
      ))}
    </div>
  );
};
