/**
 * 实例管理类型定义
 */

export type DeploymentType = 'docker' | 'kubernetes';

export type InstanceStatus = 'creating' | 'running' | 'stopped' | 'error' | 'terminated';

export interface InstanceMetadata {
  containerId?: string;
  image?: string;
  podName?: string;
  namespace?: string;
  serviceName?: string;
  cpu?: string;
  memory?: string;
  [key: string]: unknown;
}

export interface Instance {
  id: string;
  name: string;
  type: DeploymentType;
  status: InstanceStatus;
  endpoint: string;
  port: number;
  token: string;
  createdAt: string;
  updatedAt: string;
  metadata: InstanceMetadata;
  /** 软删除标记 */
  deleted?: boolean;
  /** 软删除时间 */
  deletedAt?: string;
}

export interface CreateInstanceRequest {
  name: string;
  type: DeploymentType;
  image?: string;
  cpu?: string;
  memory?: string;
}

export interface ResourceUsage {
  cpuPercent: number;
  memoryUsage: number;
  memoryLimit: number;
  memoryPercent: number;
  pids: number;
}
