import React, { useEffect, useState } from 'react';
import type { DeploymentType } from '../../types/instance';
import type { K8sClusterConfig, ImageConfig } from '../../types/infrastructure';
import type { ModelProviderConfig } from '../../types/model-config';
import { CloseIcon } from '../../icons';
import { getMainApiClient } from '../../services/apiClient';

// Random name generator - adjective + noun combination
const ADJECTIVES = [
  'happy', 'swift', 'bright', 'calm', 'brave', 'wise', 'kind', 'bold',
  'clever', 'gentle', 'fierce', 'loyal', 'noble', 'proud', 'quiet', 'rapid',
  'silly', 'tough', 'vivid', 'witty', 'eager', 'fancy', 'jolly', 'lively',
  'merry', 'nice', 'polite', 'sunny', 'tiny', 'young', 'ancient', 'cosmic',
  'cyber', 'digital', 'electric', 'fusion', 'global', 'hyper', 'infinite',
  'lunar', 'magic', 'neural', 'optical', 'quantum', 'solar', 'tech', 'ultra',
];

const NOUNS = [
  'eagle', 'tiger', 'falcon', 'wolf', 'bear', 'lynx', 'shark', 'hawk',
  'dragon', 'phoenix', 'griffin', 'unicorn', 'octopus', 'penguin', 'dolphin',
  'cheetah', 'panther', 'cobra', 'raven', 'fox', 'jackal', 'moose', 'elk',
  'bison', 'koala', 'panda', 'sloth', 'lemur', 'zebra', 'llama', 'alpaca',
  'nebula', 'comet', 'galaxy', 'quasar', 'pulsar', 'meteor', 'atom', 'photon',
  'proton', 'neutron', 'electron', 'matrix', 'vector', 'tensor', 'cipher',
  'pixel', 'vertex', 'nexus', 'cortex', 'synapse', 'neuron', 'node', 'hub',
];

const generateRandomName = (): string => {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 900) + 100; // 100-999
  return `${adj}-${noun}-${num}`;
};

export interface CreateInstanceDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; type: DeploymentType; cpu?: string; memory?: string; imageConfigId?: string; image?: string; infrastructureId?: string }) => Promise<void> | void;
  isSubmitting: boolean;
}

