import { Router, Request, Response } from 'express';
import { getAgentRunner } from '../services/index.js';

const router: Router = Router();

// ==================== Types ====================

interface SendMessageRequest {
  message: string;
  sessionId?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  attachments?: Array<{
    id: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    fileUrl: string;
  }>;
}

interface StreamMessageRequest {
  message: string;
  sessionId?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  attachments?: Array<{
    id: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    fileUrl: string;
  }>;
}

interface SessionResponse {
  sessionId: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface SendResponse {
  success: true;
  data: {
    response: string;
    sessionId: string;
    messageId: string;
    model: string;
    toolCalls?: Array<{
      callId: string;
      toolName: string;
      result: unknown;
    }>;
    usage?: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
    finishReason: string;
    duration: number;
  };
}

interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
}

// ==================== Routes ====================

/**
 * POST /chat/send - 发送消息（非流式）
 */
router.post('/send', async (req: Request, res: Response) => {
  try {
    const { message, sessionId, model, temperature, maxTokens, systemPrompt, attachments }: SendMessageRequest =
      req.body;

    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [HTTP] Message: ${message?.substring(0, 100)} | Session: ${sessionId || 'new'} | Model: ${model || 'default'}`);

    // 处理附件信息
    let enhancedMessage = message;
    if (attachments && attachments.length > 0) {
      const attachmentInfo = attachments.map((a) =>
        `\n[附件: ${a.fileName} (${a.fileType})]\n文件大小: ${(a.fileSize / 1024).toFixed(1)}KB\n`
      );
      enhancedMessage = `${message}\n\n${attachmentInfo.join('')}`;
    }

    // 验证必填字段
    if (!message || typeof message !== 'string') {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Message is required and must be a string',
        code: 'INVALID_MESSAGE',
      };
      res.status(400).json(errorResponse);
      return;
    }

    const agentRunner = getAgentRunner();

    // 运行 Agent
    const result = await agentRunner.run({
      message,
      sessionId,
      model,
      temperature,
      maxTokens: maxTokens,
      systemPrompt,
      stream: false,
    });

    const ts = new Date().toISOString();
    console.log(`[${ts}] [HTTP] Complete | Tokens: ${result.usage?.totalTokens || 'N/A'} | Duration: ${result.duration}ms`);

    const response: SendResponse = {
      success: true,
      data: {
        response: result.response,
        sessionId: result.sessionId,
        messageId: result.messageId,
        model: result.model,
        toolCalls: result.toolCalls.map((tc) => ({
          callId: tc.callId,
          toolName: tc.toolName,
          result: tc.result,
        })),
        usage: result.usage,
        finishReason: result.finishReason || 'stop',
        duration: result.duration,
      },
    };

    res.json(response);
  } catch (error) {
    console.error('[HTTP] Error:', error instanceof Error ? error.message : 'Unknown');
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send message',
      code: error instanceof Error ? 'SEND_ERROR' : undefined,
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * POST /chat/stream - 流式发送消息
 */
router.post('/stream', async (req: Request, res: Response) => {
  try {
    const { message, sessionId, model, temperature, maxTokens, systemPrompt, attachments }: StreamMessageRequest =
      req.body;

    let ts = new Date().toISOString();
    console.log(`[${ts}] [HTTP Stream] Message: ${message?.substring(0, 100)} | Session: ${sessionId || 'new'} | Model: ${model || 'default'}`);

    // 处理附件信息
    let enhancedMessage = message;
    if (attachments && attachments.length > 0) {
      const attachmentInfo = attachments.map((a) =>
        `\n[附件: ${a.fileName} (${a.fileType})]\n文件大小: ${(a.fileSize / 1024).toFixed(1)}KB\n`
      );
      enhancedMessage = `${message}\n\n${attachmentInfo.join('')}`;
    }

    // 验证必填字段
    if (!message || typeof message !== 'string') {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Message is required and must be a string',
        code: 'INVALID_MESSAGE',
      };
      res.status(400).json(errorResponse);
      return;
    }

    // 设置 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const agentRunner = getAgentRunner();
    let tokenCount = 0;
    let toolCallCount = 0;

    // 发送开始事件
    res.write(`data: ${JSON.stringify({ type: 'start', sessionId })}\n\n`);

    // 运行流式 Agent
    const result = await agentRunner.runStream({
      message: enhancedMessage,
      sessionId,
      model,
      temperature,
      maxTokens: maxTokens,
      systemPrompt,
      stream: true,
      onToken: (token) => {
        tokenCount++;
        // 每 100 个 token 打印一次日志（避免日志过多）
        if (tokenCount % 100 === 0) {
          ts = new Date().toISOString();
          console.log(`[${ts}] [HTTP Stream] Streaming tokens: ${tokenCount}`);
        }
        // 发送 token 事件
        res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
      },
      onToolCall: (toolCall, _context) => {
        toolCallCount++;
        ts = new Date().toISOString();
        console.log(`[${ts}] [HTTP Stream] Tool: ${toolCall.function.name}(${toolCall.function.arguments.substring(0, 100)})`);
        // 发送工具调用事件
        res.write(
          `data: ${JSON.stringify({
            type: 'tool_call',
            toolCall: {
              callId: toolCall.id,
              toolName: toolCall.function.name,
              args: toolCall.function.arguments,
            },
          })}\n\n`
        );
      },
      onToolResult: (toolResult, _context) => {
        const resultStr = typeof toolResult.result === 'string'
          ? toolResult.result
          : JSON.stringify(toolResult.result);
        ts = new Date().toISOString();
        console.log(`[${ts}] [HTTP Stream] Tool result: ${resultStr.substring(0, 100)}`);
        // 发送工具结果事件
        res.write(
          `data: ${JSON.stringify({
            type: 'tool_result',
            result: {
              callId: toolResult.callId,
              toolName: toolResult.toolName,
              result: toolResult.result,
            },
          })}\n\n`
        );
      },
    });

    ts = new Date().toISOString();
    console.log(`[${ts}] [HTTP Stream] Complete | Tokens: ${result.usage?.totalTokens || 'N/A'} | Tools: ${toolCallCount} | Duration: ${result.duration}ms`);

    // 发送完成事件
    res.write(
      `data: ${JSON.stringify({
        type: 'complete',
        data: {
          messageId: result.messageId,
          model: result.model,
          toolCalls: result.toolCalls,
          usage: result.usage,
          finishReason: result.finishReason,
          duration: result.duration,
        },
      })}\n\n`
    );

    // 发送结束事件
    res.write(`data: ${JSON.stringify({ type: 'end' })}\n\n`);
    res.end();
  } catch (error) {
    ts = new Date().toISOString();
    console.error(`[${ts}] [HTTP Stream] Error:`, error instanceof Error ? error.message : 'Unknown');
    // 发送错误事件
    const errorData = {
      type: 'error' as const,
      error: error instanceof Error ? error.message : 'Failed to stream message',
    };
    res.write(`data: ${JSON.stringify(errorData)}\n\n`);
    res.end();
  }
});

/**
 * GET /chat/sessions - 获取会话列表
 */
router.get('/sessions', async (_req: Request, res: Response) => {
  try {
    const agentRunner = getAgentRunner();
    const sessions = agentRunner.listSessions();

    const response: {
      success: true;
      data: SessionResponse[];
    } = {
      success: true,
      data: sessions.map((session) => ({
        sessionId: session.id,
        messageCount: session.messageCount,
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
      })),
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /chat/sessions:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get sessions',
      code: 'SESSIONS_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * GET /chat/sessions/:id - 获取会话详情
 */
router.get('/sessions/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const agentRunner = getAgentRunner();
    const session = agentRunner.getSession(id);

    if (!session) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Session not found',
        code: 'SESSION_NOT_FOUND',
      };
      res.status(404).json(errorResponse);
      return;
    }

    const response: {
      success: true;
      data: SessionResponse & { messages: Array<{ role: string; content: string }> };
    } = {
      success: true,
      data: {
        sessionId: session.id,
        messageCount: session.messageCount,
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
        messages: session.messages.map((msg) => ({
          role: msg.role,
          content: msg.content,
        })),
      },
    };

    res.json(response);
  } catch (error) {
    console.error('Error in /chat/sessions/:id:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get session',
      code: 'SESSION_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

/**
 * DELETE /chat/sessions/:id - 删除会话
 */
router.delete('/sessions/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const agentRunner = getAgentRunner();
    const deleted = agentRunner.deleteSession(id);

    if (!deleted) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: 'Session not found',
        code: 'SESSION_NOT_FOUND',
      };
      res.status(404).json(errorResponse);
      return;
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error in /chat/sessions/:id:', error);
    const errorResponse: ErrorResponse = {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete session',
      code: 'DELETE_SESSION_ERROR',
    };
    res.status(500).json(errorResponse);
  }
});

export default router;

