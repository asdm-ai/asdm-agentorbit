/**
 * Kubernetes 管理服务
 * 封装 @kubernetes/client-node，提供 Pod/Service/PVC CRUD、日志获取、状态查询、API Server Proxy URL 生成
 * 参考 docker-manager.ts 接口设计模式
 */

import * as k8s from '@kubernetes/client-node';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';
import { WebSocket } from 'ws';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { InstanceStatus } from '../types/instance.js';
import { getImageConfigStorage } from './image-config-storage.js';

// K8s 客户端配置
export interface K8sConfig {
  kubeconfigPath?: string;
  namespace?: string;
  skipTlsVerify?: boolean;
}

// Pod 状态信息
export interface K8sPodStatus {
  phase: string;
  ready: boolean;
  podIP?: string;
  node?: string;
  startTime?: string;
  containerStatus?: {
    ready: boolean;
    restartCount: number;
    state?: string;
    reason?: string;
  };
}

// K8s 实例配置（Pod 创建参数）
export interface K8sInstanceConfig {
  instanceId: string;
  token: string;
  image?: string;
  cpu?: string;
  memory?: string;
  envVars?: Record<string, string>;
}

export class K8sManager {
  private kc: k8s.KubeConfig;
  private k8sApi: k8s.CoreV1Api;
  private namespace: string;
  private storageClass: string;
  private configStorageSize: string;
  private workspaceStorageSize: string;
  private imagePullSecret: string;
  private skipTlsVerify: boolean;
  private apiServerHost: string;
  private authToken: string;

  constructor(config?: K8sConfig) {
    this.namespace = config?.namespace || process.env.K8S_NAMESPACE || 'asdm-agentorbit';
    this.skipTlsVerify = config?.skipTlsVerify !== undefined
      ? config.skipTlsVerify
      : (process.env.K8S_SKIP_TLS_VERIFY !== 'false');
    this.storageClass = process.env.STORAGE_CLASS || 'managed-csi';
    this.configStorageSize = process.env.CONFIG_STORAGE_SIZE || '1Gi';
    this.workspaceStorageSize = process.env.WORKSPACE_STORAGE_SIZE || '10Gi';
    this.imagePullSecret = process.env.IMAGE_PULL_SECRET || 'regcred';

    // 初始化 KubeConfig
    this.kc = new k8s.KubeConfig();
    const kubeconfigPath = config?.kubeconfigPath || process.env.KUBECONFIG || undefined;
    if (kubeconfigPath) {
      this.kc.loadFromFile(kubeconfigPath);
    } else {
      this.kc.loadFromDefault();
    }

    // 获取 API Server 地址和认证 token
    const cluster = this.kc.getCurrentCluster();
    this.apiServerHost = cluster?.server || '';
    const user = this.kc.getCurrentUser();
    this.authToken = user?.token || '';

    // 创建 CoreV1Api
    this.k8sApi = this.kc.makeApiClient(k8s.CoreV1Api);
  }

