/**
 * K8sManager Unit Tests
 *
 * Tests K8sManager methods by replacing internal k8sApi with mock objects.
 * No real cluster connection required.
 * Uses manual mock for @kubernetes/client-node (see jest.config.js moduleNameMapper).
 */

import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { K8sManager } from '../../services/k8s-manager.js';

// Helper to create a mock K8s API
function createMockApi() {
  return {
    readNamespace: jest.fn().mockResolvedValue({ body: { metadata: { name: 'test-namespace' } } }),
    createNamespace: jest.fn().mockResolvedValue({ body: {} }),
    listNamespacedPod: jest.fn().mockResolvedValue({ body: { items: [] } }),
    createNamespacedPod: jest.fn().mockResolvedValue({ body: { metadata: { name: 'openclaw-oc-test1' } } }),
    readNamespacedPod: jest.fn().mockResolvedValue({ body: { metadata: {}, status: { phase: 'Running' }, spec: {} } }),
    deleteNamespacedPod: jest.fn().mockResolvedValue({ body: {} }),
    createNamespacedService: jest.fn().mockResolvedValue({ body: { metadata: { name: 'openclaw-oc-test1' } } }),
    deleteNamespacedService: jest.fn().mockResolvedValue({ body: {} }),
    createNamespacedPersistentVolumeClaim: jest.fn().mockResolvedValue({ body: { metadata: { name: 'test-pvc' } } }),
    deleteNamespacedPersistentVolumeClaim: jest.fn().mockResolvedValue({ body: {} }),
    createNamespacedConfigMap: jest.fn().mockResolvedValue({ body: {} }),
    deleteNamespacedConfigMap: jest.fn().mockResolvedValue({ body: {} }),
    readNamespacedPodLog: jest.fn().mockResolvedValue({ body: 'log line 1\nlog line 2' }),
    getAPIVersions: jest.fn().mockResolvedValue({ data: { versions: ['v1'] } }),
  };
}

