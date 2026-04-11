import React from 'react';
import { ModelProviderConfig, CreateModelProviderRequest, UpdateModelProviderRequest } from '../../types/model-config';

interface ModelProviderFormProps {
  provider?: ModelProviderConfig;
  onSubmit: (data: CreateModelProviderRequest | UpdateModelProviderRequest) => Promise<void>;
  onCancel: () => void;
  submitting: boolean;
}

const PROVIDER_OPTIONS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'moonshot', label: 'Moonshot (Kimi)' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'other', label: 'Other' },
];

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors';
const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

export const ModelProviderForm: React.FC<ModelProviderFormProps> = ({ provider, onSubmit, onCancel, submitting }) => {
  const isEdit = !!provider;

  const [name, setName] = React.useState(provider?.name || '');
  const [providerType, setProviderType] = React.useState(provider?.provider || 'openai');
  const [baseUrl, setBaseUrl] = React.useState(provider?.baseUrl || '');
  const [apiKey, setApiKey] = React.useState('');
  const [modelId, setModelId] = React.useState(provider?.modelId || '');
  const [alias, setAlias] = React.useState(provider?.alias || '');
  const [reasoning, setReasoning] = React.useState(provider?.reasoning ?? false);
  const [contextWindow, setContextWindow] = React.useState(provider?.contextWindow || 128000);
  const [maxTokens, setMaxTokens] = React.useState(provider?.maxTokens || 8192);
  const [isDefault, setIsDefault] = React.useState(provider?.isDefault ?? false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data: CreateModelProviderRequest | UpdateModelProviderRequest = {
      name,
      provider: providerType,
      baseUrl,
      apiKey: apiKey || undefined,
      modelId,
      alias,
      reasoning,
      contextWindow,
      maxTokens,
      isDefault,
    };
    await onSubmit(data);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>
              Display Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="e.g. Kimi K2.5"
              required
            />
          </div>

          <div>
            <label className={labelClass}>
              Provider <span className="text-red-500">*</span>
            </label>
            <select
              value={providerType}
              onChange={(e) => setProviderType(e.target.value)}
              className={inputClass}
            >
              {PROVIDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelClass}>
            Base URL <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className={inputClass}
            placeholder="e.g. https://api.moonshot.cn/v1"
            required
          />
        </div>

        <div>
          <label className={labelClass}>
            API Key {isEdit ? '(leave empty to keep current)' : <span className="text-red-500">*</span>}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className={inputClass}
            placeholder={isEdit ? '••••••••' : 'sk-xxx...'}
            required={!isEdit}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>
              Model ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className={inputClass}
              placeholder="e.g. kimi-k2.5"
              required
            />
          </div>

          <div>
            <label className={labelClass}>Alias</label>
            <input
              type="text"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              className={inputClass}
              placeholder="e.g. Kimi Latest"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Context Window</label>
            <input
              type="number"
              value={contextWindow}
              onChange={(e) => setContextWindow(parseInt(e.target.value) || 128000)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Max Tokens</label>
            <input
              type="number"
              value={maxTokens}
              onChange={(e) => setMaxTokens(parseInt(e.target.value) || 8192)}
              className={inputClass}
            />
          </div>

          <div className="flex flex-col justify-end gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={reasoning}
                onChange={(e) => setReasoning(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500 cursor-pointer"
              />
              <span className="text-sm text-gray-700 dark:text-gray-300">Reasoning</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500 cursor-pointer"
              />
              <span className="text-sm text-gray-700 dark:text-gray-300">Default</span>
            </label>
          </div>
        </div>

        <div className="flex gap-3 justify-end mt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 transition-colors dark:text-gray-300 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2.5 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors shadow-theme-sm"
          >
            {submitting ? 'Saving...' : isEdit ? 'Update Provider' : 'Add Provider'}
          </button>
        </div>
      </div>
    </form>
  );
};
