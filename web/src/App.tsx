import React from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { ChatPage } from './pages/ChatPage';

export interface AppProps {
  // TODO: 定义应用props
}

export const App: React.FC<AppProps> = () => {
  return (
    <div className="app">
      <Header />
      <div className="app-body">
        <Sidebar />
        <main className="app-main">
          <ChatPage />
        </main>
      </div>
    </div>
  );
};
