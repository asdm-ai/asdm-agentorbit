import { useState, useEffect } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { getChatService } from '../services/chatService';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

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
      // 使用当前页面的 host，并添加 BASE_URL 前缀（支持 subpath）
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${protocol}//${window.location.host}${BASE_URL}/ws`;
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
