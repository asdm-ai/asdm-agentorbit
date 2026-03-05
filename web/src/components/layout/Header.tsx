import React from 'react';

export interface HeaderProps {
  title?: string;
  onMenuClick?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ title = 'ASDM OpenClaw Channel' }) => {
  return (
    <header className="header">
      <h1 style={{ fontSize: '1.25rem', fontWeight: 600 }}>{title}</h1>
    </header>
  );
};
