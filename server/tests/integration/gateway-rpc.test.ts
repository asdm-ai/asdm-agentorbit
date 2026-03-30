#!/usr/bin/env tsx
/**
 * Phase 4 - Step 1: WebSocket JSON-RPC 协议测试
 * 验证通过 instance-ws-proxy 代理的 Gateway RPC 协议完整性
 *
 * 使用方法:
 *   前台运行: npx tsx tests/integration/gateway-rpc.test.ts
 *   后台运行: npx tsx tests/integration/gateway-rpc.test.ts --daemon
 *   查看日志: tail -f tests/results/gateway-rpc/test-rpc.log
 *   检查状态: npx tsx tests/integration/gateway-rpc.test.ts --status
 *   停止测试: npx tsx tests/integration/gateway-rpc.test.ts --stop
 */

import dotenv from 'dotenv';
dotenv.config({ path: require('path').resolve(__dirname, '../../.env') });

import axios from 'axios';
import { WebSocket } from 'ws';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';

const RESULTS_DIR = path.join(__dirname, '..', 'results', 'gateway-rpc');

// 配置
const CONFIG = {
  BASE_URL: 'http://localhost:3001/api/instances',
  LOG_FILE: path.join(RESULTS_DIR, 'test-rpc.log'),
  PID_FILE: path.join(RESULTS_DIR, 'test-rpc.pid'),
  RESULT_FILE: path.join(RESULTS_DIR, 'test-rpc-result.json'),
  TIMEOUT: 300000,
  CREATE_TIMEOUT: 120000,
  CHAT_TIMEOUT: 60000,
  WS_CONNECT_TIMEOUT: 15000,
  RPC_TIMEOUT: 30000,
  EVENT_WAIT_TIMEOUT: 5000,
};

// 颜色
const colors = { green: '\x1b[32m', red: '\x1b[31m', yellow: '\x1b[33m', blue: '\x1b[34m', cyan: '\x1b[36m', gray: '\x1b[90m', reset: '\x1b[0m' };

// Logger
class Logger {
  private logFile: string;
  constructor(logFile: string) { this.logFile = logFile; }
  async init() { try { await fs.writeFile(this.logFile, ''); } catch { /* */ } }
  async appendToFile(entry: string) { try { await fs.appendFile(this.logFile, entry + '\n'); } catch { /* */ } }
  private log(level: string, message: string, toConsole = true) {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    this.appendToFile(logEntry);
    if (toConsole) {
      const colorMap: Record<string, string> = { info: 'blue', success: 'green', error: 'red', warn: 'yellow', debug: 'gray' };
      console.log(`${colors[colorMap[level] as keyof typeof colors] || colors.reset}${message}${colors.reset}`);
    }
  }
  info(msg: string) { this.log('info', msg); }
  success(msg: string) { this.log('success', msg); }
  error(msg: string) { this.log('error', msg); }
  warn(msg: string) { this.log('warn', msg); }
  debug(msg: string) { this.log('debug', msg, false); }
}
const logger = new Logger(CONFIG.LOG_FILE);

// TestResults
class TestResults {
  tests: Array<{ name: string; passed: boolean; message: string; timestamp: string; duration: number }> = [];
  startTime = Date.now();
  instanceId: string | null = null;
  record(name: string, passed: boolean, message = '') {
    this.tests.push({ name, passed, message, timestamp: new Date().toISOString(), duration: Date.now() - this.startTime });
  }
  get summary() {
    const passed = this.tests.filter(t => t.passed).length;
    const failed = this.tests.filter(t => !t.passed).length;
    return { total: this.tests.length, passed, failed, duration: ((Date.now() - this.startTime) / 1000).toFixed(1), tests: this.tests };
  }
  async save() { try { await fs.writeFile(CONFIG.RESULT_FILE, JSON.stringify(this.summary, null, 2)); } catch { /* */ } }
}
const results = new TestResults();

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }
async function axiosWithTimeout(config: any, timeout = 30000) { return axios({ ...config, timeout }); }

