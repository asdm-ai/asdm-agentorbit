/**
 * Model configuration management API routes
 * Provides RESTful endpoints for managing model providers and agent global settings
 */

import { Router, Request, Response } from 'express';
import { getModelConfigStorage } from '../services/model-config-storage.js';
import { getInstanceStorage } from '../services/instance-storage.js';
import {
  CreateModelProviderRequest,
  UpdateModelProviderRequest,
} from '../types/model-config.js';

const router: Router = Router();

// ==================== Model Provider Routes ====================

/**
 * GET /api/models/providers
 * List all model provider configurations
 */
router.get('/providers', async (_req: Request, res: Response) => {
  try {
    const storage = getModelConfigStorage();
    const providers = await storage.getAllProviders();

    // Mask API keys in response
    const maskedProviders = providers.map(p => ({
      ...p,
      apiKey: maskApiKey(p.apiKey),
    }));

    res.json({ success: true, data: maskedProviders });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to list model providers',
      code: 'PROVIDER_LIST_ERROR',
    });
  }
});

/**
 * POST /api/models/providers
 * Add a new model provider configuration
 */
router.post('/providers', async (req: Request, res: Response) => {
  try {
    const { name, provider, baseUrl, apiKey, modelId, alias, reasoning, contextWindow, maxTokens, isDefault } = req.body as CreateModelProviderRequest;

    // Validate required fields
    if (!name || !provider || !baseUrl || !apiKey || !modelId) {
      res.status(400).json({
        success: false,
        error: 'name, provider, baseUrl, apiKey, and modelId are required',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const storage = getModelConfigStorage();
    const newProvider = await storage.createProvider({
      name,
      provider,
      baseUrl,
      apiKey,
      modelId,
      alias,
      reasoning,
      contextWindow,
      maxTokens,
      isDefault,
    });

    // Return with masked API key
    res.status(201).json({
      success: true,
      data: {
        ...newProvider,
        apiKey: maskApiKey(newProvider.apiKey),
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create model provider',
      code: 'PROVIDER_CREATE_ERROR',
    });
  }
});

/**
 * PUT /api/models/providers/:id
 * Update a model provider configuration
 */
router.put('/providers/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const updates = req.body as UpdateModelProviderRequest;

    const storage = getModelConfigStorage();

    // If apiKey is not provided or is masked, keep the existing one
    if (!updates.apiKey || updates.apiKey.includes('***')) {
      const existing = await storage.getProviderById(id);
      if (existing && !updates.apiKey) {
        // No API key change requested, remove from updates
        delete updates.apiKey;
      } else if (existing && updates.apiKey?.includes('***')) {
        // Masked API key sent back, keep existing
        updates.apiKey = existing.apiKey;
      }
    }

    const provider = await storage.updateProvider(id, updates);

    res.json({
      success: true,
      data: {
        ...provider,
        apiKey: maskApiKey(provider.apiKey),
      },
    });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'PROVIDER_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update model provider',
      code: 'PROVIDER_UPDATE_ERROR',
    });
  }
});

/**
 * DELETE /api/models/providers/:id
 * Delete a model provider configuration
 * Rejects if there are instances referencing this provider
 */
router.delete('/providers/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getModelConfigStorage();

    // Check if provider exists
    const provider = await storage.getProviderById(id);
    if (!provider) {
      res.status(404).json({
        success: false,
        error: `Model provider with ID ${id} not found`,
        code: 'PROVIDER_NOT_FOUND',
      });
      return;
    }

    // Check for instances referencing this provider
    // We check metadata for modelProviderId (will be added in task 1.5)
    const instanceStorage = getInstanceStorage();
    const allInstances = await instanceStorage.getAllInstances();
    const referencingInstances = allInstances.filter(
      inst => inst.metadata?.modelProviderId === id
    );

    if (referencingInstances.length > 0) {
      res.status(409).json({
        success: false,
        error: `Cannot delete: model provider "${provider.name}" is used by ${referencingInstances.length} instance(s)`,
        code: 'PROVIDER_IN_USE',
        details: {
          instanceIds: referencingInstances.map(i => i.id),
        },
      });
      return;
    }

    await storage.deleteProvider(id);

    res.json({ success: true, data: { deleted: true } });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete model provider',
      code: 'PROVIDER_DELETE_ERROR',
    });
  }
});

/**
 * POST /api/models/providers/:id/set-default
 * Set a model provider as the default
 */
router.post('/providers/:id/set-default', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const storage = getModelConfigStorage();

    const provider = await storage.setDefaultProvider(id);

    res.json({
      success: true,
      data: {
        ...provider,
        apiKey: maskApiKey(provider.apiKey),
      },
    });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
        code: 'PROVIDER_NOT_FOUND',
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to set default model provider',
      code: 'PROVIDER_SET_DEFAULT_ERROR',
    });
  }
});

// ==================== Agent Global Config Routes ====================

/**
 * GET /api/models/agent-config
 * Get agent global configuration
 */
router.get('/agent-config', async (_req: Request, res: Response) => {
  try {
    const storage = getModelConfigStorage();
    const config = await storage.getAgentConfig();

    // Mask search API key
    res.json({
      success: true,
      data: {
        ...config,
        searchApiKey: maskApiKey(config.searchApiKey),
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get agent config',
      code: 'AGENT_CONFIG_ERROR',
    });
  }
});

/**
 * PUT /api/models/agent-config
 * Update agent global configuration
 */
router.put('/agent-config', async (req: Request, res: Response) => {
  try {
    const updates = req.body;
    const storage = getModelConfigStorage();

    // Handle masked API key
    if (updates.searchApiKey && updates.searchApiKey.includes('***')) {
      const current = await storage.getAgentConfig();
      updates.searchApiKey = current.searchApiKey;
    }

    const config = await storage.updateAgentConfig(updates);

    res.json({
      success: true,
      data: {
        ...config,
        searchApiKey: maskApiKey(config.searchApiKey),
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update agent config',
      code: 'AGENT_CONFIG_UPDATE_ERROR',
    });
  }
});

// ==================== Helper Functions ====================

/**
 * Mask an API key, showing only the first 4 and last 4 characters
 */
function maskApiKey(apiKey: string): string {
  if (!apiKey || apiKey.length <= 8) {
    return apiKey ? '***' : '';
  }
  return `${apiKey.substring(0, 4)}***${apiKey.substring(apiKey.length - 4)}`;
}

export default router;
