/**
 * Docker 管理服务
 * 封装 Docker Engine API，提供容器管理能力
 */

import Docker from 'dockerode';
import * as fs from 'fs/promises';
import * as path from 'path';
import { InstanceMetadata } from '../types/instance.js';
import { getImageConfigStorage } from './image-config-storage.js';

// Docker 容器配置
export interface DockerContainerConfig {
  name: string;
  image: string;
  port: number;
  token: string;
  cpu?: string;
  memory?: string;
  envVars?: Record<string, string>;
  dataDir?: string;
}

// 容器状态
export interface ContainerStatus {
  id: string;
  name: string;
  status: 'running' | 'exited' | 'paused' | 'restarting' | 'dead' | 'created';
  ports: number[];
  createdAt: Date;
}

// Docker 配置
export interface DockerConfig {
  socketPath?: string;
  host?: string;
  port?: number;
}

export class DockerManager {
  private docker: Docker;
  private dataRoot: string;

  constructor(config?: DockerConfig) {
    // Initialize Docker client
    this.docker = new Docker({
      socketPath: config?.socketPath || process.env.DOCKER_SOCKET || '/var/run/docker.sock',
      host: config?.host,
      port: config?.port
    });

    const rawDir = process.env.OPENCLAW_DATA_DIR || path.join(process.cwd(), 'data', 'instances');
    this.dataRoot = path.resolve(rawDir);
  }

