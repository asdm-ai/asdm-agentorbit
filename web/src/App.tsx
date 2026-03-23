import React, { useMemo, useState } from 'react';
import { Header } from './components/layout/Header';
import { ChatPage } from './pages/ChatPage';
import { InstanceManagerPage } from './pages/InstanceManagerPage';
import { SettingsPage } from './pages/SettingsPage';

export interface AppProps {
  // TODO: 定义应用props
}

export const App: React.FC<AppProps> = () => {
  const [currentView, setCurrentView] = useState<'chat' | 'instances' | 'settings'>('chat');

  // 检查是否为嵌入模式
  const isEmbeddingMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const embedding = params.get('embedding');
    return embedding === 'true' || embedding === '1';
  }, []);

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-900">
      {!isEmbeddingMode && <Header currentView={currentView} onViewChange={setCurrentView} />}
      <main className="flex-1 overflow-hidden">
        {currentView === 'chat' && <ChatPage />}
        {currentView === 'instances' && <InstanceManagerPage />}
        {currentView === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
};