class ProgressBar {
  private total: number; private current = 0; private label: string; private startTime: number;
  constructor(total: number, label = 'Progress') { this.total = total; this.label = label; this.startTime = Date.now(); }
  update(current: number, message = '') {
    this.current = current;
    const percent = Math.round((current / this.total) * 100);
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(0);
    const bar = '█'.repeat(Math.round(percent / 5)) + '░'.repeat(20 - Math.round(percent / 5));
    process.stdout.write(`\r${colors.cyan}${this.label}: [${bar}] ${percent}% | ${elapsed}s | ${message}${colors.reset}`);
    if (current >= this.total) process.stdout.write('\n');
  }
  complete(message = 'Done') { this.update(this.total, message); }
}

async function runTestStep(name: string, testFn: () => Promise<void>): Promise<boolean> {
  logger.info(`\n▶ ${name}`);
  const stepStart = Date.now();
  try {
    await testFn();
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.success(`✓ ${name} (${duration}s)`);
    results.record(name, true, `耗时 ${duration}s`);
    return true;
  } catch (error) {
    const duration = ((Date.now() - stepStart) / 1000).toFixed(1);
    logger.error(`✗ ${name} (${duration}s)`);
    logger.error(`  Error: ${(error as Error).message}`);
    results.record(name, false, (error as Error).message);
    return false;
  }
}

// ==================== Gateway RPC 辅助 ====================

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (reason: any) => void;
  timer: NodeJS.Timeout;
}

let ws: WebSocket | null = null;
let requestId = 0;
const pendingRequests = new Map<string, PendingRequest>();
const eventHandlers = new Map<string, Array<(data: any) => void>>();

function sendGatewayRequest(method: string, params?: Record<string, unknown>, timeout = CONFIG.RPC_TIMEOUT): Promise<any> {
  if (!ws || ws.readyState !== WebSocket.OPEN) throw new Error('WebSocket not connected');
  const id = String(++requestId);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error(`Gateway request "${method}" timed out (${timeout}ms)`));
    }, timeout);
    pendingRequests.set(id, { resolve, reject, timer });
    ws!.send(JSON.stringify({ type: 'req', id, method, ...params && { params } }));
  });
}

function onEvent(event: string, handler: (data: any) => void): void {
  if (!eventHandlers.has(event)) eventHandlers.set(event, []);
  eventHandlers.get(event)!.push(handler);
}

function waitForEvent(event: string, timeout = CONFIG.EVENT_WAIT_TIMEOUT): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      // remove handler
      const handlers = eventHandlers.get(event);
      if (handlers) {
        const idx = handlers.indexOf(handler);
        if (idx >= 0) handlers.splice(idx, 1);
      }
      reject(new Error(`Event "${event}" wait timed out (${timeout}ms)`));
    }, timeout);
    const handler = (data: any) => {
      clearTimeout(timer);
      const handlers = eventHandlers.get(event);
      if (handlers) {
        const idx = handlers.indexOf(handler);
        if (idx >= 0) handlers.splice(idx, 1);
      }
      resolve(data);
    };
    onEvent(event, handler);
  });
}

function setupMessageHandler() {
  if (!ws) return;
  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString());
      // 响应匹配 (Gateway res 直接透传)
      if (msg.type === 'res' && pendingRequests.has(String(msg.id))) {
        const entry = pendingRequests.get(String(msg.id))!;
        clearTimeout(entry.timer);
        pendingRequests.delete(String(msg.id));
        if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else entry.resolve(msg.payload || msg);
        return;
      }
      // 事件分发 (sessions.* 事件透传为 {event, ...payload})
      if (msg.event) {
        eventHandlers.get(msg.event)?.forEach(h => h(msg));
        return;
      }
      // 代理转换的 chat 事件 -> token/complete/error 格式
      // 将这些转换为统一的 'chat' 事件供测试使用
      if (msg.type === 'token' || msg.type === 'complete' || msg.type === 'error') {
        eventHandlers.get('chat')?.forEach(h => h({
          event: 'chat',
          converted: true,
          payload: {
            state: msg.type === 'token' ? 'delta' : msg.type === 'complete' ? 'final' : 'error',
            ...(msg.type === 'token' ? { message: { content: [{ type: 'text', text: msg.content || '' }] } } : {}),
            ...(msg.type === 'error' ? { errorMessage: msg.error || 'Chat error' } : {}),
          },
        }));
        return;
      }
    } catch { /* */ }
  });
}

