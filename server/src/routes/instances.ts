/**
 * Instance management API routes
 */

import express, { Request, Response } from 'express';
import { getInstanceManager } from '../services/instance-manager.js';
import { getInfrastructureStorage } from '../services/infrastructure-storage.js';
import { getModelConfigStorage } from '../services/model-config-storage.js';
import { CreateInstanceRequest, ApiResponse, Instance } from '../types/instance.js';

const router: express.Router = express.Router();

/**
 * GET /api/instances
 * 获取所有实例列表（不含已软删除的）
 */
router.get('/', async (_req: Request, res: Response<ApiResponse<Instance[]>>) => {
  try {
    const manager = getInstanceManager();
    const instances = await manager.getAllInstances();

    res.json({
      success: true,
      data: instances
    });
  } catch (error) {
    console.error('Failed to get instances:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get instances'
    });
  }
});

/**
 * GET /api/instances/deleted
 * 获取已软删除的实例列表
 */
router.get('/deleted', async (_req: Request, res: Response<ApiResponse<Instance[]>>) => {
  try {
    const manager = getInstanceManager();
    const instances = await manager.getDeletedInstances();

    res.json({
      success: true,
      data: instances
    });
  } catch (error) {
    console.error('Failed to get deleted instances:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get deleted instances'
    });
  }
});

/**
 * GET /api/instances/type/:type
 * 按类型获取实例
 */
router.get('/type/:type', async (req: Request, res: Response<ApiResponse<Instance[]>>) => {
  try {
    const { type } = req.params;
    
    if (type !== 'docker' && type !== 'kubernetes') {
      return res.status(400).json({
        success: false,
        error: 'Invalid deployment type'
      });
    }

    const manager = getInstanceManager();
    const instances = await manager.getInstancesByType(type as 'docker' | 'kubernetes');
    
    res.json({
      success: true,
      data: instances
    });
  } catch (error) {
    console.error('Failed to get instances by type:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get instances by type'
    });
  }
});

/**
 * GET /api/instances/status/:status
 * 按状态获取实例
 */
router.get('/status/:status', async (req: Request, res: Response<ApiResponse<Instance[]>>) => {
  try {
    const { status } = req.params;
    const validStatuses = ['creating', 'running', 'stopped', 'error', 'terminated'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status'
      });
    }

    const manager = getInstanceManager();
    const instances = await manager.getInstancesByStatus(status as any);
    
    res.json({
      success: true,
      data: instances
    });
  } catch (error) {
    console.error('Failed to get instances by status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get instances by status'
    });
  }
});

/**
 * GET /api/instances/default
 * 获取默认实例
 */
router.get('/default', async (_req: Request, res: Response<ApiResponse<Instance>>) => {
  try {
    const manager = getInstanceManager();
    const instance = await manager.getDefaultInstance();
    
    if (!instance) {
      return res.status(404).json({
        success: false,
        error: 'No default instance found'
      });
    }
    
    res.json({
      success: true,
      data: instance
    });
  } catch (error) {
    console.error('Failed to get default instance:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get default instance'
    });
  }
});

/**
 * POST /api/instances
 * 创建新实例
 */
router.post('/', async (req: Request<{}, {}, CreateInstanceRequest>, res: Response<ApiResponse<Instance>>) => {
  try {
    const { name, type, image, imageConfigId, cpu, memory, infrastructureId } = req.body;

    // Validate request body
    if (!name || !type) {
      return res.status(400).json({
        success: false,
        error: 'Name and type are required'
      });
    }

    if (type !== 'docker' && type !== 'kubernetes') {
      return res.status(400).json({
        success: false,
        error: 'Invalid deployment type. Must be "docker" or "kubernetes"'
      });
    }

    // Validate that at least one model provider is configured
    const modelStorage = getModelConfigStorage();
    const providers = await modelStorage.getAllProviders();
    if (providers.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No model provider configured. Please add a model provider in Settings > Model Configuration first.',
        code: 'NO_MODEL_PROVIDER'
      });
    }

    // For kubernetes type, validate that at least one cluster is configured
    if (type === 'kubernetes') {
      const infraStorage = getInfrastructureStorage();
      const clusters = await infraStorage.getAllK8sClusters();
      if (clusters.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No Kubernetes cluster configured. Please add a cluster in Settings > Infrastructure first.',
          code: 'NO_K8S_CLUSTER'
        });
      }
      // Validate infrastructureId if provided
      if (infrastructureId && infrastructureId !== 'default') {
        const cluster = await infraStorage.getK8sClusterById(infrastructureId);
        if (!cluster) {
          return res.status(400).json({
            success: false,
            error: `Kubernetes cluster with ID "${infrastructureId}" not found`,
            code: 'K8S_CLUSTER_NOT_FOUND'
          });
        }
      }
    }

    const manager = getInstanceManager();

    // Validate instance name
    if (!manager.validateInstanceName(name)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid instance name'
      });
    }

    // Create instance
    const instance = await manager.createInstance({
      name,
      type,
      image,
      imageConfigId,
      cpu,
      memory,
      infrastructureId
    });

    res.status(201).json({
      success: true,
      data: instance
    });
  } catch (error: any) {
    console.error('Failed to create instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create instance'
    });
  }
});

