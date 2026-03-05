import { Router, Request, Response, IRouter } from 'express';

const router: IRouter = Router();

// Types
interface LoginRequest {
  username: string;
  password: string;
}

// POST /auth/login - 登录
router.post('/login', async (req: Request, res: Response) => {
  // TODO: 实现登录逻辑
  const _body: LoginRequest = req.body;
  void _body;
  res.status(501).json({ error: 'Not implemented' });
});

// POST /auth/logout - 登出
router.post('/logout', async (_req: Request, res: Response) => {
  // TODO: 实现登出逻辑
  res.status(501).json({ error: 'Not implemented' });
});

// GET /auth/status - 获取认证状态
router.get('/status', async (_req: Request, res: Response) => {
  // TODO: 实现获取认证状态逻辑
  res.status(501).json({ error: 'Not implemented' });
});

export default router;
