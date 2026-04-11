import React, { useEffect, useState, useCallback } from 'react';
import { getMainApiClient } from '../../services/apiClient';
import { DockerHostConfig, K8sClusterConfig, CreateK8sClusterRequest, UpdateK8sClusterRequest, InfrastructureStatus } from '../../types/infrastructure';
import { DockerHostCard } from './DockerHostCard';
import { K8sClusterForm } from './K8sClusterForm';
import { PlusIcon, PencilIcon, TrashBinIcon, RefreshIcon, LoaderIcon } from '../../icons';
import { ConfirmDialog } from '../instance/ConfirmDialog';

const statusStyles: Record<InfrastructureStatus, { dot: string; bg: string; text: string }> = {
  connected: { dot: 'bg-success-500', bg: 'bg-success-50 dark:bg-success-500/10', text: 'text-success-700 dark:text-success-400' },
  disconnected: { dot: 'bg-gray-400', bg: 'bg-gray-50 dark:bg-gray-500/10', text: 'text-gray-600 dark:text-gray-400' },
  error: { dot: 'bg-error-500', bg: 'bg-error-50 dark:bg-error-500/10', text: 'text-error-700 dark:text-error-400' },
};

export const InfrastructureTab: React.FC = () => {
  const [dockerHost, setDockerHost] = useState<DockerHostConfig | null>(null);
  const [k8sClusters, setK8sClusters] = useState<K8sClusterConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [testingDocker, setTestingDocker] = useState(false);
  const [showK8sForm, setShowK8sForm] = useState(false);
  const [editingCluster, setEditingCluster] = useState<K8sClusterConfig | undefined>();
  const [submittingK8s, setSubmittingK8s] = useState(false);
  const [testingK8sId, setTestingK8sId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const api = getMainApiClient();
      const [docker, k8sList] = await Promise.all([
        api.getDockerHost(),
        api.getK8sClusters(),
      ]);
      setDockerHost(docker);
      setK8sClusters(k8sList);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load infrastructure data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleTestDocker = async () => {
    setTestingDocker(true);
    try {
      const api = getMainApiClient();
      const result = await api.testDockerConnection();
      if (result.success) {
        alert('Docker connection successful!');
      } else {
        alert(`Docker connection failed: ${result.message}`);
      }
      await fetchData();
    } catch (err: any) {
      alert(`Test failed: ${err.message}`);
    } finally {
      setTestingDocker(false);
    }
  };

  const handleTestK8s = async (id: string) => {
    setTestingK8sId(id);
    try {
      const api = getMainApiClient();
      const result = await api.testK8sConnection(id);
      if (result.success) {
        alert('K8s connection successful!');
      } else {
        alert(`K8s connection failed: ${result.message}`);
      }
      await fetchData();
    } catch (err: any) {
      alert(`Test failed: ${err.message}`);
    } finally {
      setTestingK8sId(null);
    }
  };

  const handleSetDefaultK8s = async (id: string) => {
    try {
      const api = getMainApiClient();
      await api.setDefaultK8sCluster(id);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to set default: ${err.message}`);
    }
  };

  const handleK8sSubmit = async (data: CreateK8sClusterRequest | UpdateK8sClusterRequest) => {
    setSubmittingK8s(true);
    try {
      const api = getMainApiClient();
      if (editingCluster) {
        await api.updateK8sCluster(editingCluster.id, data);
      } else {
        await api.createK8sCluster(data as CreateK8sClusterRequest);
      }
      setShowK8sForm(false);
      setEditingCluster(undefined);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to save cluster: ${err.message}`);
    } finally {
      setSubmittingK8s(false);
    }
  };

  const handleDeleteK8s = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    try {
      const api = getMainApiClient();
      await api.deleteK8sCluster(deleteConfirm.id);
      setDeleteConfirm(null);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to delete cluster: ${err.message}`);
    } finally {
      setDeleting(false);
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
      {/* Docker Host Section */}
      <section>
        <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4 pb-2 border-b border-gray-200 dark:border-gray-700">
          Docker Host
        </h3>
        {dockerHost && (
          <DockerHostCard host={dockerHost} onTestConnection={handleTestDocker} testing={testingDocker} />
        )}
      </section>

      {/* K8s Clusters Section */}
      <section>
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            Kubernetes Clusters
          </h3>
          {!showK8sForm && (
            <button
              onClick={() => { setEditingCluster(undefined); setShowK8sForm(true); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-500 hover:bg-brand-600 transition-colors"
            >
              <PlusIcon className="w-3.5 h-3.5" />
              Add Cluster
            </button>
          )}
        </div>

        {showK8sForm && (
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 mb-4">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
              {editingCluster ? 'Edit Cluster' : 'Add New Cluster'}
            </h4>
            <K8sClusterForm
              cluster={editingCluster}
              onSubmit={handleK8sSubmit}
              onCancel={() => { setShowK8sForm(false); setEditingCluster(undefined); }}
              submitting={submittingK8s}
            />
          </div>
        )}

        {k8sClusters.length === 0 ? (
          <div className="py-8 text-center text-gray-400 dark:text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
            No K8s clusters configured. Click &quot;+ Add Cluster&quot; to add one.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {k8sClusters.map((cluster) => {
              const status = statusStyles[cluster.status];
              return (
                <div
                  key={cluster.id}
                  className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 transition-shadow hover:shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-base font-semibold text-gray-900 dark:text-white">{cluster.name}</span>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${status.bg} ${status.text}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                          {cluster.status}
                        </span>
                        {cluster.isDefault && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="space-y-1 text-sm text-gray-500 dark:text-gray-400">
                        <div>Namespace: <span className="text-gray-700 dark:text-gray-300">{cluster.namespace}</span></div>
                        <div>TLS Verify: <span className={cluster.skipTlsVerify ? 'text-warning-600' : 'text-success-600'}>{cluster.skipTlsVerify ? 'Skipped' : 'Enabled'}</span></div>
                        {cluster.lastTestedAt && <div>Last tested: {new Date(cluster.lastTestedAt).toLocaleString()}</div>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 ml-4">
                      <button
                        onClick={() => handleTestK8s(cluster.id)}
                        disabled={testingK8sId === cluster.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed dark:text-brand-400 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
                      >
                        {testingK8sId === cluster.id ? <LoaderIcon className="w-3.5 h-3.5 animate-spin" /> : <RefreshIcon className="w-3.5 h-3.5" />}
                        {testingK8sId === cluster.id ? 'Testing...' : 'Test'}
                      </button>
                      {!cluster.isDefault && (
                        <button
                          onClick={() => handleSetDefaultK8s(cluster.id)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors dark:text-brand-400 dark:bg-brand-500/10 dark:hover:bg-brand-500/20"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        onClick={() => { setEditingCluster(cluster); setShowK8sForm(true); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning-700 bg-warning-50 hover:bg-warning-100 transition-colors dark:text-warning-400 dark:bg-warning-500/10 dark:hover:bg-warning-500/20"
                      >
                        <PencilIcon className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteConfirm({ id: cluster.id, name: cluster.name })}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-error-700 bg-error-50 hover:bg-error-100 transition-colors dark:text-error-400 dark:bg-error-500/10 dark:hover:bg-error-500/20"
                      >
                        <TrashBinIcon className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Delete Confirmation Dialog - using shared ConfirmDialog */}
      <ConfirmDialog
        open={!!deleteConfirm}
        title="Confirm Delete"
        message={`Are you sure you want to delete K8s cluster "${deleteConfirm?.name}"? This action cannot be undone.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        cancelLabel="Cancel"
        variant="danger"
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDeleteK8s}
      />
    </div>
  );
};
