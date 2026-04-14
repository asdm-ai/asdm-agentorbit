/**
 * Infrastructure configuration type definitions (frontend)
 */

export type InfrastructureStatus = 'connected' | 'disconnected' | 'error';

export interface DockerHostConfig {
  id: string;
  name: string;
  type: 'docker';
  socketPath: string;
  isDefault: boolean;
  status: InfrastructureStatus;
  lastTestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface K8sClusterConfig {
  id: string;
  name: string;
  type: 'kubernetes';
  kubeconfigContent: string;
  namespace: string;
  skipTlsVerify: boolean;
  isDefault: boolean;
  status: InfrastructureStatus;
  lastTestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type InfrastructureConfig = DockerHostConfig | K8sClusterConfig;

export interface CreateK8sClusterRequest {
  name: string;
  kubeconfigContent: string;
  namespace?: string;
  skipTlsVerify?: boolean;
  isDefault?: boolean;
}

export interface UpdateK8sClusterRequest {
  name?: string;
  kubeconfigContent?: string;
  namespace?: string;
  skipTlsVerify?: boolean;
  isDefault?: boolean;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  details?: Record<string, unknown>;
}

// ==================== Image Configuration ====================

export interface ImageHealthCheck {
  test: string[];
  intervalSeconds: number;
  timeoutSeconds: number;
  retries: number;
  startPeriodSeconds: number;
}

export interface K8sHttpProbe {
  httpGet: { path: string; port: number };
  initialDelaySeconds: number;
  periodSeconds: number;
  timeoutSeconds: number;
  failureThreshold: number;
}

export interface ImageK8sDefaults {
  livenessProbe: K8sHttpProbe;
  readinessProbe: K8sHttpProbe;
}

export interface ImageConfig {
  id: string;
  name: string;
  image: string;
  isDefault: boolean;
  containerPort: number;
  configMountPath: string;
  workspaceMountPath: string;
  configFilePath: string;
  defaultCpu: string;
  defaultMemory: string;
  restartPolicy: string;
  command: string[];
  healthCheck: ImageHealthCheck;
  k8sDefaults: ImageK8sDefaults;
  /** Template environment variables for config file generation and container injection */
  templateEnvVars: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateImageConfigRequest {
  name: string;
  image: string;
  isDefault?: boolean;
  containerPort?: number;
  configMountPath?: string;
  workspaceMountPath?: string;
  configFilePath?: string;
  defaultCpu?: string;
  defaultMemory?: string;
  restartPolicy?: string;
  command?: string[];
  healthCheck?: Partial<ImageHealthCheck>;
  k8sDefaults?: Partial<ImageK8sDefaults>;
  /** Template environment variables for config generation */
  templateEnvVars?: Record<string, string>;
}

export interface UpdateImageConfigRequest {
  name?: string;
  image?: string;
  isDefault?: boolean;
  containerPort?: number;
  configMountPath?: string;
  workspaceMountPath?: string;
  configFilePath?: string;
  defaultCpu?: string;
  defaultMemory?: string;
  restartPolicy?: string;
  command?: string[];
  healthCheck?: Partial<ImageHealthCheck>;
  k8sDefaults?: Partial<ImageK8sDefaults>;
  /** Template environment variables for config generation */
  templateEnvVars?: Record<string, string>;
}