function cleanupWS() {
  pendingRequests.forEach(entry => { clearTimeout(entry.timer); entry.reject(new Error('Connection closed')); });
  pendingRequests.clear();
  eventHandlers.clear();
  if (ws) { try { ws.close(); } catch { /* */ } ws = null; }
}

// ==================== 主测试流程 ====================

async function runTests() {
  await fs.mkdir(RESULTS_DIR, { recursive: true });
  await logger.init();

  logger.info('========================================');
  logger.info('Phase 4 - WebSocket JSON-RPC 协议测试');
  logger.info('========================================');
  logger.info(`日志: ${CONFIG.LOG_FILE}`);
  logger.info(`结果: ${CONFIG.RESULT_FILE}`);
  logger.info('========================================\n');

  await fs.writeFile(CONFIG.PID_FILE, process.pid.toString());

  const timeoutTimer = setTimeout(async () => {
    logger.error('\n⏱ 测试超时');
    cleanupWS();
    await cleanup();
    process.exit(1);
  }, CONFIG.TIMEOUT);

  try {
    // Step 1: 服务器健康检查
    if (!await runTestStep('服务器健康检查', async () => {
      const res = await axiosWithTimeout({ method: 'GET', url: 'http://localhost:3001/health' }, 3000);
      if (res.status !== 200) throw new Error(`返回 ${res.status}`);
    })) throw new Error('服务器健康检查失败');

    // Step 2: 创建并启动容器
    if (!await runTestStep('创建并启动容器', async () => {
      logger.info('  正在创建容器...');
      const progress = new ProgressBar(100, '创建进度');
      let pv = 0;
      const pt = setInterval(() => { pv = Math.min(pv + 2, 90); progress.update(pv, '创建中...'); }, 1000);

      const res = await axiosWithTimeout({
        method: 'POST', url: CONFIG.BASE_URL,
        data: { name: 'RPC 协议测试实例', type: 'docker', cpu: '1', memory: '4Gi' },
      }, CONFIG.CREATE_TIMEOUT);

      clearInterval(pt); progress.complete();

      if (!res.data.success) throw new Error(`创建失败: ${res.data.error || '未知'}`);
      const data = res.data.data;
      results.instanceId = data.id;
      logger.info(`  实例: ${data.id}, 状态: ${data.status}, 端口: ${data.port}`);
      if (data.status !== 'running') throw new Error(`状态不正确: ${data.status}`);
      if (!data.port) throw new Error('端口未分配');
    })) throw new Error('创建容器失败');

    // 获取端口
    const instanceInfo = (await axiosWithTimeout({ method: 'GET', url: `${CONFIG.BASE_URL}/${results.instanceId!}` }, 5000)).data.data;
    const port = instanceInfo.port;

    // Step 3: Gateway 健康检查
    if (!await runTestStep('Gateway 健康检查', async () => {
      const url = `http://localhost:${port}/healthz`;
      let healthy = false;
      for (let i = 0; i < 30; i++) {
        try {
          const res = await axiosWithTimeout({ method: 'GET', url }, 3000);
          if (res.status === 200) { healthy = true; break; }
        } catch { /* */ }
        await sleep(2000);
      }
      if (!healthy) throw new Error('Gateway 不可用');
    })) throw new Error('Gateway 健康检查失败');

    // Step 4: 通过代理连接 Gateway
    if (!await runTestStep('通过代理连接 Gateway WebSocket', async () => {
      const wsUrl = `ws://localhost:3001/_instance/${port}/ws`;
      logger.info(`  连接: ${wsUrl}`);

      ws = new WebSocket(wsUrl);

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WS 连接超时')), CONFIG.WS_CONNECT_TIMEOUT);
        ws!.on('error', (err) => { clearTimeout(timer); reject(err); });
        ws!.on('message', (data: Buffer) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'connected') {
            clearTimeout(timer);
            logger.info('  收到 connected 事件');
            resolve();
          }
        });
      });

      setupMessageHandler();
      logger.info('  WebSocket 连接成功');
    })) throw new Error('WebSocket 连接失败');

    // Step 5: sessions.list
    if (!await runTestStep('sessions.list', async () => {
      const payload = await sendGatewayRequest('sessions.list');
      const sessions = payload?.sessions || payload;
      if (!Array.isArray(sessions)) throw new Error(`返回格式不正确: ${JSON.stringify(sessions).substring(0, 200)}`);
      // 过滤掉 heartbeat/cron
      const filtered = sessions.filter((s: any) => !s.key?.startsWith('heartbeat') && !s.key?.startsWith('cron'));
      logger.info(`  会话数量: ${filtered.length} (过滤 heartbeat/cron)`);
    })) { /* continue */ }

    // Step 6: sessions.create
    let sessionKey = '';
    if (!await runTestStep('sessions.create', async () => {
      const payload = await sendGatewayRequest('sessions.create', {});
      if (!payload?.ok) throw new Error(`创建失败: ${JSON.stringify(payload).substring(0, 200)}`);
      sessionKey = payload.key || payload.entry?.key || '';
      if (!sessionKey) throw new Error('未返回 session key');
      logger.info(`  会话 key: ${sessionKey}`);
    })) { /* continue */ }

    // Step 7: sessions.get
    if (!await runTestStep('sessions.get', async () => {
      const payload = await sendGatewayRequest('sessions.get', { key: sessionKey });
      const messages = payload?.messages;
      if (!Array.isArray(messages)) throw new Error(`messages 不是数组: ${JSON.stringify(messages).substring(0, 200)}`);
      logger.info(`  消息数量: ${messages.length}`);
    })) { /* continue */ }

    // Step 8: sessions.send + 流式接收
    if (!await runTestStep('sessions.send + 流式接收', async () => {
      let fullReply = '';
      let finalReceived = false;

      onEvent('chat', (data: any) => {
        const payload = data.payload || data;
        if (payload.state === 'delta') {
          const text = payload.message?.content?.[0]?.text || '';
          if (text) { fullReply += text; process.stdout.write('.'); }
        } else if (payload.state === 'final') {
          const text = payload.message?.content?.[0]?.text || '';
          if (text) fullReply = text;
          finalReceived = true;
          process.stdout.write('\n');
        }
      });

      await sendGatewayRequest('sessions.send', {
        key: sessionKey,
        message: 'hello',
        idempotencyKey: randomUUID(),
      });

      // 等待 final
      const waitStart = Date.now();
      while (!finalReceived && (Date.now() - waitStart) < CONFIG.CHAT_TIMEOUT) {
        await sleep(500);
      }

      if (!finalReceived) throw new Error(`等待 chat final 超时, 已收到 ${fullReply.length} 字符`);
      if (!fullReply.trim()) throw new Error('回复为空');

      logger.info(`  回复 (${fullReply.length}字符): ${fullReply.substring(0, 200)}${fullReply.length > 200 ? '...' : ''}`);
    })) { /* continue */ }

    // Step 9: sessions.delete
    if (!await runTestStep('sessions.delete', async () => {
      const payload = await sendGatewayRequest('sessions.delete', { key: sessionKey });
      if (!payload?.ok || !payload?.deleted) throw new Error(`删除失败: ${JSON.stringify(payload).substring(0, 200)}`);
      logger.info('  会话删除成功');
    })) { /* continue */ }

    // Step 10: sessions.subscribe + 变更推送
    if (!await runTestStep('sessions.subscribe + 变更推送', async () => {
      await sendGatewayRequest('sessions.subscribe', { event: 'sessions.changed' });

      // 先注册事件监听，再创建会话
      const eventPromise = waitForEvent('sessions.changed', CONFIG.EVENT_WAIT_TIMEOUT);

      // 创建一个新会话来触发事件
      await sendGatewayRequest('sessions.create', {});

      // 等待 sessions.changed 事件
      await eventPromise;
      logger.info('  收到 sessions.changed 事件');
    })) { /* continue */ }

    clearTimeout(timeoutTimer);
    cleanupWS();

    const summary = results.summary;
    const allPassed = summary.failed === 0;

    if (allPassed) {
      logger.success('\n========================================');
      logger.success('所有测试通过！');
      logger.success('========================================');
    } else {
      logger.error('\n========================================');
      logger.error(`${summary.failed} 个测试失败！`);
      logger.error('========================================');
    }
    logger.info(`\n总计: ${summary.total} | 通过: ${summary.passed} | 失败: ${summary.failed} | 耗时: ${summary.duration}s`);

    await results.save();
    await cleanup();
    process.exit(allPassed ? 0 : 1);
  } catch (error) {
    clearTimeout(timeoutTimer);
    cleanupWS();
    logger.error(`\n测试出错: ${(error as Error).message}`);
    await cleanup();
    process.exit(1);
  }
}

