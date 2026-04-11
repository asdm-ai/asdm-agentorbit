import React from 'react';
import { K8sClusterConfig, CreateK8sClusterRequest, UpdateK8sClusterRequest } from '../../types/infrastructure';

interface K8sClusterFormProps {
  cluster?: K8sClusterConfig;
  onSubmit: (data: CreateK8sClusterRequest | UpdateK8sClusterRequest) => Promise<void>;
  onCancel: () => void;
  submitting: boolean;
}

export const K8sClusterForm: React.FC<K8sClusterFormProps> = ({ cluster, onSubmit, onCancel, submitting }) => {
  const isEdit = !!cluster;

  const [name, setName] = React.useState(cluster?.name || '');
  const [kubeconfigContent, setKubeconfigContent] = React.useState(cluster?.kubeconfigContent || '');
  const [namespace, setNamespace] = React.useState(cluster?.namespace || 'asdm-agentorbit');
  const [skipTlsVerify, setSkipTlsVerify] = React.useState(cluster?.skipTlsVerify ?? true);
  const [isDefault, setIsDefault] = React.useState(cluster?.isDefault ?? false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data: CreateK8sClusterRequest | UpdateK8sClusterRequest = {
      name,
      kubeconfigContent,
      namespace: namespace || undefined,
      skipTlsVerify,
      isDefault,
    };
    await onSubmit(data);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex flex-col gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Cluster Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
            placeholder="e.g. Production K8s Cluster"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Kubeconfig Content <span className="text-red-500">*</span>
          </label>
          <textarea
            value={kubeconfigContent}
            onChange={(e) => setKubeconfigContent(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors font-mono min-h-[200px]"
            placeholder="Paste kubeconfig YAML content here..."
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Default Namespace
            </label>
            <input
              type="text"
              value={namespace}
              onChange={(e) => setNamespace(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition-colors"
              placeholder="asdm-agentorbit"
            />
          </div>

          <div className="flex flex-col justify-end gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={skipTlsVerify}
                onChange={(e) => setSkipTlsVerify(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500 cursor-pointer"
              />
              <span className="text-sm text-gray-700 dark:text-gray-300">Skip TLS Verify</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500 cursor-pointer"
              />
              <span className="text-sm text-gray-700 dark:text-gray-300">Set as Default</span>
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
            {submitting ? 'Saving...' : isEdit ? 'Update Cluster' : 'Add Cluster'}
          </button>
        </div>
      </div>
    </form>
  );
};
