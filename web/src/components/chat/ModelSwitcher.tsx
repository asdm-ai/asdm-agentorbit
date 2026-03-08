import React, { useState, useEffect } from 'react';
import { useSettingsStore } from '../../stores/settingsStore';
import { ChevronDownIcon } from '../../icons';

// Get base URL for subpath deployment support
const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

export interface Model {
  id: string;
  name: string;
  description?: string;
}

export const ModelSwitcher: React.FC = () => {
  const { defaultModel, setDefaultModel } = useSettingsStore();
  const [models, setModels] = useState<Model[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    fetchModels();
  }, []);

  const fetchModels = async () => {
    setLoading(true);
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

  const selectedModelData = models.find((m) => m.id === defaultModel);

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-2 bg-gray-100 dark:bg-gray-800 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
      >
        <span>模型</span>
        <span className="capitalize">{selectedModelData?.name || defaultModel || '未选择'}</span>
        <ChevronDownIcon
          className={`size-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 top-full z-50 mt-1 w-40 border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
            {loading ? (
              <div className="flex items-center justify-center py-4">
                <div className="h-4 w-4 border-2 border-brand-200 border-t-brand-600 animate-spin"></div>
              </div>
            ) : models.length === 0 ? (
              <div className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400 text-center">
                暂无可用模型
              </div>
            ) : (
              models.map((model) => (
                <button
                  key={model.id}
                  onClick={() => {
                    setDefaultModel(model.id);
                    setIsOpen(false);
                  }}
                  className={`w-full px-4 py-2 text-left text-sm capitalize hover:bg-gray-50 dark:hover:bg-gray-700 ${
                    defaultModel === model.id
                      ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400'
                      : 'text-gray-700 dark:text-gray-300'
                  }`}
                >
                  {model.name}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
};
