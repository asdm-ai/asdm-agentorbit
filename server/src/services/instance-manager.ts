/**
 * Instance management service
 */

import {
  Instance,
  CreateInstanceRequest,
  InstanceStatus,
  DeploymentType,
  InstanceMetadata
} from '../types/instance.js';
import { getInstanceStorage } from './instance-storage.js';
import { getDockerManager } from './docker-manager.js';
import { getK8sManager, K8sManager } from './k8s-manager.js';
import { getInfrastructureStorage } from './infrastructure-storage.js';
import { getModelConfigStorage } from './model-config-storage.js';
import { getImageConfigStorage } from './image-config-storage.js';

export class InstanceManager {
  private storage;
  private dockerManager;
  private k8sManager;

  constructor() {
    this.storage = getInstanceStorage();
    this.dockerManager = getDockerManager();
    this.k8sManager = getK8sManager();
  }

  /**
   * Get K8sManager for a specific cluster (by infrastructure ID)
   * Returns the default singleton for backward compatibility, or creates a new one from kubeconfig
   */
  private async getK8sManagerForCluster(infrastructureId?: string): Promise<K8sManager> {
    if (!infrastructureId || infrastructureId === 'default') {
      return this.k8sManager;
    }

    const infraStorage = getInfrastructureStorage();
    const cluster = await infraStorage.getK8sClusterById(infrastructureId);
    if (!cluster) {
      throw new Error(`K8s cluster with ID ${infrastructureId} not found`);
    }

    return K8sManager.createFromKubeconfigString(
      cluster.kubeconfigContent,
      cluster.namespace,
      cluster.skipTlsVerify
    );
  }

  /**
   * 获取所有实例
   */
  async getAllInstances(): Promise<Instance[]> {
    return await this.storage.getAllInstances();
  }

  /**
   * 获取实例详情
   */
  async getInstanceById(id: string): Promise<Instance | null> {
    return await this.storage.getInstanceById(id);
  }

