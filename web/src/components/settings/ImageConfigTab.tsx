import React, { useEffect, useState, useCallback } from 'react';
import { getMainApiClient } from '../../services/apiClient';
import {
  ImageConfig,
  CreateImageConfigRequest,
  UpdateImageConfigRequest,
} from '../../types/infrastructure';
import {
  PlusIcon,
  PencilIcon,
  TrashBinIcon,
  LoaderIcon,
  BoxCubeIcon,
} from '../../icons';
import { ConfirmDialog } from '../instance/ConfirmDialog';

// ==================== Image Config Form ====================

interface ImageFormProps {
  image?: ImageConfig;
  onSubmit: (data: CreateImageConfigRequest | UpdateImageConfigRequest) => void;
  onCancel: () => void;
  submitting: boolean;
}

const ImageConfigForm: React.FC<ImageFormProps> = ({ image, onSubmit, onCancel, submitting }) => {
  const [name, setName] = useState(image?.name || '');
  const [imageRef, setImageRef] = useState(image?.image || '');
  const [containerPort, setContainerPort] = useState(image?.containerPort ?? 18789);
  const [configMountPath, setConfigMountPath] = useState(image?.configMountPath || '/home/node/.openclaw');
  const [workspaceMountPath, setWorkspaceMountPath] = useState(image?.workspaceMountPath || '/home/node/workspace');
  const [configFilePath, setConfigFilePath] = useState(image?.configFilePath || '/home/node/.openclaw/openclaw.json');
  const [defaultCpu, setDefaultCpu] = useState(image?.defaultCpu || '2');
  const [defaultMemory, setDefaultMemory] = useState(image?.defaultMemory || '4Gi');
  const [restartPolicy, setRestartPolicy] = useState(image?.restartPolicy || 'unless-stopped');
  const [command, setCommand] = useState(image?.command?.join(' ') || 'node openclaw.mjs gateway --allow-unconfigured --bind lan');
  const [isDefault, setIsDefault] = useState(image?.isDefault ?? false);
  const [templateEnvVars, setTemplateEnvVars] = useState<Record<string, string>>(
    image?.templateEnvVars || {}
  );
  const [newEnvKey, setNewEnvKey] = useState('');
  const [newEnvValue, setNewEnvValue] = useState('');

  const addEnvVar = () => {
    const key = newEnvKey.trim();
    if (!key) return;
    setTemplateEnvVars(prev => ({ ...prev, [key]: newEnvValue }));
    setNewEnvKey('');
    setNewEnvValue('');
  };

  const removeEnvVar = (key: string) => {
    setTemplateEnvVars(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const updateEnvVar = (key: string, value: string) => {
    setTemplateEnvVars(prev => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name,
      image: imageRef,
      isDefault,
      containerPort,
      configMountPath,
      workspaceMountPath,
      configFilePath,
      defaultCpu,
      defaultMemory,
      restartPolicy,
      command: command.split(/\s+/).filter(Boolean),
      templateEnvVars,
    };
    onSubmit(data);
  };

  const inputCls = 'w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none';
  const labelCls = 'block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Name *</label>
          <input className={inputCls} value={name} onChange={e => setName(e.target.value)} required placeholder="OpenClaw Latest" />
        </div>
        <div>
          <label className={labelCls}>Image Reference *</label>
          <input className={inputCls} value={imageRef} onChange={e => setImageRef(e.target.value)} required placeholder="registry/image:tag" />
        </div>
        <div>
          <label className={labelCls}>Container Port</label>
          <input className={inputCls} type="number" value={containerPort} onChange={e => setContainerPort(Number(e.target.value))} min={1} max={65535} />
        </div>
        <div>
          <label className={labelCls}>Default CPU</label>
          <input className={inputCls} value={defaultCpu} onChange={e => setDefaultCpu(e.target.value)} placeholder="2" />
        </div>
        <div>
          <label className={labelCls}>Default Memory</label>
          <input className={inputCls} value={defaultMemory} onChange={e => setDefaultMemory(e.target.value)} placeholder="4Gi" />
        </div>
        <div>
          <label className={labelCls}>Restart Policy</label>
          <select className={inputCls} value={restartPolicy} onChange={e => setRestartPolicy(e.target.value)}>
            <option value="no">no</option>
            <option value="always">always</option>
            <option value="unless-stopped">unless-stopped</option>
            <option value="on-failure">on-failure</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Config Mount Path</label>
          <input className={inputCls} value={configMountPath} onChange={e => setConfigMountPath(e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>Workspace Mount Path</label>
          <input className={inputCls} value={workspaceMountPath} onChange={e => setWorkspaceMountPath(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Config File Path</label>
          <input className={inputCls} value={configFilePath} onChange={e => setConfigFilePath(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Command</label>
          <input className={inputCls} value={command} onChange={e => setCommand(e.target.value)} placeholder="node openclaw.mjs gateway ..." />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input type="checkbox" id="isDefault" checked={isDefault} onChange={e => setIsDefault(e.target.checked)} className="rounded border-gray-300 text-brand-500 focus:ring-brand-500" />
        <label htmlFor="isDefault" className="text-sm text-gray-700 dark:text-gray-300">Set as default image</label>
      </div>

      {/* Template Environment Variables */}
      <div className="space-y-3">
        <div>
          <label className={labelCls}>Template Environment Variables</label>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 mb-2">
            Key-value pairs used for $&#123;VAR&#125; substitution in config templates and injected as container env vars.
            Use for gateway auth, feature flags, etc.
          </p>
        </div>

        {/* Existing env vars */}
        {Object.entries(templateEnvVars).length > 0 && (
          <div className="space-y-2">
            {Object.entries(templateEnvVars).map(([key, value]) => (
              <div key={key} className="flex items-center gap-2">
                <span className="flex-shrink-0 text-xs font-mono font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-2 py-1.5 rounded min-w-[180px]">{key}</span>
                <input
                  className="flex-1 px-2 py-1.5 text-xs font-mono border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-1 focus:ring-brand-500 outline-none"
                  value={value}
                  onChange={e => updateEnvVar(key, e.target.value)}
                  type={key.toLowerCase().includes('password') || key.toLowerCase().includes('key') || key.toLowerCase().includes('secret') ? 'password' : 'text'}
                  placeholder="value"
                />
                <button
                  type="button"
                  onClick={() => removeEnvVar(key)}
                  className="flex-shrink-0 p-1.5 text-gray-400 hover:text-error-500 transition-colors"
                  title="Remove"
                >
                  <TrashBinIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Add new env var */}
        <div className="flex items-center gap-2">
          <input
            className="flex-1 px-2 py-1.5 text-xs font-mono border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-1 focus:ring-brand-500 outline-none"
            value={newEnvKey}
            onChange={e => setNewEnvKey(e.target.value)}
            placeholder="ENV_VAR_NAME"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addEnvVar(); } }}
          />
          <span className="text-gray-400">=</span>
          <input
            className="flex-1 px-2 py-1.5 text-xs font-mono border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-1 focus:ring-brand-500 outline-none"
            value={newEnvValue}
            onChange={e => setNewEnvValue(e.target.value)}
            placeholder="value"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addEnvVar(); } }}
          />
          <button
            type="button"
            onClick={addEnvVar}
            disabled={!newEnvKey.trim()}
            className="flex-shrink-0 px-2 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors rounded dark:text-brand-400 dark:bg-brand-500/10"
          >
            Add
          </button>
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600 transition-colors rounded-md">
          Cancel
        </button>
        <button type="submit" disabled={submitting || !name || !imageRef} className="px-4 py-2 text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors rounded-md">
          {submitting ? 'Saving...' : image ? 'Update' : 'Create'}
        </button>
      </div>
    </form>
  );
};

// ==================== Image Detail Panel ====================

interface ImageDetailProps {
  image: ImageConfig;
}

const ImageDetailPanel: React.FC<ImageDetailProps> = ({ image }) => {
  const [expanded, setExpanded] = useState(false);
  const hc = image.healthCheck;
  const k8s = image.k8sDefaults;

  return (
    <div className="mt-3 border-t border-gray-100 dark:border-gray-700 pt-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
      >
        {expanded ? 'Hide details' : 'Show details'}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 text-xs">
          {/* Runtime Config */}
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">Runtime: </span>
            <span className="text-gray-700 dark:text-gray-300">
              Port {image.containerPort} | CPU {image.defaultCpu} | Memory {image.defaultMemory} | Restart: {image.restartPolicy}
            </span>
          </div>

          {/* Mount Paths */}
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">Mounts: </span>
            <span className="text-gray-700 dark:text-gray-300 font-mono">
              config→{image.configMountPath}, workspace→{image.workspaceMountPath}
            </span>
          </div>

          {/* Config File Path */}
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">Config: </span>
            <span className="text-gray-700 dark:text-gray-300 font-mono">{image.configFilePath}</span>
          </div>

          {/* Command */}
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">Command: </span>
            <code className="text-gray-700 dark:text-gray-300 font-mono break-all">{image.command.join(' ')}</code>
          </div>

          {/* Health Check */}
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">Health Check: </span>
            <span className="text-gray-700 dark:text-gray-300">
              every {hc.intervalSeconds}s, timeout {hc.timeoutSeconds}s, retries {hc.retries}, start {hc.startPeriodSeconds}s
            </span>
          </div>

          {/* K8s Probes */}
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">K8s Liveness: </span>
            <span className="text-gray-700 dark:text-gray-300">
              {k8s.livenessProbe.httpGet.path}:{k8s.livenessProbe.httpGet.port}, delay {k8s.livenessProbe.initialDelaySeconds}s, period {k8s.livenessProbe.periodSeconds}s
            </span>
          </div>
          <div>
            <span className="font-semibold text-gray-600 dark:text-gray-400">K8s Readiness: </span>
            <span className="text-gray-700 dark:text-gray-300">
              {k8s.readinessProbe.httpGet.path}:{k8s.readinessProbe.httpGet.port}, delay {k8s.readinessProbe.initialDelaySeconds}s, period {k8s.readinessProbe.periodSeconds}s
            </span>
          </div>

          {/* Template Env Vars */}
          {image.templateEnvVars && Object.keys(image.templateEnvVars).length > 0 && (
            <div>
              <span className="font-semibold text-gray-600 dark:text-gray-400">Template Env Vars: </span>
              <div className="mt-1 ml-2 space-y-0.5">
                {Object.entries(image.templateEnvVars).map(([k, v]) => {
                  const isSensitive = /password|key|secret|token/i.test(k);
                  return (
                    <div key={k} className="font-mono">
                      <span className="text-gray-600 dark:text-gray-400">{k}</span>=<span className="text-gray-700 dark:text-gray-300">{isSensitive ? '••••••••' : v}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Timestamps */}
          <div className="text-gray-400 dark:text-gray-500">
            Created: {new Date(image.createdAt).toLocaleString()} | Updated: {new Date(image.updatedAt).toLocaleString()}
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== Main Tab Component ====================

export const ImageConfigTab: React.FC = () => {
  const [images, setImages] = useState<ImageConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingImage, setEditingImage] = useState<ImageConfig | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const api = getMainApiClient();
      const list = await api.getImageConfigs();
      setImages(list);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load image configurations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSubmit = async (data: CreateImageConfigRequest | UpdateImageConfigRequest) => {
    setSubmitting(true);
    try {
      const api = getMainApiClient();
      if (editingImage) {
        await api.updateImageConfig(editingImage.id, data);
      } else {
        await api.createImageConfig(data as CreateImageConfigRequest);
      }
      setShowForm(false);
      setEditingImage(undefined);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to save image config: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const api = getMainApiClient();
      await api.setDefaultImageConfig(id);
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
      await api.deleteImageConfig(deleteConfirm.id);
      setDeleteConfirm(null);
      await fetchData();
    } catch (err: any) {
      alert(`Failed to delete image config: ${err.message}`);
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
      <div className="p-4 text-error-600 dark:text-error-400 bg-error-50 dark:bg-error-500/10 rounded-md">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">Image Configurations</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Container runtime settings per image (port, mounts, health checks, resource defaults). Used by both Docker and Kubernetes.
          </p>
        </div>
        {!showForm && (
          <button
            onClick={() => { setEditingImage(undefined); setShowForm(true); }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-500 hover:bg-brand-600 transition-colors rounded-md"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            Add Image
          </button>
        )}
      </div>

      {/* Form */}
      {showForm && (
        <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5">
          <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
            {editingImage ? 'Edit Image Config' : 'Add New Image Config'}
          </h4>
          <ImageConfigForm
            image={editingImage}
            onSubmit={handleSubmit}
            onCancel={() => { setShowForm(false); setEditingImage(undefined); }}
            submitting={submitting}
          />
        </div>
      )}

      {/* Image List */}
      {images.length === 0 ? (
        <div className="py-8 text-center text-gray-400 dark:text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
          No image configurations found. Click &quot;+ Add Image&quot; to create one.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {images.map((img) => (
            <div
              key={img.id}
              className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 transition-shadow hover:shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <BoxCubeIcon className="w-4 h-4 text-brand-500" />
                    <span className="text-base font-semibold text-gray-900 dark:text-white">{img.name}</span>
                    {img.isDefault && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 text-sm text-gray-500 dark:text-gray-400">
                    <div className="font-mono text-xs break-all">
                      <span className="font-sans font-medium text-gray-600 dark:text-gray-300">Image: </span>
                      {img.image}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span>Port: <span className="text-gray-700 dark:text-gray-300">{img.containerPort}</span></span>
                      <span>CPU: <span className="text-gray-700 dark:text-gray-300">{img.defaultCpu}</span></span>
                      <span>Memory: <span className="text-gray-700 dark:text-gray-300">{img.defaultMemory}</span></span>
                      <span>Restart: <span className="text-gray-700 dark:text-gray-300">{img.restartPolicy}</span></span>
                    </div>
                  </div>

                  {/* Expandable detail panel */}
                  <ImageDetailPanel image={img} />
                </div>

                <div className="flex items-center gap-2 ml-4">
                  {!img.isDefault && (
                    <button
                      onClick={() => handleSetDefault(img.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 transition-colors dark:text-brand-400 dark:bg-brand-500/10 dark:hover:bg-brand-500/20 rounded-md"
                    >
                      Set Default
                    </button>
                  )}
                  <button
                    onClick={() => { setEditingImage(img); setShowForm(true); }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning-700 bg-warning-50 hover:bg-warning-100 transition-colors dark:text-warning-400 dark:bg-warning-500/10 dark:hover:bg-warning-500/20 rounded-md"
                  >
                    <PencilIcon className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    onClick={() => setDeleteConfirm({ id: img.id, name: img.name })}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-error-700 bg-error-50 hover:bg-error-100 transition-colors dark:text-error-400 dark:bg-error-500/10 dark:hover:bg-error-500/20 rounded-md"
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

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={!!deleteConfirm}
        title="Confirm Delete"
        message={`Are you sure you want to delete image config "${deleteConfirm?.name}"? This will affect new instance creation if no other default is set.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        cancelLabel="Cancel"
        variant="danger"
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
