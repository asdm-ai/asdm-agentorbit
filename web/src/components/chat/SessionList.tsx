import React, { useCallback, useRef, useState, useMemo } from 'react';
import { useChatStore } from '../../stores/chatStore';
import { useInstanceStore } from '../../stores/instanceStore';
import { getChatService } from '../../services/chatService';
import { ChatIcon, PlusIcon, TrashBinIcon, CloseLineIcon } from '../../icons';
import type { ChatSession } from '../../stores/chatStore';
import type { WSClient } from '../../services/wsClient';

export interface SessionListProps {
  /** Whether the sidebar is visible */
  open: boolean;
  /** Toggle sidebar visibility */
  onToggle: () => void;
}

/**
 * Format a timestamp to a relative or short date string.
 */
function formatTime(ts: number): string {
  const now = Date.now();
  const diff = now - ts;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;

  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * Get the active WSClient from ChatService.
 */
function getActiveWsClient(): WSClient | null {
  try {
    const chatService = getChatService();
    return (chatService as any).wsClient || null;
  } catch {
    return null;
  }
}

/**
 * SessionList — Left sidebar showing sessions for the current instance.
 */
export const SessionList: React.FC<SessionListProps> = ({ open, onToggle }) => {
  const {
    sessions,
    currentSessionId,
    sessionsLoaded,
    createGatewaySession,
    selectGatewaySession,
    deleteGatewaySession,
    createSession,
    selectSession,
  } = useChatStore();

  const { currentInstance, instances } = useInstanceStore();

  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const deleteConfirmRef = useRef<string | null>(null);

  const wsClient = getActiveWsClient();
  const hasGateway = !!wsClient;
  
  // 检查是否有可用实例：有运行中的实例或当前实例
  const hasAvailableInstance = currentInstance?.status === 'running' || 
                               instances.some(i => i.status === 'running');
  
  // 是否可以开始新对话：有 Gateway 连接且有可用实例
  const canStartNewConversation = hasGateway && hasAvailableInstance;

  // Create a new session
  const handleNewSession = useCallback(async () => {
    if (hasGateway) {
      await createGatewaySession(wsClient);
    } else {
      createSession();
    }
  }, [hasGateway, wsClient, createGatewaySession, createSession]);

  // Select a session
  const handleSelectSession = useCallback(async (session: ChatSession) => {
    if (session.id === currentSessionId) return;

    // For Gateway sessions, load full message history
    if (hasGateway && session.gatewayKey) {
      setLoadingKey(session.id);
      try {
        await selectGatewaySession(session.gatewayKey, wsClient!);
      } catch (err) {
        console.error('[SessionList] Failed to load session:', err);
      } finally {
        setLoadingKey(null);
      }
    } else {
      selectSession(session.id);
    }
  }, [currentSessionId, hasGateway, wsClient, selectGatewaySession, selectSession]);

  // Delete a session
  const handleDelete = useCallback(async (session: ChatSession) => {
    // Confirm on second click
    if (deleteConfirmRef.current !== session.id) {
      deleteConfirmRef.current = session.id;
      setTimeout(() => {
        deleteConfirmRef.current = null;
      }, 3000);
      return;
    }

    deleteConfirmRef.current = null;
    setDeletingKey(session.id);

    try {
      if (hasGateway && session.gatewayKey) {
        await deleteGatewaySession(session.gatewayKey, wsClient!);
      } else {
        useChatStore.getState().deleteSession(session.id);
      }
    } catch (err) {
      console.error('[SessionList] Failed to delete session:', err);
    } finally {
      setDeletingKey(null);
    }
  }, [hasGateway, wsClient, deleteGatewaySession]);

  // Filter out heartbeat and cron sessions, then sort by updatedAt (most recent first)
  const sortedSessions = useMemo(() => {
    return sessions
      .filter((session) => {
        if (session.gatewayKey) {
          const lowerKey = session.gatewayKey.toLowerCase();
          if (lowerKey.endsWith(':heartbeat') ||
              /cron:[^:]+:run:/.test(lowerKey) ||
              lowerKey === 'agent:main:main') {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [sessions]);

  // Enhanced loading state for better user feedback
  const isLoadingState = !sessionsLoaded && hasGateway;
  const isEmptyState = sessionsLoaded && sortedSessions.length === 0;

  if (!open) {
    // Collapsed: show just a toggle button
    return (
      <div className="flex flex-col items-center py-3 px-2 bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">
        <button
          onClick={onToggle}
          className="p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          title="展开会话列表"
        >
          <ChatIcon className="w-5 h-5 text-gray-600 dark:text-gray-300" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700" style={{ width: 280, minWidth: 280 }}>
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-3 border-b border-gray-200 dark:border-gray-700">
        <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">会话列表</span>
        <div className="flex items-center gap-1">
            <button
              onClick={handleNewSession}
              disabled={!canStartNewConversation}
              className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title={canStartNewConversation ? "新建会话" : "请先选择并连接到运行中的实例"}
            >
              <PlusIcon className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>
          <button
            onClick={onToggle}
            className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            title="收起"
          >
            <CloseLineIcon className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          </button>
        </div>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto py-1">
        {isLoadingState ? (
          // Enhanced loading state with animation
          <div className="flex flex-col items-center justify-center py-8">
            <div className="relative mb-3">
              <div className="w-6 h-6 border-3 border-gray-200 dark:border-gray-600 rounded-full" />
              <div className="absolute top-0 left-0 w-6 h-6 border-3 border-transparent border-t-brand-500 rounded-full animate-spin" />
            </div>
            <span className="text-xs text-gray-400">正在加载会话列表...</span>
          </div>
        ) : isEmptyState ? (
          // Enhanced empty state
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <ChatIcon className="w-8 h-8 text-gray-300 dark:text-gray-600 mb-2" />
            <span className="text-xs text-gray-400 dark:text-gray-500">暂无会话</span>
            <button
              onClick={handleNewSession}
              disabled={!canStartNewConversation}
              className={`mt-3 text-xs ${canStartNewConversation ? 'text-brand-600 dark:text-brand-400 hover:underline transition-colors' : 'text-gray-400 dark:text-gray-500 cursor-not-allowed'}`}
              title={canStartNewConversation ? "开始新对话" : "请先选择并连接到运行中的实例"}
            >
              开始新对话
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 px-1.5">
            {sortedSessions.map((session) => {
              const isActive = session.id === currentSessionId;
              const isLoading = loadingKey === session.id;
              const isDeleting = deletingKey === session.id;
              const isConfirmDelete = deleteConfirmRef.current === session.id;

              return (
                <div
                  key={session.id}
                  className={`
                    group relative flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer
                    transition-colors select-none
                    ${isActive
                      ? 'bg-brand-50 dark:bg-brand-900/30 border border-brand-200 dark:border-brand-700'
                      : 'hover:bg-gray-100 dark:hover:bg-gray-800 border border-transparent'}
                    ${isLoading ? 'opacity-60' : ''}
                    ${isDeleting ? 'opacity-40 pointer-events-none' : ''}
                  `}
                  onClick={() => handleSelectSession(session)}
                >
                  {/* Chat icon */}
                  <ChatIcon className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand-500' : 'text-gray-400 dark:text-gray-500'}`} />

                  {/* Title and time */}
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm truncate ${isActive ? 'text-brand-700 dark:text-brand-200 font-medium' : 'text-gray-700 dark:text-gray-200'}`}>
                      {session.title}
                    </div>
                    <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                      {session.messages.length > 0 && `${session.messages.length} 条消息 · `}
                      {formatTime(session.updatedAt)}
                    </div>
                  </div>

                  {/* Loading indicator */}
                  {isLoading && (
                    <div className="shrink-0 flex items-center justify-center">
                      <div className="relative w-4 h-4">
                        <div className="w-4 h-4 border-2 border-gray-200 dark:border-gray-600 rounded-full" />
                        <div className="absolute top-0 left-0 w-4 h-4 border-2 border-transparent border-t-brand-500 rounded-full animate-spin" />
                      </div>
                    </div>
                  )}

                  {/* Delete button */}
                  {!isLoading && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(session);
                      }}
                      className={`
                        shrink-0 p-1 rounded transition-colors
                        ${isConfirmDelete
                          ? 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400'
                          : 'opacity-0 group-hover:opacity-100 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-red-500'
                        }
                      `}
                      title={isConfirmDelete ? '再次点击确认删除' : '删除会话'}
                    >
                      <TrashBinIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
