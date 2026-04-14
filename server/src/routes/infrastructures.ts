/**
 * Infrastructure management API routes
 * Provides RESTful endpoints for managing Docker host and K8s cluster configurations
 */

import { Router, Request, Response } from 'express';
import Docker from 'dockerode';
import * as k8s from '@kubernetes/client-node';
import { getInfrastructureStorage } from '../services/infrastructure-storage.js';
import { getInstanceStorage } from '../services/instance-storage.js';
import { getImageConfigStorage } from '../services/image-config-storage.js';
import {
  CreateK8sClusterRequest,
  UpdateK8sClusterRequest,
  TestConnectionResult,
  CreateImageConfigRequest,
  UpdateImageConfigRequest,
} from '../types/infrastructure.js';

const router: Router = Router();

// ==================== Docker Host Routes (Read-only) ====================

/**
 * GET /api/infrastructures/docker
 * Get the local Docker host configuration (always returns localhost entry)
 */
router.get('/docker', async (_req: Request, res: Response) => {
  try {
    const storage = getInfrastructureStorage();
    const dockerHost = await storage.getDockerHost();
    res.json({ success: true, data: dockerHost });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get Docker host configuration',
      code: 'DOCKER_HOST_ERROR',
    });
  }
});

/**
 * POST /api/infrastructures/docker/:id/test
 * Test Docker host connection (only supports localhost)
 */
router.post('/docker/:id/test', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Only allow testing localhost
    if (id !== 'localhost') {
      res.status(400).json({
        success: false,
        error: 'Only localhost Docker host is supported',
        code: 'INVALID_DOCKER_HOST',
      });
      return;
    }

    const storage = getInfrastructureStorage();
    const dockerHost = await storage.getDockerHost();

    // Test connection using dockerode
    const docker = new Docker({ socketPath: dockerHost.socketPath });
    let testResult: TestConnectionResult;

    try {
      await docker.ping();
      testResult = {
        success: true,
        message: 'Docker connection successful',
      };
      // Update status to connected
      await storage.updateDockerHostStatus('connected');
    } catch (error: any) {
      testResult = {
        success: false,
        message: `Docker connection failed: ${error.message || 'Unknown error'}`,
      };
      // Update status to error
      await storage.updateDockerHostStatus('error');
    }

    res.json({ success: true, data: testResult });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to test Docker connection',
      code: 'DOCKER_TEST_ERROR',
    });
  }
});

// ==================== K8s Cluster Routes ====================

/**
 * GET /api/infrastructures/kubernetes
 * List all K8s cluster configurations
 */
router.get('/kubernetes', async (_req: Request, res: Response) => {
  try {
    const storage = getInfrastructureStorage();
    const clusters = await storage.getAllK8sClusters();
    res.json({ success: true, data: clusters });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to list K8s clusters',
      code: 'K8S_LIST_ERROR',
    });
  }
});

/**
 * POST /api/infrastructures/kubernetes
 * Add a new K8s cluster configuration
 */
router.post('/kubernetes', async (req: Request, res: Response) => {
  try {
    const { name, kubeconfigContent, namespace, skipTlsVerify, isDefault } = req.body as CreateK8sClusterRequest;

    // Validate required fields
    if (!name || !kubeconfigContent) {
      res.status(400).json({
        success: false,
        error: 'name and kubeconfigContent are required',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const storage = getInfrastructureStorage();
    const cluster = await storage.createK8sCluster({
      name,
      kubeconfigContent,
      namespace,
      skipTlsVerify,
      isDefault,
    });

    res.status(201).json({ success: true, data: cluster });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create K8s cluster',
      code: 'K8S_CREATE_ERROR',
    });
  }
});

/**
 * PUT /api/infrastructures/kubernetes/:id
 * Update a K8s cluster configuration
 */
router.put('/kubernetes/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updates = req.body as UpdateK8sClusterRequest;

    const storage = getInfrastructureStorage();
    const cluster = await storage.updateK8sCluster(id, updates);

    res.json({ success: true, data: cluster });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'K8S_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update K8s cluster',
      code: 'K8S_UPDATE_ERROR',
    });
  }
});

/**
 * DELETE /api/infrastructures/kubernetes/:id
 * Delete a K8s cluster configuration
 * Rejects if there are running instances on this cluster
 */
router.delete('/kubernetes/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getInfrastructureStorage();

    // Check if cluster exists
    const cluster = await storage.getK8sClusterById(id);
    if (!cluster) {
      res.status(404).json({
        success: false,
        error: `K8s cluster with ID ${id} not found`,
        code: 'K8S_NOT_FOUND',
      });
      return;
    }

    // Check for running instances on this cluster
    const instanceStorage = getInstanceStorage();
    const allInstances = await instanceStorage.getAllInstances();
    const k8sInstances = allInstances.filter(inst => inst.type === 'kubernetes');
    const runningInstances = k8sInstances.filter(inst => inst.status === 'running');
    const stoppedInstances = k8sInstances.filter(
      inst => inst.status === 'stopped' || inst.status === 'error' || inst.status === 'terminated'
    );

    // Reject if there are running instances
    if (runningInstances.length > 0) {
      res.status(409).json({
        success: false,
        error: `Cannot delete: cluster "${cluster.name}" has ${runningInstances.length} running instance(s)`,
        code: 'K8S_CLUSTER_IN_USE',
        details: {
          instanceIds: runningInstances.map(i => i.id),
        },
      });
      return;
    }

    // Allow deletion with warning if there are stopped instances
    await storage.deleteK8sCluster(id);

    res.json({
      success: true,
      data: {
        deleted: true,
        warning: stoppedInstances.length > 0
          ? `The following instances will become orphaned: ${stoppedInstances.map(i => i.id).join(', ')}`
          : undefined,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete K8s cluster',
      code: 'K8S_DELETE_ERROR',
    });
  }
});

