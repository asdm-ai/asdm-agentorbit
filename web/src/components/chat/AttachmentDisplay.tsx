import React from 'react';
import { Attachment } from '../../types/chat';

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

  const getIcon = (fileType: string): React.ReactNode => {
    if (fileType.startsWith('image/')) {
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      );
    } else if (fileType === 'application/pdf') {
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5 text-red-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
          />
        </svg>
      );
    } else {
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5 text-blue-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      );
    }
  };

  const isImage = (fileType: string) => fileType.startsWith('image/');

  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg p-2"
        >
          <div className="flex items-center gap-1">
            {isImage(attachment.fileType) ? (
              <img
                src={attachment.fileUrl}
                alt={attachment.fileName}
                className="w-10 h-10 object-cover rounded"
              />
            ) : (
              <div className="w-10 h-10 flex items-center justify-center bg-gray-100 rounded">
                {getIcon(attachment.fileType)}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate" title={attachment.fileName}>
              {attachment.fileName}
            </div>
            <div className="text-xs text-gray-500">{formatFileSize(attachment.fileSize)}</div>
          </div>
          {attachment.uploadStatus === 'uploading' && (
            <div className="text-xs text-blue-500">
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
