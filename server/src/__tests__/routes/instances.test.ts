/**
 * 实例管理 API 路由测试
 * 测试实例的 CRUD 操作和状态管理
 */

import request from 'supertest';
import express from 'express';
import { getInstanceStorage } from '../../services/instance-storage';
import instancesRouter from '../../routes/instances';

const app = express();
app.use(express.json());
app.use('/api/instances', instancesRouter);

describe('Instance API Routes', () => {
  const storage = getInstanceStorage('./test-data');

  beforeAll(async () => {
    await storage.initialize();
  });

  afterAll(async () => {
    // 清理测试数据
    const instances = await storage.getAllInstances();
    for (const instance of instances) {
      await storage.deleteInstance(instance.id);
    }
  });

  describe('POST /api/instances', () => {
    it('应该创建新的 Docker 实例', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: '测试 Docker 实例',
          type: 'docker',
          cpu: '1',
          memory: '2Gi'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.name).toBe('测试 Docker 实例');
      expect(response.body.data.type).toBe('docker');
      expect(response.body.data.status).toBe('creating');
      expect(response.body.data).toHaveProperty('token');
    });

    it('应该创建新的 Kubernetes 实例', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: '测试 K8s 实例',
          type: 'kubernetes',
          cpu: '2',
          memory: '4Gi'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe('kubernetes');
    });

    it('应该拒绝无效的实例名称', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: '无效@#$%',
          type: 'docker'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('应该拒绝无效的部署类型', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: '测试实例',
          type: 'invalid'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/instances', () => {
    it('应该返回所有实例', async () => {
      const response = await request(app).get('/api/instances');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('应该按类型过滤', async () => {
      const response = await request(app).get('/api/instances/type/docker');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      response.body.data.forEach((inst: any) => {
        expect(inst.type).toBe('docker');
      });
    });

    it('应该按状态过滤', async () => {
      const response = await request(app).get('/api/instances/status/creating');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('GET /api/instances/:id', () => {
    let instanceId: string;

    beforeAll(async () => {
      const createResponse = await request(app)
        .post('/api/instances')
        .send({
          name: '测试获取实例',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
    });

    it('应该返回实例详情', async () => {
      const response = await request(app).get(`/api/instances/${instanceId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(instanceId);
    });

    it('应该为不存在的实例返回 404', async () => {
      const response = await request(app).get('/api/instances/不存在');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/instances/:id/start', () => {
    let instanceId: string;

    beforeEach(async () => {
      const createResponse = await request(app)
        .post('/api/instances')
        .send({
          name: '测试启动实例',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
      
      // 先设置为 stopped 状态
      await storage.updateInstanceStatus(instanceId, 'stopped');
    });

    it('应该启动停止的实例', async () => {
      const response = await request(app).post(`/api/instances/${instanceId}/start`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('running');
    });
  });

  describe('POST /api/instances/:id/stop', () => {
    let instanceId: string;

    beforeEach(async () => {
      const createResponse = await request(app)
        .post('/api/instances')
        .send({
          name: '测试停止实例',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
      
      // 先设置为 running 状态
      await storage.updateInstanceStatus(instanceId, 'running');
    });

    it('应该停止运行的实例', async () => {
      const response = await request(app).post(`/api/instances/${instanceId}/stop`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('stopped');
    });
  });

  describe('DELETE /api/instances/:id', () => {
    let instanceId: string;

    beforeEach(async () => {
      const createResponse = await request(app)
        .post('/api/instances')
        .send({
          name: '测试删除实例',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
    });

    it('应该删除实例', async () => {
      const response = await request(app).delete(`/api/instances/${instanceId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('POST /api/instances/:id/set-default', () => {
    let instanceId: string;

    beforeAll(async () => {
      const createResponse = await request(app)
        .post('/api/instances')
        .send({
          name: '测试默认实例',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
      
      await storage.updateInstanceStatus(instanceId, 'running');
    });

    it('应该设置实例为默认', async () => {
      const response = await request(app).post(`/api/instances/${instanceId}/set-default`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(instanceId);
    });
  });

  describe('GET /api/instances/default', () => {
    beforeAll(async () => {
      // 创建一个运行中的实例
      await request(app)
        .post('/api/instances')
        .send({
          name: '默认实例',
          type: 'docker'
        });
    });

    it('应该返回默认运行实例', async () => {
      const response = await request(app).get('/api/instances/default');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.status).toBe('running');
    });
  });
});