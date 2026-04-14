/**
 * Infrastructure configuration type definitions
 * Supports Docker host and Kubernetes cluster configurations
 */

// Connection status for infrastructure
export type InfrastructureStatus = 'connected' | 'disconnected' | 'error';

// Docker host configuration
export interface DockerHostConfig {
  /** Unique identifier, fixed value 'localhost' for local Docker */
  id: string;
  /** Display name */
  name: string;
  /** Fixed value 'docker' */
  type: 'docker';
  /** Unix Socket path, default /var/run/docker.sock */
  socketPath: string;
  /** Always true for localhost (system built-in) */
  isDefault: boolean;
  /** Connection status */
  status: InfrastructureStatus;
  /** Last connection test timestamp */
  lastTestedAt: string | null;
  /** Creation timestamp */
  createdAt: string;
  /** Last update timestamp */
  updatedAt: string;
}

// Kubernetes cluster configuration
export interface K8sClusterConfig {
  /** Unique identifier, format 'kc-{timestamp}{random}' */
  id: string;
  /** Display name, e.g. "Production K8s Cluster" */
  name: string;
  /** Fixed value 'kubernetes' */
  type: 'kubernetes';
  /** kubeconfig file content (YAML text) */
  kubeconfigContent: string;
  /** Default namespace, default 'asdm-agentorbit' */
  namespace: string;
  /** Skip TLS verification, default true */
  skipTlsVerify: boolean;
  /** Whether this is the default K8s cluster */
  isDefault: boolean;
  /** Connection status */
  status: InfrastructureStatus;
  /** Last connection test timestamp */
  lastTestedAt: string | null;
  /** Creation timestamp */
  createdAt: string;
  /** Last update timestamp */
  updatedAt: string;
}

// Union type for infrastructure config
export type InfrastructureConfig = DockerHostConfig | K8sClusterConfig;

// Create K8s cluster request
export interface CreateK8sClusterRequest {
  name: string;
  kubeconfigContent: string;
  namespace?: string;
  skipTlsVerify?: boolean;
  isDefault?: boolean;
}

// Update K8s cluster request
export interface UpdateK8sClusterRequest {
  name?: string;
  kubeconfigContent?: string;
  namespace?: string;
  skipTlsVerify?: boolean;
  isDefault?: boolean;
}

// Test connection result
export interface TestConnectionResult {
  success: boolean;
  message: string;
  details?: Record<string, unknown>;
}

// API error response for conflict scenarios
export interface InfrastructureApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

// ==================== Image Configuration ====================

// Docker health check configuration
export interface ImageHealthCheck {
  /** Health check test command, e.g. ["CMD", "node", "-e", "..."] */
  test: string[];
  /** Interval between health checks in seconds */
  intervalSeconds: number;
  /** Timeout for each health check in seconds */
  timeoutSeconds: number;
  /** Number of consecutive failures before marking unhealthy */
  retries: number;
  /** Grace period for startup in seconds */
  startPeriodSeconds: number;
}

// K8s HTTP probe configuration
export interface K8sHttpProbe {
  /** HTTP GET path */
  httpGet: {
    path: string;
    port: number;
  };
  /** Delay before first probe in seconds */
  initialDelaySeconds: number;
  /** Interval between probes in seconds */
  periodSeconds: number;
  /** Timeout for each probe in seconds */
  timeoutSeconds: number;
  /** Number of consecutive failures before marking unhealthy */
  failureThreshold: number;
}

// K8s-specific defaults for an image
export interface ImageK8sDefaults {
  /** Liveness probe configuration */
  livenessProbe: K8sHttpProbe;
  /** Readiness probe configuration */
  readinessProbe: K8sHttpProbe;
}

// Image configuration (per-image runtime settings)
export interface ImageConfig {
  /** Unique identifier, e.g. "openclaw-latest" */
  id: string;
  /** Display name */
  name: string;
  /** Container image reference, e.g. "asdmimages.azurecr.io/openclaw/asdm-openclaw:latest" */
  image: string;
  /** Whether this is the default image for new instances */
  isDefault: boolean;
  /** Port the container listens on internally */
  containerPort: number;
  /** Path where config directory is mounted inside container */
  configMountPath: string;
  /** Path where workspace directory is mounted inside container */
  workspaceMountPath: string;
  /** Path to the config file inside the container */
  configFilePath: string;
  /** Default CPU allocation, e.g. "2" */
  defaultCpu: string;
  /** Default memory allocation, e.g. "4Gi" */
  defaultMemory: string;
  /** Container restart policy */
  restartPolicy: string;
  /** Container command (overrides image CMD) */
  command: string[];
  /** Docker health check configuration */
  healthCheck: ImageHealthCheck;
  /** K8s-specific defaults */
  k8sDefaults: ImageK8sDefaults;
  /**
   * Template environment variables for config file generation.
   * These key-value pairs are used for ${VAR_NAME} substitution in config templates
   * (e.g. openclaw.json) and also injected as container environment variables.
   * Allows per-image customization of gateway auth, feature flags, etc.
   */
  templateEnvVars: Record<string, string>;
  /** Creation timestamp */
  createdAt: string;
  /** Last update timestamp */
  updatedAt: string;
}

// Create image config request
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

// Update image config request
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
