import { Router, Response } from 'express';

const router: Router = Router();

/**
 * 测试工具调用流式响应
 */
router.get('/test-tool-stream', async (_req, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  // 发送开始事件
  res.write(`data: ${JSON.stringify({ type: 'start', sessionId: 'test-session' })}\n\n`);

  // 发送一些 token
  const tokens = ['我', '帮', '你', '查', '询', '一', '下', '当', '前', '时', '间', '...'];
  for (const token of tokens) {
    res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  // 发送工具调用事件
  res.write(
    `data: ${JSON.stringify({
      type: 'tool_call',
      toolCall: {
        callId: 'call_001',
        toolName: 'get_current_time',
        args: '{}',
      },
    })}\n\n`
  );

  await new Promise((resolve) => setTimeout(resolve, 500));

  // 发送工具结果事件
  res.write(
    `data: ${JSON.stringify({
      type: 'tool_result',
      result: {
        callId: 'call_001',
        toolName: 'get_current_time',
        result: {
          date: '2026年3月5日',
          time: '14:10:00',
          timestamp: Date.now(),
          timezone: 'Asia/Shanghai',
          weekday: '星期四',
        },
      },
    })}\n\n`
  );

  await new Promise((resolve) => setTimeout(resolve, 500));

  // 发送更多 token
  const moreTokens = ['根', '据', '查', '询', '结', '果', '，', '现', '在', '是', '2026', '年', '3', '月', '5', '日', '星', '期', '四', '下', '午', '2', '点', '1', '0', '分'];
  for (const token of moreTokens) {
    res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  // 发送完成事件
  res.write(
    `data: ${JSON.stringify({
      type: 'complete',
      data: {
        messageId: 'test-message-id',
        model: 'test-model',
        toolCalls: [
          {
            callId: 'call_001',
            toolName: 'get_current_time',
            arguments: {},
            result: {
              date: '2026年3月5日',
              time: '14:10:00',
              timestamp: Date.now(),
              timezone: 'Asia/Shanghai',
              weekday: '星期四',
            },
            success: true,
            startTime: new Date(),
            endTime: new Date(),
            duration: 500,
          },
        ],
        usage: {
          promptTokens: 50,
          completionTokens: 100,
          totalTokens: 150,
        },
        finishReason: 'stop',
        duration: 5000,
      },
    })}\n\n`
  );

  // 发送结束事件
  res.write(`data: ${JSON.stringify({ type: 'end' })}\n\n`);
  res.end();
});

export default router;
