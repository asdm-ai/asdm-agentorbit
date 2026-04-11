/**
 * 实例类型定义
 */

// 部署类型
export type DeploymentType = 'docker' | 'kubernetes';

// 实例状态
export type InstanceStatus = 'creating' | 'running' | 'stopped' | 'error' | 'terminated';

// Metadata interface
export interface InstanceMetadata {
  containerId?: string;
  /** Docker image reference (e.g. asdmimages.azurecr.io/openclaw/asdm-openclaw:latest) */
  image?: string;
  /** Image config ID from images.json, used to look up runtime config for recovery */
  imageConfigId?: string;
  podName?: string;
  namespace?: string;
  serviceName?: string;
  pvcConfigName?: string;
  pvcWorkspaceName?: string;
  cpu?: string;
  memory?: string;
  [key: string]: any;
}

// 实例接口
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

// Create instance request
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
  /** Model provider ID to use for this instance */
  modelProviderId?: string;
}

// 更新实例请求
export interface UpdateInstanceRequest {
  name?: string;
  metadata?: Partial<InstanceMetadata>;
}

// JSON 存储格式
export interface InstancesData {
  instances: Instance[];
}

// API response
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

// 分页响应
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
