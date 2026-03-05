import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { Message } from '../types/chat';

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
}

export interface ChatState {
  // 当前会话
  currentSessionId: string | null;
  currentSession: ChatSession | null;

  // 所有会话列表
  sessions: ChatSession[];

  // UI 状态
  isLoading: boolean;
  isStreaming: boolean;
  error: string | null;

  // Actions
  createSession: () => void;
  selectSession: (sessionId: string) => void;
  deleteSession: (sessionId: string) => void;
  updateCurrentSessionId: (sessionId: string) => void;

  addMessage: (message: Message) => void;
  updateMessage: (messageId: string, updates: Partial<Message>) => void;

  setLoading: (loading: boolean) => void;
  setStreaming: (streaming: boolean) => void;
  setError: (error: string | null) => void;

  clearMessages: () => void;
}

export const useChatStore = create<ChatState>()(
  devtools(
    (set, get) => ({
      // 初始状态
      currentSessionId: null,
      currentSession: null,
      sessions: [],
      isLoading: false,
      isStreaming: false,
      error: null,

      // 创建新会话
      createSession: () => {
        const newSession: ChatSession = {
          id: Date.now().toString(),
          title: '新对话',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
        };

        set((state) => ({
          sessions: [newSession, ...state.sessions],
          currentSessionId: newSession.id,
          currentSession: newSession,
        }));
      },

      // 选择会话
      selectSession: (sessionId) => {
        const session = get().sessions.find((s) => s.id === sessionId);
        if (session) {
          set({
            currentSessionId: sessionId,
            currentSession: session,
          });
        }
      },

      // 删除会话
      deleteSession: (sessionId) => {
        set((state) => {
          const sessions = state.sessions.filter((s) => s.id !== sessionId);
          const wasCurrent = state.currentSessionId === sessionId;

          return {
            sessions,
            currentSessionId: wasCurrent ? sessions[0]?.id || null : state.currentSessionId,
            currentSession: wasCurrent ? sessions[0] || null : state.currentSession,
          };
        });
      },

      // 更新当前会话 ID
      updateCurrentSessionId: (sessionId) => {
        set((state) => {
          const existingSession = state.sessions.find((s) => s.id === sessionId);
          if (existingSession) {
            return {
              currentSessionId: sessionId,
              currentSession: existingSession,
            };
          }
          // 如果会话不存在，创建新会话
          const newSession: ChatSession = {
            id: sessionId,
            title: '对话',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages: [],
          };
          return {
            currentSessionId: sessionId,
            currentSession: newSession,
            sessions: [newSession, ...state.sessions],
          };
        });
      },

      // 添加消息
      addMessage: (message) => {
        set((state) => {
          if (!state.currentSession) return state;

          const updatedSession = {
            ...state.currentSession,
            messages: [...state.currentSession.messages, message],
            updatedAt: Date.now(),
          };

          return {
            currentSession: updatedSession,
            sessions: state.sessions.map((s) =>
              s.id === state.currentSessionId ? updatedSession : s
            ),
          };
        });
      },

      // 更新消息
      updateMessage: (messageId, updates) => {
        set((state) => {
          if (!state.currentSession) return state;

          const updatedSession = {
            ...state.currentSession,
            messages: state.currentSession.messages.map((msg) =>
              msg.id === messageId ? { ...msg, ...updates } : msg
            ),
            updatedAt: Date.now(),
          };

          return {
            currentSession: updatedSession,
            sessions: state.sessions.map((s) =>
              s.id === state.currentSessionId ? updatedSession : s
            ),
          };
        });
      },

      // 设置加载状态
      setLoading: (loading) => set({ isLoading: loading }),

      // 设置流式状态
      setStreaming: (streaming) => set({ isStreaming: streaming }),

      // 设置错误
      setError: (error) => set({ error }),

      // 清空消息
      clearMessages: () => {
        set((state) => {
          if (!state.currentSession) return state;

          const updatedSession = {
            ...state.currentSession,
            messages: [],
            updatedAt: Date.now(),
          };

          return {
            currentSession: updatedSession,
            sessions: state.sessions.map((s) =>
              s.id === state.currentSessionId ? updatedSession : s
            ),
          };
        });
      },
    }),
    { name: 'chat-store' }
  )
);
