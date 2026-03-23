import React, { useEffect } from 'react';
import { useSettingsStore } from '../../stores/settingsStore';
import { getChatService } from '../../services/chatService';
import { useWebSocketStatus } from '../../hooks/useWebSocketStatus';
import { LightningIcon } from '../../icons';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

export const ConnectionModeToggle: React.FC = () => {
  const { connectionMode, setConnectionMode, apiBaseUrl } = useSettingsStore();
  const { status: wsStatus, handleReconnect } = useWebSocketStatus();

  // 自动切换到 WebSocket 模式（唯一支持的连接方式）
  useEffect(() => {
    if (connectionMode !== 'ws') {
      const chatService = getChatService();
      const isDev = import.meta.env.DEV;
      let wsUrl: string;
      
      if (isDev) {
        // 开发环境：通过 Vite 代理连接
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${protocol}//${window.location.host}/ws`;
      } else {
        // 生产环境
        if (apiBaseUrl && !apiBaseUrl.includes('localhost') && !apiBaseUrl.includes('127.0.0.1')) {
          wsUrl = apiBaseUrl.replace('http://', 'ws://').replace('https://', 'wss://') + '/ws';
        } else {
          // 使用当前页面的 host，并添加 BASE_URL 前缀（支持 subpath）
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          wsUrl = `${protocol}//${window.location.host}${BASE_URL}/ws`;
        }
      }
      
      chatService.switchMode('ws', wsUrl);
      setConnectionMode('ws');
    }
  }, [connectionMode, apiBaseUrl, setConnectionMode]);

  const getStatusConfig = () => {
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

  return (
    <div className="flex items-center gap-3">
      {/* WebSocket Mode Indicator */}
      <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-800 text-xs font-medium text-gray-600 dark:text-gray-400">
        <LightningIcon className="w-3.5 h-3.5" />
        <span>WS</span>
      </div>

      {/* WebSocket Status Indicator */}
      <div
        onClick={handleReconnect}
        className={`inline-flex items-center gap-2 px-2.5 py-1 ${statusConfig.bgColor} transition-colors cursor-pointer hover:opacity-80`}
        title="点击重新连接"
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
    </div>
  );
};

export default ConnectionModeToggle;
