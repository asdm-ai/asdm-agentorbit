import { useState, useEffect } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { getChatService } from '../services/chatService';

export interface WSConnectionStatus {
  status: string;
  isConnected: boolean;
  isConnecting: boolean;
  isDisconnected: boolean;
  isNotInitialized: boolean;
  handleReconnect: () => void;
}

export const useWebSocketStatus = (): WSConnectionStatus => {
  const [status, setStatus] = useState<string>('NOT_INITIALIZED');
  const { connectionMode, apiBaseUrl } = useSettingsStore();

  useEffect(() => {
    const updateStatus = () => {
      const chatService = getChatService();
      setStatus(chatService.getWSConnectionState());
    };

    updateStatus();

    // 如果是 WebSocket 模式,定期更新状态
    let interval: ReturnType<typeof setInterval> | null = null;
    if (connectionMode === 'ws') {
      interval = setInterval(updateStatus, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [connectionMode]);

  const handleReconnect = () => {
    if (connectionMode !== 'ws') return;
    
    const chatService = getChatService();
    const isDev = import.meta.env.DEV;
    let wsUrl: string;
    
    if (isDev) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${protocol}//${window.location.host}/ws`;
    } else {
      if (apiBaseUrl && !apiBaseUrl.includes('localhost') && !apiBaseUrl.includes('127.0.0.1')) {
        wsUrl = apiBaseUrl.replace('http://', 'ws://').replace('https://', 'wss://') + '/ws';
      } else {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${protocol}//${window.location.host}/ws`;
      }
    }
    
    chatService.switchMode('ws', wsUrl);
  };

  return {
    status,
    isConnected: status === 'CONNECTED',
    isConnecting: status === 'CONNECTING',
    isDisconnected: status === 'DISCONNECTED' || status === 'CLOSING',
    isNotInitialized: status === 'NOT_INITIALIZED',
    handleReconnect,
  };
};