async function cleanup() {
  logger.info('\n清理资源...');
  try { await fs.unlink(CONFIG.PID_FILE); } catch { /* */ }
  if (results.instanceId) {
    try {
      await axiosWithTimeout({ method: 'DELETE', url: `${CONFIG.BASE_URL}/${results.instanceId}?removeData=true` }, 10000);
      logger.success('  实例已清理');
    } catch (e) { logger.warn(`  清理失败: ${(e as Error).message}`); }
  }
  try {
    const p = path.join(__dirname, '..', '..', 'data', 'instances.json');
    await fs.writeFile(p, JSON.stringify({ instances: [] }, null, 2), 'utf-8');
    logger.success('  instances.json 已重置');
  } catch { /* */ }
  await results.save();
}

// 后台运行支持
async function runDaemon() {
  console.log(`${colors.yellow}启动后台测试...${colors.reset}`);
  const { spawn } = require('child_process');
  const child = spawn('npx', ['tsx', __filename, '--foreground'], { detached: true, stdio: 'ignore' });
  child.unref();
  await sleep(1000);
  console.log(`${colors.green}测试进程已启动${colors.reset}`);
}

async function checkStatus() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    try { process.kill(parseInt(pid), 0); console.log(`${colors.green}运行中 (PID: ${pid})${colors.reset}`); }
    catch { console.log(`${colors.yellow}未运行${colors.reset}`); return; }
    try {
      const logs = await fs.readFile(CONFIG.LOG_FILE, 'utf-8');
      const lines = logs.split('\n').filter(l => l.trim()).slice(-20);
      console.log(`\n${colors.cyan}最近日志:${colors.reset}`);
      lines.forEach(l => console.log(l));
    } catch { /* */ }
    try {
      const result = JSON.parse(await fs.readFile(CONFIG.RESULT_FILE, 'utf-8'));
      console.log(`\n${colors.cyan}进度: ${result.passed}/${result.total} 通过${colors.reset}`);
    } catch { /* */ }
  } catch { console.log(`${colors.yellow}无运行中的测试${colors.reset}`); }
}

