/**
 * 实例类型定义
 */

// 部署类型
export type DeploymentType = 'docker' | 'kubernetes';

// 实例状态
export type InstanceStatus = 'creating' | 'running' | 'stopped' | 'error' | 'terminated';

// 元数据接口
export interface InstanceMetadata {
  containerId?: string;
  image?: string;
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
  createdAt: string;
  updatedAt: string;
  metadata: InstanceMetadata;
  /** 软删除标记 */
  deleted?: boolean;
  /** 软删除时间 */
  deletedAt?: string;
}

// 创建实例请求
export interface CreateInstanceRequest {
  name: string;
  type: DeploymentType;
  image?: string;
  cpu?: string;
  memory?: string;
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

// API 响应
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// 分页响应
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
