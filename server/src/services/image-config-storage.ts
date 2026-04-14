/**
 * Image configuration storage service
 * Manages per-image runtime settings (ports, mount paths, health checks, etc.)
 * Stored in data/infrastructures/images.json
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  ImageConfig,
  CreateImageConfigRequest,
  UpdateImageConfigRequest,
  ImageHealthCheck,
  ImageK8sDefaults,
  K8sHttpProbe,
} from '../types/infrastructure.js';

// Default template environment variables for OpenClaw image
const DEFAULT_TEMPLATE_ENV_VARS: Record<string, string> = {
  OPENCLAW_GATEWAY_AUTH_MODE: process.env.OPENCLAW_GATEWAY_AUTH_MODE || 'password',
  OPENCLAW_GATEWAY_PASSWORD: process.env.OPENCLAW_GATEWAY_PASSWORD || '',
  OPENCLAW_GATEWAY_TOKEN: process.env.OPENCLAW_GATEWAY_TOKEN || '',
  OPENCLAW_GATEWAY_DEVICE_TOKEN: process.env.OPENCLAW_GATEWAY_DEVICE_TOKEN || '',
  OPENCLAW_CONTROL_UI_ORIGIN_1: process.env.OPENCLAW_CONTROL_UI_ORIGIN_1 || 'http://localhost:18789',
  OPENCLAW_CONTROL_UI_ORIGIN_2: process.env.OPENCLAW_CONTROL_UI_ORIGIN_2 || 'http://127.0.0.1:18789',
};

// Default image configuration (system built-in)
const DEFAULT_IMAGE_CONFIG: ImageConfig = {
  id: 'openclaw-latest',
  name: 'OpenClaw Latest',
  image: process.env.OPENCLAW_IMAGE || 'asdmimages.azurecr.io/openclaw/asdm-openclaw:latest',
  isDefault: true,
  containerPort: 18789,
  configMountPath: '/home/node/.openclaw',
  workspaceMountPath: '/home/node/workspace',
  configFilePath: '/home/node/.openclaw/openclaw.json',
  defaultCpu: '2',
  defaultMemory: '4Gi',
  restartPolicy: 'unless-stopped',
  command: ['node', 'openclaw.mjs', 'gateway', '--allow-unconfigured', '--bind', 'lan'],
  healthCheck: {
    test: ['CMD', 'node', '-e', "fetch('http://127.0.0.1:18789/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],
    intervalSeconds: 5,
    timeoutSeconds: 10,
    retries: 10,
    startPeriodSeconds: 15,
  },
  k8sDefaults: {
    livenessProbe: {
      httpGet: { path: '/healthz', port: 18789 },
      initialDelaySeconds: 60,
      periodSeconds: 30,
      timeoutSeconds: 10,
      failureThreshold: 3,
    },
    readinessProbe: {
      httpGet: { path: '/readyz', port: 18789 },
      initialDelaySeconds: 10,
      periodSeconds: 10,
      timeoutSeconds: 5,
      failureThreshold: 3,
    },
  },
  templateEnvVars: { ...DEFAULT_TEMPLATE_ENV_VARS },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export class ImageConfigStorage {
  private dataDir: string;
  private filePath: string;
  private cache: ImageConfig[] | null = null;

  constructor(dataDir: string = './data/infrastructures') {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'images.json');
  }

  /**
   * Initialize storage - ensure directory and default file exist
   */
  async initialize(): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });

    try {
      await fs.access(this.filePath);
    } catch {
      // File doesn't exist, create with default image config
      await this.writeData([{
        ...DEFAULT_IMAGE_CONFIG,
        image: process.env.OPENCLAW_IMAGE || DEFAULT_IMAGE_CONFIG.image,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }]);
    }

    // Invalidate cache
    this.cache = null;
  }

  /**
   * Get all image configurations
   */
  async getAllImageConfigs(): Promise<ImageConfig[]> {
    return await this.readData();
  }

  /**
   * Get an image config by ID
   */
  async getImageConfigById(id: string): Promise<ImageConfig | null> {
    const configs = await this.readData();
    return configs.find(c => c.id === id) || null;
  }

  /**
   * Get the default image configuration
   */
  async getDefaultImageConfig(): Promise<ImageConfig> {
    const configs = await this.readData();
    const defaultConfig = configs.find(c => c.isDefault);
    if (defaultConfig) return defaultConfig;
    // Fallback to first config
    if (configs.length > 0) return configs[0];
    // No configs at all, return hardcoded default
    return DEFAULT_IMAGE_CONFIG;
  }

  /**
   * Find image config by image reference (exact match)
   */
  async getImageConfigByReference(imageRef: string): Promise<ImageConfig | null> {
    const configs = await this.readData();
    return configs.find(c => c.image === imageRef) || null;
  }

  /**
   * Resolve image config for a given image reference or config ID
   * Priority:
   *   1. If imageConfigId is provided, look up by ID
   *   2. If imageRef is provided, try exact match by image reference
   *   3. Fall back to default config
   */
  async resolveImageConfig(imageRef?: string, imageConfigId?: string): Promise<ImageConfig> {
    // Priority 1: Look up by config ID
    if (imageConfigId) {
      const byId = await this.getImageConfigById(imageConfigId);
      if (byId) return byId;
    }

    // Priority 2: Look up by image reference (exact match)
    if (imageRef) {
      const exactMatch = await this.getImageConfigByReference(imageRef);
      if (exactMatch) return exactMatch;

      // No match found, use default config but override the image field
      const defaultConfig = await this.getDefaultImageConfig();
      return {
        ...defaultConfig,
        image: imageRef,
      };
    }

    // Priority 3: Return default config
    return await this.getDefaultImageConfig();
  }

  /**
   * Create a new image configuration
   */
  async createImageConfig(request: CreateImageConfigRequest): Promise<ImageConfig> {
    const configs = await this.readData();

    const now = new Date().toISOString();
    const id = `img-${Date.now()}${Math.random().toString(36).substring(2, 8)}`;
    const isDefault = request.isDefault ?? (configs.length === 0);

    const defaultConfig = await this.getDefaultImageConfig();

    const config: ImageConfig = {
      id,
      name: request.name,
      image: request.image,
      isDefault,
      containerPort: request.containerPort ?? defaultConfig.containerPort,
      configMountPath: request.configMountPath ?? defaultConfig.configMountPath,
      workspaceMountPath: request.workspaceMountPath ?? defaultConfig.workspaceMountPath,
      configFilePath: request.configFilePath ?? defaultConfig.configFilePath,
      defaultCpu: request.defaultCpu ?? defaultConfig.defaultCpu,
      defaultMemory: request.defaultMemory ?? defaultConfig.defaultMemory,
      restartPolicy: request.restartPolicy ?? defaultConfig.restartPolicy,
      command: request.command ?? defaultConfig.command,
      healthCheck: this.mergeHealthCheck(defaultConfig.healthCheck, request.healthCheck),
      k8sDefaults: this.mergeK8sDefaults(defaultConfig.k8sDefaults, request.k8sDefaults),
      templateEnvVars: request.templateEnvVars ?? { ...defaultConfig.templateEnvVars },
      createdAt: now,
      updatedAt: now,
    };

    // If this is set as default, unset other defaults
    if (isDefault) {
      for (const c of configs) {
        c.isDefault = false;
      }
    }

    configs.push(config);
    await this.writeData(configs);
    return config;
  }

  /**
   * Update an image configuration
   */
  async updateImageConfig(id: string, request: UpdateImageConfigRequest): Promise<ImageConfig> {
    const configs = await this.readData();
    const index = configs.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`Image config with ID ${id} not found`);
    }

    // If setting as default, unset other defaults
    if (request.isDefault) {
      for (const c of configs) {
        c.isDefault = false;
      }
    }

    const existing = configs[index];
    configs[index] = {
      ...existing,
      ...(request.name !== undefined && { name: request.name }),
      ...(request.image !== undefined && { image: request.image }),
      ...(request.isDefault !== undefined && { isDefault: request.isDefault }),
      ...(request.containerPort !== undefined && { containerPort: request.containerPort }),
      ...(request.configMountPath !== undefined && { configMountPath: request.configMountPath }),
      ...(request.workspaceMountPath !== undefined && { workspaceMountPath: request.workspaceMountPath }),
      ...(request.configFilePath !== undefined && { configFilePath: request.configFilePath }),
      ...(request.defaultCpu !== undefined && { defaultCpu: request.defaultCpu }),
      ...(request.defaultMemory !== undefined && { defaultMemory: request.defaultMemory }),
      ...(request.restartPolicy !== undefined && { restartPolicy: request.restartPolicy }),
      ...(request.command !== undefined && { command: request.command }),
      ...(request.healthCheck !== undefined && {
        healthCheck: this.mergeHealthCheck(existing.healthCheck, request.healthCheck),
      }),
      ...(request.k8sDefaults !== undefined && {
        k8sDefaults: this.mergeK8sDefaults(existing.k8sDefaults, request.k8sDefaults),
      }),
      ...(request.templateEnvVars !== undefined && { templateEnvVars: request.templateEnvVars }),
      updatedAt: new Date().toISOString(),
    };

    await this.writeData(configs);
    return configs[index];
  }

  /**
   * Delete an image configuration
   */
  async deleteImageConfig(id: string): Promise<void> {
    const configs = await this.readData();
    const index = configs.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`Image config with ID ${id} not found`);
    }

    const wasDefault = configs[index].isDefault;
    configs.splice(index, 1);

    // If we deleted the default, set the first remaining as default
    if (wasDefault && configs.length > 0) {
      configs[0].isDefault = true;
    }

    await this.writeData(configs);
  }

  /**
   * Set an image config as default
   */
  async setDefaultImageConfig(id: string): Promise<ImageConfig> {
    const configs = await this.readData();
    const index = configs.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`Image config with ID ${id} not found`);
    }

    // Unset all defaults
    for (const c of configs) {
      c.isDefault = false;
    }

    // Set the target as default
    configs[index].isDefault = true;
    configs[index].updatedAt = new Date().toISOString();

    await this.writeData(configs);
    return configs[index];
  }

  // ==================== Merge Helpers ====================

  private mergeHealthCheck(
    base: ImageHealthCheck,
    override?: Partial<ImageHealthCheck>
  ): ImageHealthCheck {
    if (!override) return base;
    return {
      test: override.test ?? base.test,
      intervalSeconds: override.intervalSeconds ?? base.intervalSeconds,
      timeoutSeconds: override.timeoutSeconds ?? base.timeoutSeconds,
      retries: override.retries ?? base.retries,
      startPeriodSeconds: override.startPeriodSeconds ?? base.startPeriodSeconds,
    };
  }

  private mergeK8sDefaults(
    base: ImageK8sDefaults,
    override?: Partial<ImageK8sDefaults>
  ): ImageK8sDefaults {
    if (!override) return base;
    return {
      livenessProbe: this.mergeK8sProbe(base.livenessProbe, override.livenessProbe),
      readinessProbe: this.mergeK8sProbe(base.readinessProbe, override.readinessProbe),
    };
  }

  private mergeK8sProbe(
    base: K8sHttpProbe,
    override?: Partial<K8sHttpProbe>
  ): K8sHttpProbe {
    if (!override) return base;
    return {
      httpGet: override.httpGet ?? base.httpGet,
      initialDelaySeconds: override.initialDelaySeconds ?? base.initialDelaySeconds,
      periodSeconds: override.periodSeconds ?? base.periodSeconds,
      timeoutSeconds: override.timeoutSeconds ?? base.timeoutSeconds,
      failureThreshold: override.failureThreshold ?? base.failureThreshold,
    };
  }

  // ==================== File I/O ====================

  private async readData(): Promise<ImageConfig[]> {
    if (this.cache) return this.cache;

    try {
      const content = await fs.readFile(this.filePath, 'utf-8');
      this.cache = JSON.parse(content);
      return this.cache!;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Failed to parse images.json: Invalid JSON');
      }
      throw error;
    }
  }

  private async writeData(data: ImageConfig[]): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(this.filePath, content, 'utf-8');
    this.cache = data;
  }
}

// Singleton instance
let storageInstance: ImageConfigStorage | null = null;

export function getImageConfigStorage(dataDir?: string): ImageConfigStorage {
  if (!storageInstance) {
    storageInstance = new ImageConfigStorage(dataDir);
  }
  return storageInstance;
}
