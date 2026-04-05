/**
 * Manual mock for @kubernetes/client-node
 * Provides stub implementations for Jest unit tests without depending on jest globals
 */

export class KubeConfig {
  private clusters: Array<{ name: string; server: string }> = [];
  private users: Array<{ name: string; token: string }> = [];

  loadFromFile(_path: string): void {
    this.clusters = [{ name: 'default', server: 'https://mock-k8s-server:443' }];
    this.users = [{ name: 'default', token: 'mock-kubeconfig-token' }];
  }

  loadFromDefault(): void {
    this.clusters = [{ name: 'default', server: 'https://mock-k8s-server:443' }];
    this.users = [{ name: 'default', token: 'mock-kubeconfig-token' }];
  }

  getCurrentCluster(): { name: string; server: string } | null {
    return this.clusters[0] || null;
  }

  getCurrentUser(): { name: string; token: string } | null {
    return this.users[0] || null;
  }

  makeApiClient<T>(_clazz: new (...args: any[]) => T): T {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return {} as any;
  }
}

export class CoreV1Api {
  readNamespace() { return Promise.resolve({ body: { metadata: { name: 'test-namespace' } } }); }
  createNamespace() { return Promise.resolve({ body: {} }); }
  listNamespacedPod() { return Promise.resolve({ body: { items: [] } }); }
  createNamespacedPod() { return Promise.resolve({ body: { metadata: { name: 'openclaw-oc-test1' } } }); }
  readNamespacedPod() { return Promise.resolve({ body: { metadata: {}, status: { phase: 'Running' }, spec: {} } }); }
  deleteNamespacedPod() { return Promise.resolve({ body: {} }); }
  createNamespacedService() { return Promise.resolve({ body: { metadata: { name: 'openclaw-oc-test1' } } }); }
  deleteNamespacedService() { return Promise.resolve({ body: {} }); }
  createNamespacedPersistentVolumeClaim() { return Promise.resolve({ body: { metadata: { name: 'test-pvc' } } }); }
  deleteNamespacedPersistentVolumeClaim() { return Promise.resolve({ body: {} }); }
  createNamespacedConfigMap() { return Promise.resolve({ body: {} }); }
  deleteNamespacedConfigMap() { return Promise.resolve({ body: {} }); }
  readNamespacedPodLog() { return Promise.resolve({ body: 'log line 1\nlog line 2' }); }
  getAPIVersions() { return Promise.resolve({ data: { versions: ['v1'] } }); }
}

export class CustomObjectsApi {
  getNamespacedCustomObject() { return Promise.resolve({ body: { containers: [] } }); }
}
