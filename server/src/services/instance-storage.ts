/**
 * 实例 JSON 文件存储服务
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  Instance,
  InstancesData,
  DeploymentType,
  InstanceStatus,
  InstanceMetadata
} from '../types/instance.js';

export class InstanceStorage {
  private dataFilePath: string;

  constructor(dataDir: string = './data') {
    this.dataFilePath = path.join(dataDir, 'instances.json');
  }

  /**
   * 初始化存储
   */
  async initialize(): Promise<void> {
    try {
      // 确保数据文件所在目录存在
      await fs.mkdir(path.dirname(this.dataFilePath), { recursive: true });

      // 检查文件是否存在且格式正确
      let needsInitialization = false;
      try {
        await fs.access(this.dataFilePath);
        // File exists, validate its format
        const content = await fs.readFile(this.dataFilePath, 'utf-8');
        const data = JSON.parse(content);
        if (!Array.isArray(data.instances)) {
          needsInitialization = true;
        }
      } catch {
        needsInitialization = true;
      }

      if (needsInitialization) {
        const initialData: InstancesData = { instances: [] };
        await this.writeData(initialData);
      }
    } catch (error) {
      throw new Error(`Failed to initialize storage: ${error}`);
    }
  }

  /**
   * 读取所有实例（不含已软删除的）
   */
  async getAllInstances(): Promise<Instance[]> {
    const data = await this.readData();
    return data.instances.filter(inst => !inst.deleted);
  }

  /**
   * 读取所有已软删除的实例
   */
  async getDeletedInstances(): Promise<Instance[]> {
    const data = await this.readData();
    return data.instances.filter(inst => inst.deleted);
  }

  /**
   * 根据ID获取实例（包含已软删除的）
   */
  async getInstanceById(id: string, includeDeleted: boolean = false): Promise<Instance | null> {
    const data = await this.readData();
    return data.instances.find(inst => inst.id === id && (includeDeleted || !inst.deleted)) || null;
  }

  /**
   * 根据类型获取实例
   */
  async getInstancesByType(type: DeploymentType): Promise<Instance[]> {
    const instances = await this.getAllInstances();
    return instances.filter(inst => inst.type === type);
  }

  /**
   * 根据状态获取实例
   */
  async getInstancesByStatus(status: InstanceStatus): Promise<Instance[]> {
    const instances = await this.getAllInstances();
    return instances.filter(inst => inst.status === status);
  }

  /**
   * 创建新实例
   */
  async createInstance(instance: Instance): Promise<void> {
    const data = await this.readData();

    // 检查ID是否已存在
    if (data.instances.some(inst => inst.id === instance.id)) {
      throw new Error(`Instance with ID ${instance.id} already exists`);
    }

    data.instances.push(instance);
    await this.writeData(data);
  }

  /**
   * 更新实例
   */
  async updateInstance(id: string, updates: Partial<Instance>): Promise<void> {
    const data = await this.readData();
    const index = data.instances.findIndex(inst => inst.id === id);

    if (index === -1) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    // 合并更新
    data.instances[index] = {
      ...data.instances[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };

    await this.writeData(data);
  }

  /**
   * 软删除实例（标记 deleted + deletedAt，保留 PVC/Vol 位置信息）
   */
  async deleteInstance(id: string): Promise<void> {
    await this.updateInstance(id, {
      deleted: true,
      deletedAt: new Date().toISOString(),
    } as Partial<Instance>);
  }

  /**
   * 永久删除实例（从数组中物理移除）
   */
  async permanentDeleteInstance(id: string): Promise<void> {
    const data = await this.readData();
    const index = data.instances.findIndex(inst => inst.id === id);

    if (index === -1) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    data.instances.splice(index, 1);
    await this.writeData(data);
  }

  /**
   * 恢复已软删除的实例
   */
  async restoreInstance(id: string): Promise<void> {
    await this.updateInstance(id, {
      deleted: false,
      deletedAt: undefined,
    } as Partial<Instance>);
  }

  /**
   * 查找默认实例
   */
  async getDefaultInstance(): Promise<Instance | null> {
    const instances = await this.getAllInstances();
    return instances.find(inst => inst.status === 'running') || null;
  }

  /**
   * 更新实例状态
   */
  async updateInstanceStatus(id: string, status: InstanceStatus): Promise<void> {
    await this.updateInstance(id, { status });
  }

  /**
   * 更新实例元数据
   */
  async updateInstanceMetadata(id: string, metadata: Partial<InstanceMetadata>): Promise<void> {
    const instance = await this.getInstanceById(id);
    if (!instance) {
      throw new Error(`Instance with ID ${id} not found`);
    }

    const updatedMetadata = {
      ...instance.metadata,
      ...metadata
    };

    await this.updateInstance(id, { metadata: updatedMetadata });
  }

  /**
   * 检查端口是否被占用（也检查已软删除的实例以避免端口冲突）
   */
  async isPortInUse(port: number, excludeId?: string): Promise<boolean> {
    const data = await this.readData();
    return data.instances.some(
      inst => inst.port === port && inst.id !== excludeId && inst.status !== 'terminated' && !inst.deleted
    );
  }

  /**
   * Get an available port
   * Defaults to starting from 18800 to avoid the default container port 18789
   */
  async getAvailablePort(startPort: number = 18800): Promise<number> {
    let port = startPort;
    while (await this.isPortInUse(port)) {
      port++;
    }
    return port;
  }

  /**
   * 读取数据文件
   */
  private async readData(): Promise<InstancesData> {
    try {
      const content = await fs.readFile(this.dataFilePath, 'utf-8');
      const data: InstancesData = JSON.parse(content);

      // 验证数据结构
      if (!Array.isArray(data.instances)) {
        throw new Error('Invalid data format: instances must be an array');
      }

      return data;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Failed to parse instances.json: Invalid JSON');
      }
      throw error;
    }
  }

  /**
   * 写入数据文件
   */
  private async writeData(data: InstancesData): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(this.dataFilePath, content, 'utf-8');
  }

  /**
   * 备份数据
   */
  async backupData(backupPath?: string): Promise<string> {
    const backupFile = backupPath || `${this.dataFilePath}.backup.${Date.now()}`;
    await fs.copyFile(this.dataFilePath, backupFile);
    return backupFile;
  }

  /**
   * 恢复数据
   */
  async restoreData(backupPath: string): Promise<void> {
    await fs.copyFile(backupPath, this.dataFilePath);
  }
}

// 导出单例
let storageInstance: InstanceStorage | null = null;

export function getInstanceStorage(dataDir?: string): InstanceStorage {
  if (!storageInstance) {
    storageInstance = new InstanceStorage(dataDir);
  }
  return storageInstance;
}