  /**
   * Static method to test K8s connection with a kubeconfig string
   */
  static async testConnection(kubeconfigContent: string, _namespace?: string): Promise<boolean> {
    try {
      const kc = new k8s.KubeConfig();
      kc.loadFromString(kubeconfigContent);
      const coreApi = kc.makeApiClient(k8s.CoreV1Api);
      await coreApi.listNamespace(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined);
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Create a K8sManager from kubeconfig string (for dynamic cluster connections)
   */
  static createFromKubeconfigString(kubeconfigContent: string, namespace?: string, skipTlsVerify?: boolean): K8sManager {
    const manager = Object.create(K8sManager.prototype) as K8sManager;
    manager.namespace = namespace || 'asdm-agentorbit';
    manager.skipTlsVerify = skipTlsVerify ?? true;
    manager.storageClass = process.env.STORAGE_CLASS || 'managed-csi';
    manager.configStorageSize = process.env.CONFIG_STORAGE_SIZE || '1Gi';
    manager.workspaceStorageSize = process.env.WORKSPACE_STORAGE_SIZE || '10Gi';
    manager.imagePullSecret = process.env.IMAGE_PULL_SECRET || 'regcred';

    // Load kubeconfig from string
    manager.kc = new k8s.KubeConfig();
    manager.kc.loadFromString(kubeconfigContent);

    const cluster = manager.kc.getCurrentCluster();
    manager.apiServerHost = cluster?.server || '';
    const user = manager.kc.getCurrentUser();
    manager.authToken = user?.token || '';

    manager.k8sApi = manager.kc.makeApiClient(k8s.CoreV1Api);
    manager.defaultContainerPort = null;
    return manager;
  }

  /**
   * 初始化 K8s 连接，测试 API Server 连通性，自动创建 namespace
   */
  async initialize(): Promise<void> {
    try {
      // 确保 namespace 存在，不存在则自动创建
      await this.ensureNamespace();

      // 测试连接
      await this.k8sApi.listNamespacedPod(this.namespace, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined);
      console.log(`[k8s-manager] Connected to K8s cluster: ${this.apiServerHost}, namespace: ${this.namespace}`);
    } catch (error: any) {
      const msg = error?.response?.body?.message || error?.message || String(error);
      throw new Error(`Failed to connect to K8s cluster: ${msg}`);
    }
  }

  /**
   * 确保 namespace 存在，不存在则自动创建
   */
  async ensureNamespace(): Promise<void> {
    try {
      await this.k8sApi.readNamespace(this.namespace);
      console.log(`[k8s-manager] Namespace ${this.namespace} already exists`);
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        console.log(`[k8s-manager] Namespace ${this.namespace} not found, creating...`);
        try {
          const ns: k8s.V1Namespace = {
            apiVersion: 'v1',
            kind: 'Namespace',
            metadata: {
              name: this.namespace,
              labels: {
                'app.kubernetes.io/managed-by': 'asdm-agentorbit',
              },
            },
          };
          await this.k8sApi.createNamespace(ns);
          console.log(`[k8s-manager] Namespace ${this.namespace} created`);
        } catch (createError: any) {
          if (createError?.response?.statusCode === 409) {
            console.log(`[k8s-manager] Namespace ${this.namespace} already exists (409), continuing`);
          } else {
            const msg = createError?.response?.body?.message || createError?.message || String(createError);
            throw new Error(`Failed to create namespace ${this.namespace}: ${msg}`);
          }
        }
      } else if (error?.response?.statusCode === 403) {
        // 403 可能是没有权限读，也可能是 namespace 不存在且没有权限创建
        // 尝试创建，如果也 403 则说明是权限不足，假定 namespace 已存在
        console.log(`[k8s-manager] Cannot read namespace ${this.namespace} (403), trying to create...`);
        try {
          const ns: k8s.V1Namespace = {
            apiVersion: 'v1',
            kind: 'Namespace',
            metadata: {
              name: this.namespace,
              labels: {
                'app.kubernetes.io/managed-by': 'asdm-agentorbit',
              },
            },
          };
          await this.k8sApi.createNamespace(ns);
          console.log(`[k8s-manager] Namespace ${this.namespace} created`);
        } catch (createError: any) {
          if (createError?.response?.statusCode === 403) {
            console.log(`[k8s-manager] Cannot create namespace ${this.namespace} (403), assuming it exists`);
          } else if (createError?.response?.statusCode === 409) {
            console.log(`[k8s-manager] Namespace ${this.namespace} already exists (409)`);
          } else {
            const msg = createError?.response?.body?.message || createError?.message || String(createError);
            throw new Error(`Failed to create namespace ${this.namespace}: ${msg}`);
          }
        }
      } else {
        throw error;
      }
    }
  }

  /**
   * 测试 K8s 连接
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.initialize();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 获取 K8s 集群信息
   */
  async getClusterInfo(): Promise<any> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (this.k8sApi as any).getAPIVersions();
      return {
        apiServer: this.apiServerHost,
        namespace: this.namespace,
        versions: result?.data?.versions || [],
      };
    } catch (error) {
      throw new Error(`Failed to get cluster info: ${error}`);
    }
  }

  // ==================== Pod 管理 ====================

  /**
   * Create an OpenClaw Pod
   * Uses ImageConfig from images.json for all container runtime settings
   */
  async createPod(config: K8sInstanceConfig): Promise<any> {
    const podName = this.getPodName(config.instanceId);

    // Resolve image config from images.json
    const imageConfigStorage = getImageConfigStorage();
    const imageConfig = await imageConfigStorage.resolveImageConfig(config.image);
    const image = imageConfig.image;

    // Prepare environment variables
    // Build from imageConfig.templateEnvVars (primary) + model env vars (from instance config)
    const envVars = this.getEnvVarsFromImageConfig(imageConfig, config);
    envVars.push({ name: 'OPENCLAW_API_KEY', value: config.token });
    // Override OPENCLAW_GATEWAY_PASSWORD with instance token for WS proxy auth consistency
    // (Docker mode also uses instance.token as OPENCLAW_GATEWAY_PASSWORD)
    envVars.push({ name: 'OPENCLAW_GATEWAY_PASSWORD', value: config.token });
    envVars.push({ name: 'OPENCLAW_CONFIG_PATH', value: imageConfig.configFilePath });

    // Parse resource limits
    const memoryLimit = this.parseMemory(config.memory || imageConfig.defaultMemory);
    const memoryRequest = Math.floor(memoryLimit / 2);
    const cpuLimit = this.parseCpu(config.cpu || imageConfig.defaultCpu);
    const cpuRequest = Math.floor(cpuLimit / 2);

    // Calculate heap limit based on memory
    const heapLimitMB = Math.floor((memoryLimit * 0.7) / (1024 * 1024));
    envVars.push({ name: 'NODE_OPTIONS', value: `--max-old-space-size=${heapLimitMB}` });

    // Render openclaw.json template and create ConfigMap
    const configMapName = this.getConfigMapName(config.instanceId);
    await this.createConfigMapFromTemplate(configMapName, config.instanceId, envVars);

    // initContainer: copy config file + fix permissions
    const initContainer: k8s.V1Container = {
      name: 'init-permissions',
      image: image,
      command: [
        'sh', '-c',
        [
          `# If config file does not exist, copy from ConfigMap mount`,
          `if [ ! -f ${imageConfig.configFilePath} ]; then`,
          `  cp /config/openclaw.json ${imageConfig.configFilePath}`,
          `  echo "[init] Copied openclaw.json from ConfigMap"`,
          `else`,
          `  echo "[init] openclaw.json already exists, skipping"`,
          `fi`,
          `chown -R 1000:1000 ${imageConfig.configMountPath} ${imageConfig.workspaceMountPath}`,
          `chmod -R 755 ${imageConfig.configMountPath} ${imageConfig.workspaceMountPath}`,
        ].join('\n'),
      ],
      volumeMounts: [
        { name: 'config', mountPath: imageConfig.configMountPath },
        { name: 'workspace', mountPath: imageConfig.workspaceMountPath },
        { name: 'configmap', mountPath: '/config' },
      ],
      securityContext: { runAsUser: 0 },
    };

    // K8s probe config from image config
    const k8sProbes = imageConfig.k8sDefaults;

    // Main container
    const mainContainer: k8s.V1Container = {
      name: 'openclaw',
      image: image,
      command: imageConfig.command,
      ports: [{ containerPort: imageConfig.containerPort, name: 'gateway', protocol: 'TCP' }],
      env: envVars,
      resources: {
        requests: { cpu: `${cpuRequest / 1e9}`, memory: `${memoryRequest}` },
        limits: { cpu: `${cpuLimit / 1e9}`, memory: `${memoryLimit}` },
      },
      volumeMounts: [
        { name: 'config', mountPath: imageConfig.configMountPath },
        { name: 'workspace', mountPath: imageConfig.workspaceMountPath },
      ],
      securityContext: {
        runAsUser: 1000,
        runAsGroup: 1000,
        runAsNonRoot: true,
      },
      livenessProbe: {
        httpGet: k8sProbes.livenessProbe.httpGet,
        initialDelaySeconds: k8sProbes.livenessProbe.initialDelaySeconds,
        periodSeconds: k8sProbes.livenessProbe.periodSeconds,
        timeoutSeconds: k8sProbes.livenessProbe.timeoutSeconds,
        failureThreshold: k8sProbes.livenessProbe.failureThreshold,
      },
      readinessProbe: {
        httpGet: k8sProbes.readinessProbe.httpGet,
        initialDelaySeconds: k8sProbes.readinessProbe.initialDelaySeconds,
        periodSeconds: k8sProbes.readinessProbe.periodSeconds,
        timeoutSeconds: k8sProbes.readinessProbe.timeoutSeconds,
        failureThreshold: k8sProbes.readinessProbe.failureThreshold,
      },
    };

    const pod: k8s.V1Pod = {
      apiVersion: 'v1',
      kind: 'Pod',
      metadata: {
        name: podName,
        namespace: this.namespace,
        labels: {
          app: 'openclaw',
          instance: config.instanceId,
        },
      },
      spec: {
        restartPolicy: 'Always',
        imagePullSecrets: [{ name: this.imagePullSecret }],
        initContainers: [initContainer],
        containers: [mainContainer],
        volumes: [
          {
            name: 'config',
            persistentVolumeClaim: {
              claimName: this.getPvcConfigName(config.instanceId),
            },
          },
          {
            name: 'workspace',
            persistentVolumeClaim: {
              claimName: this.getPvcWorkspaceName(config.instanceId),
            },
          },
          {
            name: 'configmap',
            configMap: {
              name: configMapName,
            },
          },
        ],
      },
    };

    try {
      const result = await this.k8sApi.createNamespacedPod(this.namespace, pod);
      console.log(`[k8s-manager] Pod created: ${podName}`);
      return result.body;
    } catch (error: any) {
      const msg = error?.response?.body?.message || error?.message || String(error);
      throw new Error(`Failed to create Pod ${podName}: ${msg}`);
    }
  }

  /**
   * 删除 Pod 及关联的 ConfigMap
   */
  async deletePod(instanceId: string): Promise<void> {
    const podName = this.getPodName(instanceId);
    try {
      await this.k8sApi.deleteNamespacedPod(podName, this.namespace);
      console.log(`[k8s-manager] Pod deleted: ${podName}`);
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        console.log(`[k8s-manager] Pod ${podName} not found (already deleted)`);
      } else {
        const msg = error?.response?.body?.message || error?.message || String(error);
        throw new Error(`Failed to delete Pod ${podName}: ${msg}`);
      }
    }

    // 同时删除 ConfigMap
    const configMapName = this.getConfigMapName(instanceId);
    try {
      await this.k8sApi.deleteNamespacedConfigMap(configMapName, this.namespace);
      console.log(`[k8s-manager] ConfigMap deleted: ${configMapName}`);
    } catch (error: any) {
      if (error?.response?.statusCode !== 404) {
        console.warn(`[k8s-manager] Failed to delete ConfigMap ${configMapName}: ${error?.message}`);
      }
    }
  }

  /**
   * 获取 Pod 状态
   */
  async getPodStatus(instanceId: string): Promise<K8sPodStatus | null> {
    const podName = this.getPodName(instanceId);
    try {
      const result = await this.k8sApi.readNamespacedPod(podName, this.namespace);
      return this.parsePodStatus(result.body);
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * 列出所有 OpenClaw Pod
   */
  async listPods(): Promise<Array<{ instanceId: string; status: K8sPodStatus }>> {
    try {
      const result = await this.k8sApi.listNamespacedPod(
        this.namespace,
        undefined, // pretty
        undefined, // allowWatchBookmarks
        undefined, // _continue
        undefined, // fieldSelector
        'app=openclaw', // labelSelector
      );

      return (result.body.items || []).map(pod => ({
        instanceId: pod.metadata?.labels?.instance || '',
        status: this.parsePodStatus(pod),
      })).filter(item => item.instanceId);
    } catch (error) {
      throw new Error(`Failed to list OpenClaw pods: ${error}`);
    }
  }

  /**
   * 获取 Pod 日志
   */
  async getPodLogs(instanceId: string, tailLines: number = 100): Promise<string> {
    const podName = this.getPodName(instanceId);
    try {
      const result = await this.k8sApi.readNamespacedPodLog(
        podName,
        this.namespace,
        'openclaw',
        undefined, false, undefined, undefined,
        undefined, undefined,
        tailLines
      );
      return result.body;
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        return 'Pod not found';
      }
      throw new Error(`Failed to get Pod logs: ${error}`);
    }
  }

  /**
   * 获取 Pod 容器资源统计
   * 优先通过 metrics-server 获取实际使用量，不可用时降级返回基于 resource limits 的估算值
   */
  async getPodStats(instanceId: string): Promise<{
    cpuPercent: number;
    memoryUsage: number;
    memoryLimit: number;
    memoryPercent: number;
    pids: number;
  } | null> {
    const podName = this.getPodName(instanceId);

    try {
      // 获取 Pod spec 中的 resource limits 作为上限
      const pod = await this.k8sApi.readNamespacedPod(podName, this.namespace);
      const container = pod.body.spec?.containers?.find(c => c.name === 'openclaw');
      if (!container) return null;

      const memoryLimitBytes = this.parseMemory(
        container.resources?.limits?.memory?.toString() || '4Gi'
      );
      const cpuLimitNano = this.parseCpu(
        container.resources?.limits?.cpu?.toString() || '2'
      );

      // 尝试通过 metrics-server 获取实际使用量
      try {
        const metricsApi = this.kc.makeApiClient(k8s.CustomObjectsApi);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { body: podMetrics }: any = await metricsApi.getNamespacedCustomObject(
          'metrics.k8s.io', 'v1beta1', this.namespace, 'pods', podName
        );

        const containerMetrics = podMetrics?.containers?.find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (c: any) => c.name === 'openclaw'
        );

        if (containerMetrics?.usage) {
          const memoryUsageBytes = this.parseMemory(containerMetrics.usage.memory);
          const cpuUsageNano = this.parseCpu(containerMetrics.usage.cpu);
          const cpuPercent = cpuLimitNano > 0 ? Math.round((cpuUsageNano / cpuLimitNano) * 100) : 0;
          const memoryPercent = memoryLimitBytes > 0 ? Math.round((memoryUsageBytes / memoryLimitBytes) * 100) : 0;

          return {
            cpuPercent: Math.min(cpuPercent, 100),
            memoryUsage: memoryUsageBytes,
            memoryLimit: memoryLimitBytes,
            memoryPercent: Math.min(memoryPercent, 100),
            pids: 0,
          };
        }
      } catch {
        // metrics-server 不可用，使用降级方案
      }

      // 降级：返回 limits 作为参考值
      return {
        cpuPercent: 0,
        memoryUsage: 0,
        memoryLimit: memoryLimitBytes,
        memoryPercent: 0,
        pids: 0,
      };
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        return null;
      }
      console.warn(`[k8s-manager] Failed to get stats for ${podName}: ${error?.message}`);
      return null;
    }
  }

  /**
   * 等待 Pod 就绪
   */
  async waitForPodReady(instanceId: string, timeout: number = 180000): Promise<boolean> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const status = await this.getPodStatus(instanceId);
      if (!status) {
        throw new Error(`Pod ${this.getPodName(instanceId)} not found`);
      }

      // Pod Running + Ready
      if (status.phase === 'Running' && status.ready) {
        return true;
      }

      // Pod Failed
      if (status.phase === 'Failed') {
        throw new Error(`Pod ${this.getPodName(instanceId)} failed: ${status.containerStatus?.reason || 'Unknown'}`);
      }

      // 等待后重试
      await new Promise(resolve => setTimeout(resolve, 3000));
    }

    throw new Error(`Pod ${this.getPodName(instanceId)} readiness timeout after ${timeout / 1000}s`);
  }

  /**
   * 将 Pod 状态映射为 InstanceStatus
   */
  async getInstanceStatus(instanceId: string): Promise<InstanceStatus> {
    const podStatus = await this.getPodStatus(instanceId);
    if (!podStatus) {
      return 'stopped';
    }

    switch (podStatus.phase) {
      case 'Pending':
        // 如果有 Initialized=True，则是 creating（等待调度/镜像拉取）
        return 'creating';
      case 'Running':
        return podStatus.ready ? 'running' : 'creating';
      case 'Succeeded':
        return 'stopped';
      case 'Failed':
        return 'error';
      case 'Unknown':
        return 'error';
      default:
        return 'stopped';
    }
  }

  // ==================== Service 管理 ====================

  /**
   * Create a ClusterIP Service
   */
  async createService(instanceId: string): Promise<any> {
    const serviceName = this.getServiceName(instanceId);

    // Resolve image config for the container port
    const imageConfigStorage = getImageConfigStorage();
    const imageConfig = await imageConfigStorage.getDefaultImageConfig();
    const port = imageConfig.containerPort;

    const service: k8s.V1Service = {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: {
        name: serviceName,
        namespace: this.namespace,
        labels: {
          app: 'openclaw',
          instance: instanceId,
        },
      },
      spec: {
        selector: {
          app: 'openclaw',
          instance: instanceId,
        },
        ports: [{
          port,
          targetPort: port,
          protocol: 'TCP',
          name: 'gateway',
        }],
        // Default ClusterIP
      },
    };

    try {
      const result = await this.k8sApi.createNamespacedService(this.namespace, service);
      console.log(`[k8s-manager] Service created: ${serviceName}`);
      return result.body;
    } catch (error: any) {
      const msg = error?.response?.body?.message || error?.message || String(error);
      throw new Error(`Failed to create Service ${serviceName}: ${msg}`);
    }
  }

  /**
   * 删除 Service
   */
  async deleteService(instanceId: string): Promise<void> {
    const serviceName = this.getServiceName(instanceId);
    try {
      await this.k8sApi.deleteNamespacedService(serviceName, this.namespace);
      console.log(`[k8s-manager] Service deleted: ${serviceName}`);
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        console.log(`[k8s-manager] Service ${serviceName} not found (already deleted)`);
        return;
      }
      const msg = error?.response?.body?.message || error?.message || String(error);
      throw new Error(`Failed to delete Service ${serviceName}: ${msg}`);
    }
  }

  // ==================== PVC 管理 ====================

  /**
   * 创建 PVC
   */
  async createPVC(name: string, size: string): Promise<any> {
    const pvc: k8s.V1PersistentVolumeClaim = {
      apiVersion: 'v1',
      kind: 'PersistentVolumeClaim',
      metadata: {
        name: name,
        namespace: this.namespace,
        labels: {
          app: 'openclaw',
        },
      },
      spec: {
        accessModes: ['ReadWriteOnce'],
        resources: {
          requests: {
            storage: size,
          },
        },
        storageClassName: this.storageClass,
      },
    };

    try {
      const result = await this.k8sApi.createNamespacedPersistentVolumeClaim(this.namespace, pvc);
      console.log(`[k8s-manager] PVC created: ${name} (${size})`);
      return result.body;
    } catch (error: any) {
      const msg = error?.response?.body?.message || error?.message || String(error);
      throw new Error(`Failed to create PVC ${name}: ${msg}`);
    }
  }

  /**
   * 删除 PVC
   */
  async deletePVC(name: string): Promise<void> {
    try {
      await this.k8sApi.deleteNamespacedPersistentVolumeClaim(name, this.namespace);
      console.log(`[k8s-manager] PVC deleted: ${name}`);
    } catch (error: any) {
      if (error?.response?.statusCode === 404) {
        console.log(`[k8s-manager] PVC ${name} not found (already deleted)`);
        return;
      }
      const msg = error?.response?.body?.message || error?.message || String(error);
      throw new Error(`Failed to delete PVC ${name}: ${msg}`);
    }
  }

  /**
   * 为实例创建 Config 和 Workspace PVC
   */
  async createInstancePVCs(instanceId: string): Promise<{ pvcConfigName: string; pvcWorkspaceName: string }> {
    // 确保 namespace 存在
    await this.ensureNamespace();

    const pvcConfigName = this.getPvcConfigName(instanceId);
    const pvcWorkspaceName = this.getPvcWorkspaceName(instanceId);

    await this.createPVC(pvcConfigName, this.configStorageSize);
    await this.createPVC(pvcWorkspaceName, this.workspaceStorageSize);

    return { pvcConfigName, pvcWorkspaceName };
  }

  /**
   * 删除实例的 PVC（根据 removeData 参数决定）
   */
  async deleteInstancePVCs(instanceId: string, removeData: boolean = false): Promise<void> {
    if (!removeData) return;

    const pvcConfigName = this.getPvcConfigName(instanceId);
    const pvcWorkspaceName = this.getPvcWorkspaceName(instanceId);

    await this.deletePVC(pvcConfigName);
    await this.deletePVC(pvcWorkspaceName);
  }

  // ==================== 网络接口（用于代理层） ====================

  /**
   * Return HTTP proxy target URL (K8s API Server Service Proxy)
   * Format: https://{api-server}/api/v1/namespaces/{ns}/services/{svc}:{port}/proxy/{path}
   */
  getServiceProxyUrl(instanceId: string, path: string = '/'): string {
    const serviceName = this.getServiceName(instanceId);
    const basePath = path.startsWith('/') ? path : `/${path}`;
    // Use default port from image config; for proxy URL generation this is acceptable
    const port = this.getDefaultContainerPort();
    return `${this.apiServerHost}/api/v1/namespaces/${this.namespace}/services/${serviceName}:${port}/proxy${basePath}`;
  }

  /**
   * Return WebSocket proxy target URL
   * Format: wss://{api-server}/api/v1/namespaces/{ns}/services/{svc}:{port}/proxy/ws
   */
  getServiceProxyWsUrl(instanceId: string, wsPath: string = '/ws'): string {
    const serviceName = this.getServiceName(instanceId);
    const wsBase = this.apiServerHost.replace(/^https:/, 'wss:');
    const path = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
    const port = this.getDefaultContainerPort();
    return `${wsBase}/api/v1/namespaces/${this.namespace}/services/${serviceName}:${port}/proxy${path}`;
  }

  /**
   * Get default container port synchronously (for URL generation)
   * Falls back to 18789 if image config is not available
   */
  private defaultContainerPort: number | null = null;
  private getDefaultContainerPort(): number {
    if (this.defaultContainerPort !== null) return this.defaultContainerPort;
    // Synchronous fallback; the actual port will be resolved from image config during Pod creation
    // For proxy URL generation, we use the default port
    return 18789;
  }

  /**
   * Set the default container port (called after image config is loaded)
   */
  setDefaultContainerPort(port: number): void {
    this.defaultContainerPort = port;
  }

  /**
   * 获取认证 Token
   */
  getAuthToken(): string {
    return this.authToken;
  }

  /**
   * 获取 K8s API Server 地址
   */
  getApiServer(): string {
    return this.apiServerHost;
  }

  /**
   * 创建携带认证的 HTTPS Agent（用于 axios 代理）
   */
  createHttpsAgent(): https.Agent {
    return new https.Agent({
      rejectUnauthorized: !this.skipTlsVerify,
    });
  }

  /**
   * 创建携带认证的 WebSocket 代理 Agent（用于 ws）
   */
  createProxyAgent(): HttpsProxyAgent<string> | undefined {
    // 如果不需要跳过 TLS，则不需要 proxy agent
    if (!this.skipTlsVerify) return undefined;

    // 使用 https-proxy-agent 创建跳过 TLS 验证的 agent
    const agent = new HttpsProxyAgent(this.apiServerHost, {
      rejectUnauthorized: false,
    });
    return agent;
  }

  /**
   * 创建携带认证的 WebSocket 连接
   * Uses https.Agent with rejectUnauthorized for self-signed K8s API Server certs
   */
  createProxyWebSocket(instanceId: string, wsPath: string = '/ws'): WebSocket {
    const url = this.getServiceProxyWsUrl(instanceId, wsPath);
    const token = this.getAuthToken();

    const options: WebSocket.ClientOptions = {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };

    // K8s API Server typically uses self-signed certificates
    // ws library requires rejectUnauthorized to be set via an https.Agent, not as a top-level option
    if (this.skipTlsVerify) {
      options.agent = new https.Agent({
        rejectUnauthorized: false,
      });
    }

    return new WebSocket(url, options);
  }

  // ==================== 批量同步 ====================

  /**
   * 批量同步所有 K8s 实例的 Pod 状态
   * 返回 Map<instanceId, InstanceStatus>
   */
  async syncAllInstanceStatus(): Promise<Map<string, InstanceStatus>> {
    const statusMap = new Map<string, InstanceStatus>();
    const pods = await this.listPods();

    for (const pod of pods) {
      const instanceStatus = this.mapPodPhaseToInstanceStatus(pod.status);
      statusMap.set(pod.instanceId, instanceStatus);
    }

    return statusMap;
  }

  // ==================== 辅助方法 ====================

  getPodName(instanceId: string): string {
    return `openclaw-${instanceId}`;
  }

  getServiceName(instanceId: string): string {
    return `openclaw-${instanceId}`;
  }

  getPvcConfigName(instanceId: string): string {
    return `openclaw-${instanceId}-config`;
  }

  getPvcWorkspaceName(instanceId: string): string {
    return `openclaw-${instanceId}-workspace`;
  }

  /**
   * 解析 Pod 状态为结构化对象
   */
  private parsePodStatus(pod: k8s.V1Pod): K8sPodStatus {
    const phase = pod.status?.phase || 'Unknown';
    const conditions = pod.status?.conditions || [];
    const ready = conditions.some(c => c.type === 'Ready' && c.status === 'True');

    // 容器状态
    const containerStatuses = pod.status?.containerStatuses || [];
    const mainContainer = containerStatuses.find(c => c.name === 'openclaw');
    let containerStatusInfo: K8sPodStatus['containerStatus'] = undefined;
    if (mainContainer) {
      const state = mainContainer.state;
      let stateStr: string | undefined;
      let reason: string | undefined;
      if (state?.running) stateStr = 'running';
      else if (state?.waiting) { stateStr = 'waiting'; reason = state.waiting.reason; }
      else if (state?.terminated) { stateStr = 'terminated'; reason = state.terminated.reason; }

      containerStatusInfo = {
        ready: mainContainer.ready || false,
        restartCount: mainContainer.restartCount || 0,
        state: stateStr,
        reason,
      };
    }

    return {
      phase,
      ready,
      podIP: pod.status?.podIP,
      node: pod.spec?.nodeName,
      startTime: pod.status?.startTime?.toISOString(),
      containerStatus: containerStatusInfo,
    };
  }

  /**
   * 将 Pod phase 映射为 InstanceStatus
   */
  private mapPodPhaseToInstanceStatus(podStatus: K8sPodStatus): InstanceStatus {
    switch (podStatus.phase) {
      case 'Pending':
        return 'creating';
      case 'Running':
        return podStatus.ready ? 'running' : 'creating';
      case 'Succeeded':
        return 'stopped';
      case 'Failed':
        return 'error';
      case 'Unknown':
        return 'error';
      default:
        return 'stopped';
    }
  }

  /**
   * 获取 ConfigMap 名称
   */
  private getConfigMapName(instanceId: string): string {
    return `openclaw-${instanceId}-configmap`;
  }

  /**
   * 从模板渲染 openclaw.json 并创建 ConfigMap
   */
  private async createConfigMapFromTemplate(
    configMapName: string,
    instanceId: string,
    envVars: Array<{ name: string; value: string }>
  ): Promise<void> {
    // 先尝试删除已有的 ConfigMap（幂等）
    try {
      await this.k8sApi.deleteNamespacedConfigMap(configMapName, this.namespace);
      console.log(`[k8s-manager] Deleted existing ConfigMap: ${configMapName}`);
    } catch (error: any) {
      // 404 = 不存在，忽略
      if (error?.response?.statusCode !== 404) {
        console.warn(`[k8s-manager] Failed to delete ConfigMap ${configMapName}: ${error?.message}`);
      }
    }

    // 渲染 openclaw.json 模板
    const configContent = this.renderOpenclawConfig(envVars);

    // 创建 ConfigMap
    const configMap: k8s.V1ConfigMap = {
      apiVersion: 'v1',
      kind: 'ConfigMap',
      metadata: {
        name: configMapName,
        namespace: this.namespace,
        labels: {
          app: 'openclaw',
          instance: instanceId,
        },
      },
      data: {
        'openclaw.json': configContent,
      },
    };

    try {
      await this.k8sApi.createNamespacedConfigMap(this.namespace, configMap);
      console.log(`[k8s-manager] ConfigMap created: ${configMapName}`);
    } catch (error: any) {
      throw new Error(`Failed to create ConfigMap ${configMapName}: ${error?.response?.body?.message || error?.message}`);
    }
  }

  /**
   * 从模板渲染 openclaw.json 配置文件
   */
  private renderOpenclawConfig(envVars: Array<{ name: string; value: string }>): string {
    const templatePath = path.join(process.cwd(), 'config', 'templates', 'openclaw.json');

    try {
      let template = fs.readFileSync(templatePath, 'utf-8');

      // 构建 envVars 到 value 的映射
      const envMap = new Map(envVars.map(e => [e.name, e.value]));

      // Default values for optional template variables
      const templateDefaults: Record<string, string> = {
        OPENCLAW_MAX_CONCURRENT: '4',
        OPENCLAW_SEARCH_PROVIDER: '',
        OPENCLAW_SEARCH_API_KEY: '',
      };

      // Replace all ${VAR} placeholders
      template = template.replace(/\$\{([^}]+)\}/g, (_match, varName) => {
        const value = envMap.get(varName);
        if (value !== undefined) {
          return value;
        }
        // Use default value if available, otherwise remove the placeholder
        const defaultValue = templateDefaults[varName];
        if (defaultValue !== undefined) {
          console.warn(`[k8s-manager] Template variable ${varName} not set, using default: "${defaultValue}"`);
          return defaultValue;
        }
        // For unknown variables, use empty string to avoid invalid JSON
        console.warn(`[k8s-manager] Template variable ${varName} not set and no default, replacing with empty string`);
        return '';
      });

      return template;
    } catch (error: any) {
      console.warn(`[k8s-manager] Template not found at ${templatePath}: ${error?.message}`);
      // Minimal default config
      return JSON.stringify({
        gateway: {
          mode: 'local',
          bind: 'lan',
          controlUi: {
            dangerouslyAllowHostHeaderOriginFallback: true,
          },
        },
      }, null, 2);
    }
  }

  /**
   * Build environment variables from imageConfig.templateEnvVars + instance env vars
   * Replaces the old getTemplateEnvVars() that read from process.env
   */
  private getEnvVarsFromImageConfig(
    imageConfig: any,
    config?: K8sInstanceConfig
  ): Array<{ name: string; value: string }> {
    // Start with templateEnvVars from image config
    const envVars: Array<{ name: string; value: string }> = [];
    if (imageConfig.templateEnvVars) {
      for (const [k, v] of Object.entries(imageConfig.templateEnvVars)) {
        if (v !== undefined && v !== '') {
          envVars.push({ name: k, value: v as string });
        }
      }
    }

    // Dynamic timestamp
    envVars.push({ name: 'OPENCLAW_LAST_TOUCHED_AT', value: new Date().toISOString() });

    // Instance-specific env vars (highest priority, from model config)
    if (config?.envVars) {
      for (const [k, v] of Object.entries(config.envVars)) {
        envVars.push({ name: k, value: v });
      }
    }

    return envVars;
  }

  /**
   * 解析内存配置
   * 支持 Docker 格式 ("2Gi", "512Mi") 和 K8s metrics 格式 ("522180Ki")
   * 返回字节数
   */
  private parseMemory(memory: string): number {
    const units: Record<string, number> = {
      'b': 1,
      'k': 1000, 'kb': 1000,
      'ki': 1024,
      'm': 1000 * 1000, 'mb': 1000 * 1000,
      'mi': 1024 * 1024,
      'g': 1000 * 1000 * 1000, 'gb': 1000 * 1000 * 1000,
      'gi': 1024 * 1024 * 1024,
      'ti': 1024 * 1024 * 1024 * 1024,
    };
    const match = memory.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?$/);
    if (!match) return 4 * 1024 * 1024 * 1024;
    const value = parseFloat(match[1]);
    const unit = match[2] || 'b';
    return Math.floor(value * (units[unit] || 1));
  }

  /**
   * 解析 CPU 配置
   * 支持 Docker 格式 ("2" = 2核) 和 K8s metrics 格式 ("619552n" 纳秒, "500m" 毫核)
   * 返回纳秒值
   */
  private parseCpu(cpu: string): number {
    const str = cpu.trim().toLowerCase();
    // K8s nanoseconds: "12345678n"
    if (str.endsWith('n')) {
      return parseInt(str, 10) || 0;
    }
    // K8s millicores: "500m"
    if (str.endsWith('m')) {
      return Math.floor(parseFloat(str) * 1e6);
    }
    // Docker / plain cores: "2" → 2e9 nanoseconds
    return Math.floor(parseFloat(str) * 1e9);
  }
}

// 导出单例
let k8sManagerInstance: K8sManager | null = null;

export function getK8sManager(config?: K8sConfig): K8sManager {
  if (!k8sManagerInstance) {
    k8sManagerInstance = new K8sManager(config);
  }
  return k8sManagerInstance;
}
