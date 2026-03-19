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

export class InstanceManager {
  private storage;

  constructor() {
    this.storage = getInstanceStorage();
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
    const port = await this.storage.getAvailablePort(18789);

    // 生成认证 Token
    const token = this.generateToken();

    // 创建实例对象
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
        image: request.image || 'openclaw/openclaw:latest',
        cpu: request.cpu || '1',
        memory: request.memory || '2Gi'
      }
    };

    // 保存到存储
    await this.storage.createInstance(instance);

    return instance;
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

    // 更新状态为 creating
    await this.storage.updateInstanceStatus(id, 'creating');

    // 注意：这里只是更新状态，实际的容器/Pod 启动逻辑在 Phase 2/3 实现
    // 为了 Phase 1 测试，我们直接设置为 running
    await this.storage.updateInstanceStatus(id, 'running');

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

    // 注意：这里只是更新状态，实际的容器/Pod 停止逻辑在 Phase 2/3 实现
    // 为了 Phase 1 测试，我们直接设置为 stopped
    await this.storage.updateInstanceStatus(id, 'stopped');

    // 返回更新后的实例
    const updated = await this.storage.getInstanceById(id);
    return updated!;
  }

  /**
   * 删除实例
   */
  async deleteInstance(id: string): Promise<void> {
    const instance = await this.storage.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    // 标记为已终止
    await this.storage.updateInstanceStatus(id, 'terminated');

    // 注意：实际的容器/Pod 删除逻辑在 Phase 2/3 实现
    // Phase 1 直接从存储中删除
    await this.storage.deleteInstance(id);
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
}

// 导出单例
let managerInstance: InstanceManager | null = null;

export function getInstanceManager(): InstanceManager {
  if (!managerInstance) {
    managerInstance = new InstanceManager();
  }
  return managerInstance;
}
