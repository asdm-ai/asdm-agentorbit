import { useCallback, useEffect, useRef, useState } from 'react';
import { useInstanceStore } from '../stores/instanceStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useChatStore } from '../stores/chatStore';
import { getChatService } from '../services/chatService';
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
  isConnecting: boolean;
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
  const { clearForInstanceSwitch, fetchGatewaySessions, subscribeGatewaySessions } = useChatStore();

  // 连接状态
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  // 用于防止重复连接的标记
  const connectingInstanceIdRef = useRef<string | null>(null);

  // Track the last instance ID we connected to, to detect switches
  const lastConnectedInstanceIdRef = useRef<string | null>(null);

  // 过滤运行中的实例
  const runningInstances = instances.filter((i) => i.status === 'running');

  /**
   * 等待 Gateway 健康检查通过（指数退避 + 网络感知）
   */
  const waitForGatewayHealthy = useCallback(async (gatewayUrl: string): Promise<boolean> => {
    const baseDelay = 1000;
    const maxDelay = 16000;
    const maxRetries = 8;

    for (let i = 0; i < maxRetries; i++) {
      // Skip if offline
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        console.log('[useInstance] Network offline, skipping health check');
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }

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
      } catch {
        // Continue retrying
      }

      // Exponential backoff with jitter
      const delay = Math.min(baseDelay * Math.pow(2, i), maxDelay);
      const jitter = delay * (0.8 + Math.random() * 0.4);

      if (i < maxRetries - 1) {
        console.log(`[useInstance] Waiting for Gateway... (${i + 1}/${maxRetries}, retry in ${Math.round(jitter / 1000)}s)`);
        await new Promise(resolve => setTimeout(resolve, jitter));
      }
    }

    console.warn('[useInstance] Gateway health check failed after retries, proceeding anyway');
    return false;
  }, []);

/**
 * Connect to a specific instance's Gateway and set up session integration.
 * 
 * IMPORTANT: This function ensures proper sequencing:
 * 1. Switch to new WS mode (which disconnects old WS and creates new one)
 * 2. WAIT for the new WS to fully connect
 * 3. THEN perform session operations on the connected WS
 */
