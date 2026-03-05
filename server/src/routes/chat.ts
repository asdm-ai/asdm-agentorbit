import { Router, Request, Response, IRouter } from 'express';

const router: IRouter = Router();

// Types
interface SendMessageRequest {
  message: string;
  sessionId?: string;
}

interface StreamMessageRequest {
  message: string;
  sessionId?: string;
}

// POST /chat/send - 发送消息
router.post('/send', async (req: Request, res: Response) => {
  // TODO: 实现发送消息逻辑
  const _body: SendMessageRequest = req.body;
  void _body;
  res.status(501).json({ error: 'Not implemented' });
});

// POST /chat/stream - 流式发送消息
router.post('/stream', async (req: Request, res: Response) => {
  // TODO: 实现流式发送消息逻辑
  const _body: StreamMessageRequest = req.body;
  void _body;
  res.status(501).json({ error: 'Not implemented' });
});

// GET /chat/sessions - 获取会话列表
router.get('/sessions', async (_req: Request, res: Response) => {
  // TODO: 实现获取会话列表逻辑
  res.status(501).json({ error: 'Not implemented' });
});

// GET /chat/sessions/:id - 获取会话详情
router.get('/sessions/:id', async (_req: Request, res: Response) => {
  // TODO: 实现获取会话详情逻辑
  res.status(501).json({ error: 'Not implemented' });
});

// DELETE /chat/sessions/:id - 删除会话
router.delete('/sessions/:id', async (_req: Request, res: Response) => {
  // TODO: 实现删除会话逻辑
  res.status(501).json({ error: 'Not implemented' });
});

export default router;
