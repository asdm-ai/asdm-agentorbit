import { useCallback, useEffect, useRef, useState } from 'react';
import { useInstanceStore } from '../stores/instanceStore';
import { useSettingsStore } from '../stores/settingsStore';
import { getChatService } from '../services/chatService';
import { useChatStore } from '../stores/chatStore';
import type { Instance } from '../types/instance';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

export interface UseInstanceOptions {
  /** 实例切换后的回调 */
  onSwitch?: (instance: Instance) => void;
  /** 是否自动连接到实例的 Gateway */
  autoConnect?: boolean;
}

export interface UseInstanceReturn {
  // 当前实例
  currentInstance: Instance | null;
  currentInstanceId: string | null;

  // 实例列表
  instances: Instance[];
  runningInstances: Instance[];

  // 状态
  isLoading: boolean;
  isSwitching: boolean;
  isConnecting: boolean; // 是否正在连接
  error: string | null;

  // 方法
  switchInstance: (instanceId: string) => Promise<boolean>;
  refreshInstances: () => Promise<void>;
  refreshCurrentInstance: () => Promise<void>;

  // 连接相关
  isConnected: boolean;
  reconnectToInstance: (instance?: Instance) => Promise<boolean>;
}

/**
 * useInstance Hook - 管理实例状态和切换逻辑
 * 
 * 功能：
 * 1. 获取和管理实例列表
 * 2. 切换当前实例
 * 3. 自动重连到实例的 Gateway
 * 4. 同步实例状态
 */
