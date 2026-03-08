import React from 'react';
import { useSettingsStore } from '../../stores/settingsStore';
import { getChatService } from '../../services/chatService';
import { GlobeIcon, LightningIcon } from '../../icons';

export const ConnectionModeToggle: React.FC = () => {
  const { connectionMode, setConnectionMode, apiBaseUrl } = useSettingsStore();
  const [wsStatus, setWsStatus] = React.useState<string>('NOT_INITIALIZED');

  React.useEffect(() => {
    const updateWSStatus = () => {
      const chatService = getChatService();
      setWsStatus(chatService.getWSConnectionState());
    };

    updateWSStatus();

    // 如果是 WebSocket 模式,定期更新状态
    let interval: ReturnType<typeof setInterval> | null = null;
    if (connectionMode === 'ws') {
      interval = setInterval(updateWSStatus, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [connectionMode]);

  const handleModeChange = (newMode: 'http' | 'ws') => {
    const chatService = getChatService();

    if (newMode === 'ws') {
      // 切换到 WebSocket 模式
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
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          wsUrl = `${protocol}//${window.location.host}/ws`;
        }
      }
      
      chatService.switchMode('ws', wsUrl);
      setConnectionMode('ws');
    } else {
      // 切换到 HTTP 模式
      chatService.switchMode('http');
      setConnectionMode('http');
    }
  };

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
      {/* Mode Toggle */}
      <div className="inline-flex p-0.5 bg-gray-100 dark:bg-gray-800">
        <button
          onClick={() => handleModeChange('http')}
          className={`relative px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
            connectionMode === 'http'
              ? 'text-brand-700 dark:text-brand-300'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          {connectionMode === 'http' && (
            <span className="absolute inset-0 bg-white dark:bg-gray-700 shadow-sm" />
          )}
          <span className="relative flex items-center gap-1.5">
            <GlobeIcon className="w-3.5 h-3.5" />
            HTTP
          </span>
        </button>
        <button
          onClick={() => handleModeChange('ws')}
          className={`relative px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
            connectionMode === 'ws'
              ? 'text-brand-700 dark:text-brand-300'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
          }`}
        >
          {connectionMode === 'ws' && (
            <span className="absolute inset-0 bg-white dark:bg-gray-700 shadow-sm" />
          )}
          <span className="relative flex items-center gap-1.5">
            <LightningIcon className="w-3.5 h-3.5" />
            WS
          </span>
        </button>
      </div>

      {/* WebSocket Status Indicator */}
      {connectionMode === 'ws' && (
        <div className={`inline-flex items-center gap-2 px-2.5 py-1 ${statusConfig.bgColor} transition-colors`}>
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
    </div>
  );
};

export default ConnectionModeToggle;
