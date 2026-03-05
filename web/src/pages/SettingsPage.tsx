import React, { useState } from 'react';
import { useSettingsStore } from '../stores/settingsStore';

export interface SettingsPageProps {}

export const SettingsPage: React.FC<SettingsPageProps> = () => {
  const {
    apiBaseUrl,
    gatewayUrl,
    gatewayToken,
    theme,
    language,
    fontSize,
    defaultModel,
    temperature,
    maxTokens,
    enableStreaming,
    enableToolCalls,
    enableMemory,
    setApiBaseUrl,
    setGatewayUrl,
    setGatewayToken,
    setTheme,
    setLanguage,
    setFontSize,
    setDefaultModel,
    setTemperature,
    setMaxTokens,
    setEnableStreaming,
    setEnableToolCalls,
    setEnableMemory,
    reset,
  } = useSettingsStore();

  const [hasChanges, setHasChanges] = useState(false);

  const handleReset = () => {
    if (confirm('确定要重置所有设置为默认值吗？')) {
      reset();
      setHasChanges(false);
    }
  };

  return (
    <div className="settings-page" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '0.5rem' }}>
          配置管理
        </h1>
        <p style={{ color: '#6b7280' }}>管理应用的各项配置参数</p>
      </div>

      {/* API 配置 */}
      <section style={{ marginBottom: '2rem' }}>
        <h2
          style={{
            fontSize: '1.125rem',
            fontWeight: 600,
            marginBottom: '1rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #e5e7eb',
          }}
        >
          API 配置
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              API 基础 URL
            </label>
            <input
              type="text"
              value={apiBaseUrl}
              onChange={(e) => {
                setApiBaseUrl(e.target.value);
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
              }}
              placeholder="http://localhost:3000"
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              Gateway URL
            </label>
            <input
              type="text"
              value={gatewayUrl}
              onChange={(e) => {
                setGatewayUrl(e.target.value);
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
              }}
              placeholder="ws://localhost:18789"
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              Gateway Token
            </label>
            <input
              type="password"
              value={gatewayToken}
              onChange={(e) => {
                setGatewayToken(e.target.value);
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
              }}
              placeholder="••••••••"
            />
          </div>
        </div>
      </section>

      {/* UI 配置 */}
      <section style={{ marginBottom: '2rem' }}>
        <h2
          style={{
            fontSize: '1.125rem',
            fontWeight: 600,
            marginBottom: '1rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #e5e7eb',
          }}
        >
          UI 配置
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              主题
            </label>
            <select
              value={theme}
              onChange={(e) => {
                setTheme(e.target.value as 'light' | 'dark' | 'auto');
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="light">浅色</option>
              <option value="dark">深色</option>
              <option value="auto">自动</option>
            </select>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              语言
            </label>
            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="zh-CN">简体中文</option>
              <option value="en-US">English</option>
            </select>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              字体大小
            </label>
            <select
              value={fontSize}
              onChange={(e) => {
                setFontSize(e.target.value as 'small' | 'medium' | 'large');
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="small">小</option>
              <option value="medium">中</option>
              <option value="large">大</option>
            </select>
          </div>
        </div>
      </section>

      {/* 模型配置 */}
      <section style={{ marginBottom: '2rem' }}>
        <h2
          style={{
            fontSize: '1.125rem',
            fontWeight: 600,
            marginBottom: '1rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #e5e7eb',
          }}
        >
          模型配置
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              默认模型
            </label>
            <input
              type="text"
              value={defaultModel}
              onChange={(e) => {
                setDefaultModel(e.target.value);
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
              }}
              placeholder="default"
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              温度
              <span style={{ marginLeft: '0.5rem', color: '#6b7280', fontWeight: 400 }}>
                ({temperature.toFixed(2)})
              </span>
            </label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={temperature}
              onChange={(e) => {
                setTemperature(parseFloat(e.target.value));
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                cursor: 'pointer',
              }}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.75rem',
                color: '#6b7280',
                marginTop: '0.25rem',
              }}
            >
              <span>保守 (0.0)</span>
              <span>平衡 (1.0)</span>
              <span>创意 (2.0)</span>
            </div>
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.875rem',
                fontWeight: 500,
                marginBottom: '0.25rem',
                color: '#374151',
              }}
            >
              最大 Token 数
            </label>
            <input
              type="number"
              min="128"
              max="8192"
              step="128"
              value={maxTokens}
              onChange={(e) => {
                setMaxTokens(parseInt(e.target.value) || 2048);
                setHasChanges(true);
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '0.875rem',
              }}
            />
          </div>
        </div>
      </section>

      {/* 功能开关 */}
      <section style={{ marginBottom: '2rem' }}>
        <h2
          style={{
            fontSize: '1.125rem',
            fontWeight: 600,
            marginBottom: '1rem',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid #e5e7eb',
          }}
        >
          功能开关
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={enableStreaming}
              onChange={(e) => {
                setEnableStreaming(e.target.checked);
                setHasChanges(true);
              }}
              style={{ marginRight: '0.75rem', cursor: 'pointer', width: '16px', height: '16px' }}
            />
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
                启用流式响应
              </div>
              <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.25rem' }}>
                以流式方式逐字显示 AI 回复内容
              </div>
            </div>
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={enableToolCalls}
              onChange={(e) => {
                setEnableToolCalls(e.target.checked);
                setHasChanges(true);
              }}
              style={{ marginRight: '0.75rem', cursor: 'pointer', width: '16px', height: '16px' }}
            />
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
                启用工具调用
              </div>
              <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.25rem' }}>
                允许 AI 调用外部工具和 API
              </div>
            </div>
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={enableMemory}
              onChange={(e) => {
                setEnableMemory(e.target.checked);
                setHasChanges(true);
              }}
              style={{ marginRight: '0.75rem', cursor: 'pointer', width: '16px', height: '16px' }}
            />
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 500, color: '#374151' }}>
                启用记忆功能
              </div>
              <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '0.25rem' }}>
                保存对话历史以提供上下文
              </div>
            </div>
          </label>
        </div>
      </section>

      {/* 操作按钮 */}
      <section
        style={{
          padding: '1.5rem',
          backgroundColor: '#f9fafb',
          borderRadius: '8px',
          border: '1px solid #e5e7eb',
        }}
      >
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={handleReset}
            style={{
              padding: '0.5rem 1rem',
              fontSize: '0.875rem',
              fontWeight: 500,
              color: '#dc2626',
              backgroundColor: 'transparent',
              border: '1px solid #dc2626',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            重置默认
          </button>
          <button
            type="button"
            disabled={!hasChanges}
            onClick={() => {
              alert('配置已保存到本地存储');
              setHasChanges(false);
            }}
            style={{
              padding: '0.5rem 1rem',
              fontSize: '0.875rem',
              fontWeight: 500,
              color: '#ffffff',
              backgroundColor: hasChanges ? '#2563eb' : '#9ca3af',
              border: 'none',
              borderRadius: '4px',
              cursor: hasChanges ? 'pointer' : 'not-allowed',
            }}
          >
            保存配置
          </button>
        </div>
        {hasChanges && (
          <div style={{ marginTop: '0.75rem', fontSize: '0.875rem', color: '#d97706' }}>
            ⚠️ 有未保存的更改
          </div>
        )}
      </section>
    </div>
  );
};