/**
 * POST /api/infrastructures/kubernetes/:id/test
 * Test K8s cluster connection
 */
router.post('/kubernetes/:id/test', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getInfrastructureStorage();

    const cluster = await storage.getK8sClusterById(id);
    if (!cluster) {
      res.status(404).json({
        success: false,
        error: `K8s cluster with ID ${id} not found`,
        code: 'K8S_NOT_FOUND',
      });
      return;
    }

    // Test connection by loading kubeconfig and making an API call
    let testResult: TestConnectionResult;
    try {
      const kc = new k8s.KubeConfig();
      kc.loadFromString(cluster.kubeconfigContent);

      const coreApi = kc.makeApiClient(k8s.CoreV1Api);
      await coreApi.listNamespace(undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined);

      testResult = {
        success: true,
        message: 'K8s cluster connection successful',
      };
      // Update status to connected
      await storage.updateK8sClusterStatus(id, 'connected');
    } catch (error: any) {
      const msg = error?.response?.body?.message || error?.message || String(error);
      testResult = {
        success: false,
        message: `K8s cluster connection failed: ${msg}`,
      };
      // Update status to error
      await storage.updateK8sClusterStatus(id, 'error');
    }

    res.json({ success: true, data: testResult });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to test K8s cluster connection',
      code: 'K8S_TEST_ERROR',
    });
  }
});

/**
 * POST /api/infrastructures/kubernetes/:id/set-default
 * Set a K8s cluster as the default
 */
router.post('/kubernetes/:id/set-default', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getInfrastructureStorage();

    const cluster = await storage.setDefaultK8sCluster(id);
    res.json({ success: true, data: cluster });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'K8S_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to set default K8s cluster',
      code: 'K8S_SET_DEFAULT_ERROR',
    });
  }
});

// ==================== Image Config Routes ====================

/**
 * GET /api/infrastructures/images
 * List all image configurations
 */
router.get('/images', async (_req: Request, res: Response) => {
  try {
    const storage = getImageConfigStorage();
    const images = await storage.getAllImageConfigs();
    res.json({ success: true, data: images });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to list image configurations',
      code: 'IMAGE_LIST_ERROR',
    });
  }
});

/**
 * GET /api/infrastructures/images/default
 * Get the default image configuration
 */
router.get('/images/default', async (_req: Request, res: Response) => {
  try {
    const storage = getImageConfigStorage();
    const image = await storage.getDefaultImageConfig();
    res.json({ success: true, data: image });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get default image configuration',
      code: 'IMAGE_DEFAULT_ERROR',
    });
  }
});

/**
 * GET /api/infrastructures/images/:id
 * Get an image configuration by ID
 */
router.get('/images/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getImageConfigStorage();
    const image = await storage.getImageConfigById(id);
    if (!image) {
      res.status(404).json({
        success: false,
        error: `Image config with ID ${id} not found`,
        code: 'IMAGE_NOT_FOUND',
      });
      return;
    }
    res.json({ success: true, data: image });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get image configuration',
      code: 'IMAGE_GET_ERROR',
    });
  }
});

/**
 * POST /api/infrastructures/images
 * Create a new image configuration
 */
router.post('/images', async (req: Request, res: Response) => {
  try {
    const { name, image, isDefault, containerPort, configMountPath, workspaceMountPath,
            configFilePath, defaultCpu, defaultMemory, restartPolicy, command,
            healthCheck, k8sDefaults, templateEnvVars } = req.body as CreateImageConfigRequest;

    if (!name || !image) {
      res.status(400).json({
        success: false,
        error: 'name and image are required',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const storage = getImageConfigStorage();
    const newImage = await storage.createImageConfig({
      name,
      image,
      isDefault,
      containerPort,
      configMountPath,
      workspaceMountPath,
      configFilePath,
      defaultCpu,
      defaultMemory,
      restartPolicy,
      command,
      healthCheck,
      k8sDefaults,
      templateEnvVars,
    });

    res.status(201).json({ success: true, data: newImage });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create image configuration',
      code: 'IMAGE_CREATE_ERROR',
    });
  }
});

/**
 * PUT /api/infrastructures/images/:id
 * Update an image configuration
 */
router.put('/images/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updates = req.body as UpdateImageConfigRequest;

    const storage = getImageConfigStorage();
    const updated = await storage.updateImageConfig(id, updates);

    res.json({ success: true, data: updated });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'IMAGE_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update image configuration',
      code: 'IMAGE_UPDATE_ERROR',
    });
  }
});

/**
 * DELETE /api/infrastructures/images/:id
 * Delete an image configuration
 */
router.delete('/images/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getImageConfigStorage();

    await storage.deleteImageConfig(id);
    res.json({ success: true, data: { deleted: true } });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'IMAGE_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete image configuration',
      code: 'IMAGE_DELETE_ERROR',
    });
  }
});

/**
 * POST /api/infrastructures/images/:id/set-default
 * Set an image configuration as default
 */
router.post('/images/:id/set-default', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getImageConfigStorage();
    const image = await storage.setDefaultImageConfig(id);
    res.json({ success: true, data: image });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'IMAGE_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to set default image configuration',
      code: 'IMAGE_SET_DEFAULT_ERROR',
    });
  }
});

export default router;
