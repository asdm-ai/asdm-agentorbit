import React from 'react';

export interface LoadingOverlayProps {
  /** 是否显示加载提示 */
  visible: boolean;
  /** 加载提示文本 */
  text?: string;
  /** 是否显示全屏遮罩 */
  fullscreen?: boolean;
  /** 自定义样式类名 */
  className?: string;
}

/**
 * LoadingOverlay - 加载提示组件
 * 用于显示实例切换、会话加载等操作的视觉反馈
 */
export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  visible,
  text = '加载中...',
  fullscreen = false,
  className = '',
}) => {
  if (!visible) return null;

  const baseClasses = `
    flex items-center justify-center bg-white/80 dark:bg-gray-900/80 
    backdrop-blur-sm transition-all duration-300 z-50
  `;
  
  const sizeClasses = fullscreen 
    ? 'fixed inset-0' 
    : 'absolute inset-0';

  return (
    <div className={`${baseClasses} ${sizeClasses} ${className}`}>
      <div className="flex flex-col items-center gap-3">
        {/* 加载动画 */}
        <div className="relative">
          <div className="w-8 h-8 border-4 border-gray-200 dark:border-gray-600 rounded-full" />
          <div className="absolute top-0 left-0 w-8 h-8 border-4 border-transparent border-t-brand-500 rounded-full animate-spin" />
        </div>
        
        {/* 加载文本 */}
        <span className="text-sm text-gray-600 dark:text-gray-300 text-center">
          {text}
        </span>
      </div>
    </div>
  );
};