async function stopTest() {
  try {
    const pid = await fs.readFile(CONFIG.PID_FILE, 'utf-8');
    process.kill(parseInt(pid), 'SIGTERM');
    await sleep(2000);
    try { process.kill(parseInt(pid), 0); process.kill(parseInt(pid), 'SIGKILL'); } catch { console.log(`${colors.green}已停止${colors.reset}`); }
  } catch { console.log(`${colors.yellow}无运行中的测试${colors.reset}`); }
}

function showHelp() {
  console.log(`${colors.cyan}Phase 4 - Gateway RPC 协议测试${colors.reset}\n用法:\n  npx tsx tests/integration/gateway-rpc.test.ts              前台运行\n  npx tsx tests/integration/gateway-rpc.test.ts --daemon     后台运行\n  npx tsx tests/integration/gateway-rpc.test.ts --status     查看状态\n  npx tsx tests/integration/gateway-rpc.test.ts --stop       停止`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) { showHelp(); return; }
  if (args.includes('--daemon') || args.includes('-d')) { await runDaemon(); return; }
  if (args.includes('--status') || args.includes('-s')) { await checkStatus(); return; }
  if (args.includes('--stop')) { await stopTest(); return; }
  await runTests();
}

main().catch(err => { console.error(`${colors.red}致命错误: ${err.message}${colors.reset}`); process.exit(1); });