  /**
   * 创建新实例
   */
  async createInstance(request: CreateInstanceRequest): Promise<Instance> {
    // 生成唯一ID
    const id = this.generateInstanceId();

    // 分配端口（Docker 使用，K8s 也分配一个占位）
    const port = await this.storage.getAvailablePort();

    // 生成认证 Token
    const token = this.generateToken();

    // Determine infrastructure ID
    const infrastructureId = request.infrastructureId ||
      (request.type === 'docker' ? 'localhost' : 'default');

    // Get model config env vars from the default model provider
    const modelEnvVars = await this.getModelEnvVars();

    // Resolve image config for defaults
    const imageConfigStorage = getImageConfigStorage();
    const imageConfig = await imageConfigStorage.resolveImageConfig(request.image, request.imageConfigId);

    // Create instance object (initial status: creating)
    const now = new Date().toISOString();
    const instance: Instance = {
      id,
      name: request.name,
      type: request.type,
      status: 'creating',
      endpoint: request.type === 'kubernetes' ? `k8s://${id}` : `http://localhost:${port}`,
      port,
      token,
      infrastructureId,
      createdAt: now,
      updatedAt: now,
      metadata: {
        image: imageConfig.image,
        imageConfigId: imageConfig.id,
        cpu: request.cpu || imageConfig.defaultCpu,
        memory: request.memory || imageConfig.defaultMemory
      }
    };

    // 保存到存储
    await this.storage.createInstance(instance);

    // 根据类型创建容器/Pod
    try {
      if (request.type === 'docker') {
        // 创建 Docker 容器，注入模型配置环境变量
        const containerMetadata = await this.dockerManager.createContainer({
          name: id,
          image: instance.metadata.image!,
          port,
          token,
          cpu: request.cpu,
          memory: request.memory,
          envVars: modelEnvVars,
        });

        // 更新实例元数据
        await this.storage.updateInstanceMetadata(id, containerMetadata);

        // 等待容器健康检查通过
        await this.dockerManager.waitForHealthy(containerMetadata.containerId!);

        // Extra check: ensure Gateway service is actually reachable
        const containerName = containerMetadata.containerName;
        const ports = containerMetadata.ports || {};
        const internalPort = Object.keys(ports).find(k => ports[k] === port);
        await this.waitForGatewayReady(containerMetadata.containerId!, port, containerName, internalPort ? parseInt(internalPort) : undefined);

        // 更新状态为 running
        await this.storage.updateInstanceStatus(id, 'running');
      } else if (request.type === 'kubernetes') {
        // Create Kubernetes instance using the specified cluster's K8sManager
        const k8sMgr = await this.getK8sManagerForCluster(infrastructureId);
        const k8sMeta = await this.createK8sInstance(id, token, instance.metadata, k8sMgr, modelEnvVars);
        await this.storage.updateInstanceMetadata(id, k8sMeta);
      }
    } catch (error) {
      // 创建失败，更新状态为 error
      await this.storage.updateInstanceStatus(id, 'error');
      await this.storage.updateInstanceMetadata(id, {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }

    // 返回更新后的实例
    const updated = await this.storage.getInstanceById(id);
    return updated!;
  }

  /**
   * Get model environment variables from the default model provider
   */
  private async getModelEnvVars(): Promise<Record<string, string>> {
    try {
      const modelStorage = getModelConfigStorage();
      const defaultProvider = await modelStorage.getDefaultProvider();
      if (defaultProvider) {
        const envVars = modelStorage.providerToEnvVars(defaultProvider);
        // Convert ModelEnvVars to Record<string, string>
        return { ...envVars } as unknown as Record<string, string>;
      }
    } catch (error) {
      console.warn('[instance-manager] Failed to get model config, falling back to env vars:', error);
    }
    // Fallback: return empty object (env vars from process.env will be used by getTemplateEnvVars)
    return {};
  }

  /**
   * Create K8s instance (Pod + Service + PVC)
   */
  private async createK8sInstance(
    instanceId: string,
    token: string,
    metadata: InstanceMetadata,
    k8sMgr?: K8sManager,
    modelEnvVars?: Record<string, string>
  ): Promise<InstanceMetadata> {
    const manager = k8sMgr || this.k8sManager;

    // 1. Create PVCs
    const { pvcConfigName, pvcWorkspaceName } = await manager.createInstancePVCs(instanceId);

    try {
      // 2. Create Service
      await manager.createService(instanceId);

      // 3. Create Pod - use the already-resolved image from metadata
      await manager.createPod({
        instanceId,
        token,
        image: metadata.image,
        cpu: metadata.cpu,
        memory: metadata.memory,
        envVars: modelEnvVars,
      });

      // 4. Wait for Pod to be ready
      await manager.waitForPodReady(instanceId, 180000);

      // Update status to running
      await this.storage.updateInstanceStatus(instanceId, 'running');

      // Return metadata with K8s-specific fields, preserving image and imageConfigId
      return {
        ...metadata,
        podName: manager.getPodName(instanceId),
        namespace: manager['namespace'],
        serviceName: manager.getServiceName(instanceId),
        pvcConfigName,
        pvcWorkspaceName,
      };
    } catch (error) {
      // Creation failed, clean up created resources
      console.error(`[instance-manager] K8s instance creation failed, cleaning up: ${instanceId}`, error);
      try {
        await manager.deletePod(instanceId);
      } catch { /* ignore */ }
      try {
        await manager.deleteService(instanceId);
      } catch { /* ignore */ }
      try {
        await manager.deleteInstancePVCs(instanceId, true);
      } catch { /* ignore */ }
      throw error;
    }
  }

  /**
   * 启动实例
   */
  async startInstance(id: string): Promise<Instance> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    // 只有停止的实例才能启动
    if (instance.status === 'running') {
      throw new Error(`Instance ${id} is already running`);
    }

    try {
      if (instance.type === 'docker' && instance.metadata.containerId) {
        // 更新状态为 creating
        await this.storage.updateInstanceStatus(id, 'creating');

        // 启动 Docker 容器
        await this.dockerManager.startContainer(instance.metadata.containerId);

        // 等待容器健康
        await this.dockerManager.waitForHealthy(instance.metadata.containerId);

        // 额外检查：确保 Gateway 服务真正可用（通过代理端口检查）
        const containerName = instance.metadata.containerName;
        const ports = instance.metadata.ports || {};
        const internalPort = Object.keys(ports).find(k => ports[k] === instance.port);
        await this.waitForGatewayReady(instance.metadata.containerId, instance.port, containerName, internalPort ? parseInt(internalPort) : undefined);

        // 更新状态为 running
        await this.storage.updateInstanceStatus(id, 'running');
      } else if (instance.type === 'kubernetes') {
        // K8s 启动：重新创建 Pod（Service 和 PVC 保留）
        await this.storage.updateInstanceStatus(id, 'creating');

        // Get model env vars
        const modelEnvVars = await this.getModelEnvVars();

        // Get the correct K8sManager for this cluster
        const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);

        // 重新创建 Pod
        await k8sMgr.createPod({
          instanceId: id,
          token: instance.token,
          image: instance.metadata.image,
          cpu: instance.metadata.cpu,
          memory: instance.metadata.memory,
          envVars: modelEnvVars,
        });

        // 等待 Pod 就绪
        await k8sMgr.waitForPodReady(id, 180000);

        await this.storage.updateInstanceStatus(id, 'running');
      }
    } catch (error) {
      // 启动失败
      await this.storage.updateInstanceStatus(id, 'error');
      await this.storage.updateInstanceMetadata(id, {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }

    // 返回更新后的实例
    const updated = await this.storage.getInstanceById(id);
    return updated!;
  }

  /**
   * 停止实例
   */
  async stopInstance(id: string): Promise<Instance> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    // 只有运行中的实例才能停止
    if (instance.status !== 'running') {
      throw new Error(`Instance ${id} is not running`);
    }

    try {
      if (instance.type === 'docker' && instance.metadata.containerId) {
        // 停止 Docker 容器
        await this.dockerManager.stopContainer(instance.metadata.containerId);
      } else if (instance.type === 'kubernetes') {
        // K8s 停止：删除 Pod（保留 Service 和 PVC）
        const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);
        await k8sMgr.deletePod(id);
      }

      // 更新状态
      await this.storage.updateInstanceStatus(id, 'stopped');
    } catch (error) {
      // 停止失败
      await this.storage.updateInstanceStatus(id, 'error');
      await this.storage.updateInstanceMetadata(id, {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      throw error;
    }

    // 返回更新后的实例
    const updated = await this.storage.getInstanceById(id);
    return updated!;
  }

  /**
   * 删除实例（软删除：标记 deleted，保留记录以便后续查 PVC/Vol）
   */
  async deleteInstance(id: string, removeData: boolean = false): Promise<void> {
    const instance = await this.storage.getInstanceById(id, true);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }
    if (instance.deleted) {
      throw new Error(`Instance ${id} has already been deleted`);
    }

    try {
      if (instance.type === 'docker' && instance.metadata.containerId) {
        // 删除 Docker 容器（可选删除数据）
        await this.dockerManager.removeContainer(
          instance.metadata.containerId,
          removeData
        );
      } else if (instance.type === 'kubernetes') {
        // K8s 删除：删除 Pod + Service，按 removeData 决定是否删除 PVC
        const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);
        await k8sMgr.deletePod(id);
        await k8sMgr.deleteService(id);
        await k8sMgr.deleteInstancePVCs(id, removeData);
      }

      // 软删除：标记 deleted + deletedAt，保留记录
      await this.storage.deleteInstance(id);
    } catch (error) {
      // 即使底层资源删除失败，也标记为已删除
      try {
        await this.storage.deleteInstance(id);
      } catch (storageError) {
        console.error('Failed to soft-delete instance from storage:', storageError);
      }
      throw error;
    }
  }

