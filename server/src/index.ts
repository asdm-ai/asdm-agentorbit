import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { createServer } from 'http';
import dotenv from 'dotenv';

import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import chatRouter from './routes/chat.js';
import configRouter from './routes/config.js';
import testRouter from './routes/test.js';
import uploadRouter, { serveUploads } from './routes/upload.js';
import { initializeWebSocket, getConnectionStats, closeAllConnections } from './routes/chatWs.js';

dotenv.config();

const app: express.Application = express();
const PORT = process.env.PORT || 3001;

// 创建 HTTP 服务器（用于 WebSocket）
const httpServer = createServer(app);

// ==================== Middleware ====================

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
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: err.message || 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
});

// ==================== Start Server ====================

// 初始化 WebSocket 服务器
initializeWebSocket(httpServer);

const server = httpServer.listen(PORT, () => {
  console.log(`ASDM OpenClaw Channel Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Gateway URL: ${process.env.OPENCLAW_GATEWAY_URL || 'http://localhost:18789'}`);
  console.log(`WebSocket: ws://localhost:${PORT}/ws`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing servers');
  closeAllConnections();
  server.close(() => {
    console.log('Servers closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing servers');
  closeAllConnections();
  server.close(() => {
    console.log('Servers closed');
  });
});

export default app;

