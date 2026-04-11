import React, { useEffect, useState, useCallback } from 'react';
import { getMainApiClient } from '../../services/apiClient';
import { ModelProviderConfig, AgentGlobalConfig, CreateModelProviderRequest, UpdateModelProviderRequest } from '../../types/model-config';
import { ModelProviderForm } from './ModelProviderForm';
import { PlusIcon, PencilIcon, TrashBinIcon, LoaderIcon, ModelIcon, LightningIcon } from '../../icons';
import { ConfirmDialog } from '../instance/ConfirmDialog';

export const ModelConfigTab: React.FC = () => {
  const [providers, setProviders] = useState<ModelProviderConfig[]>([]);
  const [agentConfig, setAgentConfig] = useState<AgentGlobalConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showProviderForm, setShowProviderForm] = useState(false);
  const [editingProvider, setEditingProvider] = useState<ModelProviderConfig | undefined>();
  const [submittingProvider, setSubmittingProvider] = useState(false);

  const [editingAgentConfig, setEditingAgentConfig] = useState(false);
  const [maxConcurrent, setMaxConcurrent] = useState(4);
  const [searchProvider, setSearchProvider] = useState('');
  const [searchApiKey, setSearchApiKey] = useState('');
  const [savingAgentConfig, setSavingAgentConfig] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const api = getMainApiClient();
      const [providerList, config] = await Promise.all([
        api.getModelProviders(),
        api.getAgentConfig(),
      ]);
      setProviders(providerList);
      setAgentConfig(config);
      setMaxConcurrent(config.maxConcurrent);
      setSearchProvider(config.searchProvider);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load model configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleProviderSubmit = async (data: CreateModelProviderRequest | UpdateModelProviderRequest) => {
    setSubmittingProvider(true);
    try {
      const api = getMainApiClient();
      if (editingProvider) {
        await api.updateModelProvider(editingProvider.id, data);
      } else {
        await api.createModelProvider(data as CreateModelProviderRequest);
      }
      setShowProviderForm(false);
      setEditingProvider(undefined);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to save provider: ${err.message}`);
    } finally {
      setSubmittingProvider(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const api = getMainApiClient();
      await api.setDefaultModelProvider(id);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to set default: ${err.message}`);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      const api = getMainApiClient();
      await api.deleteModelProvider(deleteConfirm.id);
      setDeleteConfirm(null);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to delete provider: ${err.message}`);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveAgentConfig = async () => {
    setSavingAgentConfig(true);
    try {
      const api = getMainApiClient();
      const updates: Partial<AgentGlobalConfig> = {
        maxConcurrent,
        searchProvider,
      };
      if (searchApiKey) {
        updates.searchApiKey = searchApiKey;
      }
      await api.updateAgentConfig(updates);
      setEditingAgentConfig(false);
      setSearchApiKey('');
      await fetchData();
    } catch (err: any) {
      alert(`Failed to save agent config: ${err.message}`);
    } finally {
      setSavingAgentConfig(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-gray-400 dark:text-gray-500">
        <LoaderIcon className="w-5 h-5 animate-spin mr-2" />
        Loading...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-error-600 dark:text-error-400 bg-error-50 dark:bg-error-500/10">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Model Providers Section */}
      <section>
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            Model Providers
          </h3>
          {!showProviderForm && (
            <button
              onClick={() => { setEditingProvider(undefined); setShowProviderForm(true); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-500 hover:bg-brand-600 transition-colors"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              Add Provider
            </button>
          )}
        </div>

        {showProviderForm && (
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 mb-4">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
              {editingProvider ? 'Edit Provider' : 'Add New Provider'}
            </h4>
            <ModelProviderForm
              provider={editingProvider}
              onSubmit={handleProviderSubmit}
              onCancel={() => { setShowProviderForm(false); setEditingProvider(undefined); }}
              submitting={submittingProvider}
            />
          </div>
        )}

        {providers.length === 0 ? (
          <div className="py-8 text-center text-gray-400 dark:text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
            No model providers configured. Click &quot;+ Add Provider&quot; to add one.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {providers.map((provider) => (
              <div
                key={provider.id}
                className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-3">
                      <ModelIcon className="w-4 h-4 text-brand-500" />
                      <span className="text-base font-semibold text-gray-900 dark:text-white">{provider.name}</span>
                      {provider.isDefault && (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                          Default
                        </span>
                      )}
                      {provider.reasoning && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-warning-50 text-warning-600 dark:bg-warning-500/10 dark:text-warning-400">
                          <LightningIcon className="w-3 h-3" />
                          Reasoning
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 text-sm text-gray-500 dark:text-gray-400">
                      <div>
                        <span className="text-gray-500 dark:text-gray-400">Provider:</span>{' '}
                        <span className="text-gray-700 dark:text-gray-300">{provider.provider}</span>
                        {' | '}
                        <span className="text-gray-500 dark:text-gray-400">Model:</span>{' '}
                        <span className="font-mono text-gray-700 dark:text-gray-300">{provider.modelId}</span>
                      </div>
                      <div>
                        <span className="text-gray-500 dark:text-gray-400">Base URL:</span>{' '}
                        <span className="font-mono text-gray-700 dark:text-gray-300">{provider.baseUrl}</span>
                      </div>
                      <div>
                        <span className="text-gray-500 dark:text-gray-400">API Key:</span>{' '}
                        <span className="font-mono text-gray-700 dark:text-gray-300">{provider.apiKey}</span>
                      </div>
                      <div>
                        Context: {provider.contextWindow.toLocaleString()} tokens | Max Output: {provider.maxTokens.toLocaleString()} tokens
                        {provider.alias && <span> | Alias: {provider.alias}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 ml-4">
                    {!provider.isDefault && (
                      <button
                        onClick={() => handleSetDefault(provider.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors dark:text-brand-400 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      onClick={() => { setEditingProvider(provider); setShowProviderForm(true); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning-700 bg-warning-50 hover:bg-warning-100 transition-colors dark:text-warning-400 dark:bg-warning-500/10 dark:hover:bg-warning-500/20"
                    >
                      <PencilIcon className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      onClick={() => setDeleteConfirm({ id: provider.id, name: provider.name })}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-error-700 bg-error-50 hover:bg-error-100 transition-colors dark:text-error-400 dark:bg-error-500/10 dark:hover:bg-error-500/20"
                    >
                      <TrashBinIcon className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Agent Global Config Section */}
      <section>
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            Agent Global Configuration
          </h3>
          {!editingAgentConfig && (
            <button
              onClick={() => setEditingAgentConfig(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors dark:text-brand-400 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
            >
              <PencilIcon className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
        </div>

        {agentConfig && (
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5">
            {editingAgentConfig ? (
              <div className="flex flex-col gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Max Concurrent Agents
                  </label>
                  <input
                    type="number"
                    value={maxConcurrent}
                    onChange={(e) => setMaxConcurrent(parseInt(e.target.value) || 4)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
                    min={1}
                    max={16}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Search Provider
                  </label>
                  <input
                    type="text"
                    value={searchProvider}
                    onChange={(e) => setSearchProvider(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
                    placeholder="e.g. brave, google"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Search API Key
                  </label>
                  <input
                    type="password"
                    value={searchApiKey}
                    onChange={(e) => setSearchApiKey(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
                    placeholder="Leave empty to keep current key"
                  />
                </div>
                <div className="flex items-center gap-3 justify-end">
                  <button
                    onClick={() => { setEditingAgentConfig(false); setSearchApiKey(''); }}
                    className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 transition-colors dark:text-gray-300 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-gray-600"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveAgentConfig}
                    disabled={savingAgentConfig}
                    className="px-4 py-2.5 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors shadow-theme-sm"
                  >
                    {savingAgentConfig ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 dark:text-gray-400">Max Concurrent:</span>
                  <span className="text-gray-900 dark:text-white">{agentConfig.maxConcurrent}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 dark:text-gray-400">Search Provider:</span>
                  <span className="text-gray-900 dark:text-white">{agentConfig.searchProvider || <span className="text-gray-400">Not configured</span>}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 dark:text-gray-400">Search API Key:</span>
                  <span>{agentConfig.searchApiKey ? <span className="text-success-600 dark:text-success-400">***configured***</span> : <span className="text-gray-400">Not configured</span>}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Delete Confirmation Dialog - using shared ConfirmDialog */}
      <ConfirmDialog
        open={!!deleteConfirm}
        title="Confirm Delete"
        message={`Are you sure you want to delete model provider "${deleteConfirm?.name}"? This action cannot be undone.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        cancelLabel="Cancel"
        variant="danger"
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
