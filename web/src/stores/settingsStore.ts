import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

export interface SettingsState {
  // API 配置
  apiBaseUrl: string;
  gatewayUrl: string;
  gatewayToken: string;

  // 连接模式
  connectionMode: 'http' | 'ws';

  // UI 配置
  theme: 'light' | 'dark' | 'auto';
  language: string;
  fontSize: 'small' | 'medium' | 'large';

  // 模型配置
  defaultModel: string;
  temperature: number;
  maxTokens: number;

  // 功能开关
  enableStreaming: boolean;
  enableToolCalls: boolean;
  enableMemory: boolean;

  // Actions
  setApiBaseUrl: (url: string) => void;
  setGatewayUrl: (url: string) => void;
  setGatewayToken: (token: string) => void;
  setConnectionMode: (mode: 'http' | 'ws') => void;

  setTheme: (theme: 'light' | 'dark' | 'auto') => void;
  setLanguage: (language: string) => void;
  setFontSize: (size: 'small' | 'medium' | 'large') => void;

  setDefaultModel: (model: string) => void;
  setTemperature: (temperature: number) => void;
  setMaxTokens: (maxTokens: number) => void;

  setEnableStreaming: (enabled: boolean) => void;
  setEnableToolCalls: (enabled: boolean) => void;
  setEnableMemory: (enabled: boolean) => void;

  reset: () => void;
}

const initialState = {
  // API 配置 - 生产环境使用空字符串，通过 nginx 代理
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '',
  gatewayUrl: import.meta.env.VITE_GATEWAY_URL || '',
  gatewayToken: '',

  // 连接模式
  connectionMode: 'ws' as 'http' | 'ws',

  // UI 配置
  theme: 'light' as const,
  language: 'zh-CN',
  fontSize: 'medium' as const,

  // 模型配置
  defaultModel: 'openai:gpt-4o',
  temperature: 0.7,
  maxTokens: 2048,

  // 功能开关
  enableStreaming: true,
  enableToolCalls: true,
  enableMemory: true,
};

export const useSettingsStore = create<SettingsState>()(
  devtools(
    persist(
      (set) => ({
        ...initialState,

        // API 配置 Actions
        setApiBaseUrl: (url) => set({ apiBaseUrl: url }),
        setGatewayUrl: (url) => set({ gatewayUrl: url }),
        setGatewayToken: (token) => set({ gatewayToken: token }),
        setConnectionMode: (mode) => set({ connectionMode: mode }),

        // UI 配置 Actions
        setTheme: (theme) => set({ theme }),
        setLanguage: (language) => set({ language }),
        setFontSize: (size) => set({ fontSize: size }),

        // 模型配置 Actions
        setDefaultModel: (model) => set({ defaultModel: model }),
        setTemperature: (temperature) => set({ temperature }),
        setMaxTokens: (maxTokens) => set({ maxTokens }),

        // 功能开关 Actions
        setEnableStreaming: (enabled) => set({ enableStreaming: enabled }),
        setEnableToolCalls: (enabled) => set({ enableToolCalls: enabled }),
        setEnableMemory: (enabled) => set({ enableMemory: enabled }),

        // 重置
        reset: () => set(initialState),
      }),
      {
        name: 'settings-storage',
        partialize: (state) => ({
          apiBaseUrl: state.apiBaseUrl,
          gatewayUrl: state.gatewayUrl,
          connectionMode: state.connectionMode,
          theme: state.theme,
          language: state.language,
          fontSize: state.fontSize,
          defaultModel: state.defaultModel,
          temperature: state.temperature,
          maxTokens: state.maxTokens,
          enableStreaming: state.enableStreaming,
          enableToolCalls: state.enableToolCalls,
          enableMemory: state.enableMemory,
        }),
      }
    ),
    { name: 'settings-store' }
  )
);
