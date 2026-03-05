import React from 'react';
import { useSettingsStore } from '../../stores/settingsStore';
import { getChatService } from '../../services/chatService';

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
      const wsUrl = apiBaseUrl.replace('http://', 'ws://').replace('https://', 'wss://') + '/ws';
      chatService.switchMode('ws', wsUrl);
      setTimeout(() => {
        chatService.connectWS();
        setConnectionMode('ws');
      }, 100);
    } else {
      // 切换到 HTTP 模式
      chatService.switchMode('http');
      chatService.disconnectWS();
      setConnectionMode('http');
    }
  };

  const getStatusColor = () => {
    switch (wsStatus) {
      case 'CONNECTED':
        return 'text-green-500';
      case 'CONNECTING':
        return 'text-yellow-500';
      case 'DISCONNECTED':
      case 'CLOSING':
        return 'text-red-500';
      default:
        return 'text-gray-500';
    }
  };

  return (
    <div className="flex items-center space-x-4">
      <div className="flex items-center space-x-2">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">连接模式:</span>
        <div className="flex rounded-md shadow-sm">
          <button
            onClick={() => handleModeChange('http')}
            className={`px-3 py-1.5 text-sm font-medium rounded-l-md border ${
              connectionMode === 'http'
                ? 'bg-blue-500 text-white border-blue-500'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700'
            }`}
          >
            HTTP
          </button>
          <button
            onClick={() => handleModeChange('ws')}
            className={`px-3 py-1.5 text-sm font-medium rounded-r-md border border-l-0 ${
              connectionMode === 'ws'
                ? 'bg-blue-500 text-white border-blue-500'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-700'
            }`}
          >
            WebSocket
          </button>
        </div>
      </div>

      {connectionMode === 'ws' && (
        <div className="flex items-center space-x-2">
          <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
          <span className={`text-xs font-medium ${getStatusColor()}`}>
            {wsStatus === 'CONNECTED' ? '已连接' : wsStatus}
          </span>
        </div>
      )}
    </div>
  );
};

export default ConnectionModeToggle;