  /**
   * 获取已软删除的实例列表
   */
  async getDeletedInstances(): Promise<Instance[]> {
    return await this.storage.getDeletedInstances();
  }

  /**
   * 永久删除已软删除的实例（物理移除记录）
   */
  async permanentDeleteInstance(id: string, removeData: boolean = false): Promise<void> {
    const instance = await this.storage.getInstanceById(id, true);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }
    if (!instance.deleted) {
      throw new Error(`Instance ${id} is not in deleted state`);
    }

    // 如果之前删除时未清除数据，这里可以再次清除
    if (removeData && instance.type === 'kubernetes') {
      const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);
      await k8sMgr.deleteInstancePVCs(id, true);
    }

    await this.storage.permanentDeleteInstance(id);
  }

  /**
   * 恢复已软删除的实例
   */
  async restoreInstance(id: string): Promise<Instance> {
    const instance = await this.storage.getInstanceById(id, true);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }
    if (!instance.deleted) {
      throw new Error(`Instance ${id} is not in deleted state`);
    }

    await this.storage.restoreInstance(id);
    const restored = await this.storage.getInstanceById(id);
    return restored!;
  }

  /**
   * 设置默认实例
   */
  async setDefaultInstance(id: string): Promise<Instance> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    if (instance.status !== 'running') {
      throw new Error(`Cannot set non-running instance as default`);
    }

    // 返回实例（默认实例逻辑由前端管理）
    return instance;
  }

  /**
   * 获取默认实例
   */
  async getDefaultInstance(): Promise<Instance | null> {
    return await this.storage.getDefaultInstance();
  }

  /**
   * 按类型过滤实例
   */
  async getInstancesByType(type: DeploymentType): Promise<Instance[]> {
    return await this.storage.getInstancesByType(type);
  }

  /**
   * 按状态过滤实例
   */
  async getInstancesByStatus(status: InstanceStatus): Promise<Instance[]> {
    return await this.storage.getInstancesByStatus(status);
  }

  /**
   * 更新实例元数据
   */
  async updateInstanceMetadata(id: string, metadata: Partial<InstanceMetadata>): Promise<Instance> {
    await this.storage.updateInstanceMetadata(id, metadata);
    const updated = await this.storage.getInstanceById(id);
    return updated!;
  }

  /**
   * 生成实例 ID
   */
  private generateInstanceId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `oc-${timestamp}${random}`;
  }

  /**
   * 生成认证 Token
   */
  private generateToken(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    return `sk-oc-${timestamp}${random}`;
  }

  /**
   * 验证实例名称
   */
  validateInstanceName(name: string): boolean {
    if (!name || name.trim().length === 0) {
      return false;
    }
    if (name.length > 128) {
      return false;
    }
    // 只允许字母、数字、中文、空格和部分特殊字符
    const regex = /^[\u4e00-\u9fa5a-zA-Z0-9\s\-_]+$/;
    return regex.test(name);
  }

  /**
   * 获取实例容器资源统计
   */
  async getInstanceStats(id: string): Promise<{
    cpuPercent: number;
    memoryUsage: number;
    memoryLimit: number;
    memoryPercent: number;
    pids: number;
  } | null> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    if (instance.type === 'docker' && instance.metadata.containerId) {
      const stats = await this.dockerManager.getContainerStats(instance.metadata.containerId);
      if (!stats) return null;
      return {
        cpuPercent: stats.cpuPercent,
        memoryUsage: stats.memoryUsage,
        memoryLimit: stats.memoryLimit,
        memoryPercent: stats.memoryPercent,
        pids: stats.pids,
      };
    }

    if (instance.type === 'kubernetes') {
      const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);
      const stats = await k8sMgr.getPodStats(id);
      if (!stats) return null;
      return stats;
    }

    return null;
  }

  /**
   * 等待 Gateway 服务就绪（通过健康检查端点）
   * 
   * When DOCKER_NETWORK is set (containerized deployment), uses container name + internal port.
   * Otherwise (host deployment), uses localhost + host port.
   */
  private async waitForGatewayReady(containerId: string, port: number, containerName?: string, internalPort?: number, timeout: number = 60000): Promise<void> {
    const startTime = Date.now();

    // Determine health check URL based on deployment mode
    const dockerNetwork = process.env.DOCKER_NETWORK;
    let healthUrl: string;
    if (dockerNetwork && containerName && internalPort) {
      // Containerized deployment: use Docker network DNS
      healthUrl = `http://${containerName}:${internalPort}/healthz`;
      console.log(`[instance-manager] Using Docker network URL for health check: ${healthUrl}`);
    } else {
      // Host deployment: use localhost
      healthUrl = `http://127.0.0.1:${port}/healthz`;
    }

    while (Date.now() - startTime < timeout) {
      try {
        // 使用 fetch 检查 Gateway 健康端点（使用 AbortController 实现超时）
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        
        const response = await fetch(healthUrl, {
          method: 'GET',
          signal: controller.signal,
        });
        
        clearTimeout(timeoutId);

        if (response.ok) {
          console.log(`[instance-manager] Gateway health check passed for container ${containerId}`);
          return;
        }
      } catch (error) {
        // 连接失败，继续重试
        console.log(`[instance-manager] Gateway health check failed for container ${containerId}: ${error}`);
      }

      // 等待 2 秒后重试
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    throw new Error(`Gateway health check timeout for container ${containerId}`);
  }

  /**
   * 获取实例日志
   */
  async getInstanceLogs(id: string, tail: number = 100): Promise<string> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    if (instance.type === 'docker' && instance.metadata.containerId) {
      return await this.dockerManager.getContainerLogs(
        instance.metadata.containerId,
        tail
      );
    }

    if (instance.type === 'kubernetes') {
      const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);
      return await k8sMgr.getPodLogs(id, tail);
    }

    return 'Logs not available for this instance type';
  }

  /**
   * 同步实例状态（从 Docker/K8s 同步到存储）
   */
  async syncInstanceStatus(id: string): Promise<Instance> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    if (instance.type === 'docker' && instance.metadata.containerId) {
      const containerStatus = await this.dockerManager.getContainerStatus(
        instance.metadata.containerId
      );

      if (containerStatus) {
        // 映射容器状态到实例状态
        let newStatus: InstanceStatus = instance.status;
        switch (containerStatus.status) {
          case 'running':
            newStatus = 'running';
            break;
          case 'exited':
          case 'paused':
            newStatus = 'stopped';
            break;
          case 'dead':
            newStatus = 'error';
            break;
        }

        if (newStatus !== instance.status) {
          await this.storage.updateInstanceStatus(id, newStatus);
        }
      } else {
        // 容器不存在，标记为 error
        await this.storage.updateInstanceStatus(id, 'error');
        await this.storage.updateInstanceMetadata(id, {
          error: 'Container not found'
        });
      }
    } else if (instance.type === 'kubernetes') {
      // K8s 实例状态同步
      const k8sMgr = await this.getK8sManagerForCluster(instance.infrastructureId);
      const k8sStatus = await k8sMgr.getPodStatus(id);
      if (k8sStatus) {
        const newStatus = await k8sMgr.getInstanceStatus(id);
        if (newStatus !== instance.status) {
          await this.storage.updateInstanceStatus(id, newStatus);
        }
      } else {
        // Pod 不存在，标记为 stopped
        if (instance.status === 'running' || instance.status === 'creating') {
          await this.storage.updateInstanceStatus(id, 'stopped');
        }
      }
    }

    const updated = await this.storage.getInstanceById(id);
    return updated!;
  }

  /**
   * 同步所有实例状态
   */
  async syncAllInstanceStatus(): Promise<void> {
    const instances = await this.storage.getAllInstances();
    for (const instance of instances) {
      try {
        await this.syncInstanceStatus(instance.id);
      } catch (error) {
        console.error(`[instance-manager] Failed to sync status for instance ${instance.id}:`, error);
      }
    }
  }
}

// 导出单例
let managerInstance: InstanceManager | null = null;

export function getInstanceManager(): InstanceManager {
  if (!managerInstance) {
    managerInstance = new InstanceManager();
  }
  return managerInstance;
}
