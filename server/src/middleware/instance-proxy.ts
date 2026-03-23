/**
 * 实例 HTTP 代理中间件
 * 
 * 将 /_instance/{port}/* 路径的 HTTP 请求代理到 Docker 容器的 Gateway
 */

import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../utils/logger.js';
import { getInstanceStorage } from '../services/instance-storage.js';
import axios, { AxiosError } from 'axios';

const log = createLogger('InstanceProxy');

/**
 * 从 URL 路径中提取端口号和实际路径
 * e.g., "/_instance/18800/api/chat" -> { port: 18800, path: "/api/chat" }
 */
function extractPathInfo(url: string): { port: number | null; targetPath: string } {
  const match = url.match(/\/\_instance\/(\d+)(\/.*)?/);
  if (match) {
    const port = parseInt(match[1], 10);
    const targetPath = match[2] || '/';
    return { port: isNaN(port) ? null : port, targetPath };
  }
  return { port: null, targetPath: url };
}

/**
 * 验证实例是否存在且正在运行
 */
async function validateInstance(port: number): Promise<{ valid: boolean; instanceId?: string; error?: string }> {
  try {
    const instances = await getInstanceStorage().getAllInstances();
    const instance = instances.find(i => i.port === port);
    
    if (!instance) {
      return { valid: false, error: `No instance found for port ${port}` };
    }
    
    if (instance.status !== 'running') {
      return { valid: false, instanceId: instance.id, error: `Instance ${instance.id} is not running (status: ${instance.status})` };
    }
    
    return { valid: true, instanceId: instance.id };
  } catch (error) {
    return { valid: false, error: `Failed to validate instance: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * 实例代理中间件
 */
export async function instanceProxyMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const originalUrl = req.originalUrl || req.url;
  
  // 检查是否匹配 /_instance/{port}/* 路径
  if (!originalUrl.startsWith('/_instance/')) {
    return next();
  }
  
  const { port, targetPath } = extractPathInfo(originalUrl);
  
  if (!port) {
    log.error(`Invalid instance path: ${originalUrl}`);
    res.status(400).json({
      success: false,
      error: 'Invalid instance path. Expected: /_instance/{port}/*'
    });
    return;
  }
  
  // 验证实例状态
  const validation = await validateInstance(port);
  if (!validation.valid) {
    log.error(`Instance validation failed for port ${port}: ${validation.error}`);
    res.status(validation.error?.includes('not running') ? 503 : 404).json({
      success: false,
      error: validation.error || 'Instance not available'
    });
    return;
  }
  
  const instanceId = validation.instanceId!;
  const targetUrl = `http://localhost:${port}${targetPath}`;
  
  log.debug(`[${instanceId}] Proxying ${req.method} ${originalUrl} -> ${targetUrl}`);
  
  try {
    // 构建请求头
    const headers: Record<string, string> = {
      'Content-Type': req.headers['content-type'] || 'application/json',
    };
    
    // 转发 Authorization 头
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization as string;
    }
    
    // 转发 X-Requested-With 等常用头
    if (req.headers['x-requested-with']) {
      headers['X-Requested-With'] = req.headers['x-requested-with'] as string;
    }
    
    // 发送代理请求
    const response = await axios({
      method: req.method,
      url: targetUrl,
      headers,
      data: ['POST', 'PUT', 'PATCH'].includes(req.method) ? req.body : undefined,
      params: req.query,
      timeout: 60000,
      validateStatus: () => true, // 允许任何状态码，让前端处理
    });
    
    log.debug(`[${instanceId}] Proxy response: ${response.status} ${response.statusText}`);
    
    // 设置响应头
    res.status(response.status);
    
    // 转发响应头
    const forwardHeaders = ['content-type', 'content-length', 'etag', 'last-modified'];
    forwardHeaders.forEach(header => {
      if (response.headers[header]) {
        res.setHeader(header, response.headers[header] as string);
      }
    });
    
    // 发送响应
    if (typeof response.data === 'object') {
      res.json(response.data);
    } else {
      res.send(response.data);
    }
    
  } catch (error) {
    const axiosError = error as AxiosError;
    log.error(`[${instanceId}] Proxy error:`, axiosError.message);
    
    if (axiosError.code === 'ECONNREFUSED') {
      res.status(503).json({
        success: false,
        error: `Instance ${instanceId} is not responding. The container may not be ready yet.`
      });
    } else if (axiosError.code === 'ETIMEDOUT' || axiosError.code === 'ECONNABORTED') {
      res.status(504).json({
        success: false,
        error: `Request to instance ${instanceId} timed out.`
      });
    } else {
      res.status(500).json({
        success: false,
        error: `Failed to proxy request: ${axiosError.message}`
      });
    }
  }
}
