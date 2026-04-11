// 在所有其他代码之前加载环境变量
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { createServer } from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { createLogger } from './utils/logger.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import chatRouter from './routes/chat.js';
import configRouter from './routes/config.js';
import testRouter from './routes/test.js';
import uploadRouter, { serveUploads } from './routes/upload.js';
import instancesRouter from './routes/instances.js';
import infrastructuresRouter from './routes/infrastructures.js';
import modelsRouter from './routes/models.js';
import { initializeWebSocket, getConnectionStats, closeAllConnections } from './routes/chatWs.js';
import { getInstanceStorage } from './services/instance-storage.js';
import { getInfrastructureStorage } from './services/infrastructure-storage.js';
import { getModelConfigStorage } from './services/model-config-storage.js';
import { initializeInstanceWSProxy, closeAllProxies, getProxyStats } from './services/instance-ws-proxy.js';
import { instanceProxyMiddleware } from './middleware/instance-proxy.js';

// Get __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 创建服务器日志器
const log = createLogger('Server');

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
          log.info(`Killed previous server process (PID: ${pid})`);
        } catch (err) {
          // Process doesn't exist, that's fine
          log.info(`Previous server process (PID: ${pid}) not running`);
        }
      }
      fs.unlinkSync(PID_FILE);
    }
  } catch (err) {
    log.error('Error cleaning up port:', err);
  }
}

// Save current process ID
function savePid() {
  try {
    fs.writeFileSync(PID_FILE, process.pid.toString());
  } catch (err) {
    log.error('Error saving PID:', err);
  }
}

// Clean up on exit
function setupCleanupHandlers(server: any) {
  const cleanup = () => {
    try {
      log.info('Cleaning up...');
      closeAllConnections();
      closeAllProxies();

      // Delete PID file
      if (fs.existsSync(PID_FILE)) {
        fs.unlinkSync(PID_FILE);
      }

      log.info('Cleanup complete');
    } catch (err) {
      log.error('Error during cleanup:', err);
    }
  };

  const gracefulShutdown = (signal: string) => {
    log.info(`${signal} signal received: shutting down gracefully`);
    cleanup();

    // Force close server after timeout
    setTimeout(() => {
      log.info('Forcing shutdown...');
      server.close(() => {
        log.info('Server closed');
        process.exit(0);
      });
    }, 5000);

    // Close all connections immediately
    server.close(() => {
      log.info('Server closed gracefully');
      process.exit(0);
    });
  };

  process.on('exit', cleanup);
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

const app: express.Application = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// 创建 HTTP 服务器（用于 WebSocket）
const httpServer = createServer(app);

// ==================== Middleware ====================

// 自定义日志中间件 - 记录请求和响应的详细信息
const httpLog = createLogger('HTTP');
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
  const start = Date.now();
  const requestId = Math.random().toString(36).substring(7);

  // 为每个请求生成唯一 ID
  (req as any).requestId = requestId;

  // 记录请求信息
  const bodySummary = ['POST', 'PUT', 'PATCH'].includes(req.method) && req.body
    ? ` | Body: ${JSON.stringify(req.body).substring(0, 200)}`
    : '';
  httpLog.debug(`[${requestId}] → ${req.method} ${req.url}${bodySummary}`);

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
    const responseSummary = responseBody
      ? ` | Response: ${JSON.stringify(responseBody).substring(0, 200)}`
      : '';
    httpLog.debug(`[${requestId}] ← ${res.statusCode} | ${duration}ms${responseSummary}`);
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

// ==================== Instance Proxy Middleware ====================
// 必须在其他路由之前注册，以便拦截 /_instance/ 路径
app.use(instanceProxyMiddleware);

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

// Instance routes
app.use('/api/instances', instancesRouter);

// Infrastructure routes
app.use('/api/infrastructures', infrastructuresRouter);

// Model configuration routes
app.use('/api/models', modelsRouter);

// WebSocket 状态路由
app.get('/api/ws/stats', (_req, res) => {
  const stats = getConnectionStats();
  res.json({ success: true, data: stats });
});

// 实例 WebSocket 代理状态路由
app.get('/api/ws/proxy-stats', (_req, res) => {
  const stats = getProxyStats();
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
  log.error(`[${requestId}] Error: ${err.message} | ${req.method} ${req.url}`);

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

// 初始化并启动服务器
async function startServer() {
  try {
    // 初始化实例存储（使用环境变量中的数据目录）
    const dataDir = process.env.OPENCLAW_DATA_DIR || './data/instances';
    await getInstanceStorage(dataDir).initialize();

    // 初始化基础设施配置存储
    const infraDataDir = path.join(path.dirname(dataDir), 'infrastructures');
    await getInfrastructureStorage(infraDataDir).initialize();
    log.info('Infrastructure storage initialized');

    // 初始化模型配置存储
    const modelDataDir = path.join(path.dirname(dataDir), 'models');
    await getModelConfigStorage(modelDataDir).initialize();
    log.info('Model config storage initialized');

    // 初始化主 WebSocket 服务器
    initializeWebSocket(httpServer);

    // 初始化实例 WebSocket 代理
    initializeInstanceWSProxy(httpServer);

    // 处理端口占用等启动错误
    httpServer.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        log.error(`Port ${PORT} is already in use. Please kill the process or change the port.`);
      } else {
        log.error('Server error:', error);
      }
      process.exit(1);
    });

    const server = httpServer.listen(PORT, () => {
      log.info(`ASDM OpenClaw Channel Server running on port ${PORT}`);
      log.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
      log.info(`Gateway URL: ${process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789'}`);
      log.info(`WebSocket: ws://localhost:${PORT}/ws`);
      log.info(`Instance Proxy: ws://localhost:${PORT}/_instance/{port}/ws`);
      log.info(`PID: ${process.pid}`);
    });

    // Setup cleanup handlers
    setupCleanupHandlers(server);
  } catch (error) {
    log.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

export default app;

