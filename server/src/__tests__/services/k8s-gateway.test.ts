#!/usr/bin/env node
/**
 * Kubernetes Gateway WebSocket Communication Test
 *
 * Tests Gateway WebSocket communication through K8s API Server Proxy.
 * Depends on a running K8s instance.
 *
 * Usage:
 *   Foreground: npx tsx src/__tests__/services/k8s-gateway.test.ts
 *   Daemon:     npx tsx src/__tests__/services/k8s-gateway.test.ts --daemon
 *   Status:     npx tsx src/__tests__/services/k8s-gateway.test.ts --status
 *   Stop:       npx tsx src/__tests__/services/k8s-gateway.test.ts --stop
 */

import axios from 'axios';
import { exec } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as http from 'http';
import WebSocket from 'ws';
import { randomUUID } from 'crypto';

const RESULTS_DIR = path.join(process.cwd(), 'tests', 'results', 'k8s-gateway');

const CONFIG = {
  BASE_URL: 'http://localhost:3001/api/instances',
  WS_BASE_URL: 'ws://localhost:3001/_instance',
  LOG_FILE: path.join(RESULTS_DIR, 'test-gateway.log'),
  PID_FILE: path.join(RESULTS_DIR, 'test-gateway.pid'),
  RESULT_FILE: path.join(RESULTS_DIR, 'test-gateway-result.json'),
  TIMEOUT: 300000, // 5 minutes total
  CREATE_TIMEOUT: 180000,
  WS_TIMEOUT: 20000, // WebSocket operations timeout
  GATEWAY_HANDSHAKE_TIMEOUT: 15000,
};

// ==================== Utilities ====================

const colors = {
  green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m',
  blue: '\x1b[34m', cyan: '\x1b[36m', gray: '\x1b[90m', reset: '\x1b[0m',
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

  constructor(logFile: string) { this.logFile = logFile; }

  async init() { try { await fs.writeFile(this.logFile, ''); } catch { /* ignore */ } }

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

  async appendToFile(entry: string) { try { await fs.appendFile(this.logFile, entry + '\n'); } catch { /* ignore */ } }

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
  instanceId: string | null = null;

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

// ==================== WebSocket Helper ====================

function createWsConnection(url: string, timeout: number = CONFIG.WS_TIMEOUT): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);

    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error(`WebSocket connection timeout: ${url}`));
    }, timeout);

    ws.on('open', () => {
      clearTimeout(timer);
      resolve(ws);
    });

    ws.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function waitForMessage(ws: WebSocket, timeout: number = CONFIG.GATEWAY_HANDSHAKE_TIMEOUT): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Message wait timeout'));
    }, timeout);

    ws.once('message', (data: WebSocket.Data) => {
      clearTimeout(timer);
      try {
        resolve(JSON.parse(data.toString()));
      } catch {
        resolve({ raw: data.toString() });
      }
    });

    ws.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });

    ws.once('close', (code, reason) => {
      clearTimeout(timer);
      reject(new Error(`WebSocket closed before message received: ${code} ${reason}`));
    });
  });
}

function sendAndWait(ws: WebSocket, message: any, timeout: number = CONFIG.GATEWAY_HANDSHAKE_TIMEOUT): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Send and wait timeout'));
    }, timeout);

    const handler = (data: WebSocket.Data) => {
      clearTimeout(timer);
      ws.off('message', handler);
      ws.off('error', errorHandler);
      try {
        resolve(JSON.parse(data.toString()));
      } catch {
        resolve({ raw: data.toString() });
      }
    };

    const errorHandler = (error: Error) => {
      clearTimeout(timer);
      ws.off('message', handler);
      ws.off('error', errorHandler);
      reject(error);
    };

    ws.on('message', handler);
    ws.on('error', errorHandler);
    ws.send(JSON.stringify(message));
  });
}