export const CreateInstanceDialog: React.FC<CreateInstanceDialogProps> = ({
  open,
  onClose,
  onSubmit,
  isSubmitting: externalIsSubmitting,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<DeploymentType>('docker');
  const [cpu, setCpu] = useState('2');
  const [memory, setMemory] = useState('4Gi');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [localIsSubmitting, setLocalIsSubmitting] = useState(false);
  const [k8sClusters, setK8sClusters] = useState<K8sClusterConfig[]>([]);
  const [selectedClusterId, setSelectedClusterId] = useState<string>('');
  const [imageConfigs, setImageConfigs] = useState<ImageConfig[]>([]);
  const [selectedImageConfigId, setSelectedImageConfigId] = useState<string>('');
  const [modelProviders, setModelProviders] = useState<ModelProviderConfig[]>([]);
  const [configLoading, setConfigLoading] = useState(false);

  // Fetch K8s clusters and image configs when dialog opens
  useEffect(() => {
    if (open) {
      setName(generateRandomName());
      setLocalIsSubmitting(false);
      setConfigLoading(true);
      const api = getMainApiClient();

      Promise.all([
        api.getK8sClusters().catch((err) => {
          console.error('[CreateInstanceDialog] Failed to fetch K8s clusters:', err);
          return [] as K8sClusterConfig[];
        }),
        api.getImageConfigs().catch((err) => {
          console.error('[CreateInstanceDialog] Failed to fetch image configs:', err);
          return [] as ImageConfig[];
        }),
        api.getModelProviders().catch((err) => {
          console.error('[CreateInstanceDialog] Failed to fetch model providers:', err);
          return [] as ModelProviderConfig[];
        }),
      ])
        .then(([clusters, images, models]) => {
          setK8sClusters(clusters);
          setImageConfigs(images);
          setModelProviders(models);

          // Auto-select default K8s cluster
          const defaultCluster = clusters.find(c => c.isDefault) || clusters[0];
          if (defaultCluster) {
            setSelectedClusterId(defaultCluster.id);
          }

          // Auto-select default image config and fill defaults
          const defaultImage = images.find(img => img.isDefault) || images[0];
          if (defaultImage) {
            setSelectedImageConfigId(defaultImage.id);
            setCpu(defaultImage.defaultCpu);
            setMemory(defaultImage.defaultMemory);
          }
        })
        .finally(() => setConfigLoading(false));
    }
  }, [open]);

  // Reset type to docker if no K8s clusters available
  useEffect(() => {
    if (type === 'kubernetes' && k8sClusters.length === 0 && !configLoading) {
      setType('docker');
    }
  }, [type, k8sClusters.length, configLoading]);

  // When image config selection changes, update CPU/memory defaults
  const handleImageConfigChange = (imageConfigId: string) => {
    setSelectedImageConfigId(imageConfigId);
    const selected = imageConfigs.find(img => img.id === imageConfigId);
    if (selected) {
      setCpu(selected.defaultCpu);
      setMemory(selected.defaultMemory);
    }
  };

  if (!open) return null;

  const isSubmitting = localIsSubmitting || externalIsSubmitting;
  const hasK8sClusters = k8sClusters.length > 0;
  const hasModelProvider = modelProviders.length > 0;
  const selectedImageConfig = imageConfigs.find(img => img.id === selectedImageConfigId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('[CreateInstanceDialog] handleSubmit called, name:', name, 'isSubmitting:', isSubmitting);
    if (!name.trim() || isSubmitting) return;
    setLocalIsSubmitting(true);
    try {
      const submitData: { name: string; type: DeploymentType; cpu?: string; memory?: string; imageConfigId?: string; image?: string; infrastructureId?: string } = {
        name: name.trim(),
        type,
        cpu: cpu || '2',
        memory: memory || '4Gi',
        imageConfigId: selectedImageConfig?.id,
        infrastructureId: type === 'kubernetes' ? selectedClusterId : undefined,
      };
      console.log('[CreateInstanceDialog] calling onSubmit with:', submitData);
      await onSubmit(submitData);
      console.log('[CreateInstanceDialog] onSubmit completed');
      // Reset form (name will be auto-generated when dialog opens next time)
      setName('');
      setType('docker');
      setCpu('2');
      setMemory('4Gi');
      setShowAdvanced(false);
    } catch (err) {
      console.error('[CreateInstanceDialog] onSubmit error:', err);
    } finally {
      setLocalIsSubmitting(false);
    }
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <div className="fixed inset-0 z-999999 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      />

      {/* Dialog */}
      <div className="relative w-full max-w-md mx-4 bg-white shadow-theme-xl dark:bg-gray-800">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            创建新实例
          </h2>
          <button
            onClick={handleClose}
            className="flex items-center justify-center size-8 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors dark:hover:text-gray-300 dark:hover:bg-gray-700"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* No Model Provider Warning */}
          {!hasModelProvider && !configLoading && (
            <div className="p-3 bg-warning-50 border border-warning-200 dark:bg-warning-500/10 dark:border-warning-500/20">
              <div className="flex items-start gap-2">
                <svg className="w-5 h-5 text-warning-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                <div>
                  <p className="text-sm font-medium text-warning-700 dark:text-warning-400">
                    未配置模型服务
                  </p>
                  <p className="text-xs text-warning-600 dark:text-warning-400/80 mt-0.5">
                    请先在「设置 → 模型配置」中添加模型服务，实例需要模型配置才能正常运行。
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              实例名称 <span className="text-error-500">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：my-openclaw"
                disabled={isSubmitting}
                className="flex-1 px-3 py-2 text-sm border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder:text-gray-500"
              />
              <button
                type="button"
                onClick={() => setName(generateRandomName())}
                disabled={isSubmitting}
                className="px-3 py-2 text-gray-500 hover:text-brand-600 hover:bg-brand-50 border border-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-600 dark:text-gray-400 dark:hover:text-brand-400 dark:hover:bg-brand-500/10"
                title="重新生成随机名称"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
            </div>
          </div>

          {/* Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              部署类型
            </label>
            <div className="flex gap-3">
              <label className="flex-1 cursor-pointer">
                <input
                  type="radio"
                  name="type"
                  value="docker"
                  checked={type === 'docker'}
                  onChange={() => setType('docker')}
                  disabled={isSubmitting}
                  className="sr-only peer"
                />
                <div className="flex items-center gap-2 px-3 py-2.5 border-2 border-gray-200 peer-checked:border-brand-500 peer-checked:bg-brand-50 dark:border-gray-600 dark:peer-checked:border-brand-400 dark:peer-checked:bg-brand-500/10 transition-colors">
                  <svg className="w-5 h-5 text-gray-400 peer-checked:text-brand-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                  </svg>
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Docker</span>
                </div>
              </label>
              <label className={`flex-1 ${!hasK8sClusters ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="radio"
                  name="type"
                  value="kubernetes"
                  checked={type === 'kubernetes'}
                  onChange={() => setType('kubernetes')}
                  disabled={isSubmitting || !hasK8sClusters}
                  className="sr-only peer"
                />
                <div className={`flex items-center gap-2 px-3 py-2.5 border-2 transition-colors ${
                  !hasK8sClusters
                    ? 'border-gray-200 dark:border-gray-700 opacity-50'
                    : 'border-gray-200 peer-checked:border-brand-500 peer-checked:bg-brand-50 dark:border-gray-600 dark:peer-checked:border-brand-400 dark:peer-checked:bg-brand-500/10'
                }`}>
                  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
                  </svg>
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Kubernetes</span>
                  {!hasK8sClusters && !configLoading && (
                    <span className="text-xs text-gray-400 dark:text-gray-500">未配置</span>
                  )}
                </div>
              </label>
            </div>
            {!hasK8sClusters && !configLoading && (
              <p className="mt-1.5 text-xs text-gray-400 dark:text-gray-500">
                Docker 可用 · Kubernetes 需先在「设置 → 基础设施」中添加集群配置
              </p>
            )}
          </div>

          {/* K8s Cluster Selector */}
          {type === 'kubernetes' && hasK8sClusters && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                目标集群
              </label>
              <select
                value={selectedClusterId}
                onChange={(e) => setSelectedClusterId(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 text-sm border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              >
                {k8sClusters.map((cluster) => (
                  <option key={cluster.id} value={cluster.id}>
                    {cluster.name}{cluster.isDefault ? ' (默认)' : ''} - {cluster.namespace || 'asdm-agentorbit'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Image Config Selector */}
          {imageConfigs.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                镜像
              </label>
              <select
                value={selectedImageConfigId}
                onChange={(e) => handleImageConfigChange(e.target.value)}
                disabled={isSubmitting}
                className="w-full px-3 py-2 text-sm border border-gray-300 bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-gray-700 dark:text-white"
              >
                {imageConfigs.map((img) => (
                  <option key={img.id} value={img.id}>
                    {img.name}{img.isDefault ? ' (默认)' : ''} - {img.image}
                  </option>
                ))}
              </select>
              {selectedImageConfig && (
                <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                  {selectedImageConfig.defaultCpu} CPU / {selectedImageConfig.defaultMemory} 内存 · 端口 {selectedImageConfig.containerPort}
                </p>
              )}
            </div>
          )}

          {/* Advanced Settings Toggle */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              disabled={isSubmitting}
              className="flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 transition-colors dark:text-brand-400 dark:hover:text-brand-300"
            >
              <svg
                className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-90' : ''}`}
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              高级设置
            </button>
          </div>

          {/* Advanced Fields */}
          {showAdvanced && (
            <div className="space-y-4 pl-4 border-l-2 border-gray-200 dark:border-gray-700">
              {/* CPU */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  CPU 核心数
                </label>
                <input
                  type="text"
                  value={cpu}
                  onChange={(e) => setCpu(e.target.value)}
                  placeholder="2"
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 text-sm border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder:text-gray-500"
                />
              </div>

              {/* Memory */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  内存限制
                </label>
                <input
                  type="text"
                  value={memory}
                  onChange={(e) => setMemory(e.target.value)}
                  placeholder="4Gi"
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 text-sm border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder:text-gray-500"
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 transition-colors dark:text-gray-300 dark:bg-gray-700 dark:border-gray-600 dark:hover:bg-gray-600"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!name.trim() || isSubmitting || !hasModelProvider}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 transition-colors shadow-theme-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting && <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>}
              创建实例
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
