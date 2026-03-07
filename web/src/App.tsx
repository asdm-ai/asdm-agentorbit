import React, { useState } from 'react';
import { Header } from './components/layout/Header';
import { ChatPage } from './pages/ChatPage';
import { SettingsPage } from './pages/SettingsPage';

export interface AppProps {
  // TODO: 定义应用props
}

export const App: React.FC<AppProps> = () => {
  const [currentView, setCurrentView] = useState<'chat' | 'settings'>('chat');

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-900">
      <Header currentView={currentView} onViewChange={setCurrentView} />
      <main className="flex-1 overflow-hidden">
        {currentView === 'chat' ? <ChatPage /> : <SettingsPage />}
      </main>
    </div>
  );
};
