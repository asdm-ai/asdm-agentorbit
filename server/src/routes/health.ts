import { Router, Request, Response, IRouter } from 'express';

const router: IRouter = Router();

// Types (currently empty, will be used when implementing health check logic)

// GET /health - 健康检查
router.get('/', async (_req: Request, res: Response) => {
  // TODO: 实现健康检查逻辑
  res.status(501).json({ error: 'Not implemented' });
});

// GET /health/openclaw - OpenClaw 连接状态
router.get('/openclaw', async (_req: Request, res: Response) => {
  // TODO: 实现 OpenClaw 连接状态检查逻辑
  res.status(501).json({ error: 'Not implemented' });
});

export default router;