export const useInstance = (options: UseInstanceOptions = {}): UseInstanceReturn => {
  const { onSwitch, autoConnect = true } = options;
  
  // 从 store 获取状态和方法
  const {
    currentInstance,
    currentInstanceId,
    instances,
    isLoading,
    isSwitching,
    error,
    fetchInstances,
    switchInstance: storeSwitchInstance,
    refreshInstanceStatus,
  } = useInstanceStore();
  
  const { connectionMode, setApiBaseUrl, setGatewayToken } = useSettingsStore();
  const { createSession, clearMessages } = useChatStore();
  
  // 连接状态
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  
  // 用于防止重复连接的标记
  const connectingInstanceIdRef = useRef<string | null>(null);
  
  // 过滤运行中的实例
  const runningInstances = instances.filter((i) => i.status === 'running');
  
  /**
   * 等待 Gateway 健康检查通过
   */
  const waitForGatewayHealthy = async (gatewayUrl: string, maxRetries = 10, interval = 2000): Promise<boolean> => {
    for (let i = 0; i < maxRetries; i++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(`${gatewayUrl}/health`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          console.log('[useInstance] Gateway is healthy');
          return true;
        }
        console.log(`[useInstance] Gateway health check returned ${response.status}, retrying...`);
      } catch (error) {
        // 忽略错误，继续重试
      }
      console.log(`[useInstance] Waiting for Gateway to be healthy... (${i + 1}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, interval));
    }
    console.warn('[useInstance] Gateway health check failed after retries, will proceed anyway');
    return false; // 返回 false 但不阻止后续 WebSocket 连接
  };

  /**
   * 连接到指定实例的 Gateway
   */
  const connectToInstance = useCallback(async (instance: Instance): Promise<boolean> => {
    if (!instance || instance.status !== 'running') {
      console.warn('[useInstance] Cannot connect to non-running instance:', instance?.id);
      return false;
    }

    // 防止重复连接同一个实例
    if (connectingInstanceIdRef.current === instance.id && isConnecting) {
      console.log('[useInstance] Already connecting to instance:', instance.id);
      return false;
    }

    try {
      // 标记正在连接的实例
      connectingInstanceIdRef.current = instance.id;
      
      const chatService = getChatService();
      const isDev = import.meta.env.DEV;
      
      // 构建 Gateway URL
      // 开发环境: 通过 Vite 代理访问
      // 生产环境: 直接访问实例端口
      let gatewayUrl: string;
      let wsUrl: string;
      
      if (isDev) {
        // 开发环境：通过 Vite 代理，使用 /_instance/{port} 路径
        gatewayUrl = `http://localhost:3001/_instance/${instance.port}`;
        wsUrl = `ws://localhost:3001/_instance/${instance.port}/ws`;
      } else {
        // 生产环境：通过当前 host 访问实例
        const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = window.location.host;
        
        // 使用子路径模式：/{baseUrl}/_instance/{port}
        gatewayUrl = `${protocol}//${host}${BASE_URL}/_instance/${instance.port}`;
        wsUrl = `${wsProtocol}//${host}${BASE_URL}/_instance/${instance.port}/ws`;
      }
      
      console.log('[useInstance] Connecting to instance:', {
        instanceId: instance.id,
        instanceName: instance.name,
        gatewayUrl,
        wsUrl,
        connectionMode,
      });
      
      // 先等待 Gateway 健康检查通过（如果失败，会继续尝试 WebSocket 连接）
      setIsConnecting(true);
      await waitForGatewayHealthy(gatewayUrl, 10, 2000);

      // 更新设置 store 中的配置
      setApiBaseUrl(gatewayUrl);
      setGatewayToken(instance.token);

      // 更新 chat service
      chatService.updateBaseUrl(gatewayUrl);
      chatService.updateToken(instance.token);

      // 如果是 WebSocket 模式，连接到实例的 WebSocket
      // 注意：即使 HTTP 健康检查失败，WebSocket 连接可能仍然成功
      if (connectionMode === 'ws') {
        console.log('[useInstance] Switching to instance WebSocket:', wsUrl);
        chatService.switchMode('ws', wsUrl);

        // 等待 WebSocket 连接建立，最多等待 5 秒
        try {
          const wsClient = (chatService as any).wsClient;
          if (wsClient && wsClient.waitForOpen) {
            await wsClient.waitForOpen(5000);
            console.log('[useInstance] WebSocket connection established');
          }
        } catch (error) {
          console.warn('[useInstance] WebSocket connection timeout, but proceeding:', error);
          // WebSocket 连接超时，但仍然认为连接成功（后续会通过状态指示器显示）
        }
      }

      // WebSocket 连接已发起，后续状态由 chatService 跟踪
      // 如果连接成功，chatService.getWSConnectionState() 会返回 'CONNECTED'
      setIsConnected(true);
      setIsConnecting(false);
      connectingInstanceIdRef.current = null;
      return true;
    } catch (error) {
      console.error('[useInstance] Failed to connect to instance:', error);
      setIsConnected(false);
      setIsConnecting(false);
      connectingInstanceIdRef.current = null;
      return false;
    }
  }, [connectionMode, setApiBaseUrl, setGatewayToken]);
  
  /**
   * 重新连接到当前实例
   */
  const reconnectToInstance = useCallback(async (instance?: Instance): Promise<boolean> => {
    const targetInstance = instance || currentInstance;
    if (!targetInstance) {
      console.warn('[useInstance] No instance to reconnect to');
      return false;
    }
    
    return connectToInstance(targetInstance);
  }, [currentInstance, connectToInstance]);
  
  /**
   * 切换实例
   */
  const switchInstance = useCallback(async (instanceId: string): Promise<boolean> => {
    const instance = instances.find((i) => i.id === instanceId);
    if (!instance) {
      console.error('[useInstance] Instance not found:', instanceId);
      return false;
    }
    
    console.log('[useInstance] Switching to instance:', instance.name);
    
    // 调用 store 的切换方法
    const success = await storeSwitchInstance(instanceId);
    
    if (success) {
      // 如果自动连接，连接到新实例
      if (autoConnect) {
        const connected = await connectToInstance(instance);
        if (!connected) {
          console.warn('[useInstance] Failed to auto-connect to instance');
        }
      }
      
      // 切换实例后，创建新会话（清空当前会话）
      clearMessages();
      createSession();
      
      // 调用回调
      onSwitch?.(instance);
    }
    
    return success;
  }, [instances, storeSwitchInstance, autoConnect, connectToInstance, clearMessages, createSession, onSwitch]);
  
  /**
   * 刷新实例列表
   */
  const refreshInstances = useCallback(async (): Promise<void> => {
    await fetchInstances();
  }, [fetchInstances]);
  
  /**
   * 刷新当前实例状态
   */
  const refreshCurrentInstance = useCallback(async (): Promise<void> => {
    if (currentInstanceId) {
      await refreshInstanceStatus(currentInstanceId);
    }
  }, [currentInstanceId, refreshInstanceStatus]);
  
  /**
   * 初始化：获取实例列表并连接到默认实例
   * 只有当实例列表不为空时才建立连接
   */
  useEffect(() => {
    const initialize = async () => {
      await fetchInstances();
      
      // 获取当前 store 中的实例（fetchInstances 可能会设置默认实例）
      const { currentInstance: storeCurrentInstance, instances } = useInstanceStore.getState();
      
      // 只有当实例列表不为空且有当前实例时才连接
      if (instances.length > 0 && storeCurrentInstance && autoConnect) {
        await connectToInstance(storeCurrentInstance);
      }
    };
    
    initialize();
    
    // 每 30 秒刷新一次实例状态
    const interval = setInterval(() => {
      refreshCurrentInstance();
    }, 30000);
    
    return () => clearInterval(interval);
  }, []); // 只在组件挂载时执行
  
  /**
   * 当当前实例变化时，更新连接
   * 只有当实例列表不为空时才尝试连接
   */
  useEffect(() => {
    if (currentInstance && autoConnect && !isConnected && instances.length > 0) {
      connectToInstance(currentInstance);
    }
  }, [currentInstance, autoConnect, connectToInstance, instances.length, isConnected]);
  
  return {
    // 当前实例
    currentInstance,
    currentInstanceId,

    // 实例列表
    instances,
    runningInstances,

    // 状态
    isLoading,
    isSwitching,
    isConnecting,
    error,

    // 方法
    switchInstance,
    refreshInstances,
    refreshCurrentInstance,

    // 连接相关
    isConnected,
    reconnectToInstance,
  };
};