describe('K8sManager', () => {
  let manager: K8sManager;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockApi: any;

  beforeEach(() => {
    // K8sManager uses the mocked KubeConfig, so it won't fail on import
    manager = new K8sManager({
      namespace: 'test-namespace',
      skipTlsVerify: true,
    });

    // Override the internal k8sApi with our mock
    mockApi = createMockApi();
    (manager as any).k8sApi = mockApi;

    // Override API server URL and token for consistent URL generation tests
    (manager as any).apiServerHost = 'https://test-api-server.example.com:443';
    (manager as any).authToken = 'test-kubeconfig-token';
  });

  // ==================== Resource Naming ====================

  describe('Resource Naming', () => {
    it('should generate correct Pod name', () => {
      expect(manager.getPodName('oc-abc123')).toBe('openclaw-oc-abc123');
    });

    it('should generate correct Service name', () => {
      expect(manager.getServiceName('oc-abc123')).toBe('openclaw-oc-abc123');
    });

    it('should generate correct PVC config name', () => {
      expect(manager.getPvcConfigName('oc-abc123')).toBe('openclaw-oc-abc123-config');
    });

    it('should generate correct PVC workspace name', () => {
      expect(manager.getPvcWorkspaceName('oc-abc123')).toBe('openclaw-oc-abc123-workspace');
    });
  });

  // ==================== Service Proxy URL Generation ====================

  describe('Service Proxy URLs', () => {
    it('should generate correct HTTP proxy URL', () => {
      const url = manager.getServiceProxyUrl('oc-test123', '/healthz');
      expect(url).toBe(
        'https://test-api-server.example.com:443/api/v1/namespaces/test-namespace/services/openclaw-oc-test123:18789/proxy/healthz'
      );
    });

    it('should generate HTTP proxy URL with default path', () => {
      const url = manager.getServiceProxyUrl('oc-test123');
      expect(url).toContain('/proxy/');
      expect(url).toContain('openclaw-oc-test123:18789');
    });

    it('should generate correct WebSocket proxy URL', () => {
      const url = manager.getServiceProxyWsUrl('oc-test123', '/ws');
      expect(url).toBe(
        'wss://test-api-server.example.com:443/api/v1/namespaces/test-namespace/services/openclaw-oc-test123:18789/proxy/ws'
      );
    });

    it('should generate WebSocket proxy URL with default path', () => {
      const url = manager.getServiceProxyWsUrl('oc-test123');
      expect(url).toMatch(/^wss:\/\//);
      expect(url).toContain('/proxy/ws');
    });

    it('should use https:// prefix for HTTP URLs', () => {
      const url = manager.getServiceProxyUrl('oc-test123', '/api/test');
      expect(url).toMatch(/^https:\/\//);
    });

    it('should convert https to wss for WebSocket URLs', () => {
      const url = manager.getServiceProxyWsUrl('oc-test123');
      expect(url).toMatch(/^wss:\/\//);
    });
  });

  // ==================== Auth Token ====================

  describe('Authentication', () => {
    it('should return auth token', () => {
      expect(manager.getAuthToken()).toBe('test-kubeconfig-token');
    });

    it('should return API server address', () => {
      expect(manager.getApiServer()).toBe('https://test-api-server.example.com:443');
    });
  });

  // ==================== Namespace Management ====================

  describe('Namespace Management', () => {
    it('should pass through when namespace already exists', async () => {
      await manager.initialize();
      expect(mockApi.readNamespace).toHaveBeenCalledWith('test-namespace');
    });

    it('should create namespace when 404 returned', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.readNamespace.mockRejectedValue(notFoundError);

      await manager.initialize();
      expect(mockApi.createNamespace).toHaveBeenCalled();
    });

    it('should handle 403 on read (namespace may exist)', async () => {
      const forbiddenError = new Error('Forbidden') as any;
      forbiddenError.response = { statusCode: 403 };
      mockApi.readNamespace.mockRejectedValue(forbiddenError);

      const createForbidden = new Error('Already exists') as any;
      createForbidden.response = { statusCode: 403 };
      mockApi.createNamespace.mockRejectedValue(createForbidden);

      await manager.initialize();
    });

    it('should handle 409 on create (namespace exists)', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.readNamespace.mockRejectedValue(notFoundError);

      const conflictError = new Error('Already exists') as any;
      conflictError.response = { statusCode: 409 };
      mockApi.createNamespace.mockRejectedValue(conflictError);

      // initialize() calls listNamespacedPod after ensureNamespace(), mock it
      mockApi.listNamespacedPod.mockResolvedValue({ body: { items: [] } });
      await manager.initialize();
    });
  });

  // ==================== Pod Management ====================

  describe('Pod Management', () => {
    it('should create Pod with correct parameters', async () => {
      mockApi.deleteNamespacedConfigMap.mockRejectedValue(new Error('Not found') as any);

      const result = await manager.createPod({
        instanceId: 'oc-test1',
        token: 'sk-test-token',
        image: 'test-image:latest',
        cpu: '2',
        memory: '4Gi',
      });

      expect(mockApi.createNamespacedPod).toHaveBeenCalled();
      const callArgs = mockApi.createNamespacedPod.mock.calls[0];
      expect(callArgs[0]).toBe('test-namespace');
      const pod = callArgs[1];
      expect(pod.metadata.name).toBe('openclaw-oc-test1');
      expect(pod.metadata.labels.app).toBe('openclaw');
      expect(pod.metadata.labels.instance).toBe('oc-test1');
      expect(pod.spec.restartPolicy).toBe('Always');
      expect(pod.spec.imagePullSecrets).toEqual([{ name: 'regcred' }]);
      expect(pod.spec.initContainers).toBeDefined();
      expect(pod.spec.initContainers.length).toBeGreaterThan(0);
      expect(pod.spec.containers).toBeDefined();
      expect(pod.spec.containers[0].name).toBe('openclaw');
      expect(pod.spec.containers[0].image).toBe('test-image:latest');
      expect(pod.spec.containers[0].securityContext.runAsUser).toBe(1000);
      expect(pod.spec.containers[0].livenessProbe).toBeDefined();
      expect(pod.spec.containers[0].readinessProbe).toBeDefined();
    });

    it('should create Pod with PVC volumes', async () => {
      mockApi.deleteNamespacedConfigMap.mockRejectedValue(new Error('Not found') as any);

      await manager.createPod({ instanceId: 'oc-voltest', token: 'sk-test' });

      const callArgs = mockApi.createNamespacedPod.mock.calls[0];
      const volumes = callArgs[1].spec.volumes;
      const volumeMounts = callArgs[1].spec.containers[0].volumeMounts;

      expect(volumes.length).toBe(3);
      expect(volumes[0].persistentVolumeClaim.claimName).toBe('openclaw-oc-voltest-config');
      expect(volumes[1].persistentVolumeClaim.claimName).toBe('openclaw-oc-voltest-workspace');
      expect(volumes[2].configMap.name).toContain('configmap');
      expect(volumeMounts.some((v: any) => v.mountPath === '/home/node/.openclaw')).toBe(true);
      expect(volumeMounts.some((v: any) => v.mountPath === '/home/node/workspace')).toBe(true);
    });

    it('should create ConfigMap before Pod', async () => {
      mockApi.deleteNamespacedConfigMap.mockRejectedValue(new Error('Not found') as any);

      await manager.createPod({ instanceId: 'oc-cmtest', token: 'sk-test' });

      const cmCalls = mockApi.createNamespacedConfigMap.mock.invocationCallOrder;
      const podCalls = mockApi.createNamespacedPod.mock.invocationCallOrder;
      expect(cmCalls[0]).toBeLessThan(podCalls[0]);
    });

    it('should delete Pod and associated ConfigMap', async () => {
      await manager.deletePod('oc-test1');

      expect(mockApi.deleteNamespacedPod).toHaveBeenCalledWith('openclaw-oc-test1', 'test-namespace');
      expect(mockApi.deleteNamespacedConfigMap).toHaveBeenCalledWith(
        'openclaw-oc-test1-configmap',
        'test-namespace'
      );
    });

    it('should handle 404 when deleting non-existent Pod', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.deleteNamespacedPod.mockRejectedValue(notFoundError);

      await expect(manager.deletePod('oc-nonexistent')).resolves.not.toThrow();
    });

    it('should handle 404 when deleting non-existent ConfigMap', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.deleteNamespacedConfigMap.mockRejectedValue(notFoundError);

      await expect(manager.deletePod('oc-test1')).resolves.not.toThrow();
    });
  });

  // ==================== Pod Status ====================

  describe('Pod Status', () => {
    it('should return null for non-existent Pod (404)', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.readNamespacedPod.mockRejectedValue(notFoundError);

      const status = await manager.getPodStatus('oc-nonexistent');
      expect(status).toBeNull();
    });

    it('should parse Running + Ready Pod status', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: {
          status: {
            phase: 'Running',
            podIP: '10.244.1.1',
            startTime: new Date('2026-01-01T00:00:00Z'),
            conditions: [{ type: 'Ready', status: 'True' }],
            containerStatuses: [{
              name: 'openclaw', ready: true, restartCount: 0,
              state: { running: { startedAt: '2026-01-01T00:00:00Z' } },
            }],
          },
          spec: { nodeName: 'node-1' },
        },
      });

      const status = await manager.getPodStatus('oc-test1');
      expect(status).not.toBeNull();
      expect(status!.phase).toBe('Running');
      expect(status!.ready).toBe(true);
      expect(status!.podIP).toBe('10.244.1.1');
      expect(status!.node).toBe('node-1');
      expect(status!.containerStatus).toBeDefined();
      expect(status!.containerStatus!.ready).toBe(true);
      expect(status!.containerStatus!.restartCount).toBe(0);
      expect(status!.containerStatus!.state).toBe('running');
    });

    it('should parse Pending Pod status', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: {
          status: { phase: 'Pending', conditions: [{ type: 'Initialized', status: 'True' }] },
          spec: { nodeName: null },
        },
      });

      const status = await manager.getPodStatus('oc-pending');
      expect(status).not.toBeNull();
      expect(status!.phase).toBe('Pending');
      expect(status!.ready).toBe(false);
    });

    it('should parse Failed Pod status', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: {
          status: {
            phase: 'Failed', conditions: [],
            containerStatuses: [{
              name: 'openclaw', ready: false, restartCount: 3,
              state: { terminated: { reason: 'OOMKilled', exitCode: 137 } },
            }],
          },
          spec: {},
        },
      });

      const status = await manager.getPodStatus('oc-failed');
      expect(status!.phase).toBe('Failed');
      expect(status!.containerStatus!.reason).toBe('OOMKilled');
      expect(status!.containerStatus!.restartCount).toBe(3);
    });

    it('should parse container waiting state', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: {
          status: {
            phase: 'Pending', conditions: [],
            containerStatuses: [{
              name: 'openclaw', ready: false, restartCount: 0,
              state: { waiting: { reason: 'ImagePullBackOff' } },
            }],
          },
          spec: {},
        },
      });

      const status = await manager.getPodStatus('oc-waiting');
      expect(status!.containerStatus!.state).toBe('waiting');
      expect(status!.containerStatus!.reason).toBe('ImagePullBackOff');
    });
  });

  // ==================== Instance Status Mapping ====================

  describe('Instance Status Mapping', () => {
    it('should map Running+Ready to "running"', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: { status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'True' }] }, spec: {} },
      });
      expect(await manager.getInstanceStatus('oc-running')).toBe('running');
    });

    it('should map Running+notReady to "creating"', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: { status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'False' }] }, spec: {} },
      });
      expect(await manager.getInstanceStatus('oc-starting')).toBe('creating');
    });

    it('should map Pending to "creating"', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: { status: { phase: 'Pending', conditions: [] }, spec: {} },
      });
      expect(await manager.getInstanceStatus('oc-pending')).toBe('creating');
    });

    it('should map Succeeded to "stopped"', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: { status: { phase: 'Succeeded', conditions: [] }, spec: {} },
      });
      expect(await manager.getInstanceStatus('oc-done')).toBe('stopped');
    });

    it('should map Failed to "error"', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: { status: { phase: 'Failed', conditions: [] }, spec: {} },
      });
      expect(await manager.getInstanceStatus('oc-error')).toBe('error');
    });

    it('should map Unknown to "error"', async () => {
      mockApi.readNamespacedPod.mockResolvedValue({
        body: { status: { phase: 'Unknown', conditions: [] }, spec: {} },
      });
      expect(await manager.getInstanceStatus('oc-unknown')).toBe('error');
    });

    it('should map non-existent Pod to "stopped"', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.readNamespacedPod.mockRejectedValue(notFoundError);
      expect(await manager.getInstanceStatus('oc-nonexistent')).toBe('stopped');
    });
  });

  // ==================== Service Management ====================

  describe('Service Management', () => {
    it('should create Service with correct selector and port', async () => {
      await manager.createService('oc-test1');

      expect(mockApi.createNamespacedService).toHaveBeenCalledWith('test-namespace', expect.objectContaining({
        metadata: expect.objectContaining({
          name: 'openclaw-oc-test1',
          labels: { app: 'openclaw', instance: 'oc-test1' },
        }),
        spec: expect.objectContaining({
          selector: { app: 'openclaw', instance: 'oc-test1' },
          ports: [{ port: 18789, targetPort: 18789, protocol: 'TCP', name: 'gateway' }],
        }),
      }));
    });

    it('should delete Service', async () => {
      await manager.deleteService('oc-test1');
      expect(mockApi.deleteNamespacedService).toHaveBeenCalledWith('openclaw-oc-test1', 'test-namespace');
    });

    it('should handle 404 when deleting non-existent Service', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.deleteNamespacedService.mockRejectedValue(notFoundError);
      await expect(manager.deleteService('oc-nonexistent')).resolves.not.toThrow();
    });
  });

  // ==================== PVC Management ====================

  describe('PVC Management', () => {
    it('should create PVC with correct size and storageClass', async () => {
      await manager.createPVC('test-pvc', '5Gi');

      expect(mockApi.createNamespacedPersistentVolumeClaim).toHaveBeenCalledWith('test-namespace', expect.objectContaining({
        metadata: expect.objectContaining({
          name: 'test-pvc',
          labels: { app: 'openclaw' },
        }),
        spec: expect.objectContaining({
          accessModes: ['ReadWriteOnce'],
          storageClassName: 'managed-csi',
          resources: { requests: { storage: '5Gi' } },
        }),
      }));
    });

    it('should delete PVC', async () => {
      await manager.deletePVC('test-pvc');
      expect(mockApi.deleteNamespacedPersistentVolumeClaim).toHaveBeenCalledWith('test-pvc', 'test-namespace');
    });

    it('should handle 404 when deleting non-existent PVC', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.deleteNamespacedPersistentVolumeClaim.mockRejectedValue(notFoundError);
      await expect(manager.deletePVC('nonexistent')).resolves.not.toThrow();
    });

    it('should create both config and workspace PVCs', async () => {
      await manager.createInstancePVCs('oc-pvctest');

      expect(mockApi.readNamespace).toHaveBeenCalled();
      expect(mockApi.createNamespacedPersistentVolumeClaim).toHaveBeenCalledTimes(2);
    });

    it('should only delete PVCs when removeData is true', async () => {
      await manager.deleteInstancePVCs('oc-test', false);
      expect(mockApi.deleteNamespacedPersistentVolumeClaim).not.toHaveBeenCalled();

      await manager.deleteInstancePVCs('oc-test', true);
      expect(mockApi.deleteNamespacedPersistentVolumeClaim).toHaveBeenCalledTimes(2);
    });
  });

  // ==================== List Pods ====================

  describe('List Pods', () => {
    it('should list OpenClaw Pods with labelSelector', async () => {
      mockApi.listNamespacedPod.mockResolvedValue({
        body: {
          items: [
            {
              metadata: { labels: { instance: 'oc-abc' } },
              status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'True' }] },
              spec: {},
            },
            {
              metadata: { labels: { instance: 'oc-xyz' } },
              status: { phase: 'Pending', conditions: [] },
              spec: {},
            },
          ],
        },
      });

      const pods = await manager.listPods();

      expect(pods).toHaveLength(2);
      expect(pods[0].instanceId).toBe('oc-abc');
      expect(pods[0].status.phase).toBe('Running');
      expect(pods[1].instanceId).toBe('oc-xyz');
      expect(pods[1].status.phase).toBe('Pending');
    });

    it('should filter out Pods without instance label', async () => {
      mockApi.listNamespacedPod.mockResolvedValue({
        body: {
          items: [
            { metadata: { labels: { instance: 'oc-abc' } }, status: { phase: 'Running', conditions: [] }, spec: {} },
            { metadata: { labels: {} }, status: { phase: 'Running', conditions: [] }, spec: {} },
          ],
        },
      });

      const pods = await manager.listPods();
      expect(pods).toHaveLength(1);
      expect(pods[0].instanceId).toBe('oc-abc');
    });
  });

  // ==================== Pod Logs ====================

  describe('Pod Logs', () => {
    it('should get Pod logs', async () => {
      const logs = await manager.getPodLogs('oc-test1', 50);
      expect(logs).toBe('log line 1\nlog line 2');
      expect(mockApi.readNamespacedPodLog).toHaveBeenCalledWith(
        'openclaw-oc-test1', 'test-namespace', 'openclaw',
        undefined, false, undefined, undefined, undefined, undefined, 50
      );
    });

    it('should return "Pod not found" for 404', async () => {
      const notFoundError = new Error('Not found') as any;
      notFoundError.response = { statusCode: 404 };
      mockApi.readNamespacedPodLog.mockRejectedValue(notFoundError);
      expect(await manager.getPodLogs('oc-nonexistent')).toBe('Pod not found');
    });
  });

  // ==================== HTTPS Agent ====================

  describe('HTTPS Agent', () => {
    it('should create HTTPS agent with TLS verification disabled', () => {
      const agent = manager.createHttpsAgent();
      expect(agent).toBeDefined();
    });
  });

  // ==================== Test Connection ====================

  describe('Test Connection', () => {
    it('should return true when connection succeeds', async () => {
      const result = await manager.testConnection();
      expect(result).toBe(true);
    });

    it('should return false when connection fails', async () => {
      mockApi.readNamespace.mockRejectedValue(new Error('Connection refused'));
      const result = await manager.testConnection();
      expect(result).toBe(false);
    });
  });

  // ==================== Sync All Instance Status ====================

  describe('Sync All Instance Status', () => {
    it('should return status map for all Pods', async () => {
      mockApi.listNamespacedPod.mockResolvedValue({
        body: {
          items: [
            {
              metadata: { labels: { instance: 'oc-abc' } },
              status: { phase: 'Running', conditions: [{ type: 'Ready', status: 'True' }] },
              spec: {},
            },
            {
              metadata: { labels: { instance: 'oc-xyz' } },
              status: { phase: 'Failed', conditions: [] },
              spec: {},
            },
          ],
        },
      });

      const statusMap = await manager.syncAllInstanceStatus();
      expect(statusMap).toBeInstanceOf(Map);
      expect(statusMap.get('oc-abc')).toBe('running');
      expect(statusMap.get('oc-xyz')).toBe('error');
    });
  });
});
