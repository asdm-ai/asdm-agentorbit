import React, { useState } from 'react';

export interface SidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
  currentView?: 'chat' | 'settings';
  onViewChange?: (view: 'chat' | 'settings') => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentView = 'chat', onViewChange }) => {
  return (
    <aside className="sidebar">
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <button
          onClick={() => onViewChange?.('chat')}
          style={{
            textDecoration: 'none',
            color: currentView === 'chat' ? '#1f2937' : '#4b5563',
            padding: '0.5rem',
            borderRadius: '4px',
            backgroundColor: currentView === 'chat' ? '#e5e7eb' : 'transparent',
            border: 'none',
            textAlign: 'left',
            cursor: 'pointer',
            fontSize: '0.875rem',
            fontWeight: currentView === 'chat' ? 500 : 400,
            transition: 'all 0.2s',
          }}
        >
          对话
        </button>
        <button
          onClick={() => onViewChange?.('settings')}
          style={{
            textDecoration: 'none',
            color: currentView === 'settings' ? '#1f2937' : '#4b5563',
            padding: '0.5rem',
            borderRadius: '4px',
            backgroundColor: currentView === 'settings' ? '#e5e7eb' : 'transparent',
            border: 'none',
            textAlign: 'left',
            cursor: 'pointer',
            fontSize: '0.875rem',
            fontWeight: currentView === 'settings' ? 500 : 400,
            transition: 'all 0.2s',
          }}
        >
          设置
        </button>
      </nav>
    </aside>
  );
};
