/**
 * 实例管理服务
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

export class InstanceManager {
  private storage;
  private dockerManager;

  constructor() {
    this.storage = getInstanceStorage();
    this.dockerManager = getDockerManager();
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
    
    // 分配端口
    const port = await this.storage.getAvailablePort();

    // 生成认证 Token
    const token = this.generateToken();

    // 创建实例对象（初始状态为 creating）
    const now = new Date().toISOString();
    const instance: Instance = {
      id,
      name: request.name,
      type: request.type,
      status: 'creating',
      endpoint: `http://localhost:${port}`,
      port,
      token,
      createdAt: now,
      updatedAt: now,
      metadata: {
        image: request.image || 'asdmimages.azurecr.io/openclaw/asdm-openclaw:latest',
        cpu: request.cpu || '2',
        memory: request.memory || '4Gi'
      }
    };

    // 保存到存储
    await this.storage.createInstance(instance);

    // 根据类型创建容器/Pod
    try {
      if (request.type === 'docker') {
        // 创建 Docker 容器
        const containerMetadata = await this.dockerManager.createContainer({
          name: id,
          image: instance.metadata.image!,
          port,
          token,
          cpu: request.cpu,
          memory: request.memory
        });

        // 更新实例元数据
        await this.storage.updateInstanceMetadata(id, containerMetadata);

        // 等待容器健康检查通过
        await this.dockerManager.waitForHealthy(containerMetadata.containerId!);

        // 更新状态为 running
        await this.storage.updateInstanceStatus(id, 'running');
      } else if (request.type === 'kubernetes') {
        // Kubernetes 集成将在 Phase 3 实现
        // 目前仅保存实例记录，不实际创建 Pod
        console.log('Kubernetes integration will be implemented in Phase 3');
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

        // 更新状态为 running
        await this.storage.updateInstanceStatus(id, 'running');
      } else if (instance.type === 'kubernetes') {
        // Kubernetes 集成将在 Phase 3 实现
        await this.storage.updateInstanceStatus(id, 'creating');
        // 模拟启动过程
        await new Promise(resolve => setTimeout(resolve, 1000));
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
        // Kubernetes 集成将在 Phase 3 实现
        // 模拟停止过程
        await new Promise(resolve => setTimeout(resolve, 500));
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
   * 删除实例
   */
  async deleteInstance(id: string, removeData: boolean = false): Promise<void> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    try {
      if (instance.type === 'docker' && instance.metadata.containerId) {
        // 删除 Docker 容器（可选删除数据）
        await this.dockerManager.removeContainer(
          instance.metadata.containerId,
          removeData
        );
      } else if (instance.type === 'kubernetes') {
        // Kubernetes 集成将在 Phase 3 实现
        // 模拟删除过程
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      // 从存储中删除实例记录
      await this.storage.deleteInstance(id);
    } catch (error) {
      // 即使容器删除失败，也尝试从存储中移除记录
      try {
        await this.storage.deleteInstance(id);
      } catch (storageError) {
        console.error('Failed to delete instance from storage:', storageError);
      }
      throw error;
    }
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

    return null;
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

    return 'Logs not available for this instance type';
  }

  /**
   * 同步实例状态（从 Docker 同步到存储）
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
    }

    const updated = await this.storage.getInstanceById(id);
    return updated!;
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
