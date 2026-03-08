import React, { useState, useEffect } from 'react';
import { BoltIcon, ChevronDownIcon, CheckLineIcon, RefreshIcon } from '../../icons';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

export interface Model {
  id: string;
  name: string;
  description?: string;
}

interface ModelSelectorProps {
  selectedModel: string;
  onModelChange: (model: string) => void;
  disabled?: boolean;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  selectedModel,
  onModelChange,
  disabled = false,
}) => {
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchModels();
  }, []);

  const fetchModels = async () => {
    try {
      const response = await fetch(`${BASE_URL}/api/config/models`);
      const result = await response.json();
      if (result.success && result.data?.models) {
        setModels(result.data.models);
      }
    } catch (error) {
      console.error('Failed to fetch models:', error);
    } finally {
      setLoading(false);
    }
  };

  const selectedModelData = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    name: selectedModel,
  };

  const filteredModels = models.filter((model) =>
    model.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    model.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="model-selector">
      <button
        onClick={() => setIsOpen(!isOpen)}
        disabled={disabled}
        className={`flex items-center justify-between w-full px-4 py-2.5 text-left border transition-colors ${
          disabled
            ? 'bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-400 cursor-not-allowed'
            : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 hover:border-brand-400 dark:hover:border-brand-500 focus:border-brand-500 focus:ring-1 focus:ring-brand-500'
        }`}
      >
        <div className="flex items-center gap-2">
          <BoltIcon className="h-5 w-5 text-brand-500" />
          <div>
            <div className="font-medium text-gray-900 dark:text-white">{selectedModelData.name}</div>
            {selectedModelData.description && (
              <div className="text-xs text-gray-500 dark:text-gray-400">{selectedModelData.description}</div>
            )}
          </div>
        </div>
        <ChevronDownIcon className={`h-4 w-4 text-gray-500 dark:text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="mt-2 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg overflow-hidden">
          {/* 搜索框 */}
          <div className="p-2 border-b border-gray-200 dark:border-gray-700">
            <input
              type="text"
              placeholder="搜索模型..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* 模型列表 */}
          <div className="max-h-64 overflow-y-auto">
            {loading ? (
              <div className="p-4 text-center text-gray-500 dark:text-gray-400">
                <div className="animate-spin inline-block h-5 w-5 border-2 border-gray-300 dark:border-gray-600 border-t-brand-500" />
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="p-4 text-center text-gray-500 dark:text-gray-400">未找到匹配的模型</div>
            ) : (
              filteredModels.map((model) => (
                <button
                  key={model.id}
                  onClick={() => {
                    onModelChange(model.id);
                    setIsOpen(false);
                  }}
                  className={`w-full px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors ${
                    selectedModel === model.id ? 'bg-brand-50 dark:bg-brand-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className={`flex-shrink-0 ${selectedModel === model.id ? 'text-brand-500' : 'text-transparent'}`}>
                      <CheckLineIcon className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className="font-medium text-gray-900 dark:text-white">{model.name}</div>
                      {model.description && (
                        <div className="text-xs text-gray-500 dark:text-gray-400">{model.description}</div>
                      )}
                    </div>
                    <div className="text-xs text-gray-400 dark:text-gray-500">{model.id}</div>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* 底部刷新按钮 */}
          <div className="p-2 border-t border-gray-200 dark:border-gray-700">
            <button
              onClick={(e) => {
                e.stopPropagation();
                fetchModels();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-sm text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors"
            >
              <RefreshIcon className="w-4 h-4" />
              刷新模型列表
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
