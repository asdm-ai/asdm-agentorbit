import React, { useState, useRef } from 'react';
import { Attachment } from '../../types/chat';
import { PaperclipIcon, LoaderIcon } from '../../icons';

interface AttachmentUploadProps {
  onUpload: (file: File) => Promise<Attachment>;
  disabled?: boolean;
}

export const AttachmentUpload: React.FC<AttachmentUploadProps> = ({ onUpload, disabled }) => {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 验证文件大小（最大 10MB）
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      alert('文件大小不能超过 10MB');
      return;
    }

    // 生成预览
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setPreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }

    setUploading(true);
    try {
      await onUpload(file);
    } catch (error) {
      console.error('Upload failed:', error);
      alert('上传失败，请重试');
    } finally {
      setUploading(false);
      // 重置 input，允许重复上传同一文件
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePreview = () => {
    setPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex items-center gap-2">
      {preview ? (
        <div className="relative">
          <img
            src={preview}
            alt="Preview"
            className="w-16 h-16 object-cover border border-gray-300 dark:border-gray-600"
          />
          <button
            onClick={handleRemovePreview}
            className="absolute -top-2 -right-2 bg-red-500 text-white w-5 h-5 flex items-center justify-center text-xs hover:bg-red-600"
            title="移除"
          >
            ×
          </button>
        </div>
      ) : (
        <button
          onClick={handleClick}
          disabled={disabled || uploading}
          className="p-2.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="上传附件"
        >
          {uploading ? (
            <LoaderIcon className="h-5 w-5 text-gray-500 dark:text-gray-400 animate-spin" />
          ) : (
            <PaperclipIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
          )}
        </button>
      )}
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelect}
        className="hidden"
        accept="image/*,.pdf,.txt,.doc,.docx"
      />
    </div>
  );
};
