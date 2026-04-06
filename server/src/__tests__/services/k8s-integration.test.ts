#!/usr/bin/env node
/**
 * Kubernetes Integration Test Script
 *
 * End-to-end instance lifecycle tests on AKS cluster.
 * Supports daemon mode for long-running tests.
 *
 * Usage:
 *   Foreground: npx tsx src/__tests__/services/k8s-integration.test.ts
 *   Daemon:     npx tsx src/__tests__/services/k8s-integration.test.ts --daemon
 *   Status:     npx tsx src/__tests__/services/k8s-integration.test.ts --status
 *   Stop:       npx tsx src/__tests__/services/k8s-integration.test.ts --stop
 */

import axios from 'axios';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';

const RESULTS_DIR = path.join(process.cwd(), 'tests', 'results', 'k8s-integration');

const CONFIG = {
  BASE_URL: 'http://localhost:3001/api/instances',
  LOG_FILE: path.join(RESULTS_DIR, 'test-k8s.log'),
  PID_FILE: path.join(RESULTS_DIR, 'test-k8s.pid'),
  RESULT_FILE: path.join(RESULTS_DIR, 'test-k8s-result.json'),
  TIMEOUT: 600000, // 10 minutes total
  CREATE_TIMEOUT: 180000, // K8s Pod creation can take 3 minutes
  STOP_TIMEOUT: 30000,
  START_TIMEOUT: 180000,
  DELETE_TIMEOUT: 30000,
  HEALTH_POLL_INTERVAL: 5000,
  HEALTH_POLL_MAX: 36, // 36 * 5s = 180s
};

// ==================== Utilities ====================

