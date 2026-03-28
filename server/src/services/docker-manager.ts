/**
 * Docker 管理服务
 * 封装 Docker Engine API，提供容器管理能力
 */

import Docker from 'dockerode';
import * as fs from 'fs/promises';
import * as path from 'path';
import { InstanceMetadata } from '../types/instance.js';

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
  private defaultImage: string;
  private dataRoot: string;

  constructor(config?: DockerConfig) {
    // 初始化 Docker 客户端
    this.docker = new Docker({
      socketPath: config?.socketPath || process.env.DOCKER_SOCKET || '/var/run/docker.sock',
      host: config?.host,
      port: config?.port
    });

    this.defaultImage = process.env.OPENCLAW_IMAGE || 'asdmimages.azurecr.io/openclaw/asdm-openclaw:latest';
    const rawDir = process.env.OPENCLAW_DATA_DIR || path.join(process.cwd(), 'data', 'instances');
    this.dataRoot = path.resolve(rawDir);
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
   * 拉取镜像
   */
  async pullImage(imageName: string, onProgress?: (event: any) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      this.docker.pull(imageName, (err: Error | null, stream: NodeJS.ReadableStream) => {
        if (err) {
          reject(err);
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
      });
    });
  }

  /**
   * 确保镜像可用（不存在则拉取）
   */
  async ensureImage(imageName?: string): Promise<string> {
    const image = imageName || this.defaultImage;
    
    const exists = await this.imageExists(image);
    if (!exists) {
      console.log(`Image ${image} not found, pulling...`);
      await this.pullImage(image, (event) => {
        if (event.status) {
          console.log(`Pull: ${event.status}`);
        }
      });
    }
    
    return image;
  }

  /**
   * 创建实例数据目录
   */
  async createInstanceDataDir(instanceId: string): Promise<{ configDir: string; workspaceDir: string }> {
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
        
        // 定义已知的模板变量列表（不包括动态生成的变量）
        const knownTemplateVars = [
          'OPENCLAW_MODEL_PROVIDER',
          'OPENCLAW_MODEL_BASE_URL', 
          'OPENCLAW_MODEL_ID',
          'OPENCLAW_MODEL_NAME',
          'OPENCLAW_MODEL_ALIAS',
          'OPENCLAW_MODEL_REASONING',
          'OPENCLAW_MODEL_CONTEXT_WINDOW',
          'OPENCLAW_MODEL_MAX_TOKENS',
          'OPENCLAW_MAX_CONCURRENT',
          'OPENCLAW_SEARCH_PROVIDER',
          'OPENCLAW_SEARCH_API_KEY',
          'OPENCLAW_GATEWAY_AUTH_MODE',
          'OPENCLAW_GATEWAY_PASSWORD',
          'OPENCLAW_CONTROL_UI_ORIGIN_1',
          'OPENCLAW_CONTROL_UI_ORIGIN_2',
          'OPENCLAW_MODEL_API_KEY'
        ];
        
        // 只替换已知的模板变量，动态生成的变量（如 OPENCLAW_LAST_TOUCHED_AT）由容器运行时处理
        template = template.replace(/\$\{([^}]+)\}/g, (_, varName) => {
          if (knownTemplateVars.includes(varName)) {
            const value = process.env[varName];
            if (value === undefined || value === '') {
              console.warn('[docker-manager] Template variable ${' + varName + '} not set in .env');
              return '';
            }
            return value;
          }
          // 对于未知变量（如动态生成的 OPENCLAW_LAST_TOUCHED_AT），保持原样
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

    return { configDir, workspaceDir };
  }

  /**
   * 创建并启动容器
   *
   * OpenClaw 容器内部固定监听 18789 端口，
   * 通过 Docker PortBindings 将宿主机端口映射到容器 18789。
   */
  async createContainer(config: DockerContainerConfig): Promise<InstanceMetadata> {
    try {
      // 确保镜像可用
      const image = await this.ensureImage(config.image);

      // 创建数据目录
      const { configDir, workspaceDir } = await this.createInstanceDataDir(config.name);

      // 容器内部端口固定为 18789
      const CONTAINER_PORT = 18789;

      // 准备环境变量
      // 包含模板所需的配置变量，OpenClaw 会在加载 openclaw.json 时自动替换 ${VAR}
      const templateEnvVars = this.getTemplateEnvVars();
      // 根据 memory 限制计算 Node.js 堆上限（使用内存的 70%）
      const memoryBytes = this.parseMemory(config.memory || '4Gi');
      const heapLimitMB = Math.floor((memoryBytes * 0.7) / (1024 * 1024));

      const envVars: string[] = [
        `OPENCLAW_API_KEY=${config.token}`,
        // 指定配置文件路径（容器以 node 用户运行，home 为 /home/node）
        `OPENCLAW_CONFIG_PATH=/home/node/.openclaw/openclaw.json`,
        `NODE_OPTIONS=--max-old-space-size=${heapLimitMB}`,
        ...templateEnvVars,
        ...(config.envVars ? Object.entries(config.envVars).map(([k, v]) => `${k}=${v}`) : [])
      ];

      // 准备卷挂载（容器以 node 用户运行，挂载到 /home/node 下）
      const binds = [
        `${configDir}:/home/node/.openclaw`,
        `${workspaceDir}:/home/node/workspace`
      ];

      // 创建容器
      const container = await this.docker.createContainer({
        Image: image,
        name: `openclaw-${config.name}`,
        Env: envVars,
        // 覆盖 CMD，添加 --bind 0.0.0.0 使 Gateway 可从宿主机访问
        Cmd: ['node', 'openclaw.mjs', 'gateway', '--allow-unconfigured', '--bind', 'lan'],
        ExposedPorts: {
          [`${CONTAINER_PORT}/tcp`]: {}
        },
        HostConfig: {
          PortBindings: {
            [`${CONTAINER_PORT}/tcp`]: [{ HostPort: config.port.toString() }]
          },
          Binds: binds,
          Memory: this.parseMemory(config.memory || '2Gi'),
          NanoCpus: this.parseCpu(config.cpu || '1'),
          RestartPolicy: {
            Name: 'unless-stopped'
          }
        },
        // 覆盖镜像内置 HEALTHCHECK，使用更短的间隔加快就绪检测
        Healthcheck: {
          Test: [
            'CMD', 'node', '-e',
            "fetch('http://127.0.0.1:18789/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
          ],
          Interval: 5000000000,    // 5s
          Timeout: 10000000000,    // 10s
          Retries: 10,
          StartPeriod: 15000000000 // 15s
        }
      });

      // 启动容器
      await container.start();

      // 获取容器信息
      const info = await container.inspect();

      // 获取实例目录（configDir 的父目录）
      const instanceDir = path.dirname(configDir);

      return {
        containerId: info.Id.substring(0, 12),
        image: image,
        cpu: config.cpu || '1',
        memory: config.memory || '2Gi',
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
   * 删除容器
   */
  async removeContainer(containerId: string, removeData: boolean = false): Promise<void> {
    try {
      const container = this.docker.getContainer(containerId);
      
      // 获取容器信息以便清理数据
      let instanceDir: string | undefined;
      if (removeData) {
        try {
          const info = await container.inspect();
          const mounts = info.Mounts || [];
          const configMount = mounts.find(m => m.Destination === '/home/node/.openclaw');
          if (configMount && configMount.Source) {
            // 提取实例目录（config 目录的父目录）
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
   * 获取模板所需的环境变量列表
   * 从宿主机 .env 读取 OPENCLAW_* 变量，注入到容器中供 openclaw.json 模板替换
   */
  private getTemplateEnvVars(): string[] {
    const templateVarNames = [
      'OPENCLAW_MODEL_PROVIDER',
      'OPENCLAW_MODEL_BASE_URL',
      'OPENCLAW_MODEL_ID',
      'OPENCLAW_MODEL_NAME',
      'OPENCLAW_MODEL_ALIAS',
      'OPENCLAW_MODEL_REASONING',
      'OPENCLAW_MODEL_CONTEXT_WINDOW',
      'OPENCLAW_MODEL_MAX_TOKENS',
      'OPENCLAW_MAX_CONCURRENT',
      'OPENCLAW_SEARCH_PROVIDER',
      'OPENCLAW_SEARCH_API_KEY',
      'OPENCLAW_GATEWAY_AUTH_MODE',
      'OPENCLAW_GATEWAY_PASSWORD',
      'OPENCLAW_CONTROL_UI_ORIGIN_1',
      'OPENCLAW_CONTROL_UI_ORIGIN_2',
      'OPENCLAW_MODEL_API_KEY',
    ];

    const missing = templateVarNames.filter(key => !process.env[key] || process.env[key] === '');
    if (missing.length > 0) {
      console.warn(`[docker-manager] ${missing.length} template env vars missing: ${missing.join(', ')}`);
    }

    const envVars = templateVarNames
      .filter(key => process.env[key] !== undefined && process.env[key] !== '')
      .map(key => `${key}=${process.env[key]}`);

    // 动态生成 OPENCLAW_LAST_TOUCHED_AT（ISO 8601 格式时间戳）
    envVars.push(`OPENCLAW_LAST_TOUCHED_AT=${new Date().toISOString()}`);

    return envVars;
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
