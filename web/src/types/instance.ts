/**
 * 实例管理类型定义
 */

export type DeploymentType = 'docker' | 'kubernetes';

export type InstanceStatus = 'creating' | 'running' | 'stopped' | 'error' | 'terminated';

export interface InstanceMetadata {
  containerId?: string;
  /** Docker image reference */
  image?: string;
  /** Image config ID from images.json, used for instance recovery */
  imageConfigId?: string;
  podName?: string;
  namespace?: string;
  serviceName?: string;
  pvcConfigName?: string;
  pvcWorkspaceName?: string;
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
  /** Infrastructure ID where this instance runs (Docker: 'localhost', K8s: cluster ID) */
  infrastructureId?: string;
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
  /** Image config ID from images.json, used to look up the full image config */
  imageConfigId?: string;
  /** Fallback: direct image reference string (used when imageConfigId is not provided) */
  image?: string;
  cpu?: string;
  memory?: string;
  /** Infrastructure ID to deploy on (Docker: 'localhost', K8s: cluster ID) */
  infrastructureId?: string;
}

export interface ResourceUsage {
  cpuPercent: number;
  memoryUsage: number;
  memoryLimit: number;
  memoryPercent: number;
  pids: number;
}
