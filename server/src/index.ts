import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { createServer } from 'http';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import chatRouter from './routes/chat.js';
import configRouter from './routes/config.js';
import testRouter from './routes/test.js';
import uploadRouter, { serveUploads } from './routes/upload.js';
import { initializeWebSocket, getConnectionStats, closeAllConnections } from './routes/chatWs.js';

// Get __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Get PID file path
const PID_FILE = path.join(__dirname, '..', '.server-dev.pid');

// Clean up port on startup
function cleanupPort() {
  try {
    if (fs.existsSync(PID_FILE)) {
      const pid = parseInt(fs.readFileSync(PID_FILE, 'utf-8').trim());
      if (pid && !isNaN(pid)) {
        try {
          // Try to kill the process
          process.kill(pid, 'SIGTERM');
          console.log(`[Server] Killed previous server process (PID: ${pid})`);
        } catch (err) {
          // Process doesn't exist, that's fine
          console.log(`[Server] Previous server process (PID: ${pid}) not running`);
        }
      }
      fs.unlinkSync(PID_FILE);
    }
  } catch (err) {
    console.error('[Server] Error cleaning up port:', err);
  }
}

// Save current process ID
function savePid() {
  try {
    fs.writeFileSync(PID_FILE, process.pid.toString());
  } catch (err) {
    console.error('[Server] Error saving PID:', err);
  }
}

// Clean up on exit
function setupCleanupHandlers(server: any) {
  const cleanup = () => {
    try {
      console.log('[Server] Cleaning up...');
      closeAllConnections();

      // Delete PID file
      if (fs.existsSync(PID_FILE)) {
        fs.unlinkSync(PID_FILE);
      }

      console.log('[Server] Cleanup complete');
    } catch (err) {
      console.error('[Server] Error during cleanup:', err);
    }
  };

  const gracefulShutdown = (signal: string) => {
    console.log(`[Server] ${signal} signal received: shutting down gracefully`);
    cleanup();

    // Force close server after timeout
    setTimeout(() => {
      console.log('[Server] Forcing shutdown...');
      server.close(() => {
        console.log('[Server] Server closed');
        process.exit(0);
      });
    }, 5000);

    // Close all connections immediately
    server.close(() => {
      console.log('[Server] Server closed gracefully');
      process.exit(0);
    });
  };

  process.on('exit', cleanup);
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

dotenv.config();

const app: express.Application = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// 创建 HTTP 服务器（用于 WebSocket）
const httpServer = createServer(app);

// ==================== Middleware ====================

// 自定义日志中间件 - 记录请求和响应的详细信息
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
  const start = Date.now();
  const requestId = Math.random().toString(36).substring(7);
  const timestamp = new Date().toISOString();

  // 为每个请求生成唯一 ID
  (req as any).requestId = requestId;

  // 记录请求信息
  const bodySummary = ['POST', 'PUT', 'PATCH'].includes(req.method) && req.body
    ? ` | Body: ${JSON.stringify(req.body).substring(0, 200)}`
    : '';
  console.log(`[${timestamp}] [${requestId}] → ${req.method} ${req.url}${bodySummary}`);

  // 拦截响应
  const originalJson = res.json;
  const originalSend = res.send;
  let responseBody: any = null;

  res.json = function(body: any) {
    responseBody = body;
    return originalJson.call(this, body);
  };

  res.send = function(body: any) {
    if (typeof body === 'string') {
      responseBody = { message: body.substring(0, 100) };
    } else if (Buffer.isBuffer(body)) {
      responseBody = { type: 'Buffer', size: body.length };
    }
    return originalSend.call(this, body);
  };

  // 监听响应完成事件
  res.on('finish', () => {
    const duration = Date.now() - start;
    const responseTimestamp = new Date().toISOString();
    const responseSummary = responseBody
      ? ` | Response: ${JSON.stringify(responseBody).substring(0, 200)}`
      : '';
    console.log(`[${responseTimestamp}] [${requestId}] ← ${res.statusCode} | ${duration}ms${responseSummary}`);
  });

  next();
});

app.use(helmet({
  crossOriginOpenerPolicy: { policy: "unsafe-none" },
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));
app.use(cors({
  origin: '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ==================== Routes ====================

// Health check
app.use('/health', healthRouter);

// API routes
app.get('/api', (_req, res) => {
  res.json({ message: 'ASDM OpenClaw Channel API', version: '1.0.0' });
});

// Auth routes
app.use('/api/auth', authRouter);

// Chat routes
app.use('/api/chat', chatRouter);

// Config routes
app.use('/api/config', configRouter);

// Test routes
app.use('/api/test', testRouter);

// Upload routes
app.use('/api/upload', uploadRouter);
serveUploads(app);

// WebSocket 状态路由
app.get('/api/ws/stats', (_req, res) => {
  const stats = getConnectionStats();
  res.json({ success: true, data: stats });
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    code: 'NOT_FOUND',
  });
});

// Error handler
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const requestId = (req as any).requestId || 'unknown';
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] [${requestId}] Error: ${err.message} | ${req.method} ${req.url}`);

  res.status(500).json({
    success: false,
    error: err.message || 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
});

// ==================== Start Server ====================

// Clean up port on startup
cleanupPort();

// Save current PID
savePid();

// 初始化 WebSocket 服务器
initializeWebSocket(httpServer);

const server = httpServer.listen(PORT, () => {
  console.log(`[${new Date().toISOString()}] [Server] ASDM OpenClaw Channel Server running on port ${PORT}`);
  console.log(`[${new Date().toISOString()}] [Server] Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`[${new Date().toISOString()}] [Server] Gateway URL: ${process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789'}`);
  console.log(`[${new Date().toISOString()}] [Server] WebSocket: ws://localhost:${PORT}/ws`);
  console.log(`[${new Date().toISOString()}] [Server] PID: ${process.pid}`);
});

// Setup cleanup handlers
setupCleanupHandlers(server);

export default app;

