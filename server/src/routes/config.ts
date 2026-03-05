import { Router, Request, Response } from 'express';
import { getAgentRunner } from '../services/index.js';

const router: Router = Router();

// ==================== Types ====================

interface GetConfigResponse {
  success: true;
  data: {
    gatewayUrl: string;
    defaultModel: string;
    enableTools: boolean;
    defaultTemperature: number;
    defaultMaxTokens: number;
  };
}

interface UpdateConfigRequest {
  defaultModel?: string;
  temperature?: number;
  maxTokens?: number;
}

interface UpdateConfigResponse {
  success: true;
  data: {
    defaultModel: string;
    temperature: number;
    maxTokens: number;
  };
}

interface ModelsResponse {
  success: true;
  data: {
    models: Array<{ id: string; name: string; description?: string }>;
  };
}

interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
}

// ==================== Routes ====================

/**
 * GET /config - 获取配置
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const gatewayUrl = process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789';
    const defaultModel = process.env.DEFAULT_MODEL || 'default';
    const enableTools = process.env.ENABLE_TOOLS !== 'false';
    const defaultTemperature = parseFloat(process.env.DEFAULT_TEMPERATURE || '0.7');
    const defaultMaxTokens = parseInt(process.env.DEFAULT_MAX_TOKENS || '2048');

    const response: GetConfigResponse = {
      success: true,
      data: {
        gatewayUrl,
        defaultModel,
        enableTools,
        defaultTemperature,
        defaultMaxTokens,
      },
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /config GET:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get config',
      code: 'CONFIG_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * POST /config - 更新配置
 *
 * 注意：这个路由更新的是默认配置，不是用户配置。
 * 用户配置应该在前端通过 LocalStorage 管理。
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { defaultModel, temperature, maxTokens }: UpdateConfigRequest = req.body;

    // 这里可以实现配置持久化逻辑
    // 目前仅返回确认，因为 AgentRunner 的配置在创建时已经设置
    void getAgentRunner();

    const response: UpdateConfigResponse = {
      success: true,
      data: {
        defaultModel: defaultModel || process.env.DEFAULT_MODEL || 'default',
        temperature: temperature ?? parseFloat(process.env.DEFAULT_TEMPERATURE || '0.7'),
        maxTokens: maxTokens ?? parseInt(process.env.DEFAULT_MAX_TOKENS || '2048'),
      },
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /config POST:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update config',
      code: 'UPDATE_CONFIG_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * GET /config/models - 获取模型列表
 */
router.get('/models', async (_req: Request, res: Response) => {
  try {
    // 注意：OpenClaw HTTP Client 可能没有直接列出模型的 API
    // 这里返回一个默认的模型列表
    const response: ModelsResponse = {
      success: true,
      data: {
        models: [
          {
            id: 'default',
            name: 'Default',
            description: '默认模型',
          },
          {
            id: 'gpt-4',
            name: 'GPT-4',
            description: 'OpenAI GPT-4 模型',
          },
          {
            id: 'gpt-3.5-turbo',
            name: 'GPT-3.5 Turbo',
            description: 'OpenAI GPT-3.5 Turbo 模型',
          },
        ],
      },
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /config/models:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get models',
      code: 'MODELS_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

export default router;