  /**
   * Static method to test Docker connection with a specific socket path
   */
  static async testConnection(socketPath: string = '/var/run/docker.sock'): Promise<boolean> {
    try {
      const docker = new Docker({ socketPath });
      await docker.ping();
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * 测试 Docker 连接
   */
  async testConnection(): Promise<boolean> {
    try {
      await this.docker.ping();
      return true;
    } catch (error) {
      console.error('Docker connection test failed:', error);
      return false;
    }
  }

  /**
   * 获取 Docker 信息
   */
  async getDockerInfo(): Promise<any> {
    try {
      return await this.docker.info();
    } catch (error) {
      throw new Error(`Failed to get Docker info: ${error}`);
    }
  }

  /**
   * 检查镜像是否存在
   */
  async imageExists(imageName: string): Promise<boolean> {
    try {
      const images = await this.docker.listImages({
        filters: { reference: [imageName] }
      });
      return images.length > 0;
    } catch (error) {
      throw new Error(`Failed to check image: ${error}`);
    }
  }

  /**
   * Get registry auth config from environment variables
   * Used for pulling images from private registries (e.g., Azure Container Registry)
   */
  private getRegistryAuth(imageName: string): Docker.AuthConfig | undefined {
    const registryHost = this.extractRegistryHost(imageName);
    if (!registryHost) return undefined;

    // Check for registry-specific auth env vars first, then fall back to generic ones
    const registryKey = registryHost.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase();
    const username = process.env[`DOCKER_REGISTRY_${registryKey}_USERNAME`]
      || process.env.DOCKER_REGISTRY_USERNAME;
    const password = process.env[`DOCKER_REGISTRY_${registryKey}_PASSWORD`]
      || process.env.DOCKER_REGISTRY_PASSWORD;

    if (!username || !password) return undefined;

    console.log(`[docker-manager] Using registry auth for ${registryHost} (user: ${username})`);

    return {
      username,
      password,
      serveraddress: registryHost,
    };
  }

  /**
   * Extract registry host from image name
   * e.g., "asdmimages.azurecr.io/openclaw/asdm-openclaw:latest" -> "asdmimages.azurecr.io"
   * e.g., "openclaw/asdm-openclaw:latest" -> undefined (Docker Hub, no auth needed by default)
   */
  private extractRegistryHost(imageName: string): string | undefined {
    // Image names with a '/' before the first '.' are from a private registry
    // e.g., asdmimages.azurecr.io/... or ghcr.io/...
    const parts = imageName.split('/');
    if (parts.length > 1 && parts[0].includes('.')) {
      return parts[0];
    }
    return undefined;
  }

  /**
   * 拉取镜像
   */
  async pullImage(imageName: string, onProgress?: (event: any) => void): Promise<void> {
    const auth = this.getRegistryAuth(imageName);

    return new Promise((resolve, reject) => {
      // dockerode.pull signature: pull(repoTag, opts, callback, auth)
      // auth is passed as the 4th argument with format { username, password, serveraddress }
      const callback = (err: Error | null, stream: NodeJS.ReadableStream | undefined) => {
        if (err) {
          reject(err);
          return;
        }
        if (!stream) {
          reject(new Error('No stream returned from docker pull'));
          return;
        }

        // 跟踪拉取进度
        this.docker.modem.followProgress(
          stream,
          (err: Error | null) => {
            if (err) {
              reject(err);
            } else {
              resolve();
            }
          },
          onProgress
        );
      };

      if (auth) {
        // With auth: pull(repoTag, opts, callback, auth)
        this.docker.pull(imageName, {}, callback, auth);
      } else {
        // Without auth: pull(repoTag, callback)
        this.docker.pull(imageName, callback);
      }
    });
  }

  /**
   * Ensure image is available (pull if not present)
   */
  async ensureImage(imageName: string): Promise<string> {
    const exists = await this.imageExists(imageName);
    if (!exists) {
      console.log(`Image ${imageName} not found, pulling...`);
      await this.pullImage(imageName, (event) => {
        if (event.status) {
          console.log(`Pull: ${event.status}`);
        }
      });
    }
    
    return imageName;
  }

  /**
   * 创建实例数据目录
   */
  async createInstanceDataDir(instanceId: string, modelEnvVars?: Record<string, string>, templateEnvVars?: Record<string, string>): Promise<{ configDir: string; workspaceDir: string }> {
    const instanceDir = path.join(this.dataRoot, instanceId);
    const configDir = path.join(instanceDir, 'config');
    const workspaceDir = path.join(instanceDir, 'workspace');

    // 创建目录结构
    await fs.mkdir(configDir, { recursive: true });
    await fs.mkdir(workspaceDir, { recursive: true });
    
    // 创建子目录
    await fs.mkdir(path.join(workspaceDir, 'memory'), { recursive: true });
    await fs.mkdir(path.join(workspaceDir, 'history'), { recursive: true });
    await fs.mkdir(path.join(workspaceDir, 'tools'), { recursive: true });

        // 写入 OpenClaw 配置（从模板生成，替换环境变量后写入）
    const configPath = path.join(configDir, 'openclaw.json');
    try {
      await fs.access(configPath);
    } catch {
      // 配置文件不存在，从模板生成
      const templatePath = path.join(process.cwd(), 'config', 'templates', 'openclaw.json');
      try {
        let template = await fs.readFile(templatePath, 'utf-8');
        
        // Merge template variable sources with priority:
        //   1. modelEnvVars (from model-config-storage) — model-specific settings
        //   2. templateEnvVars (from imageConfig) — per-image settings (gateway auth, etc.)
        //   3. process.env (from .env) — legacy fallback
        const mergedEnvVars: Record<string, string> = {};
        // Start with process.env as base fallback
        for (const key of Object.keys(process.env)) {
          const val = process.env[key];
          if (val !== undefined && val !== '') {
            mergedEnvVars[key] = val;
          }
        }
        // Overlay templateEnvVars (from image config)
        if (templateEnvVars) {
          Object.entries(templateEnvVars).forEach(([k, v]) => {
            if (v !== undefined && v !== '') {
              mergedEnvVars[k] = v;
            }
          });
        }
        // Overlay modelEnvVars (highest priority, from model config)
        if (modelEnvVars) {
          Object.entries(modelEnvVars).forEach(([k, v]) => {
            if (v !== undefined && v !== '') {
              mergedEnvVars[k] = v;
            }
          });
        }

        // Default values for optional template variables
        const templateDefaults: Record<string, string> = {
          OPENCLAW_MAX_CONCURRENT: '4',
          OPENCLAW_SEARCH_PROVIDER: '',
          OPENCLAW_SEARCH_API_KEY: '',
        };

        // Replace all ${VAR_NAME} patterns in the template
        // Known variables get replaced with values; unknown ones get defaults or are removed
        const knownVarPrefixes = ['OPENCLAW_'];
        template = template.replace(/\$\{([^}]+)\}/g, (_, varName) => {
          if (knownVarPrefixes.some(prefix => varName.startsWith(prefix))) {
            const value = mergedEnvVars[varName];
            if (value !== undefined && value !== '') {
              return value;
            }
            // Use default value if available
            const defaultValue = templateDefaults[varName];
            if (defaultValue !== undefined) {
              console.warn('[docker-manager] Template variable ${' + varName + '} not set, using default: "' + defaultValue + '"');
              return defaultValue;
            }
            // No default — replace with empty string to avoid invalid JSON
            console.warn('[docker-manager] Template variable ${' + varName + '} not set and no default, replacing with empty string');
            return '';
          }
          // For non-OPENCLAW variables, keep as-is
          return `\${${varName}}`;
        });
        
        await fs.writeFile(configPath, template, 'utf-8');
        console.log(`Generated openclaw.json from template: ${templatePath}`);
      } catch (templateErr) {
        // 模板不存在时使用最小默认配置
        console.warn(`Template not found at ${templatePath}, using minimal default config`);
        const defaultConfig = {
          gateway: {
            mode: 'local',
            controlUi: {
              dangerouslyAllowHostHeaderOriginFallback: true
            }
          }
        };
        await fs.writeFile(configPath, JSON.stringify(defaultConfig, null, 2), 'utf-8');
      }
    }

    // Fix permissions for container user (node:1000) so the container can write to mounted volumes
    // Without this, directories and files created by the server process are not writable by the node user inside the OpenClaw container.
    // We use chmod instead of chown because the server may not run as root.
    try {
      const { execSync } = await import('child_process');
      execSync(`chmod -R 777 "${instanceDir}"`, { stdio: 'pipe' });
    } catch (chmodErr) {
      console.warn(`[docker-manager] Failed to chmod instance dir:`, chmodErr);
    }

    return { configDir, workspaceDir };
  }

  /**
   * Create and start a container
   *
   * Uses ImageConfig from images.json for all container runtime settings
   * (port, mount paths, command, health check, restart policy).
   */
  async createContainer(config: DockerContainerConfig): Promise<InstanceMetadata> {
    try {
      // Resolve image config from images.json
      const imageConfigStorage = getImageConfigStorage();
      const imageConfig = await imageConfigStorage.resolveImageConfig(config.image);

      // Ensure image is available
      const image = await this.ensureImage(imageConfig.image);

      // Create data directories
      // Merge model env vars with instance-specific overrides (token as gateway password)
      const configEnvVars: Record<string, string> = {
        ...config.envVars,
        OPENCLAW_GATEWAY_PASSWORD: config.token,
      };
      const { configDir, workspaceDir } = await this.createInstanceDataDir(config.name, configEnvVars, imageConfig.templateEnvVars);

      const CONTAINER_PORT = imageConfig.containerPort;

      // Prepare environment variables
      // Build from imageConfig.templateEnvVars (primary) + model env vars (from instance config)
      // templateEnvVars contains gateway auth, control UI origins, and other per-image settings
      const envVarsFromTemplate = Object.entries(imageConfig.templateEnvVars || {})
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${k}=${v}`);
      // Calculate Node.js heap limit (70% of memory)
      const memoryBytes = this.parseMemory(config.memory || imageConfig.defaultMemory);
      const heapLimitMB = Math.floor((memoryBytes * 0.7) / (1024 * 1024));

      const envVars: string[] = [
        `OPENCLAW_API_KEY=${config.token}`,
        `OPENCLAW_CONFIG_PATH=${imageConfig.configFilePath}`,
        `NODE_OPTIONS=--max-old-space-size=${heapLimitMB}`,
        ...envVarsFromTemplate,
        ...(config.envVars ? Object.entries(config.envVars).map(([k, v]) => `${k}=${v}`) : [])
      ];

      // Prepare volume mounts
      // When running inside a Docker container, the data directory path inside the container
      // (e.g., /app/server/data) differs from the host path (e.g., /var/lib/docker/volumes/agentorbit-data/_data).
      // The bind mount source must be the host path because the new OpenClaw container runs independently.
      // HOST_DATA_DIR env var maps the container-internal data root to the host path.
      const hostDataDir = process.env.HOST_DATA_DIR;
      // HOST_DATA_DIR maps /app/server/data (the volume mount point) to the host path
      // this.dataRoot is /app/server/data/instances (or whatever OPENCLAW_DATA_DIR resolves to)
      // We need to replace the volume mount prefix (/app/server/data) not the dataRoot
      const containerDataPrefix = path.resolve(process.cwd(), 'data');
      const hostConfigDir = hostDataDir
        ? configDir.replace(containerDataPrefix, hostDataDir)
        : configDir;
      const hostWorkspaceDir = hostDataDir
        ? workspaceDir.replace(containerDataPrefix, hostDataDir)
        : workspaceDir;

      const binds = [
        `${hostConfigDir}:${imageConfig.configMountPath}`,
        `${hostWorkspaceDir}:${imageConfig.workspaceMountPath}`
      ];

      // Build health check config
      const hc = imageConfig.healthCheck;
      const healthCheck: Docker.HealthConfig = {
        Test: hc.test,
        Interval: hc.intervalSeconds * 1e9,           // seconds to nanoseconds
        Timeout: hc.timeoutSeconds * 1e9,
        Retries: hc.retries,
        StartPeriod: hc.startPeriodSeconds * 1e9,
      };

      // Container name (used for Docker network communication)
      const containerName = `openclaw-${config.name}`;

      // Determine Docker network configuration
      // When DOCKER_NETWORK is set (containerized deployment), join the network
      // so the server can communicate with instance containers via container name.
      // When not set (host deployment), instances remain on the default bridge network
      // and the server communicates via localhost:hostPort.
      const dockerNetwork = process.env.DOCKER_NETWORK;
      const networkingConfig: { EndpointsConfig?: { [key: string]: any } } | undefined = dockerNetwork
        ? { EndpointsConfig: { [dockerNetwork]: {} } }
        : undefined;

      // Create container
      const container = await this.docker.createContainer({
        Image: image,
        name: containerName,
        Env: envVars,
        Cmd: imageConfig.command,
        ExposedPorts: {
          [`${CONTAINER_PORT}/tcp`]: {}
        },
        HostConfig: {
          PortBindings: {
            [`${CONTAINER_PORT}/tcp`]: [{ HostPort: config.port.toString() }]
          },
          Binds: binds,
          Memory: this.parseMemory(config.memory || imageConfig.defaultMemory),
          NanoCpus: this.parseCpu(config.cpu || imageConfig.defaultCpu),
          RestartPolicy: {
            Name: imageConfig.restartPolicy
          }
        },
        Healthcheck: healthCheck,
        NetworkingConfig: networkingConfig,
      });

      // Start container
      await container.start();

      // Get container info
      const info = await container.inspect();

      // Get instance directory (parent of configDir)
      const instanceDir = path.dirname(configDir);

      return {
        containerId: info.Id.substring(0, 12),
        containerName,
        image: image,
        cpu: config.cpu || imageConfig.defaultCpu,
        memory: config.memory || imageConfig.defaultMemory,
        dataPath: instanceDir,
        ports: {
          [CONTAINER_PORT]: config.port
        }
      };
    } catch (error) {
      throw new Error(`Failed to create container: ${error}`);
    }
  }

  /**
   * 启动已停止的容器
   */
  async startContainer(containerId: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      const info = await container.inspect();

      if (info.State.Running) {
        throw new Error('Container is already running');
      }

      await container.start();
    } catch (error) {
      throw new Error(`Failed to start container: ${error}`);
    }
  }

  /**
   * 停止容器
   */
  async stopContainer(containerId: string, timeout: number = 30): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      const info = await container.inspect();

      if (!info.State.Running) {
        throw new Error('Container is not running');
      }

      await container.stop({ t: timeout });
    } catch (error) {
      throw new Error(`Failed to stop container: ${error}`);
    }
  }

  /**
   * Delete a container
   */
  async removeContainer(containerId: string, removeData: boolean = false): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      
      // Get container info for data cleanup
      let instanceDir: string | undefined;
      if (removeData) {
        try {
          const info = await container.inspect();
          const mounts = info.Mounts || [];
          // Find the config mount to determine the instance directory
          // Try to find mount by known config paths from image configs
          const imageConfigStorage = getImageConfigStorage();
          const configs = await imageConfigStorage.getAllImageConfigs();
          const configMountPaths = configs.map(c => c.configMountPath);
          const configMount = mounts.find(m => configMountPaths.includes(m.Destination));
          if (configMount && configMount.Source) {
            // Instance directory is the parent of the config mount source
            instanceDir = path.dirname(configMount.Source);
          }
        } catch (e) {
          console.warn('Could not get container mounts for cleanup:', e);
        }
      }

      // 强制删除容器（即使正在运行）
      await container.remove({ force: true });

      // 删除数据目录
      if (removeData && instanceDir) {
        try {
          await fs.rm(instanceDir, { recursive: true, force: true });
          console.log(`Removed instance data directory: ${instanceDir}`);
        } catch (e) {
          console.warn(`Failed to remove instance data directory: ${instanceDir}`, e);
        }
      }
    } catch (error) {
      throw new Error(`Failed to remove container: ${error}`);
    }
  }

  /**
   * 获取容器状态
   */
  async getContainerStatus(containerId: string): Promise<ContainerStatus | null> {
    try {
      const container = this.docker.getContainer(containerId);
      const info = await container.inspect();

      const ports: number[] = [];
      Object.keys(info.NetworkSettings.Ports || {}).forEach(portSpec => {
        const port = parseInt(portSpec.split('/')[0]);
        ports.push(port);
      });

      return {
        id: info.Id.substring(0, 12),
        name: info.Name.replace(/^\//, ''),
        status: info.State.Status as any,
        ports,
        createdAt: new Date(info.Created)
      };
    } catch (error) {
      // 容器不存在
      if ((error as any).statusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * 获取容器资源使用统计
   */
  async getContainerStats(containerId: string): Promise<{
    cpuPercent: number;
    memoryUsage: number;
    memoryLimit: number;
    memoryPercent: number;
    networkRxBytes: number;
    networkTxBytes: number;
    blockReadBytes: number;
    blockWriteBytes: number;
    pids: number;
  } | null> {
      try {
      const container = this.docker.getContainer(containerId);

      // dockerode stats({ stream: false }) returns a Promise<DockerStats>
      // TypeScript types are incomplete, so we cast through unknown
      const stats: any = await (container.stats({ stream: false }) as unknown as Promise<any>);

      // CPU 计算
      const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
      const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
      const numCpus = stats.cpu_stats.online_cpus || 1;
      const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * numCpus * 100 : 0;

      // 内存计算
      const memoryUsage = stats.memory_stats.usage;
      const memoryLimit = stats.memory_stats.limit;
      const memoryPercent = memoryLimit > 0 ? (memoryUsage / memoryLimit) * 100 : 0;

      // 网络 I/O
      let networkRxBytes = 0;
      let networkTxBytes = 0;
      if (stats.networks) {
        for (const net of Object.values(stats.networks) as Array<{ rx_bytes?: number; tx_bytes?: number }>) {
          networkRxBytes += net.rx_bytes || 0;
          networkTxBytes += net.tx_bytes || 0;
        }
      }

      // 块 I/O
      const blockReadBytes = stats.blkio_stats?.io_service_bytes_recursive
        ?.filter((b: { op: string }) => b.op === 'Read')
        ?.reduce((sum: number, b: { value: number }) => sum + b.value, 0) || 0;
      const blockWriteBytes = stats.blkio_stats?.io_service_bytes_recursive
        ?.filter((b: { op: string }) => b.op === 'Write')
        ?.reduce((sum: number, b: { value: number }) => sum + b.value, 0) || 0;

      return {
        cpuPercent: Math.round(cpuPercent * 100) / 100,
        memoryUsage,
        memoryLimit,
        memoryPercent: Math.round(memoryPercent * 100) / 100,
        networkRxBytes,
        networkTxBytes,
        blockReadBytes,
        blockWriteBytes,
        pids: stats.pids_stats?.current || 0,
      };
    } catch (error) {
      if ((error as any).statusCode === 404) {
        return null;
      }
      console.error('Failed to get container stats:', error);
      return null;
    }
  }

  /**
   * 获取容器日志
   */
  async getContainerLogs(containerId: string, tail: number = 100): Promise<string> {
    try {
      const container = this.docker.getContainer(containerId);
      const logs = await container.logs({
        stdout: true,
        stderr: true,
        tail,
        timestamps: true
      });

      return logs.toString('utf-8');
    } catch (error) {
      throw new Error(`Failed to get container logs: ${error}`);
    }
  }

  /**
   * 列出所有 OpenClaw 容器
   */
  async listOpenClawContainers(all: boolean = false): Promise<ContainerStatus[]> {
    try {
      const containers = await this.docker.listContainers({
        all,
        filters: {
          name: ['openclaw-']
        }
      });

      return containers.map(c => ({
        id: c.Id.substring(0, 12),
        name: c.Names[0].replace(/^\//, ''),
        status: c.State as any,
        ports: c.Ports.map(p => p.PrivatePort),
        createdAt: new Date(c.Created * 1000)
      }));
    } catch (error) {
      throw new Error(`Failed to list containers: ${error}`);
    }
  }

  /**
   * 等待容器健康
   */
  async waitForHealthy(containerId: string, timeout: number = 120000): Promise<boolean> {
    const container = this.docker.getContainer(containerId);
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        const info = await container.inspect();
        
        if (info.State.Health?.Status === 'healthy') {
          return true;
        }
        
        if (info.State.Status === 'exited' || info.State.Status === 'dead') {
          throw new Error(`Container exited with status: ${info.State.ExitCode}`);
        }

        // 等待 2 秒后重试
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error) {
        if ((error as any).statusCode === 404) {
          throw new Error('Container not found');
        }
        throw error;
      }
    }

    throw new Error('Container health check timeout');
  }

  /**
   * 解析内存配置
   */
  private parseMemory(memory: string): number {
    const units: Record<string, number> = {
      'b': 1,
      'k': 1024,
      'kb': 1024,
      'm': 1024 * 1024,
      'mb': 1024 * 1024,
      'g': 1024 * 1024 * 1024,
      'gb': 1024 * 1024 * 1024,
      'gi': 1024 * 1024 * 1024
    };

    const match = memory.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?$/);
    if (!match) {
      return 2 * 1024 * 1024 * 1024; // 默认 2GB
    }

    const value = parseFloat(match[1]);
    const unit = match[2] || 'b';

    return Math.floor(value * (units[unit] || 1));
  }

  /**
   * 解析 CPU 配置
   */
  private parseCpu(cpu: string): number {
    // Docker NanoCpus = CPU 核心数 * 1e9
    const cores = parseFloat(cpu);
    return Math.floor(cores * 1e9);
  }
}

// 导出单例
let dockerManagerInstance: DockerManager | null = null;

export function getDockerManager(config?: DockerConfig): DockerManager {
  if (!dockerManagerInstance) {
    dockerManagerInstance = new DockerManager(config);
  }
  return dockerManagerInstance;
}