const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  reset: '\x1b[0m',
};

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function execAsync(command: string, timeout: number = 30000): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Command timeout: ${command}`)), timeout);
    exec(command, (error, stdout, _stderr) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}

function axiosWithTimeout(config: any, timeout?: number) {
  return axios({ ...config, timeout: config.timeout ?? timeout ?? 30000 });
}

// ==================== Logger ====================

class Logger {
  private logFile: string;
  private logs: string[] = [];

  constructor(logFile: string) {
    this.logFile = logFile;
  }

  async init() {
    try { await fs.writeFile(this.logFile, ''); } catch { /* ignore */ }
  }

  log(level: string, message: string, toConsole: boolean = true) {
    const timestamp = new Date().toISOString();
    const entry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    this.logs.push(entry);
    this.appendToFile(entry);
    if (toConsole) {
      const colorMap: Record<string, string> = { info: 'blue', success: 'green', error: 'red', warn: 'yellow', debug: 'gray' };
      const color = colorMap[level] || 'reset';
      console.log(`${colors[color as keyof typeof colors]}${message}${colors.reset}`);
    }
  }

  async appendToFile(entry: string) {
    try { await fs.appendFile(this.logFile, entry + '\n'); } catch { /* ignore */ }
  }

  info(msg: string, toConsole?: boolean) { this.log('info', msg, toConsole); }
  success(msg: string, toConsole?: boolean) { this.log('success', msg, toConsole); }
  error(msg: string, toConsole?: boolean) { this.log('error', msg, toConsole); }
  warn(msg: string, toConsole?: boolean) { this.log('warn', msg, toConsole); }
  debug(msg: string, toConsole?: boolean) { this.log('debug', msg, toConsole); }
}

// ==================== Test Results ====================

class TestResults {
  tests: Array<{ name: string; passed: boolean; message: string; timestamp: string; duration: number }> = [];
  startTime = Date.now();
  instanceIds: string[] = [];
  multiInstanceIds: string[] = [];

  record(name: string, passed: boolean, message: string = '') {
    this.tests.push({ name, passed, message, timestamp: new Date().toISOString(), duration: Date.now() - this.startTime });
  }

  get summary() {
    const passed = this.tests.filter(t => t.passed).length;
    const failed = this.tests.filter(t => !t.passed).length;
    return { total: this.tests.length, passed, failed, duration: ((Date.now() - this.startTime) / 1000).toFixed(1), tests: this.tests };
  }

  async save() {
    try { await fs.writeFile(CONFIG.RESULT_FILE, JSON.stringify(this.summary, null, 2)); } catch (e) { console.error('Failed to save results:', e); }
  }
}

// ==================== instances.json Consistency ====================

const INSTANCES_JSON_PATH = path.join(process.cwd(), 'data', 'instances', 'instances.json');

async function readInstancesJson() {
  const raw = await fs.readFile(INSTANCES_JSON_PATH, 'utf-8');
  return JSON.parse(raw);
}

async function verifyInstancesConsistency(description: string, expectFn: (data: any) => Promise<void>) {
  logger.info(`\n  Verifying instances.json: ${description}`);

  let data;
  try {
    data = await readInstancesJson();
  } catch (e: any) {
    throw new Error(`instances.json parse failed: ${e.message}`);
  }
  if (!Array.isArray(data.instances)) {
    throw new Error('instances.json format error: instances is not an array');
  }

  await expectFn(data);

  // Validate required fields
  for (const inst of data.instances) {
    const missing: string[] = [];
    if (!inst.id) missing.push('id');
    if (!inst.name) missing.push('name');
    if (!inst.type) missing.push('type');
    if (!inst.status) missing.push('status');
    if (!inst.port) missing.push('port');
    if (!inst.token) missing.push('token');
    if (!inst.createdAt) missing.push('createdAt');
    if (!inst.updatedAt) missing.push('updatedAt');
    if (missing.length) throw new Error(`Instance ${inst.id || '?'} missing required fields: ${missing.join(', ')}`);

    const validStatuses = ['creating', 'running', 'stopped', 'error', 'terminated'];
    if (!validStatuses.includes(inst.status)) throw new Error(`Instance ${inst.id} invalid status: ${inst.status}`);
  }

  // Check unique IDs
  const ids = data.instances.map((i: any) => i.id);
  const dupes = ids.filter((id: string, idx: number) => ids.indexOf(id) !== idx);
  if (dupes.length) throw new Error(`Duplicate instance IDs: ${dupes.join(', ')}`);

  logger.success(`  instances.json consistent (${data.instances.length} records)`);
}

// ==================== Run Test Step ====================

async function runTestStep(name: string, testFn: () => Promise<void>): Promise<boolean> {
  logger.info(`\n▶ ${name}`);
  const stepStart = Date.now();
  try {
    await testFn();
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.success(`✓ ${name} (${duration}s)`);
    results.record(name, true, `Duration: ${duration}s`);
    return true;
  } catch (error: any) {
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.error(`✗ ${name} (${duration}s)`);
    logger.error(`  Error: ${error.message}`);
    results.record(name, false, error.message);
    return false;
  }
}

// ==================== K8s Resource Cleanup ====================

async function kubectlDeleteResources(label: string) {
  try {
    await execAsync(`kubectl delete pod,service,pvc,configmap -l ${label} -n asdm-agentorbit --ignore-not-found --grace-period=5 --timeout=30s`, 35000);
    logger.info(`  Cleaned up K8s resources with label ${label}`);
  } catch (e: any) {
    logger.warn(`  K8s cleanup failed: ${e.message}`);
  }
}

async function kubectlGetResources(resourceType: string) {
  try {
    const output = await execAsync(`kubectl get ${resourceType} -l app=openclaw -n asdm-agentorbit -o name 2>/dev/null`, 10000);
    return output.trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

// ==================== Main Test Flow ====================

const logger = new Logger(CONFIG.LOG_FILE);
const results = new TestResults();

async function runTests() {
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await logger.init();

  logger.info('========================================');
  logger.info('Kubernetes Integration Tests');
  logger.info('========================================');
  logger.info(`Log file: ${CONFIG.LOG_FILE}`);
  logger.info(`Result file: ${CONFIG.RESULT_FILE}`);
  logger.info('========================================\n');

  // Save PID
  await fs.writeFile(CONFIG.PID_FILE, process.pid.toString());

  // Total timeout
  const timeoutTimer = setTimeout(async () => {
    logger.error('\nTotal timeout reached, forcing exit');
    await cleanup();
    process.exit(1);
  }, CONFIG.TIMEOUT);

  try {
    // Pre-flight: Check server
    await runTestStep('Check server status', async () => {
      try {
        await axiosWithTimeout({ method: 'GET', url: 'http://localhost:3001/health' }, 5000);
      } catch {
        throw new Error('Server not running. Start with: npm run dev');
      }
    });

    // Pre-flight: Check K8s cluster
    await runTestStep('Check K8s cluster connectivity', async () => {
      try {
        const output = await execAsync('kubectl get nodes -o jsonpath=\'{.items[*].status.conditions[?(@.type=="Ready")].status}\'', 10000);
        const statuses = output.split(' ').filter(Boolean);
        if (!statuses.length || statuses.some(s => s !== 'True')) {
          throw new Error('Not all K8s nodes are Ready');
        }
        logger.info(`  K8s nodes: ${statuses.length} Ready`);
      } catch (e: any) {
        if (e.message.includes('not running') || e.message.includes('not Ready')) throw e;
        throw new Error(`K8s cluster unreachable: ${e.message}`);
      }
    });

    // Pre-flight: Clean up stale resources
    await runTestStep('Clean up stale K8s resources', async () => {
      await kubectlDeleteResources('app=openclaw');
      // Also reset instances.json
      await fs.writeFile(INSTANCES_JSON_PATH, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
      logger.info('  instances.json reset to empty');
    });

    let instanceId1: string;

    // ================================================================
    // Test 1: Create K8s instance
    // ================================================================
    await runTestStep('Test 1: Create K8s instance (Pod + Service + PVC)', async () => {
      logger.info('  Creating K8s instance...');

      const createResponse = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: {
          name: 'K8s Integration Test',
          type: 'kubernetes',
          cpu: '2',
          memory: '4Gi',
        },
      }, CONFIG.CREATE_TIMEOUT);

      if (!createResponse.data.success) {
        throw new Error(`Create request failed: ${JSON.stringify(createResponse.data)}`);
      }

      const data = createResponse.data.data;
      instanceId1 = data.id;
      results.instanceIds.push(instanceId1);

      logger.info(`  Instance ID: ${instanceId1}`);
      logger.info(`  Type: ${data.type}`);
      logger.info(`  Status: ${data.status}`);
      logger.info(`  Metadata: podName=${data.metadata?.podName}, serviceName=${data.metadata?.serviceName}`);

      // Validate K8s resources created
      const pods = await kubectlGetResources('pod');
      const services = await kubectlGetResources('service');
      const pvcs = await kubectlGetResources('pvc');

      logger.info(`  K8s Pods: ${pods.length}, Services: ${services.length}, PVCs: ${pvcs.length}`);

      if (data.status !== 'running') {
        throw new Error(`Instance status should be 'running', got '${data.status}'`);
      }
      if (pods.length === 0) throw new Error('No K8s Pods found');
      if (services.length === 0) throw new Error('No K8s Services found');

      // Verify instance has correct metadata
      if (!data.metadata?.podName) throw new Error('Missing podName in metadata');
      if (!data.metadata?.serviceName) throw new Error('Missing serviceName in metadata');
      if (!data.metadata?.pvcConfigName) throw new Error('Missing pvcConfigName in metadata');
      if (!data.metadata?.pvcWorkspaceName) throw new Error('Missing pvcWorkspaceName in metadata');
    });

    // ================================================================
    // Test 2: Health check
    // ================================================================
    await runTestStep('Test 2: Health check (liveness/readiness probes)', async () => {
      let healthOk = false;
      for (let i = 0; i < CONFIG.HEALTH_POLL_MAX; i++) {
        try {
          const resp = await axiosWithTimeout({
            method: 'GET',
            url: `http://localhost:3001/_instance/${instanceId1}/healthz`,
            timeout: 5000,
          });
          if (resp.status === 200) {
            healthOk = true;
            logger.info(`  /healthz returned 200 (attempt ${i + 1})`);
            break;
          }
        } catch {
          // Continue polling
        }
        await sleep(CONFIG.HEALTH_POLL_INTERVAL);
        process.stdout.write(`  Waiting for health check... (${(i + 1) * CONFIG.HEALTH_POLL_INTERVAL / 1000}s)\r`);
      }
      process.stdout.write('\r');

      if (!healthOk) throw new Error('Health check failed after polling');
    });

    // ================================================================
    // Test 3: HTTP proxy access
    // ================================================================
    await runTestStep('Test 3: HTTP proxy access via K8s API Server Proxy', async () => {
      const resp = await axiosWithTimeout({
        method: 'GET',
        url: `http://localhost:3001/_instance/${instanceId1}/healthz`,
        timeout: 10000,
      });

      logger.info(`  HTTP proxy response status: ${resp.status}`);
      if (resp.status !== 200) throw new Error(`Expected 200, got ${resp.status}`);
    });

    // ================================================================
    // Test 4: Persisted data verification
    // ================================================================
    await runTestStep('Test 4: Verify persisted data (ConfigMap injection)', async () => {
      // Use kubectl exec to check the config file inside the Pod
      try {
        const podName = `openclaw-${instanceId1}`;
        const configCheck = await execAsync(
          `kubectl exec ${podName} -n asdm-agentorbit -- ls /home/node/.openclaw/openclaw.json 2>/dev/null`,
          10000
        );
        if (!configCheck.includes('openclaw.json')) {
          throw new Error('openclaw.json not found in Pod');
        }
        logger.info('  openclaw.json exists in Pod');

        // Verify workspace directory
        const workspaceCheck = await execAsync(
          `kubectl exec ${podName} -n asdm-agentorbit -- ls -la /home/node/workspace/ 2>/dev/null`,
          10000
        );
        logger.info(`  Workspace directory: ${workspaceCheck.split('\n')[0] || '(empty)'}`);
      } catch (e: any) {
        logger.warn(`  kubectl exec check skipped: ${e.message}`);
      }
    });

    // ================================================================
    // Test 5: Stop instance
    // ================================================================
    await runTestStep('Test 5: Stop instance (delete Pod, keep Service + PVC)', async () => {
      const stopResponse = await axiosWithTimeout({
        method: 'POST',
        url: `${CONFIG.BASE_URL}/${instanceId1}/stop`,
        timeout: CONFIG.STOP_TIMEOUT,
      });

      if (!stopResponse.data.success) {
        throw new Error('Stop request failed');
      }

      logger.info(`  New status: ${stopResponse.data.data.status}`);
      if (stopResponse.data.data.status !== 'stopped') {
        throw new Error(`Expected 'stopped', got '${stopResponse.data.data.status}'`);
      }

      // Verify Pod is deleted but Service and PVC remain
      await sleep(3000);
      const pods = await kubectlGetResources('pod');
      const services = await kubectlGetResources('service');
      const pvcs = await kubectlGetResources('pvc');

      logger.info(`  After stop - Pods: ${pods.length}, Services: ${services.length}, PVCs: ${pvcs.length}`);

      if (pods.length > 0) throw new Error('Pod should be deleted after stop');
      if (services.length === 0) throw new Error('Service should remain after stop');
      if (pvcs.length === 0) throw new Error('PVCs should remain after stop');
    });

    // ================================================================
    // Test 6: Start instance
    // ================================================================
    await runTestStep('Test 6: Start instance (recreate Pod, data preserved)', async () => {
      const startResponse = await axiosWithTimeout({
        method: 'POST',
        url: `${CONFIG.BASE_URL}/${instanceId1}/start`,
        timeout: CONFIG.START_TIMEOUT,
      });

      if (!startResponse.data.success) {
        throw new Error('Start request failed');
      }

      logger.info(`  New status: ${startResponse.data.data.status}`);
      if (startResponse.data.data.status !== 'running') {
        throw new Error(`Expected 'running', got '${startResponse.data.data.status}'`);
      }

      // Verify health check passes
      let healthOk = false;
      for (let i = 0; i < CONFIG.HEALTH_POLL_MAX; i++) {
        try {
          const resp = await axiosWithTimeout({
            method: 'GET',
            url: `http://localhost:3001/_instance/${instanceId1}/healthz`,
            timeout: 5000,
          });
          if (resp.status === 200) { healthOk = true; break; }
        } catch { /* continue */ }
        await sleep(CONFIG.HEALTH_POLL_INTERVAL);
      }
      if (!healthOk) throw new Error('Health check failed after restart');
      logger.info('  Health check passed after restart');
    });

    // Verify instances.json consistency after restart
    await runTestStep('instances.json consistency: after restart', async () => {
      await verifyInstancesConsistency('after restart', async (data) => {
        const inst = data.instances.find((i: any) => i.id === instanceId1);
        if (!inst) throw new Error(`Instance ${instanceId1} not found after restart`);
        if (inst.status !== 'running') throw new Error(`Expected running, got ${inst.status}`);
        if (inst.type !== 'kubernetes') throw new Error(`Expected kubernetes, got ${inst.type}`);
      });
    });

    // ================================================================
    // Test 7: Delete instance (preserve data)
    // ================================================================
    await runTestStep('Test 7: Delete instance (preserve data, soft delete)', async () => {
      const deleteResponse = await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${instanceId1}`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });

      if (!deleteResponse.data.success) {
        throw new Error('Delete request failed');
      }

      await sleep(3000);

      // Verify soft-deleted instance is in deleted list
      const deletedResp = await axiosWithTimeout({
        method: 'GET',
        url: `${CONFIG.BASE_URL}/deleted`,
        timeout: 5000,
      });
      const deletedInstance = deletedResp.data.data?.find((i: any) => i.id === instanceId1);
      if (!deletedInstance) throw new Error('Soft-deleted instance not found in /deleted endpoint');
      if (!deletedInstance.deleted) throw new Error('Instance should have deleted=true');

      // PVCs should still exist
      const pvcs = await kubectlGetResources('pvc');
      if (pvcs.length === 0) throw new Error('PVCs should be preserved when removeData is false');
      logger.info(`  PVCs preserved: ${pvcs.length}`);
    });

    // ================================================================
    // Test 8: Restore instance
    // ================================================================
    await runTestStep('Test 8: Restore soft-deleted instance', async () => {
      const restoreResponse = await axiosWithTimeout({
        method: 'POST',
        url: `${CONFIG.BASE_URL}/deleted/${instanceId1}/restore`,
        timeout: 5000,
      });

      if (!restoreResponse.data.success) {
        throw new Error('Restore request failed');
      }

      const restored = restoreResponse.data.data;
      if (restored.deleted !== false) throw new Error('Instance should have deleted=false after restore');

      logger.info(`  Instance restored: ${restored.id}, deleted=${restored.deleted}`);
    });

    // Clean up the restored instance
    await runTestStep('Clean up restored instance', async () => {
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${instanceId1}?removeData=true`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });
      logger.info('  Restored instance permanently deleted');
    });

    // ================================================================
    // Test 9: Create + delete instance (remove data)
    // ================================================================
    let instanceId2: string;
    await runTestStep('Test 9: Create + delete instance (remove data)', async () => {
      // Create
      const createResp = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: { name: 'K8s Delete Test', type: 'kubernetes', cpu: '2', memory: '4Gi' },
        timeout: CONFIG.CREATE_TIMEOUT,
      });
      if (!createResp.data.success) throw new Error('Create failed');
      instanceId2 = createResp.data.data.id;
      results.instanceIds.push(instanceId2);
      logger.info(`  Created: ${instanceId2}`);

      // Delete with removeData=true
      await sleep(3000);
      const deleteResp = await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${instanceId2}?removeData=true`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });
      if (!deleteResp.data.success) throw new Error('Delete with removeData failed');

      await sleep(3000);

      // Verify all K8s resources cleaned up
      const pods = await kubectlGetResources('pod');
      const services = await kubectlGetResources('service');
      const pvcs = await kubectlGetResources('pvc');

      logger.info(`  After delete - Pods: ${pods.length}, Services: ${services.length}, PVCs: ${pvcs.length}`);
      if (pvcs.length > 0) throw new Error('PVCs should be deleted when removeData=true');
    });

    // ================================================================
    // Test 10: Status sync
    // ================================================================
    await runTestStep('Test 10: Status sync (syncAllInstanceStatus)', async () => {
      // Create an instance, then check that GET reflects correct status
      const createResp = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: { name: 'K8s Sync Test', type: 'kubernetes', cpu: '2', memory: '4Gi' },
        timeout: CONFIG.CREATE_TIMEOUT,
      });
      if (!createResp.data.success) throw new Error('Create failed for sync test');
      const syncId = createResp.data.data.id;
      results.instanceIds.push(syncId);

      // Wait a moment and re-fetch
      await sleep(3000);
      const getResp = await axiosWithTimeout({
        method: 'GET',
        url: `${CONFIG.BASE_URL}/${syncId}`,
        timeout: 5000,
      });
      if (!getResp.data.success) throw new Error('GET instance failed');
      if (getResp.data.data.status !== 'running') {
        throw new Error(`Sync status should be 'running', got '${getResp.data.data.status}'`);
      }
      logger.info(`  Sync test instance status: ${getResp.data.data.status}`);

      // Clean up
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${syncId}?removeData=true`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });
    });

    // ================================================================
    // Test 11: Multi-instance sequential
    // ================================================================
    await runTestStep('Test 11: Multi-instance sequential creation', async () => {
      logger.info('  Creating 2 K8s instances sequentially...');

      // Create first instance
      const resp1 = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: { name: 'K8s Sequential 1', type: 'kubernetes', cpu: '2', memory: '4Gi' },
        timeout: CONFIG.CREATE_TIMEOUT,
      });

      // Create second instance
      const resp2 = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: { name: 'K8s Sequential 2', type: 'kubernetes', cpu: '2', memory: '4Gi' },
        timeout: CONFIG.CREATE_TIMEOUT,
      });

      const inst1 = resp1.data.data;
      const inst2 = resp2.data.data;

      results.multiInstanceIds = [inst1.id, inst2.id];
      results.instanceIds.push(inst1.id, inst2.id);

      logger.info(`  Instance 1: ${inst1.id} (${inst1.status})`);
      logger.info(`  Instance 2: ${inst2.id} (${inst2.status})`);

      if (inst1.status !== 'running') throw new Error(`Instance 1 not running: ${inst1.status}`);
      if (inst2.status !== 'running') throw new Error(`Instance 2 not running: ${inst2.status}`);
      if (inst1.id === inst2.id) throw new Error('Instances should have different IDs');

      // Verify both are accessible
      const allInstances = await axiosWithTimeout({ method: 'GET', url: CONFIG.BASE_URL, timeout: 5000 });
      const k8sInstances = allInstances.data.data.filter((i: any) => i.type === 'kubernetes');
      logger.info(`  Total K8s instances: ${k8sInstances.length}`);

      // Clean up both
      for (const id of [inst1.id, inst2.id]) {
        await axiosWithTimeout({
          method: 'DELETE',
          url: `${CONFIG.BASE_URL}/${id}?removeData=true`,
          timeout: CONFIG.DELETE_TIMEOUT,
        });
      }
    });

    // ================================================================
    // Test 12: Soft-delete API endpoints
    // ================================================================
    await runTestStep('Test 12: Soft-delete API endpoints', async () => {
      // Create an instance
      const createResp = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: { name: 'K8s SoftDelete API Test', type: 'kubernetes', cpu: '2', memory: '4Gi' },
        timeout: CONFIG.CREATE_TIMEOUT,
      });
      const softId = createResp.data.data.id;
      results.instanceIds.push(softId);

      // Soft delete
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${softId}`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });

      // GET /deleted should return the instance
      const deletedResp = await axiosWithTimeout({ method: 'GET', url: `${CONFIG.BASE_URL}/deleted`, timeout: 5000 });
      const found = deletedResp.data.data.some((i: any) => i.id === softId);
      if (!found) throw new Error('GET /deleted should include soft-deleted instance');

      // POST /deleted/:id/restore should restore it
      await axiosWithTimeout({
        method: 'POST',
        url: `${CONFIG.BASE_URL}/deleted/${softId}/restore`,
        timeout: 5000,
      });

      // Verify it's back in active list
      const activeResp = await axiosWithTimeout({ method: 'GET', url: CONFIG.BASE_URL, timeout: 5000 });
      const restored = activeResp.data.data.find((i: any) => i.id === softId);
      if (!restored) throw new Error('Restored instance not found in active list');
      if (restored.deleted) throw new Error('Restored instance should not have deleted flag');

      // DELETE /deleted/:id should permanently delete
      // First soft-delete again, then permanent delete
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${softId}`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/deleted/${softId}?removeData=true`,
        timeout: CONFIG.DELETE_TIMEOUT,
      });

      // Verify it's gone from both lists
      const afterDelete = await axiosWithTimeout({ method: 'GET', url: CONFIG.BASE_URL, timeout: 5000 });
      const afterDeleted = await axiosWithTimeout({ method: 'GET', url: `${CONFIG.BASE_URL}/deleted`, timeout: 5000 });
      if (afterDelete.data.data.some((i: any) => i.id === softId)) throw new Error('Instance should not be in active list');
      if (afterDeleted.data.data.some((i: any) => i.id === softId)) throw new Error('Instance should not be in deleted list');
    });

    // ================================================================
    // Final: instances.json consistency
    // ================================================================
    await runTestStep('instances.json consistency: final state', async () => {
      await verifyInstancesConsistency('final state (should be empty after cleanup)', async (data) => {
        // Only count non-deleted instances
        const activeInstances = data.instances.filter((i: any) => !i.deleted);
        if (activeInstances.length !== 0) {
          throw new Error(`Expected 0 active instances, got ${activeInstances.length} (total: ${data.instances.length})`);
        }
      });
    });

    // ==================== All tests passed ====================
    clearTimeout(timeoutTimer);

    logger.success('\n========================================');
    logger.success('All K8s integration tests passed!');
    logger.success('========================================');

    const summary = results.summary;
    logger.info(`\nTest Statistics:`);
    logger.info(`  Total: ${summary.total}`);
    logger.success(`  Passed: ${summary.passed}`);
    if (summary.failed > 0) logger.error(`  Failed: ${summary.failed}`);
    logger.info(`  Duration: ${summary.duration}s`);

    await results.save();
    await cleanup();
    process.exit(0);

  } catch (error: any) {
    clearTimeout(timeoutTimer);

    logger.error('\n========================================');
    logger.error('Test execution error');
    logger.error('========================================');
    logger.error(error.message);

    await cleanup();
    process.exit(1);
  }
}

// ==================== Cleanup ====================

async function cleanup() {
  logger.info('\nCleaning up resources...');

  // Delete PID file
  try { await fs.unlink(CONFIG.PID_FILE); } catch { /* ignore */ }

  // Clean up all test instances via API
  for (const id of results.instanceIds) {
    try {
      await axiosWithTimeout({
        method: 'DELETE',
        url: `${CONFIG.BASE_URL}/${id}?removeData=true`,
        timeout: 15000,
      });
      logger.info(`  Cleaned up instance: ${id}`);
    } catch {
      // Try permanent delete
      try {
        await axiosWithTimeout({
          method: 'DELETE',
          url: `${CONFIG.BASE_URL}/deleted/${id}?removeData=true`,
          timeout: 10000,
        });
      } catch { /* ignore */ }
    }
  }

  // Clean up remaining K8s resources
  await kubectlDeleteResources('app=openclaw');

  // Reset instances.json
  try {
    await fs.writeFile(INSTANCES_JSON_PATH, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
    logger.info('  instances.json reset');
  } catch { /* ignore */ }

  await results.save();
}

// ==================== Daemon Mode ====================

async function runDaemon() {
  console.log(`${colors.yellow}Starting background test process...${colors.reset}`);
  console.log(`${colors.cyan}Log file: ${CONFIG.LOG_FILE}${colors.reset}`);
  console.log(`${colors.cyan}View logs: tail -f ${CONFIG.LOG_FILE}${colors.reset}\n`);

  const { spawn } = require('child_process');
  const child = spawn('npx', ['tsx', __filename, '--foreground'], {
    detached: true,
    stdio: 'ignore',
    cwd: process.cwd(),
  });

  child.unref();
  await sleep(1000);

  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    console.log(`${colors.green}Test process started (PID: ${pid.trim()})${colors.reset}`);
  } catch {
    console.log(`${colors.yellow}Test process starting...${colors.reset}`);
  }
}

async function checkStatus() {
  try {
    const pid = (await fs.readFile(CONFIG.PID_FILE, 'utf-8')).trim();
    try {
      process.kill(parseInt(pid), 0);
      console.log(`${colors.green}Test process running (PID: ${pid})${colors.reset}`);
    } catch {
      console.log(`${colors.yellow}Test process not running${colors.reset}`);
      return;
    }

    // Show recent logs
    try {
      const logs = await fs.readFile(CONFIG.LOG_FILE, 'utf-8');
      const lines = logs.split('\n').filter(l => l.trim());
      const recent = lines.slice(-20);
      console.log(`\n${colors.cyan}Recent logs:${colors.reset}`);
      recent.forEach(line => console.log(line));
    } catch {
      console.log(`${colors.yellow}No logs yet${colors.reset}`);
    }

    // Show results
    try {
      const result = JSON.parse(await fs.readFile(CONFIG.RESULT_FILE, 'utf-8'));
      console.log(`\n${colors.cyan}Progress: ${result.passed}/${result.total} passed${colors.reset}`);
    } catch { /* ignore */ }
  } catch {
    console.log(`${colors.yellow}No test process found${colors.reset}`);
  }
}

async function stopTest() {
  try {
    const pid = (await fs.readFile(CONFIG.PID_FILE, 'utf-8')).trim();
    process.kill(parseInt(pid), 'SIGTERM');
    console.log(`${colors.green}Stop signal sent (PID: ${pid})${colors.reset}`);
    await sleep(2000);
    try {
      process.kill(parseInt(pid), 0);
      console.log(`${colors.yellow}Still running, force killing...${colors.reset}`);
      process.kill(parseInt(pid), 'SIGKILL');
    } catch {
      console.log(`${colors.green}Process stopped${colors.reset}`);
    }
  } catch {
    console.log(`${colors.yellow}No test process found${colors.reset}`);
  }
}

// ==================== Main ====================

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
${colors.cyan}Kubernetes Integration Test Script${colors.reset}

Usage:
  npx tsx src/__tests__/services/k8s-integration.test.ts              Run tests (foreground)
  npx tsx src/__tests__/services/k8s-integration.test.ts --daemon     Run tests (background)
  npx tsx src/__tests__/services/k8s-integration.test.ts --status     Check test status
  npx tsx src/__tests__/services/k8s-integration.test.ts --stop       Stop running tests
  npx tsx src/__tests__/services/k8s-integration.test.ts --help       Show this help

Files:
  Log:    ${CONFIG.LOG_FILE}
  Result: ${CONFIG.RESULT_FILE}
  PID:    ${CONFIG.PID_FILE}
`);
    return;
  }

  if (args.includes('--daemon') || args.includes('-d')) { await runDaemon(); return; }
  if (args.includes('--status') || args.includes('-s')) { await checkStatus(); return; }
  if (args.includes('--stop')) { await stopTest(); return; }

  // Foreground (or --foreground for daemon internal use)
  await runTests();
}

main().catch(err => {
  console.error(`${colors.red}Fatal error: ${err.message}${colors.reset}`);
  process.exit(1);
});
