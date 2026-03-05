import React, { useState } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { ChatPage } from './pages/ChatPage';
import { SettingsPage } from './pages/SettingsPage';

export interface AppProps {
  // TODO: 定义应用props
}

export const App: React.FC<AppProps> = () => {
  const [currentView, setCurrentView] = useState<'chat' | 'settings'>('chat');

  return (
    <div className="app">
      <Header />
      <div className="app-body">
        <Sidebar currentView={currentView} onViewChange={setCurrentView} />
        <main className="app-main">
          {currentView === 'chat' ? <ChatPage /> : <SettingsPage />}
        </main>
      </div>
    </div>
  );
};
