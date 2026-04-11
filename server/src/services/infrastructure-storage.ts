/**
 * Infrastructure configuration storage service
 * Manages Docker host and Kubernetes cluster configurations using JSON file storage
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  DockerHostConfig,
  K8sClusterConfig,
  InfrastructureStatus,
  CreateK8sClusterRequest,
  UpdateK8sClusterRequest,
} from '../types/infrastructure.js';
import { getImageConfigStorage } from './image-config-storage.js';

// Default Docker host configuration (system built-in)
const DEFAULT_DOCKER_HOST: DockerHostConfig = {
  id: 'localhost',
  name: 'Localhost',
  type: 'docker',
  socketPath: '/var/run/docker.sock',
  isDefault: true,
  status: 'disconnected',
  lastTestedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export class InfrastructureStorage {
  private dataDir: string;
  private dockerFilePath: string;
  private k8sFilePath: string;

  constructor(dataDir: string = './data/infrastructures') {
    this.dataDir = dataDir;
    this.dockerFilePath = path.join(dataDir, 'docker.json');
    this.k8sFilePath = path.join(dataDir, 'kubernetes.json');
  }

  /**
   * Initialize storage - ensure directories and default files exist
   */
  async initialize(): Promise<void> {
    // Ensure data directory exists
    await fs.mkdir(this.dataDir, { recursive: true });

    // Initialize docker.json with default localhost entry if not exists
    try {
      await fs.access(this.dockerFilePath);
    } catch {
      // File doesn't exist, create with default localhost config
      await this.writeDockerData([{
        ...DEFAULT_DOCKER_HOST,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }]);
    }

    // Initialize kubernetes.json with empty array if not exists
    try {
      await fs.access(this.k8sFilePath);
    } catch {
      await this.writeK8sData([]);
    }

    // Initialize images.json with default image config if not exists
    const imageConfigStorage = getImageConfigStorage(this.dataDir);
    await imageConfigStorage.initialize();
  }

  // ==================== Docker Host Operations ====================

  /**
   * Get the Docker host configuration (always returns the localhost entry)
   */
  async getDockerHost(): Promise<DockerHostConfig> {
    const hosts = await this.readDockerData();
    const localhost = hosts.find(h => h.id === 'localhost');
    if (!localhost) {
      // Auto-create if missing (should not happen normally)
      const defaultHost: DockerHostConfig = {
        ...DEFAULT_DOCKER_HOST,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await this.writeDockerData([defaultHost]);
      return defaultHost;
    }
    return localhost;
  }

  /**
   * Update Docker host status (only status and lastTestedAt can be updated)
   */
  async updateDockerHostStatus(
    status: InfrastructureStatus,
    lastTestedAt?: string
  ): Promise<DockerHostConfig> {
    const hosts = await this.readDockerData();
    const index = hosts.findIndex(h => h.id === 'localhost');
    if (index === -1) {
      throw new Error('Docker host localhost not found');
    }
    hosts[index] = {
      ...hosts[index],
      status,
      lastTestedAt: lastTestedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await this.writeDockerData(hosts);
    return hosts[index];
  }

  // ==================== K8s Cluster Operations ====================

  /**
   * Get all K8s cluster configurations
   */
  async getAllK8sClusters(): Promise<K8sClusterConfig[]> {
    return await this.readK8sData();
  }

  /**
   * Get a K8s cluster by ID
   */
  async getK8sClusterById(id: string): Promise<K8sClusterConfig | null> {
    const clusters = await this.readK8sData();
    return clusters.find(c => c.id === id) || null;
  }

  /**
   * Get the default K8s cluster
   */
  async getDefaultK8sCluster(): Promise<K8sClusterConfig | null> {
    const clusters = await this.readK8sData();
    return clusters.find(c => c.isDefault) || clusters[0] || null;
  }

  /**
   * Create a new K8s cluster configuration
   */
  async createK8sCluster(request: CreateK8sClusterRequest): Promise<K8sClusterConfig> {
    const clusters = await this.readK8sData();

    const now = new Date().toISOString();
    const id = `kc-${Date.now()}${Math.random().toString(36).substring(2, 8)}`;
    const isDefault = request.isDefault ?? (clusters.length === 0);

    const cluster: K8sClusterConfig = {
      id,
      name: request.name,
      type: 'kubernetes',
      kubeconfigContent: request.kubeconfigContent,
      namespace: request.namespace || 'asdm-agentorbit',
      skipTlsVerify: request.skipTlsVerify ?? true,
      isDefault,
      status: 'disconnected',
      lastTestedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    // If this is set as default, unset other defaults
    if (isDefault) {
      for (const c of clusters) {
        c.isDefault = false;
      }
    }

    clusters.push(cluster);
    await this.writeK8sData(clusters);
    return cluster;
  }

  /**
   * Update a K8s cluster configuration
   */
  async updateK8sCluster(id: string, request: UpdateK8sClusterRequest): Promise<K8sClusterConfig> {
    const clusters = await this.readK8sData();
    const index = clusters.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`K8s cluster with ID ${id} not found`);
    }

    // If setting as default, unset other defaults
    if (request.isDefault) {
      for (const c of clusters) {
        c.isDefault = false;
      }
    }

    clusters[index] = {
      ...clusters[index],
      ...request,
      updatedAt: new Date().toISOString(),
    };

    await this.writeK8sData(clusters);
    return clusters[index];
  }

  /**
   * Delete a K8s cluster configuration
   */
  async deleteK8sCluster(id: string): Promise<void> {
    const clusters = await this.readK8sData();
    const index = clusters.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`K8s cluster with ID ${id} not found`);
    }

    const wasDefault = clusters[index].isDefault;
    clusters.splice(index, 1);

    // If we deleted the default, set the first remaining as default
    if (wasDefault && clusters.length > 0) {
      clusters[0].isDefault = true;
    }

    await this.writeK8sData(clusters);
  }

  /**
   * Set a K8s cluster as default
   */
  async setDefaultK8sCluster(id: string): Promise<K8sClusterConfig> {
    const clusters = await this.readK8sData();
    const index = clusters.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`K8s cluster with ID ${id} not found`);
    }

    // Unset all defaults
    for (const c of clusters) {
      c.isDefault = false;
    }

    // Set the target as default
    clusters[index].isDefault = true;
    clusters[index].updatedAt = new Date().toISOString();

    await this.writeK8sData(clusters);
    return clusters[index];
  }

  /**
   * Update K8s cluster connection status
   */
  async updateK8sClusterStatus(
    id: string,
    status: InfrastructureStatus,
    lastTestedAt?: string
  ): Promise<K8sClusterConfig> {
    const clusters = await this.readK8sData();
    const index = clusters.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error(`K8s cluster with ID ${id} not found`);
    }

    clusters[index] = {
      ...clusters[index],
      status,
      lastTestedAt: lastTestedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await this.writeK8sData(clusters);
    return clusters[index];
  }

  // ==================== File I/O ====================

  private async readDockerData(): Promise<DockerHostConfig[]> {
    try {
      const content = await fs.readFile(this.dockerFilePath, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Failed to parse docker.json: Invalid JSON');
      }
      throw error;
    }
  }

  private async writeDockerData(data: DockerHostConfig[]): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(this.dockerFilePath, content, 'utf-8');
  }

  private async readK8sData(): Promise<K8sClusterConfig[]> {
    try {
      const content = await fs.readFile(this.k8sFilePath, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Failed to parse kubernetes.json: Invalid JSON');
      }
      throw error;
    }
  }

  private async writeK8sData(data: K8sClusterConfig[]): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(this.k8sFilePath, content, 'utf-8');
  }
}

// Singleton instance
let storageInstance: InfrastructureStorage | null = null;

export function getInfrastructureStorage(dataDir?: string): InfrastructureStorage {
  if (!storageInstance) {
    storageInstance = new InfrastructureStorage(dataDir);
  }
  return storageInstance;
}