const connectToInstance = useCallback(async (instance: Instance): Promise<boolean> => {
    if (!instance || instance.status !== 'running') {
      console.warn('[useInstance] Cannot connect to non-running instance:', instance?.id);
      return false;
    }

    // Verify instance exists in current store to avoid connecting to stale data
    const storeInstance = useInstanceStore.getState().instances.find(i => i.id === instance.id);
    if (!storeInstance) {
      console.warn('[useInstance] Instance not found in store, skipping connection:', instance.id);
      return false;
    }
    // Use the freshest instance data from store (port may have changed after recreation)
    const targetInstance = storeInstance;

    // Prevent duplicate connection to the same instance
    if (connectingInstanceIdRef.current === targetInstance.id && isConnecting) {
      console.log('[useInstance] Already connecting to instance:', targetInstance.id);
      return false;
    }
    
    // Prevent connecting if we're already connected to this instance
    if (lastConnectedInstanceIdRef.current === targetInstance.id && isConnected) {
      console.log('[useInstance] Already connected to instance:', targetInstance.id);
      return true;
    }

    try {
      connectingInstanceIdRef.current = targetInstance.id;

      const chatService = getChatService();
      const isDev = import.meta.env.DEV;

      let gatewayUrl: string;
      let wsUrl: string;

      if (isDev) {
        gatewayUrl = `http://localhost:3001/_instance/${targetInstance.port}`;
        wsUrl = `ws://localhost:3001/_instance/${targetInstance.port}/ws`;
      } else {
        const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = window.location.host;
        gatewayUrl = `${protocol}//${host}${BASE_URL}/_instance/${targetInstance.port}`;
        wsUrl = `${wsProtocol}//${host}${BASE_URL}/_instance/${targetInstance.port}/ws`;
      }

      console.log('[useInstance] Connecting to instance:', {
        instanceId: targetInstance.id,
        instanceName: targetInstance.name,
      });

      setIsConnecting(true);
      
      // Step 1: Wait for Gateway health check
      await waitForGatewayHealthy(gatewayUrl);

      // Step 2: Update settings BEFORE switching WS mode
      setApiBaseUrl(gatewayUrl);
      setGatewayToken(targetInstance.token);
      chatService.updateBaseUrl(gatewayUrl);
      chatService.updateToken(targetInstance.token);

      // Step 3: Switch to WebSocket mode (this disconnects old WS and creates new one)
      if (connectionMode === 'ws') {
        chatService.switchMode('ws', wsUrl);
        
        // CRITICAL: Get the NEW wsClient AFTER switchMode creates it
        const wsClient = (chatService as any).wsClient;
        
        if (!wsClient) {
          console.error('[useInstance] No WS client after switchMode');
          throw new Error('Failed to create WebSocket client');
        }

        // Step 4: WAIT for the new WS connection to be established
        // This is the key fix - we must wait before doing any session operations
        try {
          await wsClient.waitForOpen(30000); // 30s timeout for K8s proxy chain
          console.log('[useInstance] WebSocket connection established');
        } catch (error) {
          console.warn('[useInstance] WebSocket open timed out, attempting anyway:', error);
          // For K8s instances, continue even on timeout - it might still connect
        }

        // Step 5: Verify WS is actually connected before proceeding
        if (!wsClient.connected) {
          console.warn('[useInstance] WS not connected after waitForOpen, waiting additional time...');
          // Give it a few more seconds for K8s proxy chains
          await new Promise(resolve => setTimeout(resolve, 3000));
        }

        // Step 6: NOW we can safely do session operations
        console.log('[useInstance] Setting up session integration...');
        
        // Subscribe to session changes
        subscribeGatewaySessions(wsClient);

        // Fetch sessions with auto-retry
        const fetchWithRetry = async (retries = 3, delayMs = 5000): Promise<boolean> => {
          let lastError: Error | null = null;
          for (let attempt = 1; attempt <= retries; attempt++) {
            // Double-check WS is connected before each attempt
            if (!wsClient.connected) {
              console.warn(`[useInstance] WS not connected at attempt ${attempt}, waiting...`);
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
            
            try {
              await fetchGatewaySessions(wsClient, 60000);
              // Check if sessions were actually loaded
              const { sessionsLoaded } = useChatStore.getState();
              if (sessionsLoaded) {
                console.log(`[useInstance] Session fetch attempt ${attempt}/${retries} succeeded`);
                return true;
              } else {
                console.warn(`[useInstance] Session fetch attempt ${attempt}/${retries} returned no data`);
                lastError = new Error('No session data returned');
              }
            } catch (err) {
              console.warn(`[useInstance] Session fetch attempt ${attempt}/${retries} failed:`, err);
              lastError = err as Error;
            }
            
            if (attempt < retries) {
              const delay = delayMs * Math.pow(2, attempt - 1);
              console.log(`[useInstance] Retrying in ${Math.round(delay / 1000)}s...`);
              await new Promise(resolve => setTimeout(resolve, delay));
            }
          }
          
          if (lastError) {
            console.error('[useInstance] All session fetch attempts failed:', lastError.message);
          }
          return false;
        };
        
        // Start session loading
        const loadSuccess = await fetchWithRetry();
        
        if (!loadSuccess) {
          console.warn('[useInstance] Session loading did not complete successfully');
        }

        // Set up reconnect handler to restore session subscription on future reconnects
        wsClient.onReconnect(() => {
          console.log('[useInstance] Reconnected, restoring session subscription');
          subscribeGatewaySessions(wsClient);
          fetchWithRetry().then((success) => {
            if (!success) {
              console.warn('[useInstance] Session reload after reconnect failed');
            }
          }).catch((err) => {
            console.error('[useInstance] Failed to fetch sessions after reconnect:', err);
          });
        });
      }

      setIsConnected(true);
      setIsConnecting(false);
      lastConnectedInstanceIdRef.current = instance.id;
      connectingInstanceIdRef.current = null;
      return true;
    } catch (error) {
      console.error('[useInstance] Failed to connect to instance:', error);
      setIsConnected(false);
      setIsConnecting(false);
      connectingInstanceIdRef.current = null;
      return false;
    }
  }, [connectionMode, isConnected, isConnecting, setApiBaseUrl, setGatewayToken, waitForGatewayHealthy, subscribeGatewaySessions, fetchGatewaySessions]);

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

    // Same instance, no switch needed
    if (currentInstanceId === instanceId) {
      return true;
    }

    console.log('[useInstance] Switching to instance:', instance.name);

    // Clear chat state for instance switch BEFORE connecting
    clearForInstanceSwitch();

    // Mark this instance as being connected (prevents useEffect from triggering duplicate)
    lastConnectedInstanceIdRef.current = instanceId;

    // Update instance store first
    const success = await storeSwitchInstance(instanceId);

    if (success) {
      // Connect to the new instance (this will handle WS + sessions)
      if (autoConnect && instance.status === 'running') {
        const connected = await connectToInstance(instance);
        if (!connected) {
          console.warn('[useInstance] Failed to auto-connect to instance');
          // Reset ref so user can retry via reconnectToInstance
          lastConnectedInstanceIdRef.current = null;
        }
      } else {
        // Not connecting, but mark as handled
        lastConnectedInstanceIdRef.current = instance.id;
      }

      onSwitch?.(instance);
    } else {
      // Switch failed, reset ref so useEffect can retry if needed
      lastConnectedInstanceIdRef.current = null;
    }

    return success;
  }, [instances, currentInstanceId, autoConnect, storeSwitchInstance, connectToInstance, clearForInstanceSwitch, onSwitch]);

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
    const id = useInstanceStore.getState().currentInstanceId;
    if (id) {
      await refreshInstanceStatus(id);
    }
  }, [refreshInstanceStatus]);

  /**
   * 初始化：获取实例列表并连接到默认实例
   */
  useEffect(() => {
    const initialize = async () => {
      await fetchInstances();

      const { currentInstance: storeCurrentInstance, instances } = useInstanceStore.getState();

      if (instances.length > 0 && storeCurrentInstance && autoConnect) {
        await connectToInstance(storeCurrentInstance);
      }
    };

    initialize();

    // Refresh instance status every 30 seconds, but only when there is an instance to refresh
    const interval = setInterval(() => {
      const { currentInstanceId: id } = useInstanceStore.getState();
      if (id) {
        refreshInstanceStatus(id);
      }
    }, 30000);

    return () => clearInterval(interval);
  }, []); // Only on mount

  /**
   * When current instance changes externally (e.g., from URL or store reset), reconnect.
   * 
   * IMPORTANT: This effect should ONLY fire when the change was NOT initiated by switchInstance().
   * The switchInstance function sets lastConnectedInstanceIdRef before calling connectToInstance,
   * so if they match, we skip here to avoid duplicate connections.
   */
  useEffect(() => {
    if (currentInstance && autoConnect && !isConnecting && instances.length > 0) {
      const targetId = currentInstance.id;
      
      // Only trigger if this is a different instance AND not already being connected
      if (targetId !== lastConnectedInstanceIdRef.current) {
        console.log('[useInstance] useEffect: Detected external instance change, reconnecting');
        
        // Small delay to avoid race conditions with other effects
        const timeoutId = setTimeout(() => {
          // Double-check we still need to connect (another connection might have started)
          if (lastConnectedInstanceIdRef.current === targetId) {
            console.log('[useInstance] useEffect: Connection already in progress, skipping');
            return;
          }
          
          connectToInstance(currentInstance).then((connected) => {
            if (!connected) {
              console.warn('[useInstance] useEffect: Automatic reconnection failed');
              lastConnectedInstanceIdRef.current = null;
            } else {
              console.log('[useInstance] useEffect: Successfully reconnected');
            }
          });
        }, 200);

        return () => clearTimeout(timeoutId);
      }
    }
  }, [currentInstance?.id, autoConnect, connectToInstance, isConnecting, instances.length]);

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
