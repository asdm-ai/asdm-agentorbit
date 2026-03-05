import React from 'react';

export interface SidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = () => {
  return (
    <aside className="sidebar">
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <a
          href="#"
          style={{
            textDecoration: 'none',
            color: '#1f2937',
            padding: '0.5rem',
            borderRadius: '4px',
            backgroundColor: '#e5e7eb',
          }}
        >
          对话
        </a>
        <a
          href="#"
          style={{
            textDecoration: 'none',
            color: '#4b5563',
            padding: '0.5rem',
            borderRadius: '4px',
          }}
        >
          设置
        </a>
      </nav>
    </aside>
  );
};
