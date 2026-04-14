/**
 * 实例 HTTP 代理中间件
 * 
 * 将 /_instance/{identifier}/* 路径的 HTTP 请求代理到 Docker 容器或 K8s Pod 的 Gateway
 * - Docker (host mode):       /_instance/{port}/* -> http://localhost:{port}/*
 * - Docker (network mode):    /_instance/{port}/* -> http://openclaw-{name}:{internalPort}/*
 * - K8s:                      /_instance/oc-{id}/* -> K8s API Server Service Proxy
 */

import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../utils/logger.js';
import { getInstanceStorage } from '../services/instance-storage.js';
import { getK8sManager, K8sManager } from '../services/k8s-manager.js';
import { getInfrastructureStorage } from '../services/infrastructure-storage.js';
import axios, { AxiosError } from 'axios';

const log = createLogger('InstanceProxy');

/**
 * 从 URL 路径中提取实例标识符（端口号或 K8s 实例 ID）和实际路径
 * - Docker: "/_instance/18800/api/chat" -> { instanceId: "18800", isK8s: false, targetPath: "/api/chat" }
 * - K8s:    "/_instance/oc-m3abc123/api/chat" -> { instanceId: "oc-m3abc123", isK8s: true, targetPath: "/api/chat" }
 */
function extractPathInfo(url: string): { instanceId: string | null; isK8s: boolean; targetPath: string } {
  // 匹配 K8s 实例 ID（oc- 前缀）
  const k8sMatch = url.match(/\/\_instance\/(oc-[^/]+)(\/.*)?/);
  if (k8sMatch) {
    return {
      instanceId: k8sMatch[1],
      isK8s: true,
      targetPath: k8sMatch[2] || '/',
    };
  }

  // 匹配 Docker 端口号（纯数字）
  const dockerMatch = url.match(/\/\_instance\/(\d+)(\/.*)?/);
  if (dockerMatch) {
    return {
      instanceId: dockerMatch[1],
      isK8s: false,
      targetPath: dockerMatch[2] || '/',
    };
  }

  return { instanceId: null, isK8s: false, targetPath: url };
}

/**
 * 验证实例是否存在且正在运行
 * 先按预期类型查找，找不到时按另一种类型重试（支持端口或 ID 交叉查找）
 */
async function validateInstance(instanceId: string, isK8s: boolean): Promise<{ valid: boolean; instance?: any; error?: string; actualK8s?: boolean }> {
  try {
    const instances = await getInstanceStorage().getAllInstances();

    let instance;
    let actualK8s = isK8s;

    if (isK8s) {
      instance = instances.find(i => i.id === instanceId);
    } else {
      const port = parseInt(instanceId, 10);
      instance = instances.find(i => i.port === port);
      if (instance) {
        actualK8s = instance.type === 'kubernetes';
      }
    }

    if (!instance) {
      return { valid: false, error: `No instance found for ${instanceId}` };
    }

    if (instance.status !== 'running') {
      return { valid: false, instance, error: `Instance ${instance.id} is not running (status: ${instance.status})` };
    }

    return { valid: true, instance, actualK8s };
  } catch (error) {
    return { valid: false, error: `Failed to validate instance: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * 实例代理中间件
 */
export async function instanceProxyMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const originalUrl = req.originalUrl || req.url;

  // 检查是否匹配 /_instance/{identifier}/* 路径
  if (!originalUrl.startsWith('/_instance/')) {
    return next();
  }

  const { instanceId, isK8s, targetPath } = extractPathInfo(originalUrl);

  if (!instanceId) {
    log.error(`Invalid instance path: ${originalUrl}`);
    res.status(400).json({
      success: false,
      error: 'Invalid instance path. Expected: /_instance/{port|oc-id}/*'
    });
    return;
  }

  // 验证实例状态
  const validation = await validateInstance(instanceId, isK8s);
  if (!validation.valid) {
    log.error(`Instance validation failed: ${validation.error}`);
    res.status(validation.error?.includes('not running') ? 503 : 404).json({
      success: false,
      error: validation.error || 'Instance not available'
    });
    return;
  }

  const instance = validation.instance!;
  const resolvedId = instance.id;
  const actualK8s = validation.actualK8s ?? isK8s;

  log.debug(`[${resolvedId}] Proxying ${req.method} ${originalUrl} (type: ${actualK8s ? 'kubernetes' : 'docker'})`);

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

    // 根据实例类型确定目标 URL 和配置
    let targetUrl: string;
    let httpsAgent: any = undefined;

    if (actualK8s) {
      // K8s instance: use API Server Service Proxy with the correct cluster's K8sManager
      const infraId = instance.infrastructureId;
      let k8sManager: K8sManager;
      if (infraId && infraId !== 'default') {
        const infraStorage = getInfrastructureStorage();
        const cluster = await infraStorage.getK8sClusterById(infraId);
        if (!cluster) {
          log.error(`K8s cluster ${infraId} not found for instance ${resolvedId}`);
          res.status(500).json({ success: false, error: `K8s cluster ${infraId} not found` });
          return;
        }
        k8sManager = K8sManager.createFromKubeconfigString(cluster.kubeconfigContent, cluster.namespace, cluster.skipTlsVerify);
      } else {
        k8sManager = getK8sManager();
      }
      targetUrl = k8sManager.getServiceProxyUrl(resolvedId, targetPath);
      // K8s API Server authentication
      const k8sToken = k8sManager.getAuthToken();
      if (k8sToken) {
        headers['Authorization'] = `Bearer ${k8sToken}`;
      }
      // Skip self-signed certificate verification
      httpsAgent = k8sManager.createHttpsAgent();
    } else {
      // Docker instance: choose connection mode based on DOCKER_NETWORK
      // - With DOCKER_NETWORK (containerized deployment): use container name + internal port
      // - Without DOCKER_NETWORK (host deployment): use localhost + host port
      const dockerNetwork = process.env.DOCKER_NETWORK;
      const containerName = instance.metadata?.containerName;

      if (dockerNetwork && containerName) {
        // Resolve internal port from instance metadata.ports (e.g., { "18789": 18800 })
        // The key is the container-internal port, the value is the host-mapped port.
        const ports = instance.metadata?.ports || {};
        const internalPort = Object.keys(ports).find(k => ports[k] === instance.port) || '18789';
        targetUrl = `http://${containerName}:${internalPort}${targetPath}`;
      } else {
        const port = instance.port || parseInt(instanceId, 10);
        targetUrl = `http://localhost:${port}${targetPath}`;
      }
    }

    log.debug(`[${resolvedId}] Proxy target: ${targetUrl}`);

    // 发送代理请求
    const response = await axios({
      method: req.method,
      url: targetUrl,
      headers,
      data: ['POST', 'PUT', 'PATCH'].includes(req.method) ? req.body : undefined,
      params: req.query,
      timeout: 60000,
      validateStatus: () => true, // 允许任何状态码，让前端处理
      httpsAgent,
    });

    log.debug(`[${resolvedId}] Proxy response: ${response.status} ${response.statusText}`);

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
    log.error(`[${resolvedId}] Proxy error:`, axiosError.message);

    if (axiosError.code === 'ECONNREFUSED') {
      res.status(503).json({
        success: false,
        error: `Instance ${resolvedId} is not responding. The container may not be ready yet.`
      });
    } else if (axiosError.code === 'ETIMEDOUT' || axiosError.code === 'ECONNABORTED') {
      res.status(504).json({
        success: false,
        error: `Request to instance ${resolvedId} timed out.`
      });
    } else {
      res.status(500).json({
        success: false,
        error: `Failed to proxy request: ${axiosError.message}`
      });
    }
  }
}
