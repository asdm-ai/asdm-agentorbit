/**
 * 实例管理 API 测试
 */

import request from 'supertest';
import express from 'express';
import { getInstanceStorage } from '../services/instance-storage';
import instancesRouter from '../routes/instances';

const app = express();
app.use(express.json());
app.use('/api/instances', instancesRouter);

describe('Instance API', () => {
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
    it('should create a new Docker instance', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: 'Test Docker Instance',
          type: 'docker',
          cpu: '1',
          memory: '2Gi'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.name).toBe('Test Docker Instance');
      expect(response.body.data.type).toBe('docker');
      expect(response.body.data.status).toBe('creating');
      expect(response.body.data).toHaveProperty('token');
    });

    it('should create a new Kubernetes instance', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: 'Test K8s Instance',
          type: 'kubernetes',
          cpu: '2',
          memory: '4Gi'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.type).toBe('kubernetes');
    });

    it('should reject invalid instance name', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: 'Invalid@#$%',
          type: 'docker'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject invalid deployment type', async () => {
      const response = await request(app)
        .post('/api/instances')
        .send({
          name: 'Test Instance',
          type: 'invalid'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/instances', () => {
    it('should return all instances', async () => {
      const response = await request(app).get('/api/instances');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should filter by type', async () => {
      const response = await request(app).get('/api/instances/type/docker');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      response.body.data.forEach((inst: any) => {
        expect(inst.type).toBe('docker');
      });
    });

    it('should filter by status', async () => {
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
          name: 'Test Get Instance',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
    });

    it('should return instance details', async () => {
      const response = await request(app).get(`/api/instances/${instanceId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(instanceId);
    });

    it('should return 404 for non-existent instance', async () => {
      const response = await request(app).get('/api/instances/non-existent');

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
          name: 'Test Start Instance',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
      
      // 先设置为 stopped 状态
      await storage.updateInstanceStatus(instanceId, 'stopped');
    });

    it('should start a stopped instance', async () => {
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
          name: 'Test Stop Instance',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
      
      // 先设置为 running 状态
      await storage.updateInstanceStatus(instanceId, 'running');
    });

    it('should stop a running instance', async () => {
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
          name: 'Test Delete Instance',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
    });

    it('should delete an instance', async () => {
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
          name: 'Test Default Instance',
          type: 'docker'
        });
      instanceId = createResponse.body.data.id;
      
      await storage.updateInstanceStatus(instanceId, 'running');
    });

    it('should set instance as default', async () => {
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
          name: 'Default Instance',
          type: 'docker'
        });
    });

    it('should return default running instance', async () => {
      const response = await request(app).get('/api/instances/default');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.status).toBe('running');
    });
  });
});