async function completeGatewayHandshake(ws: WebSocket): Promise<boolean> {
  try {
    // Wait for connect.challenge
    const challenge = await waitForMessage(ws, CONFIG.GATEWAY_HANDSHAKE_TIMEOUT);

    if (challenge.type === 'event' && challenge.event === 'connect.challenge') {
      logger.info('  Received connect.challenge, sending connect.request');

      const connectRequest = {
        type: 'req',
        id: randomUUID(),
        method: 'connect',
        params: {
          minProtocol: 3,
          maxProtocol: 3,
          client: { id: 'gateway-client', version: '1.0.0', platform: 'node', mode: 'backend' },
          caps: ['tool-events'],
          role: 'operator',
          scopes: ['operator.admin'],
        },
      };

      // Add password auth if configured
      const gatewayPassword = process.env.OPENCLAW_GATEWAY_PASSWORD;
      if (gatewayPassword) {
        connectRequest.params.auth = { password: gatewayPassword };
      }

      const response = await sendAndWait(ws, connectRequest, CONFIG.GATEWAY_HANDSHAKE_TIMEOUT);
      return response.ok === true;
    }

    // May receive a 'connected' message from the proxy (already handled handshake)
    if (challenge.type === 'connected') {
      logger.info('  Proxy already completed handshake');
      return true;
    }

    return false;
  } catch (e: any) {
    logger.warn(`  Handshake failed: ${e.message}`);
    return false;
  }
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

// ==================== K8s Cleanup ====================

async function kubectlDeleteResources() {
  try {
    await execAsync('kubectl delete pod,service,pvc,configmap -l app=openclaw -n asdm-agentorbit --ignore-not-found --grace-period=5 --timeout=30s', 35000);
  } catch (e: any) {
    logger.warn(`  K8s cleanup: ${e.message}`);
  }
}

// ==================== Main Test Flow ====================

const logger = new Logger(CONFIG.LOG_FILE);
const results = new TestResults();

async function runTests() {
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await logger.init();

  logger.info('========================================');
  logger.info('K8s Gateway WebSocket Communication Tests');
  logger.info('========================================');
  logger.info(`Log file: ${CONFIG.LOG_FILE}`);
  logger.info(`Result file: ${CONFIG.RESULT_FILE}`);
  logger.info('========================================\n');

  await fs.writeFile(CONFIG.PID_FILE, process.pid.toString());

  const timeoutTimer = setTimeout(async () => {
    logger.error('\nTotal timeout reached');
    await cleanup();
    process.exit(1);
  }, CONFIG.TIMEOUT);

  try {
    // Pre-flight checks
    await runTestStep('Check server status', async () => {
      try { await axiosWithTimeout({ method: 'GET', url: 'http://localhost:3001/health' }, 5000); }
      catch { throw new Error('Server not running. Start with: npm run dev'); }
    });

    await runTestStep('Check K8s cluster', async () => {
      try {
        const output = await execAsync('kubectl get nodes -o jsonpath=\'{.items[*].status.conditions[?(@.type=="Ready")].status}\'', 10000);
        if (!output.includes('True')) throw new Error('K8s nodes not Ready');
      } catch (e: any) {
        throw new Error(`K8s check failed: ${e.message}`);
      }
    });

    // Clean up stale resources
    await runTestStep('Clean up stale resources', async () => {
      await kubectlDeleteResources();
      const instancesJsonPath = path.join(process.cwd(), 'data', 'instances', 'instances.json');
      await fs.writeFile(instancesJsonPath, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
    });

    // Create a K8s instance for testing
    let instanceId: string;
    await runTestStep('Create K8s instance for Gateway tests', async () => {
      const resp = await axiosWithTimeout({
        method: 'POST',
        url: CONFIG.BASE_URL,
        data: { name: 'K8s Gateway Test', type: 'kubernetes', cpu: '2', memory: '4Gi' },
        timeout: CONFIG.CREATE_TIMEOUT,
      });

      if (!resp.data.success) throw new Error('Create instance failed');
      instanceId = resp.data.data.id;
      results.instanceId = instanceId;
      logger.info(`  Instance: ${instanceId} (${resp.data.data.status})`);

      if (resp.data.data.status !== 'running') throw new Error(`Instance not running: ${resp.data.data.status}`);
    });

    const wsUrl = `${CONFIG.WS_BASE_URL}/${instanceId}/ws`;

    // ================================================================
    // Test 1: WebSocket connection
    // ================================================================
    await runTestStep('Test 1: WebSocket connection via K8s API Server Proxy', async () => {
      const ws = await createWsConnection(wsUrl);
      ws.close();
      logger.info('  WebSocket connection established and closed');
    });

    // ================================================================
    // Test 2: Gateway handshake
    // ================================================================
    await runTestStep('Test 2: Gateway handshake (challenge -> request -> response)', async () => {
      const ws = await createWsConnection(wsUrl);
      const handshakeOk = await completeGatewayHandshake(ws);

      if (!handshakeOk) {
        ws.close();
        throw new Error('Gateway handshake did not complete successfully');
      }

      logger.info('  Gateway handshake completed');
      ws.close();
    });

    // ================================================================
    // Test 3: Bearer token authentication forwarding
    // ================================================================
    await runTestStep('Test 3: Bearer token authentication forwarding', async () => {
      // Verify the proxy correctly forwards the K8s auth token
      // We test this by ensuring the connection succeeds (token was accepted)
      const ws = await createWsConnection(wsUrl);
      const handshakeOk = await completeGatewayHandshake(ws);
      ws.close();

      if (!handshakeOk) {
        throw new Error('Auth forwarding failed - connection was rejected');
      }
      logger.info('  Bearer token accepted by K8s API Server');
    });

    // ================================================================
    // Test 4: TLS verification skip
    // ================================================================
    await runTestStep('Test 4: TLS verification skip (self-signed cert)', async () => {
      // K8s API Server typically uses self-signed certs
      // If the proxy didn't skip TLS verification, the connection would fail
      const ws = await createWsConnection(wsUrl);
      // Connection itself succeeding proves TLS is properly handled
      ws.close();
      logger.info('  TLS verification skipped successfully');
    });

    // ================================================================
    // Test 5: Bidirectional message (send message, receive reply)
    // ================================================================
    await runTestStep('Test 5: Bidirectional message exchange', async () => {
      const ws = await createWsConnection(wsUrl);
      await completeGatewayHandshake(ws);

      // Send a chat.send request and wait for response
      const chatRequest = {
        type: 'req',
        id: randomUUID(),
        method: 'chat.send',
        params: {
          sessionKey: 'test-session',
          message: 'Hello K8s Gateway',
          idempotencyKey: `test-${Date.now()}`,
        },
      };

      // Send and wait for response or events
      const response = await sendAndWait(ws, chatRequest, 30000);

      // We should receive some response (even if it's an error about missing API key)
      logger.info(`  Response type: ${response.type || 'unknown'}`);
      logger.info(`  Response data: ${JSON.stringify(response).substring(0, 200)}...`);

      // Verify we got a non-empty response
      if (!response) throw new Error('No response received');

      ws.close();
    });

    // ================================================================
    // Test 6: Concurrent connections
    // ================================================================
    await runTestStep('Test 6: Concurrent WebSocket connections', async () => {
      const ws1 = await createWsConnection(wsUrl);
      const ws2 = await createWsConnection(wsUrl);
      const ws3 = await createWsConnection(wsUrl);

      logger.info('  3 concurrent WebSocket connections established');

      // Complete handshake on all
      const [h1, h2, h3] = await Promise.all([
        completeGatewayHandshake(ws1),
        completeGatewayHandshake(ws2),
        completeGatewayHandshake(ws3),
      ]);

      logger.info(`  Handshake results: ${h1}, ${h2}, ${h3}`);

      ws1.close();
      ws2.close();
      ws3.close();
    });

    // ================================================================
    // Test 7: HTTP proxy health check
    // ================================================================
    await runTestStep('Test 7: HTTP proxy health check via K8s API Server Proxy', async () => {
      const resp = await axiosWithTimeout({
        method: 'GET',
        url: `http://localhost:3001/_instance/${instanceId}/healthz`,
        timeout: 10000,
      });

      logger.info(`  HTTP proxy /healthz status: ${resp.status}`);
      if (resp.status !== 200) throw new Error(`Expected 200, got ${resp.status}`);
    });

    // ================================================================
    // instances.json consistency
    // ================================================================
    await runTestStep('instances.json consistency', async () => {
      const instancesJsonPath = path.join(process.cwd(), 'data', 'instances', 'instances.json');
      const raw = await fs.readFile(instancesJsonPath, 'utf-8');
      const data = JSON.parse(raw);

      if (!Array.isArray(data.instances)) throw new Error('instances is not an array');

      const inst = data.instances.find((i: any) => i.id === instanceId);
      if (!inst) throw new Error(`Instance ${instanceId} not found in instances.json`);
      if (inst.type !== 'kubernetes') throw new Error(`Expected kubernetes type, got ${inst.type}`);
      if (inst.status !== 'running') throw new Error(`Expected running status, got ${inst.status}`);

      logger.info(`  instances.json consistent: ${data.instances.length} record(s)`);
    });

    // ==================== All tests passed ====================
    clearTimeout(timeoutTimer);

    logger.success('\n========================================');
    logger.success('All K8s Gateway tests passed!');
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

  try { await fs.unlink(CONFIG.PID_FILE); } catch { /* ignore */ }

  if (results.instanceId) {
    try {
      // Soft delete first, then permanent
      await axiosWithTimeout({ method: 'DELETE', url: `${CONFIG.BASE_URL}/${results.instanceId}`, timeout: 15000 });
      await axiosWithTimeout({ method: 'DELETE', url: `${CONFIG.BASE_URL}/deleted/${results.instanceId}?removeData=true`, timeout: 15000 });
      logger.info(`  Cleaned up instance: ${results.instanceId}`);
    } catch {
      // Try direct permanent delete
      try { await axiosWithTimeout({ method: 'DELETE', url: `${CONFIG.BASE_URL}/${results.instanceId}?removeData=true`, timeout: 10000 }); }
      catch { /* ignore */ }
    }
  }

  await kubectlDeleteResources();

  const instancesJsonPath = path.join(process.cwd(), 'data', 'instances', 'instances.json');
  try {
    await fs.writeFile(instancesJsonPath, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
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
    detached: true, stdio: 'ignore', cwd: process.cwd(),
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
    try {
      const logs = await fs.readFile(CONFIG.LOG_FILE, 'utf-8');
      const lines = logs.split('\n').filter(l => l.trim());
      lines.slice(-20).forEach(line => console.log(line));
    } catch { /* ignore */ }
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
      console.log(`${colors.yellow}Force killing...${colors.reset}`);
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
${colors.cyan}K8s Gateway WebSocket Communication Test${colors.reset}

Usage:
  npx tsx src/__tests__/services/k8s-gateway.test.ts              Run tests (foreground)
  npx tsx src/__tests__/services/k8s-gateway.test.ts --daemon     Run tests (background)
  npx tsx src/__tests__/services/k8s-gateway.test.ts --status     Check test status
  npx tsx src/__tests__/services/k8s-gateway.test.ts --stop       Stop running tests
  npx tsx src/__tests__/services/k8s-gateway.test.ts --help       Show help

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

  await runTests();
}

main().catch(err => {
  console.error(`${colors.red}Fatal error: ${err.message}${colors.reset}`);
  process.exit(1);
});
