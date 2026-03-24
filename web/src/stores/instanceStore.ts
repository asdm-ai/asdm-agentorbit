import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import type { Instance } from '../types/instance';
import { getMainApiClient } from '../services/apiClient';
import { useChatStore } from './chatStore';

export interface InstanceState {
  // 当前选中的实例
  currentInstance: Instance | null;
  currentInstanceId: string | null;

  // 实例列表
  instances: Instance[];
  
  // 默认实例
  defaultInstance: Instance | null;

  // UI 状态
  isLoading: boolean;
  isSwitching: boolean;
  error: string | null;

  // Actions
  setCurrentInstance: (instance: Instance | null) => void;
  setCurrentInstanceById: (instanceId: string) => void;
  setInstances: (instances: Instance[]) => void;
  addInstance: (instance: Instance) => void;
  updateInstance: (instanceId: string, updates: Partial<Instance>) => void;
  removeInstance: (instanceId: string) => void;
  setDefaultInstance: (instance: Instance | null) => void;
  
  // 异步操作
  fetchInstances: () => Promise<void>;
  fetchDefaultInstance: () => Promise<void>;
  switchInstance: (instanceId: string) => Promise<boolean>;
  refreshInstanceStatus: (instanceId: string) => Promise<void>;
  
  // 状态管理
  setLoading: (loading: boolean) => void;
  setSwitching: (switching: boolean) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
}

export const useInstanceStore = create<InstanceState>()(
  devtools(
    persist(
      (set, get) => ({
        // 初始状态
        currentInstance: null,
        currentInstanceId: null,
        instances: [],
        defaultInstance: null,
        isLoading: false,
        isSwitching: false,
        error: null,

        // 设置当前实例
        setCurrentInstance: (instance) => {
          set({
            currentInstance: instance,
            currentInstanceId: instance?.id || null,
          });
        },

        // 通过 ID 设置当前实例
        setCurrentInstanceById: (instanceId) => {
          const instance = get().instances.find((i) => i.id === instanceId);
          if (instance) {
            set({
              currentInstance: instance,
              currentInstanceId: instanceId,
            });
          }
        },

        // 设置实例列表
        setInstances: (instances) => {
          set({ instances });
          // 如果当前实例在列表中，更新它
          const currentId = get().currentInstanceId;
          if (currentId) {
            const updatedCurrent = instances.find((i) => i.id === currentId);
            if (updatedCurrent) {
              set({ currentInstance: updatedCurrent });
            }
          }
        },

        // 添加实例
        addInstance: (instance) => {
          set((state) => ({
            instances: [instance, ...state.instances],
          }));
        },

        // 更新实例
        updateInstance: (instanceId, updates) => {
          set((state) => {
            const instances = state.instances.map((i) =>
              i.id === instanceId ? { ...i, ...updates } : i
            );
            
            // 同时更新当前实例（如果匹配）
            let currentInstance = state.currentInstance;
            if (state.currentInstance?.id === instanceId) {
              currentInstance = { ...state.currentInstance, ...updates };
            }
            
            // 同时更新默认实例（如果匹配）
            let defaultInstance = state.defaultInstance;
            if (state.defaultInstance?.id === instanceId) {
              defaultInstance = { ...state.defaultInstance, ...updates };
            }

            return { instances, currentInstance, defaultInstance };
          });
        },

        // 移除实例
        removeInstance: (instanceId) => {
          set((state) => {
            const instances = state.instances.filter((i) => i.id !== instanceId);
            const wasCurrent = state.currentInstanceId === instanceId;
            
            return {
              instances,
              currentInstance: wasCurrent ? null : state.currentInstance,
              currentInstanceId: wasCurrent ? null : state.currentInstanceId,
            };
          });
        },

        // 设置默认实例
        setDefaultInstance: (instance) => {
          set({ defaultInstance: instance });
        },

        // 获取所有实例
        fetchInstances: async () => {
          set({ isLoading: true, error: null });
          try {
            // 使用 getMainApiClient 确保直接访问主服务器，不通过实例代理
            const apiClient = getMainApiClient();
            const instances = await apiClient.getInstances();
            set({ 
              instances,
              isLoading: false,
            });
            
            // 如果没有当前实例但有实例列表，尝试设置默认实例或第一个运行中的实例
            const currentId = get().currentInstanceId;
            if (!currentId && instances.length > 0) {
              const runningInstance = instances.find((i) => i.status === 'running');
              const defaultInstance = get().defaultInstance;
              const instanceToSet = runningInstance || defaultInstance || instances[0];
              if (instanceToSet) {
                set({
                  currentInstance: instanceToSet,
                  currentInstanceId: instanceToSet.id,
                });
              }
            } else if (currentId) {
              // 更新当前实例的状态
              const updatedCurrent = instances.find((i) => i.id === currentId);
              if (updatedCurrent) {
                set({ currentInstance: updatedCurrent });
              } else {
                // 当前实例已从后端删除，清除本地状态
                set({ currentInstance: null, currentInstanceId: null });
              }
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : '获取实例列表失败';
            set({ error: errorMessage, isLoading: false });
          }
        },

        // 获取默认实例
        fetchDefaultInstance: async () => {
          try {
            // 使用 getMainApiClient 确保直接访问主服务器
            const apiClient = getMainApiClient();
            const defaultInstance = await apiClient.getDefaultInstance();
            set({ defaultInstance });
            
            // 如果没有当前实例，使用默认实例
            if (!get().currentInstanceId && defaultInstance) {
              set({
                currentInstance: defaultInstance,
                currentInstanceId: defaultInstance.id,
              });
            }
          } catch (error) {
            console.error('获取默认实例失败:', error);
          }
        },

        // 切换实例
        switchInstance: async (instanceId) => {
          const instance = get().instances.find((i) => i.id === instanceId);
          if (!instance) {
            set({ error: '实例不存在' });
            return false;
          }

          // 如果已经是当前实例，无需切换
          if (get().currentInstanceId === instanceId) {
            return true;
          }

          set({ isSwitching: true, error: null });

          try {
            // 更新当前实例
            set({
              currentInstance: instance,
              currentInstanceId: instanceId,
              isSwitching: false,
            });

            // 切换实例后，清空当前会话并创建新会话
            const chatStore = useChatStore.getState();
            chatStore.clearMessages();
            chatStore.createSession();

            return true;
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : '切换实例失败';
            set({ error: errorMessage, isSwitching: false });
            return false;
          }
        },

        // 刷新实例状态
        refreshInstanceStatus: async (instanceId) => {
          try {
            // 使用 getMainApiClient 确保直接访问主服务器
            const apiClient = getMainApiClient();
            const instance = await apiClient.getInstance(instanceId);
            get().updateInstance(instanceId, instance);
          } catch (error) {
            console.error('刷新实例状态失败:', error);
          }
        },

        // 设置加载状态
        setLoading: (loading) => set({ isLoading: loading }),

        // 设置切换状态
        setSwitching: (switching) => set({ isSwitching: switching }),

        // 设置错误
        setError: (error) => set({ error }),

        // 清除错误
        clearError: () => set({ error: null }),
      }),
      {
        name: 'instance-storage',
        // 只持久化当前实例ID，实例列表从服务器获取
        partialize: (state) => ({
          currentInstanceId: state.currentInstanceId,
        }),
      }
    ),
    { name: 'instance-store' }
  )
);
