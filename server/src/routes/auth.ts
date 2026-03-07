import { Router, Request, Response } from 'express';
import { createLogger } from '../utils/logger.js';

const router: Router = Router();
const log = createLogger('Auth');

// ==================== Types ====================

interface LoginResponse {
  success: true;
  data: {
    authenticated: boolean;
    message: string;
  };
}

interface StatusResponse {
  success: true;
  data: {
    authenticated: boolean;
    gatewayConnected: boolean;
    message: string;
  };
}

interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
}

// ==================== Routes ====================

/**
 * POST /auth/login - 登录
 *
 * 注意：这个 API 目前仅用于演示，实际认证应该由前端通过配置页面管理 Gateway Token
 */
router.post('/login', async (_req: Request, res: Response) => {
  try {
    // 这里可以实现实际的认证逻辑
    // 目前仅返回成功响应
    const response: LoginResponse = {
      success: true,
      data: {
        authenticated: true,
        message: 'Login successful',
      },
    };

    res.json(response);
  } catch (error) {
    log.error('Error in /auth/login:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to login',
      code: 'LOGIN_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * POST /auth/logout - 登出
 */
router.post('/logout', async (_req: Request, res: Response) => {
  try {
    // 这里可以实现实际的登出逻辑
    // 目前仅返回成功响应
    res.json({
      success: true,
      data: {
        message: 'Logout successful',
      },
    });
  } catch (error) {
    log.error('Error in /auth/logout:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to logout',
      code: 'LOGOUT_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * GET /auth/status - 获取认证状态
 */
router.get('/status', async (_req: Request, res: Response) => {
  try {
    const token = process.env.OPENCLAW_GATEWAY_TOKEN;

    // 检查是否有配置 Gateway Token
    const hasToken = !!token && token.length > 0;

    const response: StatusResponse = {
      success: true,
      data: {
        authenticated: hasToken,
        gatewayConnected: false, // 可以通过实际连接测试来验证
        message: hasToken
          ? 'Gateway token is configured'
          : 'Gateway token is not configured. Please configure it in settings.',
      },
    };

    res.json(response);
  } catch (error) {
    log.error('Error in /auth/status:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get auth status',
      code: 'STATUS_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

export default router;

