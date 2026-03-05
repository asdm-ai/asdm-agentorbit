import { Router, Request, Response, IRouter } from 'express';

const router: IRouter = Router();

// Types
interface UpdateConfigRequest {
  defaultModel?: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

// GET /config - 获取配置
router.get('/', async (_req: Request, res: Response) => {
  // TODO: 实现获取配置逻辑
  res.status(501).json({ error: 'Not implemented' });
});

// POST /config - 更新配置
router.post('/', async (req: Request, res: Response) => {
  // TODO: 实现更新配置逻辑
  const _body: UpdateConfigRequest = req.body;
  void _body;
  res.status(501).json({ error: 'Not implemented' });
});

// GET /config/models - 获取模型列表
router.get('/models', async (_req: Request, res: Response) => {
  // TODO: 实现获取模型列表逻辑
  res.status(501).json({ error: 'Not implemented' });
});

export default router;
