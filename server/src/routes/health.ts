import { Router, Request, Response } from 'express';
import { getAgentRunner } from '../services/index.js';

const router: Router = Router();

// ==================== Types ====================

interface HealthResponse {
  status: string;
  timestamp: string;
  uptime: number;
  environment: string;
}

interface OpenClawHealthResponse {
  status: string;
  gatewayUrl: string;
  connected: boolean;
  sessionsCount: number;
  error?: string;
}

// ==================== Routes ====================

/**
 * GET /health - 健康检查
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const response: HealthResponse = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /health:', error);
    res.status(500).json({
      status: 'error',
      error: error instanceof Error ? error.message : 'Health check failed',
    });
  }
});

/**
 * GET /health/openclaw - OpenClaw 连接状态
 */
router.get('/openclaw', async (_req: Request, res: Response) => {
  try {
    const agentRunner = getAgentRunner();
    const gatewayUrl = process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789';

    // 获取会话数量
    const sessions = agentRunner.listSessions();

    const response: OpenClawHealthResponse = {
      status: 'ok',
      gatewayUrl,
      connected: true, // HTTP 客户端始终可用
      sessionsCount: sessions.length,
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /health/openclaw:', error);
    const response: OpenClawHealthResponse = {
      status: 'error',
      gatewayUrl: process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789',
      connected: false,
      sessionsCount: 0,
      error: error instanceof Error ? error.message : 'Failed to check OpenClaw status',
    };
    res.status(500).json(response);
  }
});

export default router;