/**
 * GET /api/instances/:id
 * 获取实例详情
 */
router.get('/:id', async (req: Request<{ id: string }>, res: Response<ApiResponse<Instance>>) => {
  try {
    const { id } = req.params;
    
    const manager = getInstanceManager();
    const instance = await manager.getInstanceById(id);
    
    if (!instance) {
      return res.status(404).json({
        success: false,
        error: `Instance with ID ${id} not found`
      });
    }
    
    res.json({
      success: true,
      data: instance
    });
  } catch (error) {
    console.error('Failed to get instance:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get instance'
    });
  }
});

/**
 * POST /api/instances/:id/start
 * 启动实例
 */
router.post('/:id/start', async (req: Request<{ id: string }>, res: Response<ApiResponse<Instance>>) => {
  try {
    const { id } = req.params;
    
    const manager = getInstanceManager();
    const instance = await manager.startInstance(id);
    
    res.json({
      success: true,
      data: instance
    });
  } catch (error: any) {
    console.error('Failed to start instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to start instance'
    });
  }
});

/**
 * POST /api/instances/:id/stop
 * 停止实例
 */
router.post('/:id/stop', async (req: Request<{ id: string }>, res: Response<ApiResponse<Instance>>) => {
  try {
    const { id } = req.params;
    
    const manager = getInstanceManager();
    const instance = await manager.stopInstance(id);
    
    res.json({
      success: true,
      data: instance
    });
  } catch (error: any) {
    console.error('Failed to stop instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to stop instance'
    });
  }
});

/**
 * DELETE /api/instances/:id
 * 删除实例（软删除，保留记录）
 */
router.delete('/:id', async (req: Request<{ id: string }>, res: Response<ApiResponse<void>>) => {
  try {
    const { id } = req.params;
    const removeData = req.query.removeData === 'true';

    const manager = getInstanceManager();
    await manager.deleteInstance(id, removeData);

    res.json({
      success: true
    });
  } catch (error: any) {
    console.error('Failed to delete instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete instance'
    });
  }
});

/**
 * POST /api/instances/deleted/:id/restore
 * 恢复已软删除的实例
 */
router.post('/deleted/:id/restore', async (req: Request<{ id: string }>, res: Response<ApiResponse<Instance>>) => {
  try {
    const { id } = req.params;
    const manager = getInstanceManager();
    const instance = await manager.restoreInstance(id);

    res.json({
      success: true,
      data: instance
    });
  } catch (error: any) {
    console.error('Failed to restore instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to restore instance'
    });
  }
});

/**
 * DELETE /api/instances/deleted/:id
 * 永久删除已软删除的实例（物理移除记录）
 */
router.delete('/deleted/:id', async (req: Request<{ id: string }>, res: Response<ApiResponse<void>>) => {
  try {
    const { id } = req.params;
    const removeData = req.query.removeData === 'true';

    const manager = getInstanceManager();
    await manager.permanentDeleteInstance(id, removeData);

    res.json({
      success: true
    });
  } catch (error: any) {
    console.error('Failed to permanently delete instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to permanently delete instance'
    });
  }
});

/**
 * POST /api/instances/:id/set-default
 * 设置默认实例
 */
router.post('/:id/set-default', async (req: Request<{ id: string }>, res: Response<ApiResponse<Instance>>) => {
  try {
    const { id } = req.params;
    
    const manager = getInstanceManager();
    const instance = await manager.setDefaultInstance(id);
    
    res.json({
      success: true,
      data: instance
    });
  } catch (error: any) {
    console.error('Failed to set default instance:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to set default instance'
    });
  }
});

/**
 * GET /api/instances/:id/stats
 * 获取实例容器资源统计
 */
router.get('/:id/stats', async (req: Request<{ id: string }>, res: Response) => {
  try {
    const { id } = req.params;

    const manager = getInstanceManager();
    const stats = await manager.getInstanceStats(id);

    if (!stats) {
      return res.status(404).json({
        success: false,
        error: 'Stats not available (instance may not be running)'
      });
    }

    res.json({
      success: true,
      data: stats
    });
  } catch (error: any) {
    console.error('Failed to get instance stats:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get instance stats'
    });
  }
});

/**
 * GET /api/instances/:id/logs
 * 获取实例容器日志
 */
router.get('/:id/logs', async (req: Request<{ id: string }>, res: Response) => {
  try {
    const { id } = req.params;
    const tail = parseInt(req.query.tail as string) || 100;

    if (tail < 1 || tail > 2000) {
      return res.status(400).json({
        success: false,
        error: 'tail must be between 1 and 2000'
      });
    }

    const manager = getInstanceManager();
    const logs = await manager.getInstanceLogs(id, tail);

    res.json({
      success: true,
      data: { logs }
    });
  } catch (error: any) {
    console.error('Failed to get instance logs:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get instance logs'
    });
  }
});

export default router;
